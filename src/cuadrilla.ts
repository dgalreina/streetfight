import type { Object3D, Vector3 } from 'three/webgpu';
import { recorrido, tramo } from './calle';
import type { Bloque } from './colisiones';
import { Enemigo } from './enemigo';
import { Mando } from './mando';
import { Piques } from './piques';
import { Sigilo, type Presa } from './sigilo';
import type { Tajo } from './tajos';
import { componer } from './tipos';
import { Voces } from './voces';

/** Los que puede haber a la vez, como mucho. */
const CUANTOS = 5;
/** Metros que se le perdonan al tirador al repartir turnos, porque ataca de lejos. */
const DE_LEJOS = 7;
/** Segundos entre que cae el último y llega la oleada siguiente. */
const VUELTA = 1.2;
/** Respiro entre el ataque de uno y el del siguiente, y lo que se espera a que uno se decida. */
const RELEVO = [0.35, 0.6];
/** El que acecha los fallos del jugador: hasta qué distancia, cada cuántos segundos, y lo que se le perdona al que lo pilla de espaldas. */
const ACECHO = { metros: 5, cada: 3.5 };
const DE_ESPALDAS = 9;
const PACIENCIA = 4;
/** Metros seguidos que hay que andar hacia atrás para que cuente como cambio de sentido. */
const MEDIA_VUELTA = 6;
/** Lo más cerca que pueden estar dos de ellos. */
const HUECO = 0.75;

/** A cuántos metros se fijan en los golpes del jugador. */
const SE_VE = 8;
/** Con un golpe ya aprendido: cuántas veces lo esquivan, desde qué distancia, con cuánta antelación y cuánto dura, de más, el quiebro. */
const ESQUIVAN = { probable: 0.8, metros: 3.4, antes: 0.08, de_mas: 0.14, bola: 3.2, dura_bola: 0.5 };

/** Cómo es cada oleada: cuántos vienen, cuántos atacan a la vez, y su vida, rapidez y fuerza. */
function dificultad(oleada: number) {
  return {
    cuantos: Math.min(CUANTOS, oleada === 1 ? 2 : 2 + Math.ceil((oleada - 1) / 2)),
    aLaVez: oleada < 3 ? 1 : oleada < 7 ? 2 : 3,
    vida: Math.min(140, 60 + 8 * (oleada - 1)),
    ritmo: Math.min(1.4, 1 + 0.045 * (oleada - 1)),
    fuerza: Math.min(1.8, 1 + 0.08 * (oleada - 1)),
    prisa: Math.max(0.25, 0.8 - 0.08 * (oleada - 1)),
  };
}

interface Turno {
  enemigo: Enemigo;
  /** Los ataques que llevaba al recibirlo. */
  ataques: number;
  paciencia: number;
}

/** Los enemigos en grupo: vienen por oleadas, se reparten los turnos para atacar y no se amontonan. */
export class Cuadrilla {
  /** Todos los que puede haber; los que no toca que salgan están fuera. */
  readonly enemigos: readonly Enemigo[];
  readonly voces = new Voces();
  readonly mando: Mando;
  readonly piques: Piques;
  readonly sigilo: Sigilo;
  /** Lo que se le nota al jugador. */
  presa?: Presa;
  oleada = 1;
  /** Empieza una oleada; y ha caído el último de la anterior. */
  alEmpezar?: (oleada: number) => void;
  alVencer?: () => void;
  private turnos: Turno[] = [];
  /** El golpe que se ven venir, y los segundos que faltan para quitarse. */
  private viene?: { tajo: Tajo; falta: number };
  private relevo = 1;
  private vuelta = 0;
  private vencida = false;
  private acecho = 0;
  /** Hacia dónde recorre la calle el jugador, 1 o -1, por dónde va y lo que ha desandado. */
  private sentido = 1;
  private vaPor = 0;
  private desandado = 0;

  constructor(bloques: readonly Bloque[]) {
    this.enemigos = Array.from({ length: CUANTOS }, () => new Enemigo(bloques));
    for (const e of this.enemigos) e.retirar();
    this.mando = new Mando(this.enemigos, bloques, this.voces);
    this.piques = new Piques(this.enemigos, this.mando, this.voces);
    this.sigilo = new Sigilo(this.enemigos, bloques);
    this.piques.falta = () => this.sigilo.falta && { de: this.sigilo.falta.de, quien: this.sigilo.falta.quien.voz };
    this.sigilo.sabeLlamar = (quien) => this.voces.tiene(quien, 'falta');
    this.sigilo.alEcharEnFalta = (quien) => this.voces.decir(quien, 'falta', 0, true);
    this.sigilo.alEncontrar = () => this.mando.saludar();
    this.sigilo.alAlarmarse = () => this.voces.dejarCharla();
    this.voces.buscar = (voz) => this.enemigos.find((e) => e.voz === voz && e.vida > 0 && !e.orden?.agacha && !e.orden?.calla);
    this.mando.alEsquivarMucho = () => this.piques.ocurre('esquiva');
  }

  /** Desde la primera oleada. */
  reiniciar(jugador: Vector3) {
    this.oleada = 1;
    this.sentido = 1;
    this.vaPor = recorrido(jugador);
    this.desandado = 0;
    this.empezar(jugador);
  }

  /** `dt` es el tiempo de los enemigos, que va más lento tras una esquiva perfecta. */
  actualizar(jugador: Vector3, pelea: boolean, dt: number) {
    this.orientar(jugador);
    if (this.presa && pelea) this.sigilo.actualizar(jugador, this.presa, this.mando.cabecilla, dt);
    const primeros = this.mando.actualizar(jugador, pelea, dt);
    if (primeros) this.aLaCarga(jugador, primeros);
    if (this.mando.rival) this.quitarse(this.mando.rival.grupo, dt);
    this.acecho -= dt;
    this.buscarEspalda(jugador);
    this.repartir(jugador, dt);
    for (const e of this.enemigos) e.actualizar(this.presa ? e.pista : jugador, pelea, this.turnos.some((t) => t.enemigo === e), dt);
    this.separar();
    if (!pelea || !this.enemigos.every((e) => e.vida === 0)) return;
    if (!this.vencida) {
      this.vencida = true;
      this.alVencer?.();
    }
    // Se espera a que hayan desaparecido, porque son los mismos los que vuelven.
    if (!this.enemigos.every((e) => e.estado === 'fuera')) return;
    this.vuelta += dt;
    if (this.vuelta < VUELTA) return;
    this.oleada++;
    this.empezar(jugador);
  }

  /** El jugador ha dado un tajo al aire: si está cerca el que acecha, va a por él sin esperar turno. */
  aprovechar(jugador: Vector3) {
    if (this.acecho > 0) return;
    const enemigo = this.enemigos.find((e) => e.modo.acecha && e.dispuesto && e.clase !== 'tirador' && e.grupo.position.distanceTo(jugador) < ACECHO.metros);
    if (!enemigo) return;
    this.acecho = ACECHO.cada;
    enemigo.apremiar(0.05);
    this.turnos = [...this.turnos.filter((t) => t.enemigo !== enemigo), { enemigo, ataques: enemigo.ataques, paciencia: PACIENCIA }];
  }

  /** El jugador empieza un tajo: si se lo saben, se preparan. */
  verVenir(tajo: Tajo, jugador: Vector3) {
    // Lo que haga donde nadie lo ve no se lo aprenden.
    if (!this.enemigos.some((e) => e.vida > 0 && e.sabe && e.grupo.position.distanceTo(jugador) < SE_VE)) return;
    this.mando.costumbres.anotar(tajo.nombre);
    if (tajo.nombre === this.mando.costumbres.sabido) this.viene = { tajo, falta: Math.max(0, tajo.activo[0] - ESQUIVAN.antes) };
  }

  /** Y si es una bola de fuego. */
  verFuego(bolas: readonly { sitio: Vector3; vida: number }[], jugador: Vector3) {
    if (this.mando.costumbres.sabido !== 'fuego') return;
    for (const b of bolas) {
      if (b.vida === 0) continue;
      for (const e of this.enemigos) {
        if (e.golpeable && b.sitio.distanceTo(e.grupo.position) < ESQUIVAN.bola && Math.random() < 0.5) e.esquivar(jugador, ESQUIVAN.dura_bola);
      }
    }
  }

  private quitarse({ position: p, rotation }: Object3D, dt: number) {
    const { viene } = this;
    if (!viene || (viene.falta -= dt) > 0) return;
    this.viene = undefined;
    const { activo, busca, gira } = viene.tajo;
    for (const e of this.enemigos) {
      const [dx, dz] = [e.grupo.position.x - p.x, e.grupo.position.z - p.z];
      const lejos = Math.hypot(dx, dz);
      const delante = gira !== undefined || lejos < 0.3 || (dx * Math.sin(rotation.y) + dz * Math.cos(rotation.y)) / lejos > 0.2;
      if (e.vida > 0 && delante && lejos < Math.max(busca ?? 0, ESQUIVAN.metros) && Math.random() < ESQUIVAN.probable) e.esquivar(p, activo[1] - activo[0] + ESQUIVAN.de_mas);
    }
  }

  /** Por dónde tiene que ir el traidor para ponerse detrás del jugador. */
  private buscarEspalda(jugador: Vector3) {
    const giro = this.mando.rival?.grupo.rotation.y ?? 0;
    for (const e of this.enemigos) {
      if (!e.modo.traidor) continue;
      const { x, z } = e.grupo.position;
      const a = Math.atan2(x - jugador.x, z - jugador.z) - giro;
      const visto = Math.atan2(Math.sin(a), Math.cos(a));
      e.espalda = Math.abs(visto) > 2.4 ? 0 : visto > 0 ? -1 : 1;
    }
  }

  vibrar(dt: number) {
    for (const e of this.enemigos) e.vibrar(dt);
  }

  /** Apunta en qué sentido avanza, para que las oleadas salgan por delante. */
  private orientar(jugador: Vector3) {
    const s = recorrido(jugador);
    this.desandado = Math.max(0, this.desandado - tramo(this.vaPor, s) * this.sentido);
    this.vaPor = s;
    if (this.desandado < MEDIA_VUELTA) return;
    this.sentido *= -1;
    this.desandado = 0;
  }

  /** El cabecilla ha dado la señal: van varios a la vez, uno más de los que tocarían. */
  private aLaCarga(jugador: Vector3, primeros: Enemigo[]) {
    const lejos = (e: Enemigo) => e.grupo.position.distanceTo(jugador) + (primeros.includes(e) ? 0 : 20);
    const van = this.enemigos.filter((e) => e.dispuesto).sort((a, b) => lejos(a) - lejos(b)).slice(0, dificultad(this.oleada).aLaVez + 1);
    this.turnos = van.map((enemigo, i) => {
      enemigo.apremiar(0.1 + 0.28 * i);
      return { enemigo, ataques: enemigo.ataques, paciencia: PACIENCIA };
    });
  }

  private repartir(jugador: Vector3, dt: number) {
    const { aLaVez: tocan, prisa } = dificultad(this.oleada);
    // Sin nadie que mande no se ponen de acuerdo.
    const aLaVez = this.mando.desorden > 0 || !this.mando.cabecilla ? 1 : tocan;
    const antes = this.turnos.length;
    this.turnos = this.turnos.filter((t) => {
      t.paciencia -= dt;
      if (t.enemigo.estado === 'ataca') return true;
      // Si va saltando algo de camino, no pierde el turno.
      return (t.enemigo.dispuesto || t.enemigo.estado === 'salta') && t.enemigo.ataques === t.ataques && t.paciencia > 0;
    });
    if (this.turnos.length < antes) this.relevo = (RELEVO[0] + Math.random() * RELEVO[1]) * prisa;
    this.relevo -= dt;
    if (this.relevo > 0 || this.turnos.length >= aLaVez) return;
    // Le suele tocar al más cercano, pero no siempre al mismo.
    let elegido: Enemigo | undefined;
    let menor = Infinity;
    const vivos = this.enemigos.filter((e) => e.vida > 0).length;
    for (const e of this.enemigos) {
      if (!e.dispuesto || this.turnos.some((t) => t.enemigo === e)) continue;
      // De frente no se atreve, si hay otro que vaya.
      if (e.modo.traidor && e.espalda !== 0 && vivos > 1) continue;
      const nota = e.grupo.position.distanceTo(jugador) + Math.random() * 3.5 - (e.clase === 'tirador' ? DE_LEJOS : 0) + e.modo.turno - (e.modo.traidor && e.espalda === 0 ? DE_ESPALDAS : 0);
      if (nota < menor) [menor, elegido] = [nota, e];
    }
    if (!elegido) return;
    this.turnos.push({ enemigo: elegido, ataques: elegido.ataques, paciencia: PACIENCIA });
    this.relevo = 0.45 * prisa; // Si atacan varios, que no sea justo a la vez.
  }

  private separar() {
    this.enemigos.forEach((a, i) => {
      for (const b of this.enemigos.slice(i + 1)) {
        if (!a.enPie || !b.enPie) continue;
        const [dx, dz] = [b.grupo.position.x - a.grupo.position.x, b.grupo.position.z - a.grupo.position.z];
        const d = Math.hypot(dx, dz) || 0.01;
        if (d >= HUECO) continue;
        const falta = (HUECO - d) / 2 / d;
        a.apartar(-dx * falta, -dz * falta);
        b.apartar(dx * falta, dz * falta);
      }
    });
  }

  /** Salen por delante del jugador, y alguno por detrás. */
  private empezar(jugador: Vector3) {
    const { cuantos, vida, ritmo, fuerza } = dificultad(this.oleada);
    const clases = componer(this.oleada, cuantos);
    this.turnos = [];
    this.viene = undefined;
    this.relevo = 0.8;
    this.vuelta = 0;
    this.vencida = false;
    this.enemigos.forEach((e, k) => (k < clases.length ? e.reiniciar(jugador.x, jugador.z, 0, vida, ritmo, fuerza, clases[k]) : e.retirar()));
    this.mando.empezar(this.oleada);
    this.sigilo.empezar(jugador, this.sentido);
    this.alEmpezar?.(this.oleada);
  }
}
