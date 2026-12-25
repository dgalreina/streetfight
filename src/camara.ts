import * as THREE from 'three/webgpu';
import { apartarDeParedes, seVen } from './calle';
import { distanciaLibre, type Bloque } from './colisiones';
import { leerCamara } from './entrada';

/** Campo de visión en grados, y lo que se abre como mucho en el teletransporte. */
const ABERTURA = 50;
const TIRON = 20;
const SENSIBILIDAD = 0.005;
const ALTURA_MIRADA = 1.4;
const INCLINACION = { min: -0.25, max: 1.3 };
/** Hueco que se deja entre la cámara y los muros. */
const MARGEN = 0.2;
/** Con menos distancia que esta, ella tapa la pantalla o desaparece. */
const HOLGURA = 1.9;
const ALZAS = [0, 0.2, 0.4];
/** Con un enemigo fijado: se ladea un poco para que el jugador no lo tape, y mira hacia un punto entre los dos. */
const LADEO = 0.3;
const INCLINACION_FIJADA = 0.24;
const HACIA_ENEMIGO = 1.6;
/** Lo que puede apartarse el jugador del centro, a cada lado: 1 es el borde de la pantalla. */
const ENCUADRE = { quieto: 0.3, moviendose: 0.42 };
/** Si se sale de golpe más de estos metros (teletransporte), la cámara va deprisa pero sin dar un salto. */
const SALTO = 2;
const REENCUADRE = 30;
/** Arrastre lateral, en píxeles, para pasar a otro enemigo. */
const CAMBIO = 60;
const DISTANCIA = { min: 2.5, max: 10 };

/** Cámara en tercera persona que orbita alrededor de un objetivo. */
export class CamaraOrbital {
  readonly camara = new THREE.PerspectiveCamera(ABERTURA, 1, 0.1, 500);
  /** Giro horizontal; el movimiento de la protagonista es relativo a él. */
  giro = 0;
  private inclinacion = 0.12;
  private distanciaPedida = 6;
  private distancia = 6;
  private readonly direccion = new THREE.Vector3();
  private readonly mirada = new THREE.Vector3();
  private readonly destino = new THREE.Vector3();
  private iniciada = false;
  /** Lo que se levanta de más por falta de sitio. */
  private alza = 0;

  /** Se pide pasar al enemigo de ese lado. */
  alCambiar?: (lado: number) => void;
  private arrastre = 0;
  /** De 0 a 1: abre el campo de visión, para dar sensación de velocidad. */
  tiron = 0;

  constructor(private readonly bloques: readonly Bloque[]) {}

  /** Distancia real a la protagonista, ya recortada por los muros. */
  get cercania() {
    return this.distancia;
  }

  /** Apunta la cámara con esa inclinación y dice cuánto puede alejarse. */
  private probar(inclinacion: number) {
    const plano = Math.cos(inclinacion);
    this.direccion.set(Math.sin(this.giro) * plano, Math.sin(inclinacion), Math.cos(this.giro) * plano);
    return distanciaLibre(this.bloques, this.mirada, this.direccion, this.distanciaPedida, MARGEN);
  }

  ajustarTamano(ancho: number, alto: number) {
    this.camara.aspect = ancho / alto;
    this.camara.updateProjectionMatrix();
  }

  /** Media anchura de lo que se ve, a un metro de la cámara. */
  private semiancho() {
    return Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2)) * this.camara.aspect;
  }

  /** Si el jugador se acerca al borde, la cámara se va con él: nunca sale de plano. */
  private encuadrar(objetivo: THREE.Vector3, dt: number) {
    const [cos, sen] = [Math.cos(this.giro), Math.sin(this.giro)];
    const [dx, dz] = [objetivo.x - this.mirada.x, objetivo.z - this.mirada.z];
    const lado = dx * cos - dz * sen;
    const fondo = Math.max(0.5, this.distancia * Math.cos(this.inclinacion + this.alza) - (dx * sen + dz * cos));
    const tope = ENCUADRE.moviendose * this.semiancho() * fondo;
    let sobra = lado - THREE.MathUtils.clamp(lado, -tope, tope);
    if (Math.abs(sobra) > SALTO) sobra *= 1 - Math.exp(-REENCUADRE * dt);
    this.mirada.x += sobra * cos;
    this.mirada.z -= sobra * sen;
  }

  actualizar(objetivo: THREE.Vector3, dt: number, fijado?: THREE.Vector3) {
    const gesto = leerCamara();
    const { clamp, damp } = THREE.MathUtils;
    if (fijado) {
      if (gesto.cambio !== 0) this.alCambiar?.(gesto.cambio);
      this.arrastre = damp(this.arrastre + gesto.giroX, 0, 3, dt);
      if (Math.abs(this.arrastre) > CAMBIO) {
        this.alCambiar?.(Math.sign(this.arrastre));
        this.arrastre = 0;
      }
      const [dx, dz] = [objetivo.x - fijado.x, objetivo.z - fijado.z];
      if (Math.hypot(dx, dz) > 0.9) {
        const falta = Math.atan2(dx, dz) + LADEO - this.giro;
        this.giro += Math.atan2(Math.sin(falta), Math.cos(falta)) * (1 - Math.exp(-5 * dt));
      }
      this.inclinacion = damp(this.inclinacion, Math.max(this.inclinacion, INCLINACION_FIJADA), 4, dt);
    } else {
      this.arrastre = 0;
      this.giro -= (gesto.giroX + gesto.palancaX) * SENSIBILIDAD;
    }
    this.inclinacion = clamp(
      this.inclinacion + gesto.giroY * SENSIBILIDAD,
      INCLINACION.min,
      INCLINACION.max,
    );
    this.distanciaPedida = clamp(
      this.distanciaPedida + gesto.zoom * 0.6,
      DISTANCIA.min,
      DISTANCIA.max,
    );

    const abertura = ABERTURA + TIRON * this.tiron;
    if (Math.abs(abertura - this.camara.fov) > 0.01) {
      this.camara.fov = abertura;
      this.camara.updateProjectionMatrix();
    }
    this.destino.copy(objetivo);
    if (fijado) {
      this.direccion.copy(fijado).sub(objetivo).multiplyScalar(0.4).clampLength(0, HACIA_ENEMIGO);
      // En vertical la pantalla es estrecha: solo se mira hacia el enemigo lo que quepa sin perder al jugador.
      const [cos, sen] = [Math.cos(this.giro), Math.sin(this.giro)];
      const lado = this.direccion.x * cos - this.direccion.z * sen;
      const cabe = ENCUADRE.quieto * this.semiancho() * this.distancia;
      const sobra = lado - clamp(lado, -cabe, cabe);
      this.direccion.x -= sobra * cos;
      this.direccion.z += sobra * sen;
      this.destino.add(this.direccion);
    }
    this.destino.y += ALTURA_MIRADA;
    if (this.iniciada) this.mirada.lerp(this.destino, 1 - Math.exp(-12 * dt));
    else this.mirada.copy(this.destino);
    this.iniciada = true;
    this.encuadrar(objetivo, dt);
    // Nunca mira desde el otro lado de una pared.
    if (!seVen(objetivo, this.mirada)) this.mirada.set(objetivo.x, this.mirada.y, objetivo.z);
    apartarDeParedes(this.mirada, MARGEN + 0.05);

    // En un rincón no cabría detrás de ella: se levanta hasta donde haya sitio.
    const holgura = Math.min(HOLGURA, this.distanciaPedida);
    let quiere = 0;
    let mejor = -1;
    for (const alza of ALZAS) {
      const cabe = this.probar(Math.min(this.inclinacion + alza, INCLINACION.max));
      if (cabe > mejor + 0.2) [mejor, quiere] = [cabe, alza];
      if (cabe >= holgura) break;
    }
    this.alza = damp(this.alza, quiere, 5, dt);
    const libre = this.probar(Math.min(this.inclinacion + this.alza, INCLINACION.max));
    // Se acerca de golpe para no atravesar el muro y se aleja con suavidad.
    this.distancia = Math.min(libre, damp(this.distancia, libre, 6, dt));
    this.camara.position.copy(this.mirada).addScaledVector(this.direccion, this.distancia);
    this.camara.lookAt(this.mirada);
  }
}
