import type { Vector3 } from 'three/webgpu';
import { recorrido, seVen, sitioCerca, tramo } from './calle';
import { dentroDeBloque, type Bloque } from './colisiones';
import { Enemigo } from './enemigo';
import { Mando } from './mando';
import { Piques } from './piques';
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
const PACIENCIA = 4;
/** A qué distancia salen, por la calle, y cada cuántos sale uno por detrás del jugador. */
const SALIDA = [8, 6];
const DETRAS = 4;
/** Metros seguidos que hay que andar hacia atrás para que cuente como cambio de sentido. */
const MEDIA_VUELTA = 6;
/** Lo más cerca que pueden estar dos de ellos. */
const HUECO = 0.75;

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
  oleada = 1;
  /** Empieza una oleada; y ha caído el último de la anterior. */
  alEmpezar?: (oleada: number) => void;
  alVencer?: () => void;
  private turnos: Turno[] = [];
  private relevo = 1;
  private vuelta = 0;
  private vencida = false;
  /** Hacia dónde recorre la calle el jugador, 1 o -1, por dónde va y lo que ha desandado. */
  private sentido = 1;
  private vaPor = 0;
  private desandado = 0;

  constructor(private readonly bloques: readonly Bloque[]) {
    this.enemigos = Array.from({ length: CUANTOS }, () => new Enemigo(bloques));
    for (const e of this.enemigos) e.retirar();
    this.mando = new Mando(this.enemigos, bloques, this.voces);
    this.piques = new Piques(this.enemigos, this.mando, this.voces);
    this.voces.buscar = (voz) => this.enemigos.find((e) => e.voz === voz && e.vida > 0 && !e.orden?.agacha);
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
    const primeros = this.mando.actualizar(jugador, pelea, dt);
    if (primeros) this.aLaCarga(jugador, primeros);
    this.repartir(jugador, dt);
    for (const e of this.enemigos) e.actualizar(jugador, pelea, this.turnos.some((t) => t.enemigo === e), dt);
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
    // Sin cabecilla no se ponen de acuerdo.
    const aLaVez = this.mando.desorden > 0 ? 1 : tocan;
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
    for (const e of this.enemigos) {
      if (!e.dispuesto || this.turnos.some((t) => t.enemigo === e)) continue;
      const nota = e.grupo.position.distanceTo(jugador) + Math.random() * 3.5 - (e.clase === 'tirador' ? DE_LEJOS : 0);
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

  /** Salen por delante del jugador, y alguno por detrás, donde los vea venir. */
  private empezar(jugador: Vector3) {
    const { cuantos, vida, ritmo, fuerza } = dificultad(this.oleada);
    const clases = componer(this.oleada, cuantos);
    this.turnos = [];
    this.relevo = 0.8;
    this.vuelta = 0;
    this.vencida = false;
    this.enemigos.forEach((e, k) => {
      if (k >= clases.length) return e.retirar();
      const hacia = k % DETRAS === DETRAS - 1 ? -this.sentido : this.sentido;
      let [x, z] = [jugador.x, jugador.z];
      for (let i = 0; i < 40; i++) {
        ({ x, z } = sitioCerca(jugador, SALIDA[0] + Math.random() * SALIDA[1], hacia));
        if (dentroDeBloque(this.bloques, { x, y: 0.1, z }, 0.6)) continue;
        const libre = this.enemigos.slice(0, k).every(({ grupo: { position: p } }) => Math.hypot(p.x - x, p.z - z) > 1.5);
        if (libre && Math.hypot(x - jugador.x, z - jugador.z) > 6 && seVen(jugador, { x, z })) break;
      }
      e.reiniciar(x, z, Math.atan2(jugador.x - x, jugador.z - z), vida, ritmo, fuerza, clases[k]);
    });
    this.mando.empezar(this.oleada);
    this.alEmpezar?.(this.oleada);
  }
}
