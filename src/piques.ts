/** El carácter de los enemigos: se burlan, insultan o se cabrean según lo que va pasando, y se contestan entre ellos. */
import type { Vector3 } from 'three/webgpu';
import { CARACTERES, RISAS } from './caracteres';
import type { Enemigo } from './enemigo';
import type { Mando } from './mando';
import type { Momento } from './guion';
import { altavoz } from './sonido';
import type { Voces } from './voces';

export type Suceso = 'falla' | 'fallafuego' | 'acierta' | 'repite' | 'combo' | 'esquiva' | 'compi' | 'duele';

/** De cada cosa que pasa, con qué probabilidad la comentan y cuántos segundos dejan pasar hasta volver a comentarla. */
const COMENTAN: Record<Suceso, [probable: number, cada: number]> = {
  falla: [0.55, 5],
  fallafuego: [0.9, 4],
  acierta: [0.6, 5],
  repite: [0.7, 14],
  combo: [0.9, 12],
  esquiva: [0.8, 12],
  compi: [0.75, 3],
  duele: [0.22, 7],
};
/** De esto se ríe antes que nadie el Risas. */
const DE_RISA: readonly (Suceso | Momento)[] = ['falla', 'fallafuego', 'repite'];
/** Cómo se cuenta cada cosa a quien se inventa las frases. */
const CUENTAN: Record<Suceso, (quien?: string) => string> = {
  falla: () => 'el guerrero ha dado un espadazo al aire',
  fallafuego: () => 'el guerrero ha fallado una bola de fuego',
  acierta: (quien) => `${quien ? `el ${quien}` : 'uno de la banda'} le ha dado un golpe al guerrero`,
  repite: () => 'el guerrero no hace más que repetir el mismo golpe',
  combo: () => 'el guerrero ha hecho un combo impresionante',
  esquiva: () => 'el guerrero no para de dar volteretas',
  compi: (quien) => `el guerrero ha tumbado al ${quien ?? 'último'}`,
  duele: (quien) => `el guerrero le ha atizado al ${quien ?? 'primero'}`,
};
/** Silencio que dejan antes de comentar algo (si estaban de charla, la cortan), y antes de soltar una pulla porque sí: lo mínimo y lo que se le suma al azar. */
const RESPIRO = 0.3;
const PULLA = [4.5, 4.5];
/** Desde más lejos no se meten con el jugador, en metros. */
const CERCA = 14;
/** De camino, sin haber visto al jugador: silencio antes de la primera charla y entre una y otra, y a cuántos metros se oyen. */
const CHARLA = { primera: 1, luego: [3.5, 4], metros: 7 };
/** Vida, en tanto por ciento, por debajo de la que dan por hundido a un bando. */
const HUNDIDO = 35;

export class Piques {
  private silencio = 0;
  private pulla = PULLA[0];
  private charla = CHARLA.primera;
  private readonly faltan = new Map<Suceso, number>();
  private ultimo?: Enemigo;
  private pelea = false;
  private readonly sitio: { x: number; z: number } = { x: 0, z: 0 };

  constructor(
    private readonly enemigos: readonly Enemigo[],
    private readonly mando: Mando,
    private readonly voces: Voces,
  ) {}

  /** Encarga las primeras frases mientras espera la portada. */
  preparar() {
    if (this.voces.guion.sinEstrenar) this.voces.guion.actualizar(this.mando.reparto, () => this.mando.situacion, 0);
  }

  /** Con el tiempo real: hablar no va a cámara lenta. */
  actualizar({ x, z }: Vector3, pelea: boolean, dt: number) {
    Object.assign(this.sitio, { x, z });
    this.pelea = pelea;
    // Si no puede sonar nada, tampoco se gasta en inventar.
    if (altavoz()) this.voces.guion.actualizar(this.mando.reparto, () => this.mando.situacion, dt);
    for (const [suceso, falta] of this.faltan) this.faltan.set(suceso, falta - dt);
    this.silencio = this.voces.libre ? this.silencio + dt : 0;
    if (pelea && this.mando.reparto.calma) return this.charlar();
    this.charla = CHARLA.primera;
    if (this.silencio < this.pulla) return;
    this.pulla = PULLA[0] + Math.random() * PULLA[1];
    this.decir(this.animo());
  }

  /** Van de camino, hablando de sus cosas. */
  private charlar() {
    if (this.silencio < this.charla) return;
    const van = this.enemigos.filter((e) => e.vida > 0 && e.tranquilo);
    const parejas = van.flatMap((a) => van.filter((b) => b !== a && a.grupo.position.distanceTo(b.grupo.position) < CHARLA.metros && this.voces.guion.tieneCharla(a.voz, b.voz)).map((b) => [a, b] as const));
    if (!parejas.length) return;
    const [a, b] = parejas[Math.floor(Math.random() * parejas.length)];
    if (!this.voces.charlar(a, b)) return;
    this.silencio = 0;
    this.charla = CHARLA.luego[0] + Math.random() * CHARLA.luego[1];
  }

  /** Ha pasado algo. `quien`, si es cosa de uno en concreto, es el que habla. */
  ocurre(suceso: Suceso, quien?: Enemigo) {
    this.voces.guion.contar(CUENTAN[suceso](quien && CARACTERES[quien.voz]));
    if (suceso === 'compi') quien = undefined; // De eso hablan los demás.
    const [probable, cada] = COMENTAN[suceso];
    if ((this.faltan.get(suceso) ?? 0) > 0 || !(this.silencio >= RESPIRO || (!this.voces.libre && this.voces.interrumpible)) || Math.random() > probable) return;
    // Si solo queda uno, ya dice él lo suyo (mando.ts).
    if (suceso === 'compi' && this.enemigos.filter((e) => e.vida > 0).length < 2) return;
    if (this.decir(suceso, quien)) this.faltan.set(suceso, cada);
  }

  /** De qué humor están: hundidos, crecidos o con ganas de guasa. */
  private animo(): Momento {
    const { suya, nuestra } = this.mando.fuerzas;
    if (suya < HUNDIDO && suya < nuestra) return 'animado';
    return nuestra < HUNDIDO ? 'pierden' : 'pulla';
  }

  private decir(suceso: Suceso | Momento, quien?: Enemigo) {
    if (!this.pelea) return false;
    // Los escondidos no se delatan.
    // Ni los que le han perdido la pista se meten con quien no ven.
    const pueden = this.enemigos.filter((e) => e.vida > 0 && e.sabe && !e.orden?.agacha && this.lejos(e) < CERCA && this.voces.tiene(e, suceso));
    if (quien && !pueden.includes(quien)) return false;
    // Le suele tocar al más cercano, y no dos veces seguidas al mismo.
    const nota = (e: Enemigo) => this.lejos(e) + Math.random() * 6 + (e === this.ultimo ? 8 : 0) - (e.voz === RISAS && DE_RISA.includes(suceso) ? 7 : 0);
    const [habla] = quien ? [quien] : pueden.map((e) => [nota(e), e] as const).sort((a, b) => a[0] - b[0]).map(([, e]) => e);
    if (!habla) return false;
    this.ultimo = habla;
    this.silencio = 0;
    this.voces.decir(habla, suceso, 0, !this.voces.libre);
    return true;
  }

  private lejos({ grupo: { position: p } }: Enemigo) {
    return Math.hypot(p.x - this.sitio.x, p.z - this.sitio.z);
  }
}
