/**
 * Los disparos de los soldados: el fogonazo, un soplo de gas alargado que dura dos fotogramas, y las balas trazadoras, finas y deprisa. Blanco azulado,
 * como sus luces: el fuego naranja es del protagonista. Todo es una malla: una sola vez que se dibuja, con cualquier número de soldados.
 */
import * as THREE from 'three/webgpu';
import { attribute, float, mix, mx_noise_float, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import { destellar } from './destello';

/** Lo deprisa que van y lo que mide su raya. */
const [VA, RAYA] = [78, 2.1];
const FOGONAZO = 0.042;
const CUANTOS = 48;

interface Tira {
  desde: THREE.Vector3;
  rumbo: THREE.Vector3;
  /** Lo que mide y lo que lleva andado. */
  ancho: number;
  largo: number;
  /** 0, bala; 1, el soplo de gas; 2, su resplandor. */
  tipo: number;
  azar: number;
  vida: number;
  dura: number;
  llega: number;
}

function material() {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const [u, v] = [uv().x, uv().y.sub(0.5).mul(2).abs()];
  const que = attribute<'vec3'>('que', 'vec3'); // Tipo, azar y lo que le queda de vida.
  // La bala: afilada por detrás, con el centro blanco.
  const raya = smoothstep(1, 0.1, v).mul(u.pow(2.4)).mul(smoothstep(1, 0.96, u));
  // El gas: sale estrecho, se abre en lenguas y se deshace; nada de puntas de estrella.
  const ruido = mx_noise_float(vec3(u.mul(5).sub(que.y.mul(9)), uv().y.mul(4.5), que.y.mul(31))).mul(0.5).add(mx_noise_float(vec3(u.mul(13), uv().y.mul(11), que.y.mul(17))).mul(0.28));
  const abre = smoothstep(0, 0.32, u).mul(0.62).add(0.16).mul(smoothstep(1.02, 0.45, u));
  const gas = smoothstep(abre.add(0.1), abre.mul(0.25), v.add(ruido.mul(0.55))).mul(smoothstep(1, 0.5, u.add(ruido.mul(0.4))));
  const halo = smoothstep(1, 0, vec2(u.sub(0.5).mul(2), v).length()).pow(2.2).mul(0.42);
  const k = que.x.lessThan(0.5).select(raya, que.x.lessThan(1.5).select(gas, halo)).mul(que.z);
  m.colorNode = mix(vec3(0.16, 0.42, 1), vec3(0.86, 0.95, 1), smoothstep(0.15, 0.75, k)).mul(que.x.lessThan(0.5).select(float(5.5), float(4)));
  m.opacityNode = k;
  return m;
}

const [cerca, lado, a, b] = Array.from({ length: 4 }, () => new THREE.Vector3());

export class Tiros extends THREE.Mesh {
  private readonly tiras: Tira[] = [];
  private readonly sitio = new THREE.BufferAttribute(new Float32Array(CUANTOS * 12), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly que = new THREE.BufferAttribute(new Float32Array(CUANTOS * 12), 3).setUsage(THREE.DynamicDrawUsage);

  /** `alChocar`: dónde da una bala y por dónde venía. */
  constructor(private readonly alChocar?: (sitio: THREE.Vector3, rumbo: THREE.Vector3) => void) {
    const g = new THREE.BufferGeometry();
    super(g, material());
    g.setAttribute('position', this.sitio);
    g.setAttribute('que', this.que);
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(Array.from({ length: CUANTOS }, () => [0, 0, 0, 1, 1, 0, 1, 1]).flat()), 2));
    g.setIndex(Array.from({ length: CUANTOS }, (_, i) => [0, 1, 2, 2, 1, 3].map((n) => n + i * 4)).flat());
    g.setDrawRange(0, 0);
    this.frustumCulled = false;
    this.renderOrder = 61;
  }

  /** Un tiro desde la boca del arma, que llega a `lejos` metros. */
  tirar(boca: THREE.Vector3, rumbo: THREE.Vector3, lejos: number) {
    const azar = Math.random();
    const base = { desde: boca.clone(), rumbo: rumbo.clone().normalize(), azar, vida: 0, llega: lejos };
    if (this.tiras.length > CUANTOS - 3) this.tiras.splice(0, 3);
    this.tiras.push({ ...base, tipo: 0, ancho: 0.01, largo: RAYA, dura: lejos / VA + 0.02 });
    this.tiras.push({ ...base, tipo: 1, ancho: 0.13 + 0.07 * Math.random(), largo: 0.3 + 0.2 * Math.random(), dura: FOGONAZO });
    this.tiras.push({ ...base, tipo: 2, ancho: 0.3, largo: 0.6, dura: FOGONAZO });
    destellar(boca, 0x9cc6ff, 5, 0.06);
  }

  actualizar(camara: THREE.Camera, dt: number) {
    for (let i = this.tiras.length - 1; i >= 0; i--) {
      const t = this.tiras[i];
      const antes = t.vida;
      t.vida += dt;
      if (!t.tipo && antes * VA < t.llega && t.vida * VA >= t.llega) this.alChocar?.(a.copy(t.desde).addScaledVector(t.rumbo, t.llega), t.rumbo);
      if (t.vida > t.dura + (t.tipo ? 0 : RAYA / VA)) this.tiras.splice(i, 1);
    }
    this.tiras.forEach((t, i) => {
      const bala = !t.tipo;
      const punta = bala ? Math.min(t.vida * VA, t.llega) : t.tipo === 2 ? t.largo / 2 : t.largo;
      const cola = bala ? Math.min(Math.max(0, t.vida * VA - t.largo), punta) : t.tipo === 2 ? -t.largo / 2 : -0.01;
      a.copy(t.desde).addScaledVector(t.rumbo, cola);
      b.copy(t.desde).addScaledVector(t.rumbo, punta);
      camara.getWorldPosition(cerca).sub(t.desde);
      if (t.tipo === 2) {
        // El resplandor mira siempre a la cámara.
        cerca.normalize();
        lado.set(0, 1, 0).cross(cerca).normalize().multiplyScalar(t.largo / 2);
        a.copy(t.desde).sub(lado);
        b.copy(t.desde).add(lado);
        lado.cross(cerca).normalize().multiplyScalar(t.largo / 2);
      } else {
        // De lejos, la bala no baja de un punto de la pantalla.
        lado.crossVectors(t.rumbo, cerca).normalize().multiplyScalar((bala ? Math.max(t.ancho, 0.0015 * cerca.length()) : t.ancho) * (bala ? 1 : 0.9));
      }
      [a.clone().sub(lado), a.clone().add(lado), b.clone().sub(lado), b.clone().add(lado)].forEach((p, n) => {
        this.sitio.setXYZ(i * 4 + n, p.x, p.y, p.z);
        this.que.setXYZ(i * 4 + n, t.tipo, t.azar, bala ? 1 : 1 - 0.55 * (t.vida / t.dura));
      });
    });
    this.sitio.needsUpdate = this.que.needsUpdate = true;
    this.geometry.setDrawRange(0, this.tiras.length * 6);
    this.visible = this.tiras.length > 0;
  }
}
