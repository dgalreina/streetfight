import type { Vector3 } from 'three/webgpu';
import type { Bloque } from './colisiones';
import { Enemigo } from './enemigo';

const COLORES = [0x3f5f8a, 0x4d7a52, 0x74508c];
/** Lo que tardan en volver cuando han caído todos. */
const VUELTA = 1.4;
/** Respiro entre el ataque de uno y el del siguiente, y lo que se espera a que uno se decida. */
const RELEVO = [0.35, 0.6];
const PACIENCIA = 4;
/** Lo más cerca que pueden estar dos de ellos. */
const HUECO = 0.75;

/** Los enemigos en grupo: se reparten los turnos para atacar de uno en uno y no se amontonan. */
export class Cuadrilla {
  readonly enemigos: readonly Enemigo[];
  private conTurno?: Enemigo;
  private ataques = 0;
  private relevo = 1;
  private paciencia = 0;
  private vuelta = 0;

  constructor(private readonly bloques: readonly Bloque[]) {
    this.enemigos = COLORES.map((color) => new Enemigo(bloques, color));
    this.reiniciar();
  }

  /** Todos enteros, en abanico delante del jugador. */
  reiniciar() {
    this.enemigos.forEach((e, i) => e.reiniciar((i - 1) * 3.2, i === 1 ? -6.5 : -8));
    this.conTurno = undefined;
    this.relevo = 1;
    this.vuelta = 0;
  }

  actualizar(jugador: Vector3, pelea: boolean, dt: number) {
    this.repartir(jugador, dt);
    for (const e of this.enemigos) e.actualizar(jugador, pelea, e === this.conTurno, dt);
    this.separar();
    if (!this.enemigos.every((e) => e.estado === 'fuera')) return;
    this.vuelta += dt;
    if (this.vuelta < VUELTA) return;
    this.vuelta = 0;
    this.volver(jugador);
  }

  vibrar(dt: number) {
    for (const e of this.enemigos) e.vibrar(dt);
  }

  private repartir(jugador: Vector3, dt: number) {
    const actual = this.conTurno;
    if (actual) {
      this.paciencia -= dt;
      const haAtacado = actual.ataques !== this.ataques && actual.estado !== 'ataca';
      const sigue = actual.estado === 'ataca' || (actual.dispuesto && !haAtacado && this.paciencia > 0);
      if (sigue) return;
      this.conTurno = undefined;
      this.relevo = RELEVO[0] + Math.random() * RELEVO[1];
    }
    this.relevo -= dt;
    if (this.relevo > 0) return;
    // Le suele tocar al más cercano, pero no siempre al mismo.
    const lejos = (e: Enemigo) => e.grupo.position.distanceTo(jugador) + Math.random() * 3 + (e === actual ? 2 : 0);
    const [elegido] = this.enemigos.filter((e) => e.dispuesto).map((e) => ({ e, d: lejos(e) })).sort((a, b) => a.d - b.d);
    if (!elegido) return;
    this.conTurno = elegido.e;
    this.ataques = elegido.e.ataques;
    this.paciencia = PACIENCIA;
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

  /** Reaparecen alrededor del jugador, en sitios libres. */
  private volver(jugador: Vector3) {
    const inicio = Math.random() * Math.PI * 2;
    this.enemigos.forEach((e, k) => {
      let [x, z] = [0, 0];
      for (let i = 0; i < 80; i++) {
        const giro = inicio + (k * Math.PI * 2) / 3 + (Math.random() - 0.5) * (1 + i * 0.1);
        const lejos = 6.5 + Math.random() * 3;
        [x, z] = [jugador.x + Math.sin(giro) * lejos, jugador.z + Math.cos(giro) * lejos];
        const dentro = Math.max(Math.abs(x), Math.abs(z)) < 18;
        if (dentro && !this.bloques.some((b) => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1)) break;
      }
      e.reiniciar(x, z, Math.atan2(jugador.x - x, jugador.z - z));
    });
  }
}
