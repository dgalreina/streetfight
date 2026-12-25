import * as THREE from 'three/webgpu';
import { Chispas, Estela } from './efectos';

/** Siluetas que quedan por el camino, y lo que tardan en apagarse, en segundos. */
const SILUETAS = 3;
const DURA = 0.34;
/** Hilos de luz: altura, separación a los lados y grosor, en metros, y lo que duran. */
const HILOS = [
  [1.68, 0, 0.05, 0.34],
  [1.42, 0.2, 0.035, 0.24],
  [1.4, -0.21, 0.035, 0.28],
  [1.15, 0.05, 0.1, 0.2],
  [0.86, -0.3, 0.025, 0.36],
  [0.8, 0.28, 0.03, 0.22],
  [0.45, 0.1, 0.03, 0.3],
  [0.18, -0.09, 0.025, 0.2],
] as const;
const COLOR = new THREE.Color(0.25, 0.55, 1.5);

interface Silueta {
  grupo: THREE.Object3D;
  piezas: THREE.Object3D[];
  material: THREE.MeshBasicMaterial;
  vida: number;
}

/** Lo que se ve al teletransportarse: siluetas de luz, hilos que unen los dos sitios y chispas azules. */
export class EfectoMagia {
  /** De 0 a 1: cuánto se abre el campo de visión de la cámara. */
  tiron = 0;
  private readonly originales: THREE.Object3D[] = [];
  private readonly siluetas: Silueta[];
  private readonly hilos = HILOS.map(([, , , dura]) => new Estela(new THREE.Color(0.45, 0.9, 2.2), dura));
  private readonly chispas = new Chispas(64, new THREE.Color(0.7, 1.6, 5));
  private readonly bajo = new THREE.Vector3();
  private readonly alto = new THREE.Vector3();
  private readonly arriba = new THREE.Vector3(0, 1, 0);
  private viajando = false;
  private dejadas = 0;
  private tiempo = 0;
  private siguiente = 0;

  constructor(
    escena: THREE.Scene,
    private readonly cuerpo: THREE.Object3D,
  ) {
    cuerpo.traverse((o) => this.originales.push(o));
    this.siluetas = Array.from({ length: SILUETAS }, () => {
      const material = new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const grupo = cuerpo.clone(true);
      const piezas: THREE.Object3D[] = [];
      grupo.traverse((o) => {
        piezas.push(o);
        if (!(o instanceof THREE.Mesh)) return;
        o.material = material;
        o.castShadow = o.receiveShadow = false;
      });
      escena.add(grupo);
      // Se dibuja un instante, invisible, al arrancar: así no hay tirón la primera vez que se usa.
      return { grupo, piezas, material, vida: 0.05 };
    });
    escena.add(...this.hilos.map((h) => h.malla), this.chispas.malla);
  }

  /** Empieza el viaje: se llama con el cuerpo aún en su sitio. */
  salir() {
    this.viajando = true;
    this.tiempo = 0;
    this.dejadas = 0;
    this.dejarSilueta();
    this.estallar(16, 3);
  }

  llegar() {
    this.viajando = false;
    this.dejarSilueta();
    this.estallar(30, 6);
  }

  /** `juego` es el tiempo de los personajes y `real`, el de verdad. */
  actualizar(juego: number, real: number) {
    this.hilos.forEach((hilo, i) => {
      const [altura, lado, grueso] = HILOS[i];
      // Cada uno ondula a su aire, para que no parezcan rayas de regla.
      const onda = 0.07 * Math.sin(this.tiempo * 55 + i * 2.1);
      this.cuerpo.localToWorld(this.bajo.set(lado, altura + onda - grueso, 0));
      this.cuerpo.localToWorld(this.alto.set(lado, altura + onda + grueso, 0));
      hilo.actualizar(this.viajando, this.bajo, this.alto, juego);
    });
    this.tiempo += juego;
    if (this.viajando && this.dejadas === 0 && this.tiempo > 0.07) {
      this.dejadas++;
      this.dejarSilueta();
    }
    for (const s of this.siluetas) {
      s.vida = Math.max(0, s.vida - real / DURA);
      s.grupo.visible = s.vida > 0;
      s.material.opacity = s.vida > 0.06 ? 0.4 * s.vida ** 1.5 : 0;
    }
    this.tiron = THREE.MathUtils.damp(this.tiron, this.viajando ? 1 : 0, this.viajando ? 22 : 7, real);
    this.chispas.actualizar(real);
  }

  /** Copia la postura del cuerpo en la silueta que toque. */
  private dejarSilueta() {
    const s = this.siluetas[this.siguiente++ % SILUETAS];
    this.originales.forEach((o, i) => {
      s.piezas[i].position.copy(o.position);
      s.piezas[i].quaternion.copy(o.quaternion);
    });
    this.cuerpo.updateWorldMatrix(true, false);
    this.cuerpo.matrixWorld.decompose(s.grupo.position, s.grupo.quaternion, s.grupo.scale);
    s.vida = 1;
  }

  private estallar(cuantas: number, fuerza: number) {
    this.cuerpo.getWorldPosition(this.bajo);
    this.bajo.y += 1;
    this.chispas.lanzar(this.bajo, this.arriba, cuantas, fuerza, 0.55);
  }
}
