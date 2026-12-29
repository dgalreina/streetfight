/** Lo que dice la chica del látigo: pelea sola, así que habla poco y siempre a él. Se lo inventa todo (servidor/solista.ts). */
import type { Suceso } from './piques';
import { DE_ELLA, type DeElla } from './guion';
import type { Latigadora } from './latigadora';
import type { Jugador } from './jugador';
import { altavoz } from './sonido';
import type { Voces } from './voces';

/** Con qué probabilidad lo comenta. Lo demás lo dice siempre. */
const COMENTA: Partial<Record<DeElla, number>> = { esquivo: 0.45, tocado: 0.45, suelta: 0.85 };
/** Segundos de silencio antes de comentar algo, y antes de una pulla (lo mínimo y lo que se suma al azar). */
const RESPIRO = 4.5;
const PULLA = [8, 6];
/** Al encararlo, lo que tarda en hablar; y al ganar. */
const TARDA = { llega: 0.35, gana: 1.1 };
/** Vida, de 0 a 1, por debajo de la que habla en serio. */
const APURADA = 0.35;

export class Solista {
  private silencio = 0;
  private pulla = PULLA[0];
  private saludo = false;
  private apuro = false;
  private gano = false;

  constructor(
    private readonly ella: Latigadora,
    private readonly jugador: Jugador,
    private readonly voces: Voces,
  ) {}

  private get pelea() {
    return this.ella.vida > 0 && this.ella.estado !== 'fuera';
  }

  /** Vuelve a empezar la pelea con ella. */
  empezar() {
    this.saludo = this.apuro = this.gano = false;
    this.silencio = 0;
    this.pulla = PULLA[0];
  }

  /** Lo que podría decir, pensado antes de que haga falta. */
  preparar(dt = 0) {
    this.voces.guion.ensayar(this.ella.voz, DE_ELLA, () => this.situacion, dt);
  }

  actualizar(dt: number) {
    if (!this.pelea) return;
    if (altavoz()) this.preparar(dt);
    this.silencio = this.voces.libre ? this.silencio + dt : 0;
    if (this.jugador.vida <= 0) {
      if (!this.gano) this.decir('gana', TARDA.gana);
      this.gano = true;
      return;
    }
    if (!this.ella.sabe || this.ella.tranquilo) return;
    if (!this.saludo) {
      this.saludo = this.decir('llega', TARDA.llega) || this.silencio > 6;
      return;
    }
    if (this.silencio < this.pulla) return;
    this.pulla = PULLA[0] + Math.random() * PULLA[1];
    if (!this.decir('reta')) this.silencio = this.pulla - 2;
  }

  /** Ha pasado algo en la pelea (combate.ts). */
  ocurre(suceso: Suceso) {
    if (!this.pelea) return;
    const { guion } = this.voces;
    if (suceso === 'falla') {
      guion.contar('el guerrero ha dado un espadazo al aire');
      this.comentar('esquivo');
    } else if (suceso === 'acierta') {
      guion.contar('ella le ha dado un golpe al guerrero');
      this.comentar('tocado');
    } else if (suceso === 'duele') {
      guion.contar('el guerrero le ha dado un golpe a ella');
      if (!this.apuro && this.ella.vida / this.ella.vidaMaxima < APURADA) this.apuro = this.decir('apurada', 0.8);
    } else if (suceso === 'esquiva') guion.contar('el guerrero no para de dar volteretas');
    else if (suceso === 'repite') guion.contar('el guerrero no hace más que repetir el mismo golpe');
  }

  atrapar() {
    this.voces.guion.contar('ella lo ha atrapado con el látigo');
    this.decir('atrapa', 0.1, true);
  }

  soltarse() {
    this.voces.guion.contar('el guerrero se ha soltado del látigo a la fuerza');
    if (Math.random() < COMENTA.suelta!) this.decir('suelta', 0.5, true);
  }

  private comentar(momento: DeElla) {
    if (this.silencio < RESPIRO || Math.random() > (COMENTA[momento] ?? 1)) return;
    this.decir(momento, 0.15);
  }

  private decir(momento: DeElla, espera = 0, corta = false) {
    if (!this.voces.tiene(this.ella, momento)) return false;
    this.silencio = 0;
    this.voces.decir(this.ella, momento, espera, corta);
    return true;
  }

  private get situacion() {
    const cuanta = (parte: number) => (parte > 0.7 ? 'casi entero' : parte > 0.35 ? 'tocado' : 'muy malherido');
    return `Pelean los dos solos. Ella: ${cuanta(this.ella.vida / this.ella.vidaMaxima)}. El guerrero: ${cuanta(this.jugador.vida / 100)}.`;
  }
}
