import * as THREE from 'three/webgpu';
import { alturaSuelo, desplazar, ESCALON, type Bloque } from './colisiones';
import { leerMovimiento } from './entrada';
import { crearMuneco } from './muneco';

const ANDAR = 2.6;
const CORRER = 6;
const RADIO = 0.3;
const GRAVEDAD = 18;

/** El protagonista, de momento un muñeco. El origen del grupo está en los pies y mira hacia +Z. */
export class Jugador {
  readonly grupo = crearMuneco(0xb03a2e);
  private readonly velocidad = new THREE.Vector3();
  private readonly pedida = new THREE.Vector3();
  private caida = 0;

  constructor(private readonly bloques: readonly Bloque[]) {}

  actualizar(giroCamara: number, dt: number) {
    const { lado, frente, deprisa } = leerMovimiento();
    const sen = Math.sin(giroCamara);
    const cos = Math.cos(giroCamara);
    this.pedida
      .set(lado * cos - frente * sen, 0, -lado * sen - frente * cos)
      .clampLength(0, 1)
      .multiplyScalar(deprisa ? CORRER : ANDAR);
    this.velocidad.lerp(this.pedida, 1 - Math.exp(-14 * dt));

    const posicion = this.grupo.position;
    desplazar(this.bloques, posicion, this.velocidad.x * dt, this.velocidad.z * dt, RADIO);
    this.apoyar(dt);

    if (this.pedida.lengthSq() > 0) {
      const rumbo = Math.atan2(this.pedida.x, this.pedida.z);
      const actual = this.grupo.rotation.y;
      // Diferencia llevada a [-π, π] para girar siempre por el lado corto.
      const diferencia = Math.atan2(Math.sin(rumbo - actual), Math.cos(rumbo - actual));
      this.grupo.rotation.y = actual + diferencia * (1 - Math.exp(-14 * dt));
    }
  }

  /** Baja escalones andando y cae si el desnivel es mayor. */
  private apoyar(dt: number) {
    const posicion = this.grupo.position;
    const suelo = alturaSuelo(this.bloques, posicion);
    if (posicion.y - suelo <= ESCALON && this.caida === 0) {
      posicion.y = suelo;
      return;
    }
    this.caida += GRAVEDAD * dt;
    posicion.y = Math.max(suelo, posicion.y - this.caida * dt);
    if (posicion.y === suelo) this.caida = 0;
  }
}
