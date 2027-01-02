import { MathUtils, type Object3D, type Vector3 } from 'three/webgpu';
import { recorrido, tramo } from './calle';
import type { Bloque } from './colisiones';
import { Enemigo } from './enemigo';
import { Latigadora } from './latigadora';
import { Mando } from './mando';
import { Patrulla } from './patrulla';
import { Sigilo, type Presa } from './sigilo';
import type { Tajo } from './tajos';
import { Voces } from './voces';

/** Metros que se le perdonan al tirador al repartir turnos, porque ataca de lejos. */
const DE_LEJOS = 7;
/**
 * Metros de calle que hay que andar, hacia donde sea, antes de que aparezca ella (lo pidió el 30-12-2026: que dé tiempo a pasear y a ver la
 * ciudad): la primera vez, y si se vuelve a empezar. Vencida ella, no viene nadie más: por ahora, uno se queda solo (lo pidió el 30-12-2026).
 */
const PASEO = { estreno: 40, otraVez: 15 };
/** Metros antes de que aparezca en los que ya va pensando cómo recibirlo. */
const ANTICIPA = 15;
/** Respiro entre el ataque de uno y el del siguiente, y lo que se espera a que uno se decida. */
const RELEVO = [0.35, 0.6];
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

/** A cuántos metros se fijan en los golpes del jugador. */
const SE_VE = 8;
/** Con un golpe ya aprendido: cuántas veces lo esquivan, desde qué distancia, con cuánta antelación y cuánto dura, de más, el quiebro. */
const ESQUIVAN = { probable: 0.8, metros: 3.4, antes: 0.08, de_mas: 0.14, bola: 3.2, dura_bola: 0.5 };

/** Peleando en grupo: cuántos atacan a la vez, y la prisa con la que se relevan. */
const JUNTOS = { aLaVez: 2, prisa: 0.6 };

interface Turno {
  enemigo: Enemigo;
  /** Los ataques que llevaba al recibirlo. */
  ataques: number;
  paciencia: number;
}

/** Los enemigos: cuándo aparecen, cómo se reparten los turnos para atacar y que no se amontonen. */
export class Cuadrilla {
  readonly enemigos: readonly Enemigo[];
  /** Los que pelean en grupo, con su cabecilla (mando.ts): los compañeros de Xemini. Aún no hay ninguno. */
  private readonly grupo: readonly Enemigo[] = [];
  readonly latigadora: Latigadora;
  /** Los soldados de la pérgola: van por libre, patrullan pase lo que pase. */
  readonly patrulla: Patrulla;
  /** Los de Xemini: ella y, cuando los haya, sus compañeros. */
  private readonly suyos: readonly Enemigo[];
  readonly voces = new Voces();
  readonly mando: Mando;
  readonly sigilo: Sigilo;
  /** Lo que se le nota al jugador. */
  presa?: Presa;
  /** Aparece ella; y ha caído. */
  alEmpezar?: () => void;
  /** Falta poco para que aparezca: se llama en cada fotograma desde entonces. */
  alAcercarse?: () => void;
  alVencer?: () => void;
  private turnos: Turno[] = [];
  /** El golpe que se ven venir, y los segundos que faltan para quitarse. */
  private viene?: { tajo: Tajo; falta: number };
  private relevo = 1;
  /** Paseando sin nadie: por dónde iba al empezar y lo que hay que andar. */
  private paseo?: { desde: number; metros: number };
  private estrenada = false;
  private vencida = false;
  /** Hacia dónde recorre la calle el jugador, 1 o -1, por dónde va y lo que ha desandado. */
  private sentido = 1;
  private vaPor = 0;
  private desandado = 0;

  constructor(bloques: readonly Bloque[]) {
    this.latigadora = new Latigadora(bloques);
    this.patrulla = new Patrulla(bloques);
    this.suyos = [...this.grupo, this.latigadora];
    this.enemigos = [...this.suyos, ...this.patrulla.todos];
    for (const e of this.enemigos) e.retirar();
    this.mando = new Mando(this.grupo, bloques, this.voces);
    this.sigilo = new Sigilo(this.suyos, bloques);
    this.sigilo.sabeLlamar = (quien) => this.voces.tiene(quien, 'falta');
    this.sigilo.alEcharEnFalta = (quien) => this.voces.decir(quien, 'falta', 0, true);
    this.sigilo.alEncontrar = () => this.mando.saludar();
    this.sigilo.alAlarmarse = () => this.voces.dejarCharla();
    this.voces.buscar = (voz) => this.suyos.find((e) => e.voz === voz && e.vida > 0 && !e.orden?.agacha && !e.orden?.calla);
  }

  /** Ella no sale nunca: se ha quitado en los ajustes. */
  sinXemini = false;

  /** Desde el principio. `sinElla`, si ya la había vencido y han sido los soldados los que lo han tumbado. */
  reiniciar(jugador: Vector3, sinElla = false) {
    this.sentido = 1;
    this.vaPor = recorrido(jugador);
    this.desandado = 0;
    // Si a ella no se la ha podido bajar, no viene nadie.
    this.pasear(jugador, this.latigadora.lista && !sinElla && !this.sinXemini ? (this.estrenada ? PASEO.otraVez : PASEO.estreno) : Infinity);
    this.estrenada = true;
    this.patrulla.reiniciar();
  }

  /** No hay nadie: toca andar un rato. */
  get paseando() {
    return this.paseo !== undefined;
  }

  private pasear(jugador: Vector3, metros: number) {
    for (const e of this.suyos) e.retirar();
    this.turnos = [];
    this.viene = undefined;
    this.paseo = { desde: recorrido(jugador), metros };
  }

  /** `dt` es el tiempo de los enemigos, que va más lento tras una esquiva perfecta. */
  actualizar(jugador: Vector3, pelea: boolean, dt: number) {
    this.orientar(jugador);
    this.patrulla.actualizar(jugador, this.presa, pelea, dt);
    if (this.paseo) {
      const falta = this.paseo.metros - Math.abs(tramo(this.paseo.desde, this.vaPor));
      if (falta <= 0) this.empezar(jugador);
      else if (falta <= ANTICIPA) this.alAcercarse?.();
      return this.separar();
    }
    if (this.presa && pelea) this.sigilo.actualizar(jugador, this.presa, this.mando.cabecilla, dt);
    const primeros = this.mando.actualizar(jugador, pelea, dt);
    if (primeros) this.aLaCarga(jugador, primeros);
    if (this.mando.rival) this.quitarse(this.mando.rival.grupo, dt);
    this.buscarEspalda(jugador);
    this.repartir(jugador, dt);
    for (const e of this.suyos) e.actualizar(this.presa ? e.pista : jugador, pelea, this.turnos.some((t) => t.enemigo === e), dt);
    this.separar();
    if (!pelea || !this.suyos.every((e) => e.vida === 0)) return;
    if (!this.vencida) {
      this.vencida = true;
      this.alVencer?.();
    }
    // Cuando ya no queda ni rastro de ella, la ciudad es para uno solo.
    if (this.suyos.every((e) => e.estado === 'fuera')) this.pasear(jugador, Infinity);
  }

  /** El jugador empieza un tajo: si se lo saben, se preparan. */
  verVenir(tajo: Tajo, jugador: Vector3) {
    this.latigadora.verVenir(jugador, tajo);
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

  /** Apunta en qué sentido avanza, para que salgan por delante. */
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
    const van = this.grupo.filter((e) => e.dispuesto).sort((a, b) => lejos(a) - lejos(b)).slice(0, JUNTOS.aLaVez + 1);
    this.turnos = van.map((enemigo, i) => {
      enemigo.apremiar(0.1 + 0.28 * i);
      return { enemigo, ataques: enemigo.ataques, paciencia: PACIENCIA };
    });
  }

  private repartir(jugador: Vector3, dt: number) {
    const { prisa } = JUNTOS;
    // Sin nadie que mande no se ponen de acuerdo.
    const aLaVez = this.mando.desorden > 0 || !this.mando.cabecilla ? 1 : JUNTOS.aLaVez;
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
    const vivos = this.grupo.filter((e) => e.vida > 0).length;
    for (const e of this.grupo) {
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
        if (!a.enPie || !b.enPie || a.estado === 'fuera' || b.estado === 'fuera') continue;
        const [dx, dz] = [b.grupo.position.x - a.grupo.position.x, b.grupo.position.z - a.grupo.position.z];
        const d = Math.hypot(dx, dz) || 0.01;
        if (d >= HUECO) continue;
        const falta = (HUECO - d) / 2 / d;
        a.apartar(-dx * falta, -dz * falta);
        b.apartar(dx * falta, dz * falta);
      }
    });
  }

  /** Sale por delante del jugador. */
  private empezar(jugador: Vector3) {
    this.paseo = undefined;
    this.turnos = [];
    this.viene = undefined;
    this.relevo = 0.8;
    this.vencida = false;
    this.latigadora.venir(jugador.x, jugador.z);
    this.mando.empezar(0);
    this.sigilo.empezar(jugador, this.sentido);
    this.alEmpezar?.();
  }
}
