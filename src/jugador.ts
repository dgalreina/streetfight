import * as THREE from 'three/webgpu';
import { alturaSuelo, desplazar, ESCALON, type Bloque } from './colisiones';
import { leerAtaque, leerMovimiento, leerSalto } from './entrada';
import type { Enemigo } from './enemigo';
import { Muneco } from './muneco';
import { TAJOS } from './tajos';

const ANDAR = 2;
const CORRER = 8;
const RADIO = 0.3;
const GRAVEDAD = 22;
/** Impulso del salto: sube unos 1,4 m. */
const SALTO = 7.8;
/** Se puede saltar un instante después de dejar el borde, y pulsar un poco antes de tocar suelo. */
const MARGEN_BORDE = 0.1;
const MARGEN_PULSACION = 0.14;
/** Pulsar atacar un poco antes de que toque también cuenta, y el combo sigue si se tarda poco. */
const MARGEN_ATAQUE = 0.28;
const MARGEN_COMBO = 0.3;
/** Hasta dónde busca un enemigo al que encararse, y a qué distancia se planta de él. */
const ALCANCE = 4;
const DISTANCIA = 1.2;
/** Paso que da en cada tajo: sin nadie delante y como mucho. */
const PASO = 0.55;
const PASO_MAXIMO = 1.9;

/** El protagonista, de momento un muñeco. El origen del grupo está en los pies y mira hacia +Z. */
export class Jugador {
  readonly grupo = new THREE.Group();
  enSuelo = true;
  /** Velocidad vertical; positiva hacia arriba. */
  subida = 0;
  private readonly muneco = new Muneco(0xb03a2e, true);
  /** Lo que se ve; se separa del grupo para suavizar los escalones. */
  private readonly modelo = new THREE.Group();
  private readonly velocidad = new THREE.Vector3();
  private readonly pedida = new THREE.Vector3();
  private sinSuelo = 0;
  private desdePulsacion = Infinity;
  /** Cuántos tajos ha empezado; cambia con cada uno. */
  ataques = 0;
  private indice = -1;
  private tiempo = 0;
  private desdeAtaque = Infinity;
  private desdeTajo = Infinity;
  private rumboTajo = 0;
  private impulso = 0;

  constructor(
    private readonly bloques: readonly Bloque[],
    private readonly enemigos: readonly Enemigo[] = [],
  ) {
    this.modelo.add(this.muneco.grupo);
    this.grupo.add(this.modelo);
  }

  /** El tajo que está dando, si está dando alguno. */
  get tajo() {
    return this.indice >= 0 ? TAJOS[this.indice] : undefined;
  }

  /** La hoja hace daño en este momento. */
  get cortando() {
    const tajo = this.tajo;
    return tajo !== undefined && this.tiempo >= tajo.activo[0] && this.tiempo <= tajo.activo[1];
  }

  hoja(base: THREE.Vector3, punta: THREE.Vector3) {
    this.muneco.hoja(base, punta);
  }

  private ultimo = -1;

  /** Empieza, encadena o termina los tajos. */
  private atacar(dt: number, quiereMoverse: boolean) {
    this.desdeAtaque = leerAtaque() ? 0 : this.desdeAtaque + dt;
    this.tiempo += dt;
    this.desdeTajo += dt;
    const tajo = this.tajo;
    const pide = this.desdeAtaque <= MARGEN_ATAQUE && this.enSuelo;
    if (tajo) {
      if (pide && this.tiempo >= tajo.encadena) this.empezar((this.indice + 1) % TAJOS.length);
      else if (!this.enSuelo || this.tiempo >= tajo.fin || (quiereMoverse && this.tiempo >= tajo.encadena + 0.06)) this.soltar();
    } else if (pide) {
      this.empezar(this.desdeTajo <= MARGEN_COMBO ? (this.ultimo + 1) % TAJOS.length : 0);
    }
  }

  private soltar() {
    this.ultimo = this.indice;
    this.indice = -1;
    this.desdeTajo = 0;
  }

  private empezar(indice: number) {
    this.indice = indice;
    this.tiempo = 0;
    this.desdeAtaque = Infinity;
    this.ataques++;
    const aqui = this.grupo.position;
    const { x, z } = this.pedida;
    const empuja = Math.hypot(x, z) > 0.1;
    this.rumboTajo = empuja ? Math.atan2(x, z) : this.grupo.rotation.y;
    let paso = PASO + 0.06 * this.velocidad.length();
    let mejor = ALCANCE;
    for (const { golpeable, grupo } of this.enemigos) {
      const [dx, dz] = [grupo.position.x - aqui.x, grupo.position.z - aqui.z];
      const lejos = Math.hypot(dx, dz);
      if (!golpeable || lejos >= mejor || Math.abs(grupo.position.y - aqui.y) > 1.2) continue;
      // Si se pide ir hacia otro lado, no se le lleva la contraria.
      if (empuja && (dx * x + dz * z) / (lejos * Math.hypot(x, z) || 1) < -0.2) continue;
      mejor = lejos;
      this.rumboTajo = Math.atan2(dx, dz);
      paso = Math.max(0, lejos - DISTANCIA);
    }
    this.impulso = Math.min(paso, PASO_MAXIMO) / TAJOS[indice].impacto;
  }

  actualizar(giroCamara: number, dt: number) {
    const { lado, frente, deprisa } = leerMovimiento();
    const sen = Math.sin(giroCamara);
    const cos = Math.cos(giroCamara);
    this.pedida
      .set(lado * cos - frente * sen, 0, -lado * sen - frente * cos)
      .clampLength(0, 1)
      .multiplyScalar(deprisa ? CORRER : ANDAR);
    this.atacar(dt, this.pedida.lengthSq() > 0);
    const tajo = this.tajo;
    // En el aire se puede corregir el rumbo, pero menos.
    if (tajo) {
      const v = this.tiempo < tajo.impacto ? this.impulso : 0;
      this.velocidad.set(Math.sin(this.rumboTajo) * v, 0, Math.cos(this.rumboTajo) * v);
    } else this.velocidad.lerp(this.pedida, 1 - Math.exp((this.enSuelo ? -11 : -3.5) * dt));

    this.desdePulsacion = leerSalto() ? 0 : this.desdePulsacion + dt;
    const ocupado = tajo !== undefined && this.tiempo < tajo.activo[1];
    if (this.desdePulsacion <= MARGEN_PULSACION && this.sinSuelo <= MARGEN_BORDE && !ocupado) {
      if (tajo) this.soltar();
      this.subida = SALTO;
      this.enSuelo = false;
      this.sinSuelo = this.desdePulsacion = Infinity;
    }

    const posicion = this.grupo.position;
    const [x, y, z] = posicion.toArray();
    desplazar(this.bloques, posicion, this.velocidad.x * dt, this.velocidad.z * dt, RADIO);
    if (!this.enSuelo) posicion.y = y; // En el aire no se suben escalones: se cae sobre ellos.
    this.apoyar(y, dt);
    // Contra un muro no se avanza: que las piernas no corran en el sitio.
    if (dt > 0) this.velocidad.set((posicion.x - x) / dt, 0, (posicion.z - z) / dt).clampLength(0, PASO_MAXIMO / 0.15);

    let giro = 0;
    if (this.tajo || this.pedida.lengthSq() > 0) {
      const rumbo = this.tajo ? this.rumboTajo : Math.atan2(this.pedida.x, this.pedida.z);
      const actual = this.grupo.rotation.y;
      // Diferencia llevada a [-π, π] para girar siempre por el lado corto.
      const diferencia = Math.atan2(Math.sin(rumbo - actual), Math.cos(rumbo - actual));
      const vuelta = diferencia * (1 - Math.exp((this.tajo ? -28 : -14) * dt));
      this.grupo.rotation.y = actual + vuelta;
      if (dt > 0) giro = vuelta / dt;
    }
    this.muneco.animar(dt, { rapidez: this.velocidad.length(), enSuelo: this.enSuelo, subida: this.subida, giro, tajo: this.tajo && { cual: this.tajo, tiempo: this.tiempo } });
  }

  /** Baja escalones andando; si el desnivel es mayor, o al saltar, vuela hasta caer. */
  private apoyar(alturaPrevia: number, dt: number) {
    const posicion = this.grupo.position;
    const suelo = alturaSuelo(this.bloques, posicion);
    if (this.enSuelo && posicion.y - suelo <= ESCALON) {
      posicion.y = suelo;
      this.subida = 0;
      this.modelo.position.y -= posicion.y - alturaPrevia;
    } else {
      this.enSuelo = false;
      this.subida -= GRAVEDAD * dt;
      posicion.y += this.subida * dt;
      if (this.subida <= 0 && posicion.y <= suelo) {
        this.modelo.position.y -= suelo - posicion.y;
        posicion.y = suelo;
        this.enSuelo = true;
      }
    }
    this.sinSuelo = this.enSuelo ? 0 : this.sinSuelo + dt;
    this.modelo.position.y = THREE.MathUtils.damp(this.modelo.position.y, 0, 16, dt);
  }
}
