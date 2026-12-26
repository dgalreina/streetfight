/**
 * El Patrón: el que paga a la banda. Viene cada cierto número de oleadas. Los golpes no lo tiran ni le cortan los ataques, pero le van rompiendo
 * la guardia; rota, cae de rodillas y ahí recibe mucho más. Tiene tres fases, según la vida que le queda.
 */
import * as THREE from 'three/webgpu';
import { PATRON } from './caracteres';
import type { Bloque } from './colisiones';
import { alturaSuelo } from './colisiones';
import type { Golpe } from './combate';
import { Enemigo } from './enemigo';
import { DEL_PATRON, type Tajo } from './tajos';

/** La primera oleada en que viene (la segunda, de momento, para probarlo: lo suyo era la quinta), y cada cuántas vuelve. */
export const ESTRENO = 2;
const CADA = 5;
/** Cuántas veces ha venido ya, contando la de esta oleada. */
export const visitas = (oleada: number) => Math.max(0, Math.floor((oleada - ESTRENO) / CADA) + 1);
/** Si en esta oleada viene él. */
export const leToca = (oleada: number) => visitas(oleada) > visitas(oleada - 1);
const TALLA = 1.15;
const ESPADON = 1.5;
/** Vida, y lo que gana en vida, rapidez y fuerza cada vez que vuelve. */
const VIDA = { primera: 1300, mas: 250, ritmo: 0.05, fuerza: 0.12 };
/** Con qué parte de la vida pasa a la segunda fase y a la tercera, y lo que dura el gesto. */
const FASES = [0.67, 0.34];
const GESTO = 1.3;
/** Lo que puede pasarse, como mucho, de la vida a la que cambia: así no se salta ninguna. */
const PASARSE = 0.06;
/** Lo que va más deprisa en la última, y cuántos golpes encadena en cada una. */
const FURIOSO = 1.22;
const CADENA = [1, 2, 3];
/**
 * La guardia: lo que aguanta; qué parte del daño le quita un golpe flojo y uno fuerte; lo que se recupera por segundo tras un rato sin
 * recibir; lo que pasa de rodillas, y por cuánto se multiplica entonces el daño.
 */
const GUARDIA = { toda: 130, floja: 0.4, fuerte: 1, vuelve: 9, calma: 3.5, rodillas: 4.2, dano: 1.8 };
/** Rematarlo por la espalda no lo mata: la parte de vida que pierde. */
const REMATADO = 0.15;
/** El salto: lo que se agacha antes, cuándo fija dónde va a caer, lo que vuela, a qué altura, a cuántos metros da, y lo que tarda en levantarse. */
export const SALTO = { prepara: 0.65, fija: 0.2, vuela: 0.6, alto: 3.2, radio: 2.8, desde: 3.5, hasta: 11, clavado: 1.1 };
/** A qué distancia llegan sus golpes, y desde dónde se lanza de estocada. */
const LLEGA = { golpe: 3.1, estocada: 6 };
const SENALA = [-0.05, 0.12, 0.5, -0.35] as const;
/** Por encima de esta altura no llega con la espada. */
const ALTO = 0.9;

export class Patron extends Enemigo {
  /** 1, 2 o 3. */
  fase = 1;
  guardia = GUARDIA.toda;
  readonly guardiaToda = GUARDIA.toda;
  /** Le han roto la guardia; cambia de fase; marca dónde va a caer; y cae. */
  alRomper?: () => void;
  alMorir?: () => void;
  alFase?: (fase: number) => void;
  alMarcar?: (sitio: THREE.Vector3, radio: number, tarda: number) => void;
  alEstampar?: (sitio: THREE.Vector3, radio: number) => void;
  private calma = 0;
  private readonly desde = new THREE.Vector3();
  private readonly meta = new THREE.Vector3();
  private marcada = false;

  constructor(bloques: readonly Bloque[]) {
    super(bloques);
    this.voz = PATRON;
    this.grupo.scale.setScalar(TALLA);
    this.muneco.acero!.scale.setScalar(ESPADON);
  }

  /** Aparece por `vez`: 1, la primera. */
  venir(x: number, z: number, vez: number) {
    this.reiniciar(x, z, 0, VIDA.primera + VIDA.mas * (vez - 1), 1 + VIDA.ritmo * (vez - 1), 1 + VIDA.fuerza * (vez - 1), 'patron');
    this.fase = 1;
    this.guardia = GUARDIA.toda;
    this.hunde = 0;
    this.gesto = undefined;
    this.muneco.abrigado = true;
  }

  quitarseAbrigo() {
    this.muneco.abrigado = false;
  }

  get roto() {
    return this.estado === 'roto';
  }

  override get golpeable() {
    if (this.vida === 0 || this.estado === 'grita') return false;
    return this.roto || (this.estado === 'brinca' && !this.vuela) || super.golpeable;
  }

  override get despierto() {
    return this.vida > 0 && this.estado !== 'suelo' && this.estado !== 'vuelo';
  }

  protected override get prisa() {
    return super.prisa * (this.fase === 3 ? FURIOSO : 1);
  }

  protected override get cuantosSeguidos() {
    return CADENA[this.fase - 1];
  }

  /** Lo suyo no es apartarse. */
  override esquivar() {
    return false;
  }

  override amenaza(sitio: THREE.Vector3, distancia: number) {
    if (this.estado === 'brinca') return this.tiempo > SALTO.prepara + SALTO.vuela - 0.2 && this.meta.distanceTo(sitio) < SALTO.radio + 0.5;
    return super.amenaza(sitio, Math.max(distancia, LLEGA.estocada));
  }

  override golpear(golpe: Golpe) {
    const respuesta = this.recibir(golpe);
    if (this.vida === 0) this.alMorir?.();
    return respuesta;
  }

  private recibir(golpe: Golpe) {
    const { direccion, corte, derriba, empuje, lanza } = golpe;
    const queda = this.fase < 3 ? Math.max(0, this.vida - Math.round(this.vidaMaxima * (FASES[this.fase - 1] - PASARSE))) : Infinity;
    const dano = Math.min(golpe.dano, queda);
    this.calma = GUARDIA.calma;
    // De rodillas o por los aires recibe como cualquiera, y más daño.
    if (this.roto || this.enElAire) {
      const mucho = Math.min(queda, Math.round(golpe.dano * GUARDIA.dano));
      if (this.enElAire || lanza || this.vida <= mucho) {
        this.guardia = GUARDIA.toda;
        return super.golpear({ ...golpe, dano: mucho, derriba: true });
      }
      this.vida -= mucho;
      this.alDanar?.(mucho, direccion);
      this.temblor = 1;
      this.sacudir(direccion, corte, 0.8);
      return undefined;
    }
    if (this.vida <= dano) return super.golpear({ ...golpe, dano, derriba: true });
    this.vida -= dano;
    this.alDanar?.(dano, direccion);
    this.temblor = derriba ? 0.9 : 0.55;
    this.sacudir(direccion, corte, derriba ? 0.45 : 0.2);
    if (this.estado === 'pie') this.velocidad.addScaledVector(direccion, empuje * 0.25);
    this.desequilibrar(golpe.dano * (derriba ? GUARDIA.fuerte : GUARDIA.floja));
    return undefined;
  }

  private sacudir(direccion: THREE.Vector3, corte: THREE.Vector3, fuerza: number) {
    const alReves = this.grupo.quaternion.clone().invert();
    const [hacia, filo] = [direccion.clone().applyQuaternion(alReves), corte.clone().applyQuaternion(alReves)];
    this.muneco.encajar(hacia.x * 0.6 + filo.x * 0.7, hacia.z * 0.8, filo.x, fuerza);
  }

  override get mordible() {
    return this.roto || super.mordible;
  }

  /** De su cara solo se cuelga si está de rodillas. */
  override get aferrable() {
    return this.roto;
  }

  /** A él no lo tambalea un perro: le quita vida y algo de guardia. */
  override morder(dano: number, direccion: THREE.Vector3): void {
    this.golpear({ direccion, corte: direccion, empuje: 0, dano, derriba: false });
  }

  override forcejear(): void {}

  /** Le quita guardia. */
  override desequilibrar(cuanto: number) {
    if (this.vida === 0 || !(this.enPie || this.estado === 'brinca')) return;
    this.calma = GUARDIA.calma;
    this.guardia = Math.max(0, this.guardia - cuanto);
    if (this.guardia === 0) this.romper();
  }

  private romper() {
    this.guardia = 0;
    this.velocidad.set(0, 0, 0);
    this.pasar('roto');
    this.alRomper?.();
  }

  override rematar() {
    this.vida = Math.max(1, this.vida - Math.round(this.vidaMaxima * REMATADO));
    this.temblor = 1;
    this.clavado = true;
    this.muneco.encajar(0, -0.9, 0, 0.8);
  }

  /** Con el abrigo puesto pelea erguido, como si no fuera con él. */
  protected override get enGuardia() {
    return this.fase === 3 && super.enGuardia;
  }

  /** En vez de caer, hinca la rodilla. */
  override soltarse() {
    if (this.estado === 'sujeto') this.romper();
  }

  override actualizar(jugador: THREE.Vector3, pelea: boolean, _turno: boolean, dt: number) {
    if (this.estado === 'fuera') return;
    this.calma -= dt;
    if (this.calma <= 0 && this.enPie) this.guardia = Math.min(GUARDIA.toda, this.guardia + GUARDIA.vuelve * dt);
    if (pelea && this.vida > 0 && this.estado === 'pie' && this.sabe && this.fase < 3 && this.vida <= this.vidaMaxima * FASES[this.fase - 1]) {
      this.fase++;
      this.pasar('grita');
      this.alFase?.(this.fase);
    }
    const agacha = this.roto ? 0.42 : this.estado === 'brinca' && !this.vuela ? 0.4 : this.estado === 'pie' && this.aturdido > 0.3 ? 0.3 : 0;
    this.hunde = THREE.MathUtils.damp(this.hunde, agacha, 14, dt);
    this.gesto = this.estado === 'grita' ? SENALA : undefined;
    super.actualizar(jugador, pelea, true, dt); // Él no espera turno.
  }

  override vibrar(dt: number) {
    super.vibrar(dt);
    if (this.roto) this.muneco.destellar(this.temblor ** 2, 0.3 + 0.15 * Math.sin(this.tiempo * 9), 0, 0.22);
    else if (this.fase === 3 && this.estado !== 'ataca') this.muneco.destellar(this.temblor ** 2, 0.16);
  }

  protected override decidir(jugador: THREE.Vector3, { queda: lejos, seVe }: { queda: number; seVe: boolean }, dt: number) {
    if (!seVe || !this.ve || lejos > SALTO.hasta) return;
    this.espera -= dt;
    if (this.espera > 0) return;
    const arriba = Math.abs(jugador.y - this.grupo.position.y) > ALTO;
    if (this.fase === 3 && (arriba || lejos > SALTO.desde || Math.random() < 0.2)) return this.brincar();
    if (arriba || lejos > LLEGA.estocada) return;
    if (lejos > LLEGA.golpe) {
      // Unas veces se lanza y otras sigue acercándose.
      if (Math.random() < 0.45) return void (this.espera = 0.5);
      return this.empezar(DEL_PATRON.estocada);
    }
    this.empezar(Math.random() < 0.6 ? DEL_PATRON.barrido : DEL_PATRON.hachazo);
  }

  private empezar(tajo: Tajo) {
    this.elegido = tajo;
    this.seguidos = 1;
    this.ataques++;
    this.pasar('ataca');
  }

  protected override encadenar() {
    const { barrido, reves, hachazo } = DEL_PATRON;
    this.elegido = this.elegido === barrido ? reves : this.elegido === reves ? hachazo : barrido;
  }

  private brincar() {
    this.marcada = false;
    this.desde.copy(this.grupo.position);
    this.pasar('brinca');
  }

  protected override get vuela() {
    return this.estado === 'brinca' && this.tiempo > SALTO.prepara;
  }

  /** Los estados que solo tiene él. */
  protected override propio(jugador: THREE.Vector3, dt: number) {
    const { position } = this.grupo;
    const { prepara, fija, vuela, alto, radio } = SALTO;
    if (this.estado === 'brinca' && this.vuela) {
      const u = Math.min(1, (this.tiempo - prepara) / vuela);
      this.velocidad.set((this.meta.x - this.desde.x) / vuela, 0, (this.meta.z - this.desde.z) / vuela);
      position.y = THREE.MathUtils.lerp(this.desde.y, this.meta.y, u) + 4 * alto * u * (1 - u);
      if (u < 1) return;
      this.velocidad.set(0, 0, 0);
      this.pasar('pie');
      this.aturdido = SALTO.clavado;
      this.esperar();
      return this.alEstampar?.(position, radio);
    }
    this.frenar(9, dt);
    if (this.estado === 'roto') {
      if (this.tiempo < GUARDIA.rodillas) return;
      this.guardia = GUARDIA.toda;
      this.pasar('pie');
      this.espera = 0.4;
      return;
    }
    this.encarar(Math.atan2(jugador.x - position.x, jugador.z - position.z), 7, dt);
    if (this.estado === 'grita') {
      if (this.tiempo > GESTO) this.pasar('pie');
      return;
    }
    if (this.marcada || this.tiempo < fija) return;
    this.marcada = true;
    this.desde.copy(position);
    this.meta.copy(jugador);
    this.meta.y = alturaSuelo(this.bloques.filter((b) => !b.dejaVer), { ...jugador, y: jugador.y + 0.3 });
    this.alMarcar?.(this.meta, radio, prepara + vuela - fija);
  }
}
