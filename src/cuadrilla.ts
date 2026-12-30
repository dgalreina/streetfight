import { MathUtils, type Object3D, type Vector3 } from 'three/webgpu';
import { enCalle, recorrido, tramo } from './calle';
import type { Bloque } from './colisiones';
import { Enemigo } from './enemigo';
import { Latigadora } from './latigadora';
import { Mando } from './mando';
import { leToca, Patron, visitas } from './patron';
import { Piques } from './piques';
import { Sigilo, type Presa } from './sigilo';
import type { Tajo } from './tajos';
import { componer, type Clase } from './tipos';
import { Voces } from './voces';

/** Los que puede haber a la vez, como mucho. */
const CUANTOS = 5;
/** Metros que se le perdonan al tirador al repartir turnos, porque ataca de lejos. */
const DE_LEJOS = 7;
/** Segundos entre que cae el último y llega la oleada siguiente. */
const VUELTA = 1.2;
/**
 * Metros de calle que hay que andar, hacia donde sea, antes de que venga nadie (lo pidió el 30-12-2026: que dé tiempo a pasear y a ver la
 * ciudad): hasta que aparece la primera, si se vuelve a empezar tras caer, después de vencerla a ella, y entre las demás oleadas.
 */
const PASEO = { estreno: 40, otraVez: 15, trasElla: 45, entre: 14 };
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
interface Apartable {
  apartar(dx: number, dz: number): void;
}
/** Lo que se aparta de una vez a un caído, como mucho. */
const EMPUJON = 0.06;

/** Los que llama el Patrón: con qué parte de la vida de siempre, y a cuántos metros salen. Si él cae, huyen: hasta dónde y cuántos segundos. */
const LLAMADOS = { vida: 0.75, metros: 15, lejos: 20, dura: 6 };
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
  /** Los de siempre, sin el Patrón. */
  private readonly banda: readonly Enemigo[];
  readonly patron: Patron;
  /** La que abre la partida: sale sola, antes de la primera oleada (la 0). */
  readonly latigadora: Latigadora;
  /** Segundos que llevan huyendo, si ha caído el Patrón. */
  private huida?: number;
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
  /** Mientras diga que sí, la oleada siguiente no llega. */
  esperar?: () => boolean;
  private turnos: Turno[] = [];
  /** El golpe que se ven venir, y los segundos que faltan para quitarse. */
  private viene?: { tajo: Tajo; falta: number };
  private relevo = 1;
  private vuelta = 0;
  /** Paseando sin nadie: por dónde iba al empezar y lo que hay que andar. */
  private paseo?: { desde: number; metros: number };
  private estrenada = false;
  private vencida = false;
  private acecho = 0;
  /** Hacia dónde recorre la calle el jugador, 1 o -1, por dónde va y lo que ha desandado. */
  private sentido = 1;
  private vaPor = 0;
  private desandado = 0;

  constructor(bloques: readonly Bloque[]) {
    this.banda = Array.from({ length: CUANTOS }, () => new Enemigo(bloques));
    this.patron = new Patron(bloques);
    this.latigadora = new Latigadora(bloques);
    this.enemigos = [...this.banda, this.patron, this.latigadora];
    for (const e of this.enemigos) e.retirar();
    this.mando = new Mando(this.banda, bloques, this.voces);
    this.piques = new Piques(this.banda, this.mando, this.voces);
    this.sigilo = new Sigilo(this.enemigos, bloques);
    this.piques.falta = () => this.sigilo.falta && { de: this.sigilo.falta.de, quien: this.sigilo.falta.quien.voz };
    this.sigilo.sabeLlamar = (quien) => this.voces.tiene(quien, 'falta');
    this.sigilo.alEcharEnFalta = (quien) => this.voces.decir(quien, 'falta', 0, true);
    this.sigilo.alEncontrar = () => this.mando.saludar();
    this.sigilo.alAlarmarse = () => this.voces.dejarCharla();
    this.voces.buscar = (voz) => this.enemigos.find((e) => e.voz === voz && e.vida > 0 && !e.orden?.agacha && !e.orden?.calla);
    this.mando.alEsquivarMucho = () => this.piques.ocurre('esquiva');
  }

  /** Desde el principio, o desde la oleada que se diga. Si a ella no se la ha podido bajar, se empieza por la primera. */
  reiniciar(jugador: Vector3, oleada = this.latigadora.lista ? 0 : 1) {
    this.oleada = oleada;
    this.sentido = 1;
    this.vaPor = recorrido(jugador);
    this.desandado = 0;
    // Lo que se pide desde ajustes, sin esperar.
    if (oleada > 1) return this.empezar(jugador);
    this.pasear(jugador, this.estrenada ? PASEO.otraVez : PASEO.estreno);
    this.estrenada = true;
  }

  /** No hay nadie: toca andar un rato. */
  get paseando() {
    return this.paseo !== undefined;
  }

  private pasear(jugador: Vector3, metros: number) {
    for (const e of this.enemigos) e.retirar();
    this.turnos = [];
    this.viene = this.huida = undefined;
    this.paseo = { desde: recorrido(jugador), metros };
  }

  /** `dt` es el tiempo de los enemigos, que va más lento tras una esquiva perfecta. */
  actualizar(jugador: Vector3, pelea: boolean, dt: number) {
    this.orientar(jugador);
    if (this.paseo) {
      if (Math.abs(tramo(this.paseo.desde, this.vaPor)) >= this.paseo.metros) this.empezar(jugador);
      return;
    }
    if (this.huida !== undefined) this.huir(jugador, dt);
    else if (this.presa && pelea) this.sigilo.actualizar(jugador, this.presa, this.mando.cabecilla, dt);
    const primeros = this.huida === undefined ? this.mando.actualizar(jugador, pelea, dt) : undefined;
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
    if (this.vuelta < VUELTA || this.esperar?.()) return;
    this.pasear(jugador, this.oleada === 0 ? PASEO.trasElla : PASEO.entre);
    this.oleada++;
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
    this.latigadora.verVenir(jugador);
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
    const van = this.banda.filter((e) => e.dispuesto).sort((a, b) => lejos(a) - lejos(b)).slice(0, dificultad(this.oleada).aLaVez + 1);
    this.turnos = van.map((enemigo, i) => {
      enemigo.apremiar(0.1 + 0.28 * i);
      return { enemigo, ataques: enemigo.ataques, paciencia: PACIENCIA };
    });
  }

  private repartir(jugador: Vector3, dt: number) {
    const { aLaVez: tocan, prisa } = dificultad(this.oleada);
    // Sin nadie que mande no se ponen de acuerdo.
    const aLaVez = this.patron.vida > 0 || this.mando.desorden > 0 || !this.mando.cabecilla ? 1 : tocan;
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
    const vivos = this.banda.filter((e) => e.vida > 0).length;
    for (const e of this.banda) {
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
    // A los caídos se los aparta con el pie: nadie se queda de pie dentro de uno, ni dos caen en el mismo sitio.
    for (const e of this.enemigos) {
      const { tendido } = e;
      if (!tendido || e.enElAire) continue;
      const { position: p } = e.grupo;
      const [sen, cos] = [Math.sin(tendido.rumbo) * tendido.largo, Math.cos(tendido.rumbo) * tendido.largo];
      const otros = this.enemigos.filter((o) => o !== e && (o.enPie || o.tendido)).map((o) => ({ sitio: o.grupo.position, tendido: o.tendido, quien: o as Apartable }));
      if (this.mando.rival) otros.push({ sitio: this.mando.rival.grupo.position, tendido: undefined, quien: this.mando.rival });
      for (const { sitio, tendido: t, quien } of otros) {
        // De otro caído, su centro.
        const [x, z] = t ? [sitio.x + (Math.sin(t.rumbo) * t.largo) / 2, sitio.z + (Math.cos(t.rumbo) * t.largo) / 2] : [sitio.x, sitio.z];
        if (Math.abs(sitio.y - p.y) > 0.6) continue;
        const parte = MathUtils.clamp(((x - p.x) * sen + (z - p.z) * cos) / (sen * sen + cos * cos || 1), 0, 1);
        const [dx, dz] = [p.x + sen * parte - x, p.z + cos * parte - z];
        const d = Math.hypot(dx, dz) || 0.01;
        const hueco = t ? 0.6 : 0.36;
        if (d >= hueco) continue;
        const cuanto = Math.min(EMPUJON, hueco - d) / d;
        const [antesX, antesZ] = [p.x, p.z];
        e.apartar(dx * cuanto, dz * cuanto);
        // Si el caído está contra la pared y no cede, se aparta el otro.
        const cede = Math.hypot(p.x - antesX, p.z - antesZ) / (cuanto * d);
        if (cede < 0.5) quien.apartar(-dx * cuanto, -dz * cuanto);
      }
    }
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

  /** El Patrón llama a los suyos: vienen corriendo, uno por cada lado de la calle. */
  llamar(jugador: Vector3) {
    const { vida, ritmo, fuerza } = dificultad(this.oleada);
    const clases: Clase[] = visitas(this.oleada) > 1 ? ['soldado', 'rapido', 'escudo'] : ['soldado', 'rapido'];
    const s = recorrido(jugador);
    this.banda.forEach((e, i) => {
      if (i >= clases.length) return e.retirar();
      const sentido = i % 2 ? -1 : 1;
      const { x, z } = enCalle(s + sentido * (LLAMADOS.metros + i), 0);
      e.reiniciar(x, z, 0, vida * LLAMADOS.vida, ritmo, fuerza, clases[i]);
      e.colocar(x, z, Math.atan2(jugador.x - x, jugador.z - z));
      this.sigilo.sentir(e, jugador);
    });
    this.turnos = [];
    this.mando.empezar(this.oleada, 'el Patrón, el que les paga y al que nunca habían visto, los ha llamado para que lo ayuden');
  }

  /** Ha caído el Patrón: los que queden salen corriendo. */
  desbandar() {
    this.huida = 0;
    this.turnos = [];
  }

  private huir(jugador: Vector3, dt: number) {
    this.huida! += dt;
    const aqui = recorrido(jugador);
    for (const e of this.banda) {
      if (e.vida === 0) continue;
      const s = recorrido(e.grupo.position);
      if (Math.abs(tramo(aqui, s)) > LLAMADOS.lejos || this.huida! > LLAMADOS.dura) {
        e.retirar();
        continue;
      }
      e.sabe = true;
      e.orden = { sitio: enCalle(s + (tramo(aqui, s) < 0 ? -6 : 6), 0) };
    }
  }

  /** Salen por delante del jugador, y alguno por detrás. */
  private empezar(jugador: Vector3) {
    const { cuantos, vida, ritmo, fuerza } = dificultad(this.oleada);
    const jefe = leToca(this.oleada);
    // Las suyas no cuentan: así no se pierde el estreno de ningún tipo.
    const sola = this.oleada === 0;
    const clases = jefe || sola ? [] : componer(this.oleada - visitas(this.oleada), cuantos);
    this.paseo = undefined;
    this.turnos = [];
    this.viene = undefined;
    this.relevo = 0.8;
    this.vuelta = 0;
    this.vencida = false;
    this.huida = undefined;
    this.banda.forEach((e, k) => (k < clases.length ? e.reiniciar(jugador.x, jugador.z, 0, vida, ritmo, fuerza, clases[k]) : e.retirar()));
    if (jefe) this.patron.venir(jugador.x, jugador.z, visitas(this.oleada));
    else this.patron.retirar();
    if (sola) this.latigadora.venir(jugador.x, jugador.z);
    else this.latigadora.retirar();
    this.mando.empezar(this.oleada, jefe ? 'aparece el Patrón, el que paga a la banda, y pelea él mismo con el guerrero' : undefined);
    this.sigilo.empezar(jugador, this.sentido);
    this.alEmpezar?.(this.oleada);
  }
}
