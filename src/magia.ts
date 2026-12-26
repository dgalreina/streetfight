import * as THREE from 'three/webgpu';
import { Chispas, Estela } from './efectos';
import { Llamas } from './fuego';

/** Siluetas que quedan por el camino, y lo que tardan en apagarse, en segundos. */
const SILUETAS = 3;
const DURA = 0.34;
/** Hilos de fuego: altura, separación a los lados y grosor, en metros, y lo que duran. Los que llevan `alas` se abren a media carrera, como las de un fénix. */
const HILOS = [
  [1.68, 0, 0.05, 0.34],
  [1.42, 0.2, 0.035, 0.24],
  [1.4, -0.21, 0.035, 0.28],
  [1.15, 0.05, 0.1, 0.2],
  [0.86, -0.3, 0.025, 0.36],
  [0.8, 0.28, 0.03, 0.22],
  [0.45, 0.1, 0.03, 0.3],
  [0.18, -0.09, 0.025, 0.2],
  ...[[1.55, 1.35], [1.46, 1.08], [1.37, 0.82], [1.28, 0.58], [1.2, 0.36]].flatMap(([alto, abre], i) => [1, -1].map((lado) => [alto, 0.14 * lado, 0.034 - 0.003 * i, 0.22, abre])),
] as readonly (readonly number[])[];
const COLOR = new THREE.Color(1.5, 0.5, 0.1);

interface Silueta {
  grupo: THREE.Object3D;
  piezas: THREE.Object3D[];
  material: THREE.MeshBasicMaterial;
  vida: number;
}

/** Llamas que deja por metro, y lo que dura el viaje, para abrir las alas. */
const RASTRO = { porMetro: 9, dura: 0.17 };

/** Lo que se ve al teletransportarse, como el «Phoenix Shift» de Final Fantasy XVI: sale hecho una llamarada, con dos alas de fuego. */
export class EfectoMagia {
  /** De 0 a 1: cuánto se abre el campo de visión de la cámara. */
  tiron = 0;
  private readonly originales: THREE.Object3D[] = [];
  private readonly siluetas: Silueta[];
  private readonly hilos = HILOS.map(([, , , dura]) => new Estela(new THREE.Color(2.4, 0.85, 0.16), dura));
  private readonly chispas = new Chispas(64, new THREE.Color(5, 2, 0.45));
  private readonly bajo = new THREE.Vector3();
  private readonly alto = new THREE.Vector3();
  private readonly arriba = new THREE.Vector3(0, 1, 0);
  private readonly llamas = new Llamas(undefined, 150);
  private readonly previo = new THREE.Vector3();
  private readonly ahora = new THREE.Vector3();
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
    escena.add(...this.hilos.map((h) => h.malla), this.chispas.malla, this.llamas.malla);
  }

  /** Empieza el viaje: se llama con el cuerpo aún en su sitio. */
  salir() {
    this.viajando = true;
    this.tiempo = 0;
    this.dejadas = 0;
    this.cuerpo.getWorldPosition(this.previo);
    this.dejarSilueta();
    this.estallar(16, 3);
    this.prender(14, 1.6);
  }

  llegar() {
    this.viajando = false;
    this.estallar(30, 6);
    this.prender(9, 3.4, 0.28);
  }

  /** `juego` es el tiempo de los personajes y `real`, el de verdad. */
  actualizar(juego: number, real: number, camara: THREE.Camera) {
    if (this.viajando) this.dejarRastro();
    this.llamas.actualizar(camara, real);
    const abiertas = Math.sin((Math.PI / 2) * Math.min(1, (1.4 * this.tiempo) / RASTRO.dura));
    this.hilos.forEach((hilo, i) => {
      const [altura, cerca, grueso, , alas = 0] = HILOS[i];
      const lado = cerca + Math.sign(cerca) * alas * abiertas;
      // Cada uno ondula a su aire, para que no parezcan rayas de regla.
      const onda = 0.07 * Math.sin(this.tiempo * 55 + i * 2.1);
      this.cuerpo.localToWorld(this.bajo.set(lado, altura + 0.35 * alas * abiertas + onda - grueso, 0));
      this.cuerpo.localToWorld(this.alto.set(lado, altura + 0.35 * alas * abiertas + onda + grueso, 0));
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

  /** Llamas por todo el cuerpo, que se abren. */
  private prender(cuantas: number, abre: number, ancho = 0.42) {
    this.cuerpo.getWorldPosition(this.ahora);
    for (let i = 0; i < cuantas; i++) this.llamas.soltar(this.bajo.copy(this.ahora).setY(this.ahora.y + 0.15 + 1.5 * Math.random()), ancho, abre, 0.4, 0.3);
  }

  /** Llamas por el camino hecho desde la imagen anterior. */
  private dejarRastro() {
    this.cuerpo.getWorldPosition(this.ahora);
    const cuantas = Math.min(18, Math.ceil(this.ahora.distanceTo(this.previo) * RASTRO.porMetro));
    for (let i = 0; i < cuantas; i++) {
      this.bajo.lerpVectors(this.previo, this.ahora, Math.random()).y += 0.3 + 1.2 * Math.random();
      this.llamas.soltar(this.bajo, 0.4, 0.7, 0.36, 0.25);
    }
    this.previo.copy(this.ahora);
  }

  private estallar(cuantas: number, fuerza: number) {
    this.cuerpo.getWorldPosition(this.bajo);
    this.bajo.y += 1;
    this.chispas.lanzar(this.bajo, this.arriba, cuantas, fuerza, 0.55);
  }
}
