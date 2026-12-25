import type { Vector3 } from 'three/webgpu';
import type { Bloque } from './colisiones';
import { Enemigo } from './enemigo';

const COLORES = [0x3f5f8a, 0x4d7a52, 0x74508c, 0x8a7a3a, 0x3d8086];
/** Segundos entre que cae el último y llega la oleada siguiente. */
const VUELTA = 1.2;
/** Respiro entre el ataque de uno y el del siguiente, y lo que se espera a que uno se decida. */
const RELEVO = [0.35, 0.6];
const PACIENCIA = 4;
/** Lo más cerca que pueden estar dos de ellos. */
const HUECO = 0.75;

/** Cómo es cada oleada: cuántos vienen, cuántos atacan a la vez, y su vida, rapidez y fuerza. */
function dificultad(oleada: number) {
  return {
    cuantos: Math.min(COLORES.length, oleada === 1 ? 2 : 2 + Math.ceil((oleada - 1) / 2)),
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
  oleada = 1;
  /** Empieza una oleada; y ha caído el último de la anterior. */
  alEmpezar?: (oleada: number) => void;
  alVencer?: () => void;
  private turnos: Turno[] = [];
  private relevo = 1;
  private vuelta = 0;
  private vencida = false;

  constructor(private readonly bloques: readonly Bloque[]) {
    this.enemigos = COLORES.map((color) => new Enemigo(bloques, color));
    for (const e of this.enemigos) e.retirar();
  }

  /** Desde la primera oleada. */
  reiniciar(jugador: Vector3) {
    this.oleada = 1;
    this.empezar(jugador);
  }

  /** `dt` es el tiempo de los enemigos, que va más lento tras una esquiva perfecta. */
  actualizar(jugador: Vector3, pelea: boolean, dt: number) {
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

  private repartir(jugador: Vector3, dt: number) {
    const { aLaVez, prisa } = dificultad(this.oleada);
    const antes = this.turnos.length;
    this.turnos = this.turnos.filter((t) => {
      t.paciencia -= dt;
      if (t.enemigo.estado === 'ataca') return true;
      return t.enemigo.dispuesto && t.enemigo.ataques === t.ataques && t.paciencia > 0;
    });
    if (this.turnos.length < antes) this.relevo = (RELEVO[0] + Math.random() * RELEVO[1]) * prisa;
    this.relevo -= dt;
    if (this.relevo > 0 || this.turnos.length >= aLaVez) return;
    // Le suele tocar al más cercano, pero no siempre al mismo.
    let elegido: Enemigo | undefined;
    let menor = Infinity;
    for (const e of this.enemigos) {
      if (!e.dispuesto || this.turnos.some((t) => t.enemigo === e)) continue;
      const nota = e.grupo.position.distanceTo(jugador) + Math.random() * 3.5;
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

  /** Salen alrededor del jugador, en sitios libres. */
  private empezar(jugador: Vector3) {
    const { cuantos, vida, ritmo, fuerza } = dificultad(this.oleada);
    const inicio = Math.random() * Math.PI * 2;
    this.turnos = [];
    this.relevo = 0.8;
    this.vuelta = 0;
    this.vencida = false;
    this.enemigos.forEach((e, k) => {
      if (k >= cuantos) return e.retirar();
      let [x, z] = [0, 0];
      for (let i = 0; i < 80; i++) {
        // En la primera, de frente; luego, por todas partes.
        const base = this.oleada === 1 ? Math.PI + (k - 0.5) * 0.7 : inicio + (k * Math.PI * 2) / cuantos;
        const giro = base + (Math.random() - 0.5) * (0.5 + i * 0.1);
        const lejos = 6.5 + Math.random() * 2.5;
        [x, z] = [jugador.x + Math.sin(giro) * lejos, jugador.z + Math.cos(giro) * lejos];
        const dentro = Math.max(Math.abs(x), Math.abs(z)) < 18;
        if (dentro && !this.bloques.some((b) => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1)) break;
      }
      e.reiniciar(x, z, Math.atan2(jugador.x - x, jugador.z - z), vida, ritmo, fuerza);
    });
    this.alEmpezar?.(this.oleada);
  }
}
