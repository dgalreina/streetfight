import * as THREE from 'three/webgpu';
import { alturaSuelo, desplazar, ESCALON, type Bloque } from './colisiones';
import { leerMovimiento, leerSalto } from './entrada';
import { Muneco } from './muneco';

const ANDAR = 2;
const CORRER = 8;
const RADIO = 0.3;
const GRAVEDAD = 22;
/** Impulso del salto: sube unos 1,4 m. */
const SALTO = 7.8;
/** Se puede saltar un instante después de dejar el borde, y pulsar un poco antes de tocar suelo. */
const MARGEN_BORDE = 0.1;
const MARGEN_PULSACION = 0.14;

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

  constructor(private readonly bloques: readonly Bloque[]) {
    this.modelo.add(this.muneco.grupo);
    this.grupo.add(this.modelo);
  }

  actualizar(giroCamara: number, dt: number) {
    const { lado, frente, deprisa } = leerMovimiento();
    const sen = Math.sin(giroCamara);
    const cos = Math.cos(giroCamara);
    this.pedida
      .set(lado * cos - frente * sen, 0, -lado * sen - frente * cos)
      .clampLength(0, 1)
      .multiplyScalar(deprisa ? CORRER : ANDAR);
    // En el aire se puede corregir el rumbo, pero menos.
    this.velocidad.lerp(this.pedida, 1 - Math.exp((this.enSuelo ? -11 : -3.5) * dt));

    this.desdePulsacion = leerSalto() ? 0 : this.desdePulsacion + dt;
    if (this.desdePulsacion <= MARGEN_PULSACION && this.sinSuelo <= MARGEN_BORDE) {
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
    if (dt > 0) this.velocidad.set((posicion.x - x) / dt, 0, (posicion.z - z) / dt).clampLength(0, CORRER);

    let giro = 0;
    if (this.pedida.lengthSq() > 0) {
      const rumbo = Math.atan2(this.pedida.x, this.pedida.z);
      const actual = this.grupo.rotation.y;
      // Diferencia llevada a [-π, π] para girar siempre por el lado corto.
      const diferencia = Math.atan2(Math.sin(rumbo - actual), Math.cos(rumbo - actual));
      const vuelta = diferencia * (1 - Math.exp(-14 * dt));
      this.grupo.rotation.y = actual + vuelta;
      if (dt > 0) giro = vuelta / dt;
    }
    this.muneco.animar(dt, { rapidez: this.velocidad.length(), enSuelo: this.enSuelo, subida: this.subida, giro });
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
