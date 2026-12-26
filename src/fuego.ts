import * as THREE from 'three/webgpu';
import { tocaPared } from './calle';
import { alturaSuelo, dentroDeBloque, type Bloque } from './colisiones';
import type { Luchador } from './combate';

const BOLAS = 3;
const LLAMAS = 170;
const RAPIDEZ = 19;
/** Segundos que vuela, como mucho, si no da con nada. */
const VIDA = 1.5;
/** Con qué prisa corrige el rumbo hacia el enemigo. */
const PERSIGUE = 22;
const TRAMO = 0.15;
/** Llamas por segundo de la mano y de la bola. */
const RITMO = { mano: 60, bola: 95 };

const { lerp, clamp } = THREE.MathUtils;

interface Bola {
  sitio: THREE.Vector3;
  rumbo: THREE.Vector3;
  carga: number;
  vida: number;
  blanco?: Luchador;
  nucleo: THREE.Mesh;
  /** Onda en el suelo al estallar. */
  onda: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  expande: number;
  suelta: number;
}

/** Llamas: manchas de luz que miran a la cámara, suben y pasan de amarillo a rojo. */
export class Llamas {
  readonly malla: THREE.InstancedMesh;
  private readonly todas;
  private siguiente = 0;
  private readonly pieza = new THREE.Object3D();
  private readonly tono = new THREE.Color(0, 0, 0);

  constructor(textura = mancha(), private readonly cuantas = LLAMAS) {
    this.todas = Array.from({ length: cuantas }, () => ({ sitio: new THREE.Vector3(), velocidad: new THREE.Vector3(), vida: 0, dura: 1, ancho: 0, giro: 0 }));
    const material = new THREE.MeshBasicMaterial({ map: textura, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.malla = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, cuantas);
    this.malla.frustumCulled = false;
    for (let i = 0; i < cuantas; i++) this.malla.setColorAt(i, this.tono);
  }

  /** `abre` es la velocidad a la que se dispersan. */
  soltar(sitio: THREE.Vector3, ancho: number, abre: number, dura: number, reparte = ancho * 0.3) {
    const l = this.todas[this.siguiente++ % this.cuantas];
    l.velocidad.randomDirection();
    l.sitio.copy(sitio).addScaledVector(l.velocidad, reparte * Math.random());
    l.velocidad.multiplyScalar(abre * (0.4 + 0.6 * Math.random()));
    l.velocidad.y += 0.9;
    l.vida = l.dura = dura * (0.6 + 0.4 * Math.random());
    l.ancho = ancho * (0.7 + 0.6 * Math.random());
    l.giro = Math.random() * 6.3;
  }

  /** Una brasa que nace lejos y va hacia `centro`. */
  sorber(centro: THREE.Vector3, lejos: number, ancho: number) {
    const l = this.todas[this.siguiente++ % this.cuantas];
    l.velocidad.randomDirection();
    l.sitio.copy(centro).addScaledVector(l.velocidad, lejos);
    l.vida = l.dura = 0.24;
    // La que lo deja en el centro, contando con lo que se frena.
    l.velocidad.multiplyScalar((-lejos * 3) / (1 - Math.exp(-3 * l.dura)));
    l.ancho = ancho;
    l.giro = 0;
  }

  actualizar(camara: THREE.Camera, dt: number) {
    this.todas.forEach((l, i) => {
      l.vida = Math.max(0, l.vida - dt);
      l.velocidad.multiplyScalar(Math.exp(-3 * dt));
      l.sitio.addScaledVector(l.velocidad, dt);
      const queda = l.vida / l.dura;
      this.pieza.position.copy(l.sitio);
      this.pieza.quaternion.copy(camara.quaternion);
      this.pieza.rotateZ(l.giro + queda * 2);
      this.pieza.scale.setScalar(queda > 0 ? l.ancho * (1.25 - 0.6 * queda) : 0);
      this.pieza.updateMatrix();
      this.malla.setMatrixAt(i, this.pieza.matrix);
      this.malla.setColorAt(i, this.tono.setRGB(1.5 * queda ** 0.7, 0.62 * queda ** 1.7, 0.16 * queda ** 3));
    });
    this.malla.instanceMatrix.needsUpdate = true;
    this.malla.instanceColor!.needsUpdate = true;
  }
}

/** El fuego de la mano y las bolas que lanza el jugador. */
export class Fuego {
  /** Ha dado contra alguien, contra una caja o contra el suelo. */
  alEstallar?: (sitio: THREE.Vector3, rumbo: THREE.Vector3, carga: number, tocado?: Luchador) => void;
  readonly bolas: Bola[];
  private readonly llamas: Llamas;
  /** Resplandor en el suelo: uno por bola y otro para la mano. */
  private readonly luces: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  /** La bola que crece en la palma mientras carga, y el destello al llenarse. */
  private readonly enMano: THREE.Mesh;
  private lleno = 0;
  private reloj = 0;
  private sueltaMano = 0;
  private readonly quiere = new THREE.Vector3();

  constructor(
    escena: THREE.Scene,
    private readonly bloques: readonly Bloque[],
    private readonly enemigos: readonly Luchador[],
  ) {
    const textura = mancha();
    this.llamas = new Llamas(textura);
    const brilla = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false } as const;
    const plano = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.luces = Array.from({ length: BOLAS + 1 }, () => new THREE.Mesh(plano, new THREE.MeshBasicMaterial({ map: textura, color: 0x000000, ...brilla })));
    const esfera = new THREE.IcosahedronGeometry(1, 3);
    const anillo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const borde = aro();
    this.bolas = Array.from({ length: BOLAS }, () => ({
      sitio: new THREE.Vector3(),
      rumbo: new THREE.Vector3(),
      carga: 0,
      vida: 0,
      nucleo: new THREE.Mesh(esfera, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.6, 0.7), fog: false })),
      onda: new THREE.Mesh(anillo, new THREE.MeshBasicMaterial({ map: borde, color: 0x000000, ...brilla })),
      expande: 0,
      suelta: 0,
    }));
    this.enMano = new THREE.Mesh(esfera, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.7, 0.35), fog: false }));
    this.enMano.scale.setScalar(0.0001);
    escena.add(this.enMano);
    // Nada se oculta, solo se encoge: así no hay tirón la primera vez que se usa.
    for (const b of this.bolas) {
      b.nucleo.scale.setScalar(0.0001);
      b.onda.scale.setScalar(0.0001);
      escena.add(b.nucleo, b.onda);
    }
    escena.add(this.llamas.malla, ...this.luces);
  }

  lanzar(sitio: THREE.Vector3, rumbo: THREE.Vector3, carga: number, blanco?: Luchador) {
    const bola = this.bolas.find((b) => b.vida === 0) ?? this.bolas.reduce((a, b) => (a.vida < b.vida ? a : b));
    bola.sitio.copy(sitio);
    bola.rumbo.copy(rumbo);
    Object.assign(bola, { carga, blanco, vida: VIDA, suelta: 0 });
    for (let i = 0; i < 8; i++) this.llamas.soltar(sitio, 0.3 + 0.3 * carga, 2.5, 0.25);
  }

  reiniciar() {
    for (const b of this.bolas) b.vida = b.expande = 0;
  }

  /** Mueve las bolas; con el tiempo del jugador. */
  avanzar(dt: number) {
    for (const b of this.bolas) {
      if (b.vida === 0) continue;
      b.vida = Math.max(0, b.vida - dt);
      const { blanco } = b;
      if (blanco && blanco.vida > 0) {
        this.quiere.copy(blanco.grupo.position).y += 0.95;
        this.quiere.sub(b.sitio).normalize();
        b.rumbo.lerp(this.quiere, 1 - Math.exp(-PERSIGUE * dt)).normalize();
      }
      const tramos = Math.ceil((RAPIDEZ * dt) / TRAMO);
      for (let i = 0; i < tramos && b.vida > 0; i++) {
        b.sitio.addScaledVector(b.rumbo, (RAPIDEZ * dt) / tramos);
        const tocado = this.enemigos.find((e) => e.golpeable && this.toca(b, e));
        if (tocado || this.choca(b)) this.estallar(b, tocado);
      }
    }
  }

  /** Lo que se ve; `mano`, si está cargando, es dónde tiene la palma. */
  dibujar(camara: THREE.Camera, dt: number, mano: THREE.Vector3 | undefined, carga: number) {
    if (mano) {
      this.sueltaMano += dt * RITMO.mano;
      for (; this.sueltaMano >= 1; this.sueltaMano--) {
        this.llamas.soltar(mano, lerp(0.14, 0.4, carga), 0.25, 0.3);
        // El aire de alrededor se va hacia la bola.
        if (Math.random() < 0.55) this.llamas.sorber(mano, lerp(0.35, 0.75, carga), lerp(0.05, 0.12, carga));
      }
      if (carga === 1 && this.lleno === 0) for (let i = 0; i < 14; i++) this.llamas.soltar(mano, 0.4, 2.6, 0.3);
    }
    this.lleno = mano && carga === 1 ? this.lleno + dt : 0;
    this.reloj += dt;
    if (mano) this.enMano.position.copy(mano);
    // Late; y al llenarse da un golpe de luz.
    const late = 1 + (0.06 + 0.08 * carga) * Math.sin(this.reloj * 34) + (this.lleno > 0 ? 0.9 * Math.exp(-this.lleno * 12) : 0);
    this.enMano.scale.setScalar(mano ? lerp(0.02, 0.1, carga ** 0.7) * late : 0.0001);
    this.alumbrar(this.luces[BOLAS], mano, carga * 0.6);
    this.bolas.forEach((b, i) => {
      const vuela = b.vida > 0;
      const grande = lerp(0.09, 0.2, b.carga);
      if (vuela) {
        b.suelta += dt * RITMO.bola;
        for (; b.suelta >= 1; b.suelta--) {
          // Repartidas por el camino de esta imagen, para que la cola no salga a saltos.
          this.quiere.copy(b.sitio).addScaledVector(b.rumbo, -Math.random() * RAPIDEZ * dt);
          this.llamas.soltar(this.quiere, grande * 3.6, 0.5, 0.3);
        }
      }
      b.nucleo.position.copy(b.sitio);
      b.nucleo.scale.setScalar(vuela ? grande : 0.0001);
      this.alumbrar(this.luces[i], vuela ? b.sitio : undefined, 0.5 + 0.5 * b.carga);
      b.expande = Math.max(0, b.expande - dt / 0.35);
      const s = 1 - b.expande;
      b.onda.scale.setScalar(b.expande > 0 ? 0.3 + radioOnda(b.carga) * (1 - (1 - s) ** 3) : 0.0001);
      b.onda.material.color.setRGB(1.5, 0.5, 0.12).multiplyScalar(b.expande ** 1.5);
    });
    this.llamas.actualizar(camara, dt);
  }

  private alumbrar(luz: Fuego['luces'][number], sitio: THREE.Vector3 | undefined, fuerza: number) {
    const suelo = sitio ? alturaSuelo(this.bloques, sitio) : 0;
    const cerca = sitio ? clamp(1 - (sitio.y - suelo) / 3.5, 0, 1) * fuerza : 0;
    luz.material.color.setRGB(0.6, 0.24, 0.06).multiplyScalar(cerca);
    luz.scale.setScalar(cerca > 0 ? 4.5 : 0.0001);
    if (sitio) luz.position.set(sitio.x, suelo + 0.012, sitio.z);
  }

  private toca({ sitio, carga }: Bola, { grupo: { position }, enElAire }: Luchador) {
    const y = clamp(sitio.y, position.y + 0.3, position.y + (enElAire ? 1.3 : 1.62));
    return Math.hypot(sitio.x - position.x, sitio.y - y, sitio.z - position.z) < 0.36 + 0.2 * carga + (enElAire ? 0.15 : 0);
  }

  private choca({ sitio }: Bola) {
    return sitio.y < alturaSuelo(this.bloques, sitio) + 0.08 || tocaPared(sitio, 0.12) || dentroDeBloque(this.bloques, sitio);
  }

  private estallar(b: Bola, tocado?: Luchador) {
    b.vida = 0;
    b.expande = 1;
    b.onda.position.set(b.sitio.x, Math.max(0.03, tocado ? tocado.grupo.position.y + 0.05 : b.sitio.y), b.sitio.z);
    for (let i = 0; i < 16 + 30 * b.carga; i++) this.llamas.soltar(b.sitio, lerp(0.45, 0.95, b.carga), lerp(3, 6.5, b.carga), 0.5);
    this.alEstallar?.(b.sitio, b.rumbo, b.carga, tocado);
  }
}

/** Hasta dónde alcanza el estallido, en metros. */
export const radioOnda = (carga: number) => 0.9 + 1.7 * carga;

/** Aro que se difumina hacia dentro, para la onda del estallido. */
export function aro() {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 256;
  const c = lienzo.getContext('2d')!;
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [donde, a] of [[0, 0], [0.45, 0.04], [0.8, 0.3], [0.91, 1], [1, 0]]) g.addColorStop(donde, `rgba(255,255,255,${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(lienzo);
}

/** Mancha de luz con bordes irregulares, dibujada una vez. */
function mancha() {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 128;
  const c = lienzo.getContext('2d')!;
  c.globalCompositeOperation = 'lighter';
  for (const [x, y, r, a] of [[64, 64, 60, 0.5], [54, 56, 38, 0.35], [76, 60, 34, 0.35], [62, 78, 36, 0.35]]) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.5, `rgba(255,255,255,${a * 0.4})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(lienzo);
}
