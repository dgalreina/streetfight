import * as THREE from 'three/webgpu';
import { Rastro } from './rastros';

/** De dónde sale, a dónde va y si va por el suelo. */
interface Viaje {
  origen: THREE.Vector3;
  meta: THREE.Vector3;
  pisa: boolean;
}

/** Lo que se ve al teletransportarse, como el «Phoenix Shift» de Final Fantasy XVI: sale encendido, con dos alas de fuego (rastros.ts). */
export class EfectoMagia {
  /** De 0 a 1: cuánto se abre el campo de visión de la cámara. */
  tiron = 0;
  private readonly rastro = new Rastro();
  private viajando = false;

  constructor(
    escena: THREE.Scene,
    private readonly viaje: () => Viaje,
  ) {
    escena.add(this.rastro);
  }

  salir() {
    this.viajando = true;
    const { origen, pisa } = this.viaje();
    this.rastro.salir(origen, pisa);
  }

  llegar() {
    this.viajando = false;
  }

  /** `juego` es el tiempo de los personajes y `real`, el de verdad. */
  actualizar(juego: number, real: number) {
    this.tiron = THREE.MathUtils.damp(this.tiron, this.viajando ? 1 : 0, this.viajando ? 22 : 7, real);
    this.rastro.actualizar(juego, this.viajando ? this.viaje().meta : undefined);
  }
}
