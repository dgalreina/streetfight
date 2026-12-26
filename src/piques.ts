/** Lo que sueltan los enemigos según lo que va pasando: de camino charlan, y peleando hablan poco y de cómo ganarle. */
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
  falla: [0.35, 14],
  fallafuego: [0.8, 12],
  acierta: [0.35, 14],
  repite: [0.7, 18],
  combo: [0.5, 20],
  esquiva: [0.8, 15],
  compi: [0.75, 3],
  duele: [0.1, 15],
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
/** Silencio que dejan antes de comentar algo: poco si es gordo (y entonces cortan la charla), y más si no. */
const RESPIRO = 0.3;
const RESPIRO_PELEA = 2.5;
const GORDO: readonly Suceso[] = ['compi', 'fallafuego'];
/** Al que le queda menos vida que esto, de 0 a 1, pide ayuda una vez. */
const APURADO = 0.4;
/** Tras algo que dé pie, segundos en que cabe una pulla, y los que pasan de una a otra. */
const DA_PIE = { sucesos: ['fallafuego', 'acierta', 'repite', 'compi'] as readonly Suceso[], dura: 9, cada: 30 };
/** Segundos que dura, más o menos, el grito del que cae. */
const GRITO_AJENO = 0.6;
/** Silencio entre una cosa y otra, lo mínimo y lo que se le suma al azar: peleando, que se oigan los golpes; buscándolo, algo menos. */
const PELEANDO = [4, 3];
const BUSCANDO = [1.2, 1.6];
/** Cuando le muerde Sofi, si es en la cara o en el tobillo: con qué probabilidad protesta, y los segundos que pasan hasta otra. */
const MORDIDO = { cara: 0.85, tobillo: 0.35, cada: 13 };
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
  private pausa = PELEANDO[0];
  private buscaban = false;
  /** Segundos que quedan para poder soltar una pulla, y los que faltan para que vuelva a tocar. */
  private pie = 0;
  private sinPulla = 0;
  private sinMorder = 0;
  private readonly pidieron = new WeakSet<Enemigo>();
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
    this.pie -= dt;
    this.sinPulla -= dt;
    this.sinMorder -= dt;
    const buscan = !this.enemigos.some((e) => e.vida > 0 && e.sabe);
    if (buscan !== this.buscaban) this.pausar((this.buscaban = buscan));
    if (this.silencio < this.pausa) return;
    this.pausar(buscan);
    if (buscan) return void this.decir(this.mando.reparto.miedo ? 'miedo' : 'busca');
    if (this.pie > 0 && this.sinPulla <= 0 && this.decir('pulla')) return void (this.sinPulla = DA_PIE.cada);
    const animo = this.animo();
    if (!animo || Math.random() < 0.6 || !this.decir(animo)) this.decir('consigna');
  }

  private pausar(buscan: boolean) {
    const [minimo, suma] = buscan ? BUSCANDO : PELEANDO;
    this.pausa = minimo + Math.random() * suma;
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
    if (DA_PIE.sucesos.includes(suceso)) this.pie = DA_PIE.dura;
    if (suceso === 'duele' && quien && quien.vida / quien.vidaMaxima < APURADO && !this.pidieron.has(quien) && this.voces.interrumpible && this.decir('socorro', quien)) return void this.pidieron.add(quien);
    const [probable, cada] = COMENTAN[suceso];
    const cabe = GORDO.includes(suceso) ? this.silencio >= RESPIRO || (!this.voces.libre && this.voces.interrumpible) : this.silencio >= RESPIRO_PELEA;
    if ((this.faltan.get(suceso) ?? 0) > 0 || !cabe || Math.random() > probable) return;
    // Si solo queda uno, ya dice él lo suyo (mando.ts).
    if (suceso === 'compi' && this.enemigos.filter((e) => e.vida > 0).length < 2) return;
    if (this.decir(suceso, quien)) this.faltan.set(suceso, cada);
  }

  /** Sofi lo acaba de soltar. */
  morder(quien: Enemigo, cara: boolean) {
    this.voces.guion.contar(`la perra blanca del guerrero le ha mordido ${cara ? 'en la cara' : 'un tobillo'} al ${CARACTERES[quien.voz]}`);
    if (this.sinMorder > 0 || !this.voces.interrumpible || Math.random() > (cara ? MORDIDO.cara : MORDIDO.tobillo)) return;
    if (this.decir('mordido', quien)) this.sinMorder = MORDIDO.cada;
  }

  /** De qué humor están, si se nota: hundidos o crecidos. */
  private animo(): Momento | undefined {
    const { suya, nuestra } = this.mando.fuerzas;
    if (suya < HUNDIDO && suya < nuestra) return 'animado';
    return nuestra < HUNDIDO ? 'pierden' : undefined;
  }

  private decir(suceso: Suceso | Momento, quien?: Enemigo) {
    if (!this.pelea) return false;
    // Los escondidos no se delatan.
    // Ni los que le han perdido la pista se meten con quien no ven.
    const pueden = this.enemigos.filter((e) => e.vida > 0 && (suceso === 'busca' || suceso === 'miedo' ? !e.sabe && e.despierto && !e.disimula && (suceso === 'miedo' || !OLFATOS[e.voz].callado) : e.sabe) && !e.orden?.agacha && !e.orden?.calla && (suceso === 'busca' || suceso === 'miedo' || this.lejos(e) < CERCA) && this.voces.tiene(e, suceso));
    if (quien && !pueden.includes(quien)) return false;
    // Le suele tocar al más cercano, y no dos veces seguidas al mismo.
    const nota = (e: Enemigo) => this.lejos(e) + Math.random() * 6 + (e === this.ultimo ? 8 : 0) + (e.voz === MUDO && (suceso === 'pulla' || suceso === 'consigna') ? CALLADO : 0) - (e.voz === BOCAS && suceso === 'busca' ? CALLADO : 0) - (e.voz === RISAS && DE_RISA.includes(suceso) ? 7 : 0);
    const [habla] = quien ? [quien] : pueden.map((e) => [nota(e), e] as const).sort((a, b) => a[0] - b[0]).map(([, e]) => e);
    if (!habla) return false;
    this.ultimo = habla;
    this.silencio = 0;
    // Al que cae se le deja gritar.
    this.voces.decir(habla, suceso, suceso === 'compi' || suceso === 'socorro' ? GRITO_AJENO : 0, !this.voces.libre);
    return true;
  }

  private lejos({ grupo: { position: p } }: Enemigo) {
    return Math.hypot(p.x - this.sitio.x, p.z - this.sitio.z);
  }
}
