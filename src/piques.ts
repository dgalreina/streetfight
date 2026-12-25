/** El carácter de los enemigos: se burlan, insultan o se cabrean según lo que va pasando, y se contestan entre ellos. */
import type { Vector3 } from 'three/webgpu';
import { BOCAS, CARACTERES, MUDO, OLFATOS, RISAS } from './caracteres';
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
/** Segundos que dura, más o menos, el grito del que cae. */
const GRITO_AJENO = 0.6;
const PULLA = [0.3, 0.6];
/** Desde más lejos no se meten con el jugador, en metros. */
const CERCA = 14;
/** De camino, silencio entre una charla y otra: apenas el de coger aire. */
const ENTRE_CHARLAS = [0.3, 0.7];
/** El Mudo, cuando se habla por hablar, deja que hablen los demás; y buscando, al Bocas no hay quien lo calle. */
const CALLADO = 6;
/** Vida, en tanto por ciento, por debajo de la que dan por hundido a un bando. */
const HUNDIDO = 35;

export class Piques {
  private silencio = 0;
  private pulla = PULLA[0];
  private charla = 0;
  private readonly faltan = new Map<Suceso, number>();
  private ultimo?: Enemigo;
  private pelea = false;
  /** Al que van a echar en falta (sigilo.ts). */
  falta?: () => { de: number; quien: number } | undefined;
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
    if (altavoz()) this.voces.guion.actualizar({ ...this.mando.reparto, falta: this.falta?.() }, () => this.mando.situacion, dt);
    for (const [suceso, falta] of this.faltan) this.faltan.set(suceso, falta - dt);
    this.silencio = this.voces.libre ? this.silencio + dt : 0;
    if (pelea && this.mando.reparto.calma) return this.charlar();
    this.charla = 0;
    if (this.silencio < this.pulla) return;
    this.pulla = PULLA[0] + Math.random() * PULLA[1];
    if (!this.enemigos.some((e) => e.vida > 0 && e.sabe)) return void this.decir(this.mando.reparto.miedo ? 'miedo' : 'busca');
    const animo = this.animo();
    if (animo === 'pulla' || Math.random() < 0.6 || !this.decir(animo)) this.decir('pulla');
  }

  /** Van de camino, hablando de sus cosas. */
  private charlar() {
    if (this.silencio < this.charla) return;
    const { juntos } = this.mando.reparto;
    const lista = juntos.length > 1 ? this.voces.guion.sacarCharla(juntos) : undefined;
    const abre = lista && this.enemigos.find((e) => e.vida > 0 && e.voz === lista.quien);
    if (!lista || !abre) return;
    this.voces.charlar(abre, lista);
    this.silencio = 0;
    this.charla = ENTRE_CHARLAS[0] + Math.random() * ENTRE_CHARLAS[1];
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
    const pueden = this.enemigos.filter((e) => e.vida > 0 && (suceso === 'busca' || suceso === 'miedo' ? !e.sabe && e.despierto && !e.disimula && (suceso === 'miedo' || !OLFATOS[e.voz].callado) : e.sabe) && !e.orden?.agacha && !e.orden?.calla && (suceso === 'busca' || suceso === 'miedo' || this.lejos(e) < CERCA) && this.voces.tiene(e, suceso));
    if (quien && !pueden.includes(quien)) return false;
    // Le suele tocar al más cercano, y no dos veces seguidas al mismo.
    const nota = (e: Enemigo) => this.lejos(e) + Math.random() * 6 + (e === this.ultimo ? 8 : 0) + (e.voz === MUDO && suceso === 'pulla' ? CALLADO : 0) - (e.voz === BOCAS && suceso === 'busca' ? CALLADO : 0) - (e.voz === RISAS && DE_RISA.includes(suceso) ? 7 : 0);
    const [habla] = quien ? [quien] : pueden.map((e) => [nota(e), e] as const).sort((a, b) => a[0] - b[0]).map(([, e]) => e);
    if (!habla) return false;
    this.ultimo = habla;
    this.silencio = 0;
    // Al que cae se le deja gritar.
    this.voces.decir(habla, suceso, suceso === 'compi' ? GRITO_AJENO : 0, !this.voces.libre);
    return true;
  }

  private lejos({ grupo: { position: p } }: Enemigo) {
    return Math.hypot(p.x - this.sitio.x, p.z - this.sitio.z);
  }
}
