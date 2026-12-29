/**
 * Lo que dice la chica del látigo, siempre a él. Peleando no habla, solo grita (voces.ts): habla al verlo, cuando él se aparta y la deja
 * libre, y al ganar, siempre con gestos, para que se note que es ella (lo pidió el 29-12-2026). Se lo inventa todo (servidor/solista.ts).
 */
import type { Suceso } from './piques';
import { DE_ELLA, type DeElla } from './guion';
import { TOMA_AIRE, type Latigadora } from './latigadora';
import type { Jugador } from './jugador';
import { altavoz } from './sonido';
import type { Voces } from './voces';

/** Segundos que tiene que llevar libre para hablar (pocos: si no, echa a correr tras él y ya no habla), y los que calla entre una frase y otra (lo mínimo y lo que se suma al azar). */
const LIBRE = 0.12;
const CALLA = [5, 4];
/** Al encararlo, lo que tarda en hablar; y al ganar, en empezar el gesto. */
const TARDA = { llega: 0.75, gana: 1.1 };
/** Vida, de 0 a 1, por debajo de la que habla en serio. */
const APURADA = 0.35;

export class Solista {
  private silencio = 0;
  private calla = 0;
  private saludo = false;
  private apuro = false;
  private gano = false;
  private caido = 0;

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
    this.silencio = this.calla = this.caido = 0;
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
      this.caido += dt;
      if (!this.gano && this.caido > TARDA.gana) this.gano = this.hablar('gana', true);
      return;
    }
    if (!this.ella.sabe || this.ella.tranquilo) return;
    if (!this.saludo) {
      this.saludo = this.decir('llega', TARDA.llega) || this.silencio > 6;
      return;
    }
    if (this.ella.libre < LIBRE || this.silencio < this.calla) return;
    const malherida = !this.apuro && this.ella.vida / this.ella.vidaMaxima < APURADA;
    if (malherida && this.hablar('apurada')) this.apuro = true;
    else if (!this.hablar('reta')) return;
    this.calla = CALLA[0] + Math.random() * CALLA[1];
  }

  /** Ha pasado algo en la pelea (combate.ts): no lo comenta, pero lo tiene en cuenta para lo que diga luego. */
  ocurre(suceso: Suceso) {
    if (!this.pelea) return;
    const { guion } = this.voces;
    if (suceso === 'falla') guion.contar('el guerrero ha dado un espadazo al aire');
    else if (suceso === 'acierta') guion.contar('ella le ha dado un golpe al guerrero');
    else if (suceso === 'duele') guion.contar('el guerrero le ha dado un golpe a ella');
    else if (suceso === 'esquiva') guion.contar('el guerrero no para de dar volteretas');
    else if (suceso === 'repite') guion.contar('el guerrero no hace más que repetir el mismo golpe');
  }

  atrapar() {
    this.voces.guion.contar('ella lo ha atrapado con el látigo');
  }

  soltarse() {
    this.voces.guion.contar('el guerrero se ha soltado del látigo a la fuerza');
  }

  /** Lo dice con gestos: primero la mano, y con ella la voz. */
  private hablar(momento: DeElla, aunque = false) {
    if (!this.voces.tiene(this.ella, momento) || !this.ella.hablar(aunque)) return false;
    return this.decir(momento, TOMA_AIRE);
  }

  private decir(momento: DeElla, espera: number) {
    if (!this.voces.tiene(this.ella, momento)) return false;
    this.silencio = 0;
    this.voces.decir(this.ella, momento, espera);
    return true;
  }

  private get situacion() {
    const cuanta = (parte: number) => (parte > 0.7 ? 'casi entero' : parte > 0.35 ? 'tocado' : 'muy malherido');
    return `Pelean los dos solos. Ella: ${cuanta(this.ella.vida / this.ella.vidaMaxima)}. El guerrero: ${cuanta(this.jugador.vida / 100)}.`;
  }
}
