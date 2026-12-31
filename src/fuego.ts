import * as THREE from 'three/webgpu';
import { Fn, attribute, exp, length, mx_noise_float, positionGeometry, smoothstep, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { tocaPared } from './calle';
import { alturaSuelo, dentroDeBloque, type Bloque } from './colisiones';
import type { Luchador } from './combate';
import { destellar } from './destello';
import { calor, reloj } from './estelas';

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

/** Lo que mide el dibujo de la bola, con sus lenguas, en radios. */
const VISTA = 5.4;
const ARRIBA = new THREE.Vector3(0, 0.8, 0);

const { lerp, clamp } = THREE.MathUtils;

interface Bola {
  sitio: THREE.Vector3;
  rumbo: THREE.Vector3;
  carga: number;
  vida: number;
  blanco?: Luchador;
  nucleo: THREE.Mesh;
  suelta: number;
}

type F = Node<'float'>;

const BRILLA = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false } as const;
const ruido = (a: Node, b: Node, c: Node): F => mx_noise_float(vec3(a as F, b as F, c as F)) as unknown as F;

/** Una lengua de fuego, que se rompe según se apaga. `vivo`: lo que le queda (1 a 0) y un número al azar. */
function deLlama() {
  const m = new THREE.MeshBasicNodeMaterial(BRILLA);
  m.name = 'llama';
  const vivo = attribute<'vec2'>('vivo', 'vec2').toVarying();
  const p = positionGeometry.xy.mul(2).toVarying();
  m.colorNode = Fn(() => {
    const [queda, azar] = [vivo.x, vivo.y.mul(37)];
    const r = length(p);
    const n = ruido(p.x.mul(1.8).add(azar), p.y.mul(1.8), reloj.mul(1.8).add(azar)).add(ruido(p.x.mul(4.6), p.y.mul(4.6).add(azar), reloj.mul(3)).mul(0.55)).add(ruido(p.x.mul(11).add(azar), p.y.mul(11), reloj.mul(4)).mul(0.25));
    const q = n.mul(0.75).add(1).sub(r.mul(1.15)).sub(queda.oneMinus().mul(0.85)).toVar();
    return calor(q as unknown as F).mul(smoothstep(0.04, 0.4, q)).mul(smoothstep(1, 0.7, r)).mul(queda.min(0.5)).mul(1.1);
  })();
  return m;
}

/** La bola, de cara a la cámara: por dentro hierve y por fuera le salen lenguas. */
function deBola() {
  const m = new THREE.MeshBasicNodeMaterial(BRILLA);
  m.name = 'bola-de-fuego';
  const p = positionGeometry.xy.mul(2).toVarying();
  m.colorNode = Fn(() => {
    const r = length(p).toVar();
    const n = ruido(p.x.mul(2.6), p.y.mul(2.6).sub(reloj.mul(2.4)), reloj.mul(1.8)).add(ruido(p.x.mul(6.5), p.y.mul(6.5).sub(reloj.mul(4.5)), reloj.mul(3)).mul(0.5)).toVar();
    const hierve = ruido(p.x.mul(7).add(n), p.y.mul(7).sub(reloj), reloj.mul(2.6)).mul(0.5).add(0.72);
    const dentro = smoothstep(0.5, 0.3, r.add(n.mul(0.07)));
    const lenguas = n.mul(0.62).add(1.12).sub(r.mul(1.5)).toVar();
    const halo = exp(r.mul(r).mul(-5)).sub(0.007).max(0).mul(0.3);
    return calor(hierve as unknown as F).mul(dentro).mul(1.25).add(calor(lenguas as unknown as F).mul(smoothstep(0.05, 0.4, lenguas)).mul(smoothstep(1, 0.75, r)).mul(0.6)).add(vec3(1, 0.3, 0.04).mul(halo));
  })();
  return m;
}

/** Lenguas de fuego que miran a la cámara y suben. */
class Llamas {
  readonly malla: THREE.InstancedMesh;
  private readonly todas;
  private siguiente = 0;
  private readonly pieza = new THREE.Object3D();
  private readonly vivo: THREE.InstancedBufferAttribute;

  constructor(private readonly cuantas = LLAMAS) {
    this.todas = Array.from({ length: cuantas }, () => ({ sitio: new THREE.Vector3(), velocidad: new THREE.Vector3(), vida: 0, dura: 1, ancho: 0, giro: 0 }));
    const forma = new THREE.PlaneGeometry(1, 1);
    this.vivo = new THREE.InstancedBufferAttribute(Float32Array.from({ length: cuantas * 2 }, Math.random), 2);
    forma.setAttribute('vivo', this.vivo);
    this.malla = new THREE.InstancedMesh(forma, deLlama(), cuantas);
    this.malla.frustumCulled = false;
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
      this.pieza.rotateZ(l.giro + queda * 0.6);
      this.pieza.scale.setScalar(queda > 0 ? l.ancho * (1.25 - 0.6 * queda) : 0);
      this.pieza.updateMatrix();
      this.malla.setMatrixAt(i, this.pieza.matrix);
      this.vivo.setX(i, queda);
    });
    this.malla.instanceMatrix.needsUpdate = true;
    this.vivo.needsUpdate = true;
  }
}

/** El fuego de la mano y las bolas que lanza el jugador. */
export class Fuego {
  /** Ha dado contra alguien, contra una caja o contra el suelo. */
  alEstallar?: (sitio: THREE.Vector3, rumbo: THREE.Vector3, carga: number, tocado?: Luchador) => void;
  /** Suelta brasas. */
  alChispear?: (sitio: THREE.Vector3, rumbo: THREE.Vector3, cuantas: number) => void;
  readonly bolas: Bola[];
  private readonly llamas: Llamas;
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
    this.llamas = new Llamas();
    const forma = new THREE.PlaneGeometry(1, 1);
    const material = deBola();
    this.bolas = Array.from({ length: BOLAS }, () => ({ sitio: new THREE.Vector3(), rumbo: new THREE.Vector3(), carga: 0, vida: 0, nucleo: new THREE.Mesh(forma, material), suelta: 0 }));
    this.enMano = new THREE.Mesh(forma, material);
    // Nada se oculta, solo se encoge: así no hay tirón la primera vez que se usa.
    for (const m of [this.enMano, ...this.bolas.map((b) => b.nucleo)]) {
      m.scale.setScalar(0.0001);
      m.renderOrder = 56;
      escena.add(m);
    }
    this.llamas.malla.renderOrder = 55;
    escena.add(this.llamas.malla);
  }

  lanzar(sitio: THREE.Vector3, rumbo: THREE.Vector3, carga: number, blanco?: Luchador) {
    const bola = this.bolas.find((b) => b.vida === 0) ?? this.bolas.reduce((a, b) => (a.vida < b.vida ? a : b));
    bola.sitio.copy(sitio);
    bola.rumbo.copy(rumbo);
    Object.assign(bola, { carga, blanco, vida: VIDA, suelta: 0 });
    for (let i = 0; i < 4; i++) this.llamas.soltar(sitio, 0.3 + 0.2 * carga, 2.5, 0.15);
  }

  reiniciar() {
    for (const b of this.bolas) b.vida = 0;
  }

  /** Mueve las bolas; con el tiempo del jugador. */
  avanzar(dt: number) {
    for (const b of this.bolas) {
      if (b.vida === 0) continue;
      b.vida = Math.max(0, b.vida - dt);
      // Si se le aparta a tiempo, deja de perseguirlo y pasa de largo.
      if (b.blanco && !b.blanco.golpeable) b.blanco = undefined;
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
        this.llamas.soltar(mano, lerp(0.14, 0.4, carga), 0.25, 0.17);
        // El aire de alrededor se va hacia la bola.
        if (Math.random() < 0.55) this.llamas.sorber(mano, lerp(0.35, 0.75, carga), lerp(0.05, 0.12, carga));
      }
      if (carga === 1 && this.lleno === 0) for (let i = 0; i < 14; i++) this.llamas.soltar(mano, 0.4, 2.6, 0.3);
    }
    this.lleno = mano && carga === 1 ? this.lleno + dt : 0;
    this.reloj += dt;
    if (mano) {
      // Un poco hacia la cámara: si no, los dedos asoman por delante.
      this.enMano.position.copy(mano).addScaledVector(this.quiere.copy(camara.position).sub(mano).normalize(), 0.05 + 0.13 * carga);
      destellar(mano, 0xff7a28, 1 + 5 * carga, 0.1);
      if (Math.random() < 14 * carga * dt) this.alChispear?.(mano, ARRIBA, 2);
    }
    this.enMano.quaternion.copy(camara.quaternion);
    // Late; y al llenarse da un golpe de luz.
    const late = 1 + (0.06 + 0.08 * carga) * Math.sin(this.reloj * 34) + (this.lleno > 0 ? 0.9 * Math.exp(-this.lleno * 12) : 0);
    this.enMano.scale.setScalar(mano ? lerp(0.02, 0.1, carga ** 0.7) * VISTA * late : 0.0001);
    for (const b of this.bolas) {
      const vuela = b.vida > 0;
      const grande = lerp(0.09, 0.2, b.carga);
      if (vuela) {
        b.suelta += dt * RITMO.bola;
        for (; b.suelta >= 1; b.suelta--) {
          // Repartidas por el camino de esta imagen, para que la cola no salga a saltos.
          this.quiere.copy(b.sitio).addScaledVector(b.rumbo, -Math.random() * RAPIDEZ * dt);
          this.llamas.soltar(this.quiere, grande * 3.6, 0.5, 0.3);
        }
        destellar(b.sitio, 0xff7a28, 7 + 9 * b.carga, 0.1);
        this.alChispear?.(b.sitio, this.quiere.copy(b.rumbo).multiplyScalar(3), 60 * dt);
      }
      b.nucleo.position.copy(b.sitio);
      b.nucleo.quaternion.copy(camara.quaternion);
      b.nucleo.scale.setScalar(vuela ? grande * VISTA : 0.0001);
    }
    this.llamas.actualizar(camara, dt);
  }

  private toca({ sitio, carga }: Bola, { grupo: { position }, enElAire }: Luchador) {
    const y = clamp(sitio.y, position.y + 0.3, position.y + (enElAire ? 1.3 : 1.62));
    return Math.hypot(sitio.x - position.x, sitio.y - y, sitio.z - position.z) < 0.36 + 0.2 * carga + (enElAire ? 0.15 : 0);
  }

  private choca({ sitio }: Bola) {
    return sitio.y < alturaSuelo(this.bloques, sitio) + 0.08 || tocaPared(sitio, 0.12) || dentroDeBloque(this.bloques, sitio) || this.bloques.some((b) => b.rompible && sitio.y < b.y1 + POR_ENCIMA && Math.hypot(sitio.x - (b.x0 + b.x1) / 2, sitio.z - (b.z0 + b.z1) / 2) < (b.x1 - b.x0) / 2);
  }

  private estallar(b: Bola, tocado?: Luchador) {
    b.vida = 0;
    for (let i = 0; i < 16 + 12 * b.carga; i++) this.llamas.soltar(b.sitio, lerp(0.38, 0.62, b.carga), lerp(3, 7, b.carga), 0.34);
    this.alEstallar?.(b.sitio, b.rumbo, b.carga, tocado);
  }
}

/** Sale de la mano más alta que las cajas y los jarrones: también los revienta si les pasa rozando. */
const POR_ENCIMA = 0.5;

/** Hasta dónde alcanza el estallido, en metros. */
export const radioOnda = (carga: number) => 0.9 + 1.7 * carga;
