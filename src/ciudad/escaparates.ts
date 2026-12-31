/** Las tiendas del resto de la calle: qué vende cada una, cómo se ve por dentro y el dibujo de su rótulo, que no lleva letras. Ninguna repite otra. */
import * as THREE from 'three/webgpu';
import { maceta, pila, reloj } from './casas';
import { dado, v, type Acabado, type Obra } from './obra';
import { BASTO, bola, BRONCE, butaca, HIERRO, lampara, LATON, LUZ, mostrador, NOGAL, ORO, torno, trozos, type Neon, type Par, type Tramo } from './rico';

type Azar = () => number;
export type Pieza = (o: Obra, p: THREE.Vector3, t: number, i: number, azar: Azar) => void;
export interface Oficio {
  /** Para ponerla a mano en su sitio (PRIMERAS, en edificios.ts). */
  nombre?: string;
  neon: Neon;
  /** El color del rótulo. */
  tono: number;
  pared: number;
  /** Lo que llena baldas y escaparate; se alternan. */
  genero: readonly Pieza[];
  /** Lo que manda en medio. */
  centro?: Pieza;
  /** Cuelga del techo. */
  cuelga?: Pieza;
  /** La que va hecha por dentro de otra manera, en vez de baldas y género. */
  interior?: (o: Obra, tramo: Tramo, alto: number, semilla: number, luz: number) => void;
  /** Lo que mide cada pieza y lo que ocupa en la balda, en metros: menos y más grandes. */
  holgado?: { talla: number; paso: number };
  /** Saca mesas a la acera. */
  terraza?: boolean;
}

/** Un color, más callado: la calle es de noche y de pocos colores (lo pidió el 30-12-2026: «si no, va a parecer un circo»). */
export const sobrio = (tono: number, cuanto = 0.4) => {
  const c = new THREE.Color(tono);
  const { h, s, l } = c.getHSL({ h: 0, s: 0, l: 0 });
  // Los cálidos aguantan más color; verdes, rosas y morados, menos.
  const calido = h < 0.13 || h > 0.97;
  return c.setHSL(h, s * (calido ? 1 - cuanto * 0.45 : 1 - cuanto), l * 0.95).getHex();
};
export const de = (lista: readonly number[], n: number) => sobrio(lista[Math.floor(n * lista.length) % lista.length]);
export const JOYA = [0x8f3a5a, 0x2f6a8a, 0x3a7a52, 0xb8862c, 0x6a4a9a, 0xa84a2c, 0xd8c8b0, 0x2a3a5a];
export const CLARO = [0xf2e6d0, 0xe8c8c8, 0xc8dcd0, 0xc8d4e8, 0xf0dca8, 0xd8c8e8];
export const laca = (tono: number, aspero = 0.2): Acabado => ({ tono, aspero });
export const en = (perfil: readonly Par[], t: number) => perfil.map(([a, b]) => [a * t, b * t] as const);
export const caja = (o: Obra, p: THREE.Vector3, w: number, h: number, f: number, acabado: Acabado, giro = 0) => o.poner('macizo', new THREE.BoxGeometry(w, h, f).translate(0, h / 2, 0).rotateY(giro).translate(p.x, p.y, p.z), acabado);
export const aro = (o: Obra, p: THREE.Vector3, r: number, g: number, acabado: Acabado, gx = 0, gy = 0) => o.poner('macizo', new THREE.TorusGeometry(r, g, trozos(6, 3), trozos(24, 10)).rotateX(gx).rotateY(gy).translate(p.x, p.y, p.z), acabado);
export const mas = (p: THREE.Vector3, x: number, y: number, z = 0) => p.clone().add(v(x, y, z));
export const palo = (o: Obra, a: THREE.Vector3, b: THREE.Vector3, g: number, acabado: Acabado) => o.tubo([a, b], g, acabado, { lados: 5, pasos: 1, recto: true });

/** Una placa de frente con un trozo de imagen, ya colocada. */
export function lamina(o: Obra, w: number, h: number, trozo: readonly number[], brillo: number, m: THREE.Matrix4, material = 'caratula') {
  const forma = new THREE.PlaneGeometry(w, h);
  const { uv } = forma.attributes;
  const [x, y, a, b] = trozo;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x + uv.getX(i) * a, 1 - y - (1 - uv.getY(i)) * b);
  o.poner(material, forma, { tono: 0xffffff, brillo }, m);
}
export const sitio = (u: number, y: number, d: number, gy = 0, gx = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(gx, gy, 0, 'YXZ')).setPosition(u, y, d);

// --- El género ---

const sombrero: Pieza = (o, p, t, i, azar) => {
  const tela = laca(de([0x2a2422, 0x5a2430, 0xb8a078, 0x24384a, 0x6a5a48, 0xe0d4c0], azar()), 0.8);
  torno(o, en([[0.02, 0.5], [0.03, 0.05], [0.16, 0.03], [0.17, 0]], t), LATON, p, 10);
  const q = mas(p, 0, t * 0.5);
  const copa = i % 3;
  torno(o, en(copa === 0 ? [[0, 0.52], [0.26, 0.52], [0.24, 0.04], [0.42, 0.03], [0.46, 0.06], [0.44, 0]] : copa === 1 ? [[0, 0.3], [0.18, 0.28], [0.26, 0.18], [0.27, 0.03], [0.38, 0.02], [0.4, 0.05], [0.38, 0]] : [[0, 0.24], [0.14, 0.26], [0.23, 0.22], [0.27, 0.03], [0.55, -0.03], [0.55, -0.05]], t), tela, q, 18);
  torno(o, en([[0.275, 0.13], [0.28, 0.04]], t), laca(de(JOYA, azar()), 0.4), q, 18);
};
const zapato: Pieza = (o, p, t, _i, azar) => {
  const piel = laca(de([0x8a1f2c, 0x1c1a1c, 0x7a4a28, 0xd8c0a0, 0x24506a, 0x5a2a5a], azar()), 0.12);
  for (const s of [-1, 1]) {
    const q = mas(p, s * t * 0.14, 0);
    o.tubo([mas(q, 0, t * 0.3, -t * 0.24), mas(q, 0, t * 0.24, -t * 0.1), mas(q, 0, t * 0.08, t * 0.12), mas(q, 0, t * 0.055, t * 0.3)], (k) => t * (0.05 + 0.05 * Math.sin(k * 2.6)), piel, { lados: 7, pasos: 9 });
    palo(o, mas(q, 0, t * 0.27, -t * 0.25), mas(q, 0, 0, -t * 0.27), t * 0.018, LATON);
  }
};
const collar: Pieza = (o, p, t, i, azar) => {
  torno(o, en([[0, 0.72], [0.07, 0.72], [0.08, 0.55], [0.22, 0.42], [0.25, 0.3], [0.14, 0.05], [0.18, 0]], t), laca(i % 2 ? 0x2a2430 : 0xd8ccb8, 0.7), p, 14);
  const gema: Acabado = { tono: de([0x4fc8ff, 0xff5a7a, 0x6affa8, 0xffc84a, 0xb88aff], azar()), aspero: 0.05, brillo: 1.4 };
  aro(o, mas(p, 0, t * 0.48, t * 0.02), t * 0.15, t * 0.016, ORO, 1.25);
  o.poner('macizo', new THREE.OctahedronGeometry(t * 0.06).translate(p.x, p.y + t * 0.36, p.z + t * 0.22), gema);
};
const sortija: Pieza = (o, p, t, _i, azar) => {
  caja(o, p, t * 0.3, t * 0.12, t * 0.26, laca(de([0x4a1a2a, 0x1c2a4a, 0x1c3a2c], azar()), 0.7));
  aro(o, mas(p, 0, t * 0.22), t * 0.08, t * 0.014, ORO);
  o.poner('macizo', new THREE.OctahedronGeometry(t * 0.05).translate(p.x, p.y + t * 0.33, p.z), { tono: de([0xffffff, 0x4fc8ff, 0xff5a7a, 0x6affa8], azar()), aspero: 0.05, brillo: 1.8 });
};
export const taza: Pieza = (o, p, t, _i, azar) => torno(o, en([[0.17, 0.24], [0.15, 0.06], [0.07, 0.03], [0.24, 0.035], [0.26, 0.015], [0, 0]], t), laca(de(CLARO, azar()), 0.12), p, 12);
export const botella: Pieza = (o, p, t, i, azar) => {
  const vidrio: Acabado = { tono: de([0x3a6a3a, 0x7a3a1c, 0x2a4a7a, 0xb88a2c, 0x5a1c3a, 0xa8c0b0], azar()), metal: 0.3, aspero: 0.05, brillo: 0.35 };
  const ancha = 1 + (i % 3) * 0.25;
  torno(o, en([[0.03, 0.8], [0.032, 0.6], [0.09 * ancha, 0.46], [0.1 * ancha, 0.42], [0.1 * ancha, 0]], t), vidrio, p, 10);
  torno(o, en([[0, 0.86], [0.038, 0.86], [0.038, 0.78]], t), LATON, p, 8);
};
export const luzPequena: Pieza = (o, p, t, i, azar) => {
  const pantalla: Acabado = { tono: de([0xffb45e, 0xff7e8a, 0x6ad8c0, 0x9a8aff, 0xffd890], azar()), brillo: 1.7 };
  if (i % 3 === 2) return bolaAlta(o, p, t, pantalla);
  torno(o, en([[0.02, 0.5], [0.05, 0.3], [0.02, 0.2], [0.06, 0.06], [0.14, 0.02], [0.15, 0]], t), LATON, p, 10);
  torno(o, en(i % 3 ? [[0, 0.8], [0.1, 0.79], [0.22, 0.68], [0.29, 0.5], [0.27, 0.46]] : [[0.08, 0.82], [0.14, 0.72], [0.28, 0.48]], t), pantalla, p, 14);
};
function bolaAlta(o: Obra, p: THREE.Vector3, t: number, acabado: Acabado) {
  torno(o, en([[0.05, 0.3], [0.02, 0.2], [0.02, 0.08], [0.13, 0.02], [0.13, 0]], t), LATON, p, 10);
  bola(o, mas(p, 0, t * 0.5), t * 0.21, acabado, 'macizo', 12);
}
export const osito: Pieza = (o, p, t, _i, azar) => {
  const pelo = laca(de([0x9a6a3a, 0xc8a070, 0x5a4030, 0xe0d0c0, 0xa87a90], azar()), 0.95);
  bola(o, mas(p, 0, t * 0.2), t * 0.2, pelo, 'macizo', 10);
  bola(o, mas(p, 0, t * 0.47, t * 0.02), t * 0.15, pelo, 'macizo', 10);
  for (const s of [-1, 1]) for (const [x, y, z, r] of [[0.11, 0.59, 0, 0.06], [0.2, 0.28, 0.06, 0.075], [0.13, 0.06, 0.15, 0.085]]) bola(o, mas(p, s * x * t, y * t, z * t), r * t, pelo, 'macizo', 7);
};
export const cubos: Pieza = (o, p, t, _i, azar) => {
  for (const [x, y, g] of [[-0.12, 0, 0.2], [0.12, 0, -0.3], [0, 0.22, 0.6]]) caja(o, mas(p, x * t, y * t), t * 0.21, t * 0.21, t * 0.21, laca(de([0xc83a2c, 0x2c6ac8, 0xe8b02c, 0x3a9a5a], azar()), 0.4), g);
};
export const peonza: Pieza = (o, p, t, _i, azar) => {
  torno(o, en([[0.015, 0.5], [0.02, 0.36], [0.2, 0.28], [0.22, 0.24], [0.06, 0.06], [0, 0]], t), laca(de(JOYA, azar()), 0.15), p, 14);
  torno(o, en([[0.215, 0.27], [0.225, 0.24]], t), ORO, p, 14);
};
export const tetera: Pieza = (o, p, t, _i, azar) => {
  const loza = laca(de([0xf0e8d8, 0x2a4a7a, 0x8a2a2c, 0x3a6a5a, 0xe0b8a0], azar()), 0.1);
  torno(o, en([[0, 0.44], [0.03, 0.42], [0.03, 0.37], [0.13, 0.34], [0.22, 0.22], [0.2, 0.08], [0.11, 0.02], [0.12, 0]], t), loza, p, 14);
  o.tubo([mas(p, t * 0.19, t * 0.14), mas(p, t * 0.31, t * 0.22), mas(p, t * 0.36, t * 0.35)], t * 0.03, loza, { lados: 6, pasos: 6 });
  aro(o, mas(p, -t * 0.25, t * 0.21), t * 0.09, t * 0.018, LATON);
};
const cuadro: Pieza = (o, p, t, i, azar) => {
  const [w, h] = i % 2 ? [t * 0.95, t * 0.7] : [t * 0.62, t * 0.85];
  caja(o, p, w, h, 0.05, ORO);
  const fondo = de(JOYA, azar());
  caja(o, mas(p, 0, t * 0.06, 0.012), w - t * 0.12, h - t * 0.12, 0.05, { tono: fondo, aspero: 0.6, brillo: 0.35 });
  for (let k = 0; k < 3; k++) o.poner('macizo', new THREE.CircleGeometry(t * (0.06 + azar() * 0.12), 12).scale(1, 0.5 + azar(), 1).translate(p.x + (azar() - 0.5) * w * 0.5, p.y + h * (0.3 + azar() * 0.4), p.z + 0.045 + k * 0.002), { tono: de([0xf0c878, 0xe07a5a, 0x9ac8d8, 0xf0e0d0, 0x6a4a8a], azar()), aspero: 0.6, brillo: 0.4 });
};
const vestido: Pieza = (o, p, t, i, azar) => {
  const tela = laca(de([0x8a1f34, 0x1f4a5a, 0xd8b878, 0x3a2a5a, 0x2a5a42, 0xe0c8d0], azar()), 0.55);
  torno(o, en([[0, 0.98], [0.05, 0.96], [0.05, 0.88], [0.02, 0.86]], t), LATON, p, 10);
  torno(o, en(i % 2 ? [[0.03, 0.88], [0.14, 0.82], [0.14, 0.72], [0.1, 0.6], [0.17, 0.42], [0.36, 0.1], [0.38, 0.06]] : [[0.03, 0.88], [0.13, 0.82], [0.13, 0.7], [0.1, 0.6], [0.14, 0.48], [0.13, 0.2], [0.24, 0.06]], t), tela, p, 16);
  torno(o, en([[0.107, 0.62], [0.112, 0.58]], t), ORO, p, 14);
  torno(o, en([[0.015, 0.1], [0.16, 0.015], [0.17, 0]], t), HIERRO, p, 12);
};
const gafas: Pieza = (o, p, t, i, azar) => {
  torno(o, en([[0.02, 0.24], [0.02, 0.03], [0.14, 0.01], [0.14, 0]], t), LATON, p, 10);
  const montura: Acabado = i % 2 ? ORO : laca(de(JOYA, azar()), 0.1);
  for (const s of [-1, 1]) {
    aro(o, mas(p, s * t * 0.14, t * 0.3), t * 0.11, t * 0.016, montura);
    o.poner('macizo', new THREE.CircleGeometry(t * 0.1, 12).translate(p.x + s * t * 0.14, p.y + t * 0.3, p.z), { tono: 0x9ad0e0, aspero: 0.05, brillo: 0.7 });
  }
};
export const tarro: Pieza = (o, p, t, _i, azar) => {
  const dentro: Acabado = { tono: de([0x4fd89a, 0xff9a4a, 0x6aa8ff, 0xd86ac0, 0xe8d84a], azar()), aspero: 0.08, brillo: 0.75 };
  torno(o, en([[0.13, 0.52], [0.15, 0.48], [0.15, 0.02], [0.13, 0]], t), dentro, p, 12);
  torno(o, en([[0, 0.72], [0.03, 0.7], [0.04, 0.64], [0.03, 0.6], [0.15, 0.58], [0.155, 0.52]], t), LATON, p, 12);
};
const pecera: Pieza = (o, p, t, i, azar) => {
  const [w, h] = [t * 0.85, t * 0.6];
  caja(o, p, w, h, t * 0.3, { tono: de([0x1c6aa8, 0x14808a, 0x2a4ab8], azar()), aspero: 0.05, brillo: 0.85 });
  for (const y of [0, h]) caja(o, mas(p, 0, y - 0.01), w + 0.03, 0.03, t * 0.33, HIERRO);
  for (let k = 0; k < 3; k++) {
    const q = mas(p, (azar() - 0.5) * w * 0.7, h * (0.25 + 0.22 * k), t * 0.16);
    const escama: Acabado = { tono: de([0xffa03a, 0xff5a5a, 0xffe08a, 0xd0f0ff], azar()), brillo: 1.3 };
    const s = (i + k) % 2 ? 1 : -1;
    o.poner('macizo', new THREE.SphereGeometry(t * 0.07, 8, 5).scale(1.3, 0.7, 0.3).translate(q.x, q.y, q.z), escama);
    o.poner('macizo', new THREE.CircleGeometry(t * 0.06, 3).rotateZ(s > 0 ? Math.PI : 0).translate(q.x - s * t * 0.1, q.y, q.z), escama);
  }
};
const rollo: Pieza = (o, p, t, _i, azar) => {
  for (const [x, y] of [[-0.17, 0.12], [0.1, 0.12], [-0.03, 0.34]]) {
    const q = mas(p, x * t, y * t);
    o.poner('macizo', new THREE.CylinderGeometry(t * 0.12, t * 0.12, t * 0.5, trozos(14, 7)).rotateX(Math.PI / 2).translate(q.x, q.y, q.z), laca(de([...JOYA, ...CLARO], azar()), 0.75));
  }
};
const bombones: Pieza = (o, p, t, i, azar) => {
  if (i % 2) return tarro(o, p, t, i, azar);
  caja(o, p, t * 0.5, t * 0.1, t * 0.36, laca(de([0x7a1f34, 0xd8a8b0, 0x3a2a4a], azar()), 0.3));
  for (let k = 0; k < 8; k++) bola(o, mas(p, ((k % 4) - 1.5) * t * 0.11, t * 0.12, (k < 4 ? -1 : 1) * t * 0.08), t * 0.045, laca(de([0x4a2414, 0xe8d0b0, 0x7a3a20, 0xd86a80], azar()), 0.2), 'macizo', 6);
};
const mascara: Pieza = (o, p, t, i, azar) => {
  const cara = laca(de([0xf0e8dc, 0x8a1f34, 0x1f3a6a, 0xc89a3a, 0x24242a], azar()), 0.15);
  palo(o, p, mas(p, 0, t * 0.3), 0.012, LATON);
  const q = mas(p, 0, t * 0.48);
  o.poner('macizo', new THREE.SphereGeometry(t * 0.22, trozos(14, 9), trozos(10, 6), 0, Math.PI).scale(0.85, 1.15, 0.5).translate(q.x, q.y, q.z), cara);
  for (const s of [-1, 1]) {
    o.poner('macizo', new THREE.CircleGeometry(t * 0.045, 8).scale(1.4, 0.7, 1).rotateZ(s * 0.25).translate(q.x + s * t * 0.08, q.y + t * 0.05, q.z + t * 0.112), laca(0x08080a, 0.5));
    if (i % 2) o.tubo([mas(q, s * t * 0.1, t * 0.2), mas(q, s * t * 0.26, t * 0.36), mas(q, s * t * 0.38, t * 0.26)], (k) => t * 0.035 * (1 - k * 0.7), ORO, { lados: 6, pasos: 7 });
  }
  aro(o, mas(q, 0, t * 0.24, t * 0.03), t * 0.03, t * 0.014, ORO);
};
const paraguas = (o: Obra, p: THREE.Vector3, r: number, tono: number, otro: number) => {
  // Ocho gajos de dos colores, por dentro y por fuera.
  for (let k = 0; k < 8; k++) for (const cara of [1, -1]) {
    const gajo = new THREE.SphereGeometry(r, BASTO ? 1 : 3, trozos(6, 3), (k / 8) * 2 * Math.PI, Math.PI / 4, 0, 1.15).scale(1, 0.72, 1);
    if (cara < 0) for (let i = 0; i < gajo.attributes.normal.count; i++) gajo.attributes.normal.setXYZ(i, -gajo.attributes.normal.getX(i), -gajo.attributes.normal.getY(i), -gajo.attributes.normal.getZ(i));
    o.poner('macizo', gajo.translate(p.x, p.y - r * 0.5, p.z), { tono: k % 2 ? tono : otro, aspero: 0.5, brillo: 0.12 });
  }
  palo(o, mas(p, 0, r * 0.32), mas(p, 0, -r * 0.75), 0.012, LATON);
};
const paragueroLleno: Pieza = (o, p, t, _i, azar) => {
  torno(o, en([[0.17, 0.42], [0.15, 0.04], [0.17, 0]], t), BRONCE, p, 12);
  for (let k = 0; k < 4; k++) {
    const g = k * 1.6;
    o.tubo([mas(p, Math.cos(g) * 0.05 * t, t * 0.1, Math.sin(g) * 0.05 * t), mas(p, Math.cos(g) * 0.13 * t, t * 0.72, Math.sin(g) * 0.13 * t)], (q) => t * (0.02 + 0.03 * q), laca(de(JOYA, azar()), 0.5), { lados: 6, pasos: 3 });
  }
};
const camara: Pieza = (o, p, t, i, azar) => {
  const cuero = laca(de([0x1c1a1a, 0x4a2c1c, 0x24343a], azar()), 0.6);
  if (i % 3 === 0) for (const g of [0.4, 2.5, 4.6]) palo(o, mas(p, 0, t * 0.55), mas(p, Math.cos(g) * t * 0.24, 0, Math.sin(g) * t * 0.18), 0.012, NOGAL);
  const q = i % 3 === 0 ? mas(p, 0, t * 0.55) : p;
  caja(o, q, t * 0.42, t * 0.28, t * 0.18, cuero);
  caja(o, mas(q, 0, t * 0.28), t * 0.38, t * 0.05, t * 0.15, LATON);
  o.poner('macizo', new THREE.CylinderGeometry(t * 0.1, t * 0.11, t * 0.16, trozos(16, 8)).rotateX(Math.PI / 2).translate(q.x, q.y + t * 0.14, q.z + t * 0.14), LATON);
  o.poner('macizo', new THREE.CircleGeometry(t * 0.075, 14).translate(q.x, q.y + t * 0.14, q.z + t * 0.222), { tono: 0x4a6ad8, metal: 0.4, aspero: 0.03, brillo: 0.6 });
};
const fruta: Pieza = (o, p, t, _i, azar) => {
  caja(o, p, t * 0.62, t * 0.16, t * 0.42, laca(0x8a6238, 0.7));
  const tono = de([0xd8302c, 0xe88a1c, 0x7ab02c, 0xe8c83a, 0x6a2a5a], azar());
  for (let k = 0; k < (BASTO ? 6 : 12); k++) bola(o, mas(p, (((k * 5) % 4) - 1.5) * t * 0.14, t * (0.18 + (k > 7 ? 0.08 : 0)), ((k % 3) - 1) * t * 0.12), t * 0.075, laca(tono, 0.3), 'macizo', 7);
};
export const barril: Pieza = (o, p, t) => {
  torno(o, en([[0, 0.6], [0.2, 0.6], [0.25, 0.44], [0.27, 0.3], [0.25, 0.16], [0.2, 0]], t), laca(0x6a4224, 0.6), p, 16);
  for (const [r, y] of [[0.225, 0.53], [0.268, 0.38], [0.268, 0.2], [0.225, 0.06]]) torno(o, en([[r, y + 0.025], [r + 0.008, y + 0.012], [r, y]], t), HIERRO, p, 16);
};
const maleta: Pieza = (o, p, t, _i, azar) => {
  let y = 0;
  for (let k = 0; k < 3; k++) {
    const [w, h] = [t * (0.72 - k * 0.1), t * (0.22 - k * 0.03)];
    const q = mas(p, (azar() - 0.5) * 0.05, y);
    caja(o, q, w, h, t * 0.42, laca(de([0x6a3a20, 0x9a7038, 0x2c4a4a, 0x7a2430], azar()), 0.45));
    for (const s of [-1, 1]) caja(o, mas(q, s * w * 0.3, 0, 0.004), 0.035, h, t * 0.42, LATON);
    y += h + 0.008;
  }
};
const globoMundo: Pieza = (o, p, t, _i, azar) => {
  torno(o, en([[0.02, 0.2], [0.03, 0.06], [0.14, 0.02], [0.15, 0]], t), LATON, p, 12);
  bola(o, mas(p, 0, t * 0.42), t * 0.2, { tono: de([0x2a6a9a, 0xb89a5a, 0x2a7a6a], azar()), aspero: 0.25, brillo: 0.3 }, 'macizo', 16);
  aro(o, mas(p, 0, t * 0.42), t * 0.235, t * 0.013, LATON, 0, 0.5);
};
const radio: Pieza = (o, p, t, i, azar) => {
  const madera = laca(de([0x6a3a1c, 0x8a5a2c, 0x3a2418], azar()), 0.18);
  const [w, h] = [t * 0.56, t * (i % 2 ? 0.4 : 0.6)];
  caja(o, p, w, h - (i % 2 ? 0 : w / 2), t * 0.28, madera);
  if (!(i % 2)) o.poner('macizo', new THREE.CylinderGeometry(w / 2, w / 2, t * 0.28, trozos(20, 10), 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(p.x, p.y + h - w / 2, p.z), madera);
  o.poner('macizo', new THREE.CircleGeometry(t * 0.13, 16).translate(p.x, p.y + h * 0.58, p.z + t * 0.145), { tono: 0xd8b070, aspero: 0.7, brillo: 0.3 });
  caja(o, mas(p, 0, h * 0.16, t * 0.13), w * 0.6, t * 0.07, 0.03, { tono: 0xffc060, brillo: 2.2 });
  for (const s of [-1, 1]) bola(o, mas(p, s * w * 0.38, h * 0.2, t * 0.15), t * 0.03, LATON, 'macizo', 7);
};
export const jarron: Pieza = (o, p, t, i, azar) => {
  const perfiles: Par[][] = [
    [[0.09, 0.8], [0.06, 0.7], [0.07, 0.6], [0.22, 0.42], [0.2, 0.2], [0.09, 0.03], [0.1, 0]],
    [[0.16, 0.6], [0.08, 0.5], [0.1, 0.42], [0.18, 0.2], [0.12, 0]],
    [[0.05, 0.9], [0.04, 0.55], [0.12, 0.4], [0.2, 0.22], [0.12, 0.02], [0.13, 0]],
  ];
  const tono = de([0x1f4a8a, 0xc8482c, 0x2a7a6a, 0xe8e0d0, 0x7a2a5a, 0xd0a03a], azar());
  torno(o, en(perfiles[i % 3], t), laca(tono, 0.07), p, 16);
  const r = [0.222, 0.182, 0.202][i % 3];
  torno(o, en([[r, 0.27], [r + 0.004, 0.24], [r, 0.2]], t), ORO, p, 16);
};
const vela: Pieza = (o, p, t, i) => {
  for (const [x, h] of [[-0.14, 0.34], [0, 0.52], [0.14, 0.26]]) {
    const q = mas(p, x * t, 0, (i % 2 ? 0.05 : -0.03) * t);
    torno(o, en([[0, h], [0.045, h], [0.05, 0.03], [0.09, 0.02], [0.09, 0]], t), laca([0xf0e4cc, 0xd8a890, 0xa8b8a0][i % 3], 0.6), q, 9);
    o.poner('macizo', new THREE.SphereGeometry(t * 0.022, 6, 5).scale(1, 2.1, 1).translate(q.x, q.y + t * (h + 0.05), q.z), { tono: 0xffb050, brillo: 5 });
  }
};
const jaula: Pieza = (o, p, t, _i, azar) => {
  torno(o, en([[0.21, 0.04], [0.23, 0.02], [0.23, 0]], t), LATON, p, 14);
  for (let k = 0; k < (BASTO ? 6 : 12); k++) {
    const g = (k / (BASTO ? 6 : 12)) * 2 * Math.PI;
    o.tubo([[0.21, 0.02], [0.21, 0.42], [0.15, 0.6], [0, 0.7]].map(([r, y]) => mas(p, Math.cos(g) * r * t, y * t, Math.sin(g) * r * t)), 0.006, LATON, { lados: 3, pasos: 8 });
  }
  aro(o, mas(p, 0, t * 0.75), t * 0.04, 0.007, LATON);
  const pluma = laca(de([0xffc83a, 0x4ab8e8, 0xe85a4a, 0x7ad86a], azar()), 0.6);
  bola(o, mas(p, 0, t * 0.28), t * 0.07, { ...pluma, brillo: 0.4 }, 'macizo', 8);
  bola(o, mas(p, t * 0.05, t * 0.37), t * 0.045, { ...pluma, brillo: 0.4 }, 'macizo', 7);
};
const ajedrez: Pieza = (o, p, t, i) => {
  const color = laca(i % 2 ? 0xe8dcc4 : 0x2a1a18, 0.15);
  const cabeza: Par[] = i % 3 ? [[0, 0.62], [0.09, 0.58], [0.1, 0.5], [0.05, 0.42]] : [[0, 0.72], [0.02, 0.7], [0.03, 0.64], [0.11, 0.6], [0.06, 0.45]];
  torno(o, en([...cabeza, [0.09, 0.4], [0.05, 0.37], [0.07, 0.15], [0.14, 0.1], [0.15, 0]], t), color, p, 14);
};
const llave: Pieza = (o, p, t, i) => {
  const metal = i % 2 ? ORO : BRONCE;
  torno(o, en([[0.02, 0.1], [0.12, 0.02], [0.13, 0]], t), NOGAL, p, 10);
  palo(o, mas(p, 0, t * 0.08), mas(p, 0, t * 0.55), t * 0.025, metal);
  aro(o, mas(p, 0, t * 0.68), t * 0.12, t * 0.025, metal);
  for (const y of [0.14, 0.24]) caja(o, mas(p, t * 0.07, t * y), t * 0.13, t * 0.05, t * 0.04, metal);
};
export const maqueta: Pieza = (o, p, t, _i, azar) => {
  // Un velero.
  torno(o, en([[0.03, 0.1], [0.1, 0.02], [0.11, 0]], t), NOGAL, p, 8);
  o.poner('macizo', new THREE.SphereGeometry(t * 0.28, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.45, 0.3).translate(p.x, p.y + t * 0.24, p.z), laca(de([0x6a3a1c, 0x24485a, 0x7a1f28], azar()), 0.2));
  caja(o, mas(p, 0, t * 0.235), t * 0.52, t * 0.015, t * 0.15, LATON);
  palo(o, mas(p, 0, t * 0.24), mas(p, 0, t * 0.85), t * 0.012, LATON);
  for (const s of [-1, 1]) {
    const f = new THREE.BufferGeometry();
    const q = [0, 0.32, 0, 0, 0.82, 0, s * (s > 0 ? 0.24 : 0.18), 0.32, 0.03].map((n, k) => n * t + [p.x + s * 0.01, p.y, p.z][k % 3]);
    f.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
    f.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    o.poner('macizo', f, { tono: 0xf0e4cc, aspero: 0.8, brillo: 0.25 });
  }
};
const engranada: Pieza = (o, p, t, i) => reloj(o, mas(p, 0, t * 0.35), t * (0.24 + (i % 3) * 0.05));
export const planta: Pieza = (o, p, t, _i, azar) => maceta(o, p, t * 1.5, azar);
const montonLibros: Pieza = (o, p, _t, i, azar) => pila(o, p, 4 + (i % 4), azar);

// --- Lo de en medio ---

export const isla: (sobre: Pieza, alto?: number, cuantos?: number) => Pieza = (sobre, alto = 0.75, cuantos = 5) => (o, p, t, i, azar) => {
  mostrador(o, p.x, p.z, t * 1.15, 0.45, alto);
  for (let k = 0; k < cuantos; k++) sobre(o, mas(p, ((k + 0.5) / cuantos - 0.5) * t * 1.8, alto, 0.1 + (k % 2) * 0.12), 0.42, k + i, azar);
};
export const fila: (cual: Pieza, talla: number, cuantos: number, ancho?: number) => Pieza = (cual, talla, cuantos, ancho = 2.4) => (o, p, t, i, azar) => {
  for (let k = 0; k < cuantos; k++) cual(o, mas(p, ((k + 0.5) / cuantos - 0.5) * ancho * t, 0, (k % 2) * 0.3), talla, k + i, azar);
};
const sillones: Pieza = (o, p, t, i) => {
  for (const s of [-1, 1]) butaca(o, p.x + s * t * 0.85, p.y, p.z, -s * 0.7, [0x7a2a34, 0x2a5a5a, 0xa87a2c, 0x4a3a6a][i % 4]);
  torno(o, [[0, 0.5], [0.32, 0.5], [0.34, 0.47], [0.05, 0.45], [0.03, 0.1], [0.2, 0.02], [0.2, 0]], NOGAL, p, 18);
  luzPequena(o, mas(p, 0, 0.5), 0.55, 0, () => 0.1);
};
const barberia: Pieza = (o, p, t) => {
  for (const s of [-1, 1]) {
    const q = mas(p, s * t * 0.75, 0);
    torno(o, [[0.05, 0.5], [0.05, 0.12], [0.26, 0.04], [0.27, 0]], LATON, q, 16);
    caja(o, mas(q, 0, 0.5), 0.52, 0.12, 0.5, laca(0x6a1c24, 0.25));
    caja(o, mas(q, 0, 0.6, -0.24), 0.48, 0.66, 0.1, laca(0x6a1c24, 0.25));
    for (const k of [-1, 1]) caja(o, mas(q, k * 0.29, 0.72), 0.07, 0.05, 0.42, LATON);
    // El espejo con sus bombillas.
    o.poner('macizo', new THREE.CircleGeometry(0.42, trozos(28, 14)).scale(1, 1.3, 1).translate(q.x, 1.75, p.z - 1.2), { tono: 0xa8b8c8, metal: 1, aspero: 0.04 });
    for (let k = 0; k < 9; k++) bola(o, v(q.x + Math.cos((k / 9) * 6.283) * 0.48, 1.75 + Math.sin((k / 9) * 6.283) * 0.62, p.z - 1.18), 0.035, { ...LUZ, brillo: 4 }, 'macizo', 6);
  }
};
const barra: Pieza = (o, p, t, i, azar) => {
  mostrador(o, p.x, p.z - 0.4, t * 1.25, 0.4, 1.05);
  for (let k = 0; k < 4; k++) {
    const q = mas(p, (k - 1.5) * t * 0.6, 0, 0.4);
    torno(o, [[0, 0.74], [0.17, 0.74], [0.18, 0.7], [0.03, 0.66], [0.025, 0.06], [0.18, 0.02], [0.19, 0]], k % 2 ? LATON : BRONCE, q, 14);
    botella(o, mas(p, (k - 1.5) * t * 0.5, 1.05, -0.3), 0.4, k + i, azar);
  }
};
const cafetera: Pieza = (o, p, t, i, azar) => {
  isla(taza, 0.95, 4)(o, p, t, i, azar);
  const q = mas(p, 0, 0.95, -0.2);
  torno(o, [[0, 0.78], [0.03, 0.74], [0.04, 0.68], [0.16, 0.62], [0.2, 0.5], [0.2, 0.12], [0.26, 0.06], [0.26, 0]], { ...LATON, aspero: 0.12 }, q, 22);
  for (const s of [-1, 1]) o.tubo([mas(q, s * 0.18, 0.3), mas(q, s * 0.3, 0.3, 0.05), mas(q, s * 0.3, 0.18, 0.07)], 0.018, HIERRO, { lados: 5, pasos: 6 });
};
const acuarioGrande: Pieza = (o, p, t, i, azar) => {
  caja(o, mas(p, 0, 0, -0.1), t * 2.1, 0.6, 0.6, NOGAL);
  pecera(o, mas(p, 0, 0.6), t * 2.2, i, azar);
};
const caballete: Pieza = (o, p, t, i, azar) => {
  for (const s of [-1, 1]) {
    const q = mas(p, s * t * 0.7, 0, s * 0.15);
    for (const k of [-1, 1]) palo(o, mas(q, 0, 1.75), mas(q, k * 0.35, 0, 0.1), 0.02, NOGAL);
    palo(o, mas(q, 0, 1.7, -0.05), mas(q, 0, 0, -0.5), 0.02, NOGAL);
    cuadro(o, mas(q, 0, 0.62, 0.08), 1.05, i + (s > 0 ? 1 : 0), azar);
  }
};
export const caballito: Pieza = (o, p, t, i, azar) => {
  const pinta = laca([0xe8dcc8, 0x9a3a2c, 0x3a5a7a][i % 3], 0.3);
  const pone = (a: number, b: number, c = 0) => mas(p, a * t, b * t, c * t);
  o.tubo([pone(-0.42, 0.62), pone(-0.1, 0.56), pone(0.26, 0.62), pone(0.42, 0.9), pone(0.5, 1.02)], (k) => t * (0.15 - k * 0.07), pinta, { lados: 9, pasos: 14 });
  o.tubo([pone(0.44, 1.02), pone(0.56, 0.98), pone(0.68, 0.86)], (k) => t * (0.085 - k * 0.035), pinta, { lados: 8, pasos: 5 });
  for (const [a, b] of [[-0.36, -0.44], [0.22, 0.34]]) for (const s of [-1, 1]) palo(o, pone(a, 0.55, s * 0.08), pone(b, 0.12, s * 0.13), t * 0.035, pinta);
  for (const s of [-1, 1]) o.tubo([pone(-0.75, 0.2, s * 0.13), pone(-0.35, 0.06, s * 0.13), pone(0.3, 0.06, s * 0.13), pone(0.72, 0.2, s * 0.13)], t * 0.03, laca(0x8a1f24, 0.2), { lados: 6, pasos: 12 });
  caja(o, pone(-0.05, 0.66), t * 0.3, t * 0.06, t * 0.28, laca(0x8a1f24, 0.4));
  osito(o, mas(p, -t * 1.1, 0), 0.9, i, azar);
  cubos(o, mas(p, t * 1.15, 0), 0.8, i, azar);
};
const pianoDeBotes: Pieza = (o, p, t, i, azar) => {
  caja(o, mas(p, 0, 0, -0.2), t * 2.2, 0.9, 0.5, NOGAL);
  for (let y = 0; y < 3; y++) for (let k = 0; k < 6; k++) {
    const q = mas(p, (k - 2.5) * t * 0.36, 0.08 + y * 0.27, 0.052);
    caja(o, q, t * 0.33, 0.24, 0.02, laca(0x7a5030, 0.3));
    bola(o, mas(q, 0, 0.12, 0.02), 0.018, LATON, 'macizo', 6);
  }
  for (let k = 0; k < 4; k++) tarro(o, mas(p, (k - 1.5) * t * 0.5, 0.9, -0.1), 0.6, k + i, azar);
};
const botellero: Pieza = (o, p, t, i, azar) => {
  fila(barril, 1.05, 3, 1.9)(o, p, t, i, azar);
  for (let k = 0; k < 3; k++) botella(o, mas(p, (k - 1) * t * 0.63, 0.63, (k % 2) * 0.3), 0.5, k, azar);
};

// --- Los dibujos de neón ---

export const giro = (r: number, [x, y]: Par = [0, 0], a = 0, b = Math.PI * 2, n = 14): Par[] => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(a + ((b - a) * i) / n) * r, y + Math.sin(a + ((b - a) * i) / n) * r] as const);
/** Tres luces y sus vecinas: cálida, azul y lila. */
export const [ROSA, AMBAR, AZUL, VERDE, LILA, ROJO, BLANCO, MENTA] = [0xd8a8d8, 0xffb75e, 0x6cc4f0, 0x8ed4d0, 0xb09cf0, 0xff9a5a, 0xffe6c4, 0x7cc8e0];
export const trazos = (...lineas: readonly (readonly [readonly Par[], number, number?])[]): Neon => (linea) => lineas.forEach(([p, t, g]) => linea(p, t, g));
export const recta = (a: Par, b: Par): Par[] => [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b];
const NEON = {
  sombrero: trazos([[[-0.2, -0.16], [-0.18, 0.1], [-0.2, 0.34], [0, 0.31], [0.2, 0.34], [0.18, 0.1], [0.2, -0.16]], LILA, 0.014], [[[-0.38, -0.12], [-0.3, -0.22], [0, -0.25], [0.3, -0.22], [0.38, -0.12]], LILA, 0.014], [recta([-0.18, -0.06], [0.18, -0.06]), ROJO]),
  tacon: trazos([[[-0.27, 0.22], [-0.12, 0.13], [0.06, -0.06], [0.24, -0.15], [0.36, -0.17], [0.38, -0.24], [0.14, -0.24], [-0.06, -0.12], [-0.19, -0.02], [-0.25, -0.24]], ROSA, 0.015], [[[-0.25, -0.24], [-0.29, 0], [-0.27, 0.22]], ROSA]),
  diamante: trazos([[[-0.34, 0.1], [-0.2, 0.28], [0, 0.28], [0.2, 0.28], [0.34, 0.1], [0.17, -0.14], [0, -0.36], [-0.17, -0.14], [-0.34, 0.1]], AZUL, 0.014], [recta([-0.34, 0.1], [0.34, 0.1]), AZUL], [[[-0.12, 0.1], [0, 0.28], [0.12, 0.1], [0, -0.36], [-0.12, 0.1]], BLANCO, 0.009]),
  cafe: trazos([[[-0.27, 0.06], [-0.24, -0.16], [-0.12, -0.28], [0.12, -0.28], [0.24, -0.16], [0.27, 0.06], [-0.27, 0.06]], AMBAR, 0.014], [giro(0.1, [0.31, -0.08], 1.7, -1.7, 8), AMBAR], ...[-0.13, 0, 0.13].map((x) => [[[x, 0.16], [x + 0.05, 0.25], [x - 0.03, 0.35], [x + 0.03, 0.46]] as Par[], BLANCO, 0.009] as const), [recta([-0.34, -0.38], [0.34, -0.38]), AMBAR]),
  copa: trazos([[[-0.32, 0.32], [-0.16, 0.14], [0, -0.04], [0.16, 0.14], [0.32, 0.32], [0, 0.33], [-0.32, 0.32]], AZUL, 0.014], [recta([0, -0.04], [0, -0.42]), AZUL], [recta([-0.18, -0.43], [0.18, -0.43]), AZUL], [giro(0.06, [0.05, 0.2]), ROJO], [recta([-0.02, 0.1], [0.2, 0.5]), AMBAR, 0.009]),
  tijeras: trazos([recta([-0.1, -0.18], [0.16, 0.46]), BLANCO], [recta([0.1, -0.18], [-0.16, 0.46]), BLANCO], [giro(0.13, [-0.17, -0.3]), ROJO, 0.015], [giro(0.13, [0.17, -0.3]), AZUL, 0.015]),
  bombilla: trazos([[[-0.1, -0.16], [-0.13, 0], [-0.25, 0.16], [-0.17, 0.37], [0, 0.44], [0.17, 0.37], [0.25, 0.16], [0.13, 0], [0.1, -0.16]], AMBAR, 0.015], [[[-0.06, -0.14], [-0.08, 0.14], [0, 0.06], [0.08, 0.14], [0.06, -0.14]], BLANCO, 0.009], ...[-0.22, -0.29, -0.36].map((y) => [recta([-0.1, y], [0.1, y]), AZUL] as const)),
  cometa: trazos([[[0, 0.5], [0.2, 0.2], [0, -0.14], [-0.2, 0.2], [0, 0.5]], ROJO, 0.014], [recta([0, 0.5], [0, -0.14]), AMBAR, 0.009], [recta([-0.2, 0.2], [0.2, 0.2]), AMBAR, 0.009], [[[0, -0.14], [0.1, -0.26], [-0.08, -0.38], [0.06, -0.56]], AZUL]),
  tetera: trazos([[[-0.13, 0.18], [-0.26, 0], [-0.2, -0.24], [0, -0.28], [0.2, -0.24], [0.26, 0], [0.13, 0.18], [-0.13, 0.18]], MENTA, 0.014], [[[0.24, -0.1], [0.34, 0.02], [0.4, 0.18]], MENTA], [giro(0.13, [-0.29, 0], 1, 5.3, 8), MENTA], [giro(0.045, [0, 0.25]), ROSA]),
  paleta: trazos([[[0.1, -0.3], [-0.22, -0.26], [-0.36, 0.02], [-0.2, 0.28], [0.12, 0.32], [0.35, 0.12], [0.3, -0.08], [0.12, -0.08], [0.1, -0.3]], BLANCO, 0.014], ...([[-0.18, 0.06, ROJO], [-0.06, 0.18, AMBAR], [0.13, 0.18, AZUL], [-0.14, -0.13, VERDE]] as const).map(([x, y, c]) => [giro(0.04, [x, y], 0, 6.28, 8), c] as const)),
  vestido: trazos([[[-0.1, 0.46], [-0.12, 0.28], [-0.07, 0.12], [-0.16, -0.12], [-0.3, -0.46], [0, -0.5], [0.3, -0.46], [0.16, -0.12], [0.07, 0.12], [0.12, 0.28], [0.1, 0.46]], ROSA, 0.014], [[[-0.1, 0.46], [0, 0.34], [0.1, 0.46]], ROSA], [recta([-0.08, 0.12], [0.08, 0.12]), AMBAR]),
  gafas: trazos([giro(0.16, [-0.2, 0]), AZUL, 0.016], [giro(0.16, [0.2, 0]), AZUL, 0.016], [[[-0.05, 0.04], [0, 0.09], [0.05, 0.04]], AZUL], [[[-0.26, 0.05], [-0.2, 0.09]], BLANCO, 0.009], [[[0.14, 0.05], [0.2, 0.09]], BLANCO, 0.009]),
  mortero: trazos([[[-0.27, 0.08], [-0.22, -0.16], [-0.1, -0.28], [0.1, -0.28], [0.22, -0.16], [0.27, 0.08], [-0.27, 0.08]], VERDE, 0.014], [recta([-0.17, -0.38], [0.17, -0.38]), VERDE], [recta([0.02, 0.08], [0.24, 0.48]), BLANCO, 0.015], [[[-0.15, 0.2], [-0.12, 0.36], [-0.22, 0.46]], VERDE, 0.009]),
  pez: trazos([[[-0.18, 0], [0.02, 0.18], [0.26, 0.1], [0.37, 0], [0.26, -0.1], [0.02, -0.18], [-0.18, 0], [-0.36, 0.17], [-0.32, 0], [-0.36, -0.17], [-0.18, 0]], AMBAR, 0.014], [giro(0.025, [0.23, 0.03], 0, 6.28, 6), BLANCO], ...[[0.2, 0.34, 0.05], [0.08, 0.46, 0.035]].map(([x, y, r]) => [giro(r, [x, y], 0, 6.28, 8), AZUL, 0.009] as const)),
  sillon: trazos([[[-0.22, -0.06], [-0.24, 0.24], [-0.1, 0.38], [0.1, 0.38], [0.24, 0.24], [0.22, -0.06]], ROJO, 0.014], [[[-0.22, 0.04], [-0.35, 0.06], [-0.33, -0.24], [0.33, -0.24], [0.35, 0.06], [0.22, 0.04]], ROJO, 0.014], [recta([-0.22, -0.06], [0.22, -0.06]), AMBAR], ...[-1, 1].map((s) => [recta([s * 0.25, -0.24], [s * 0.28, -0.38]), AMBAR] as const)),
  carrete: trazos([recta([-0.18, 0.26], [0.18, 0.26]), AMBAR, 0.015], [recta([-0.18, -0.26], [0.18, -0.26]), AMBAR, 0.015], ...[0.17, 0.07, -0.03, -0.13].map((y) => [recta([-0.12, y], [0.12, y - 0.05]), ROSA] as const), [[[0.12, -0.18], [0.27, -0.28], [0.3, 0.05], [0.24, 0.48]], ROSA, 0.009], [recta([0.24, 0.48], [0.3, 0.24]), BLANCO, 0.014]),
  caramelo: trazos([giro(0.17), ROSA, 0.015], [[[-0.1, -0.12], [0, 0], [0.1, 0.12]], BLANCO], ...[-1, 1].map((s) => [[[s * 0.17, 0], [s * 0.38, 0.14], [s * 0.33, 0], [s * 0.38, -0.14], [s * 0.17, 0]] as Par[], AMBAR, 0.013] as const)),
  mascara: trazos([[[0, 0.1], [0.2, 0.2], [0.37, 0.16], [0.32, -0.08], [0.16, -0.17], [0, -0.05], [-0.16, -0.17], [-0.32, -0.08], [-0.37, 0.16], [-0.2, 0.2], [0, 0.1]], LILA, 0.015], ...[-1, 1].map((s) => [giro(0.065, [s * 0.18, 0.02], 0, 6.28, 8), AMBAR] as const), ...[-1, 0, 1].map((s) => [[[s * 0.03, 0.2], [s * 0.12, 0.38], [s * 0.2, 0.5]] as Par[], ROSA] as const)),
  paraguas: trazos([[[-0.36, 0.06], [-0.26, 0.3], [0, 0.42], [0.26, 0.3], [0.36, 0.06], [0.18, 0.12], [0, 0.05], [-0.18, 0.12], [-0.36, 0.06]], AZUL, 0.015], [[[0, 0.46], [0, 0], [0, -0.34], [0.07, -0.43], [0.14, -0.34]], AMBAR], [recta([-0.3, -0.12], [-0.34, -0.24]), BLANCO, 0.009], [recta([0.26, -0.08], [0.22, -0.2]), BLANCO, 0.009]),
  camara: trazos([[[-0.35, 0.15], [-0.35, -0.22], [0.35, -0.22], [0.35, 0.15], [0.16, 0.16], [0.1, 0.26], [-0.1, 0.26], [-0.16, 0.16], [-0.35, 0.15]], BLANCO, 0.014], [giro(0.14, [0, -0.03]), AZUL, 0.014], [giro(0.06, [0, -0.03], 0, 6.28, 8), AZUL, 0.009]),
  manzana: trazos([[[0, 0.17], [0.16, 0.24], [0.29, 0.08], [0.22, -0.2], [0.07, -0.33], [0, -0.29], [-0.07, -0.33], [-0.22, -0.2], [-0.29, 0.08], [-0.16, 0.24], [0, 0.17]], ROJO, 0.015], [[[0, 0.17], [0.02, 0.3], [0.08, 0.4]], AMBAR], [[[0.05, 0.32], [0.18, 0.44], [0.29, 0.38], [0.17, 0.3], [0.05, 0.32]], VERDE]),
  uvas: trazos(...[[-0.18, 0.12], [0, 0.12], [0.18, 0.12], [-0.09, -0.04], [0.09, -0.04], [0, -0.2]].map((c) => [giro(0.08, c as unknown as Par, 0, 6.28, 9), LILA] as const), [[[0, 0.2], [0.02, 0.34], [-0.05, 0.46]], AMBAR], [[[0.02, 0.32], [0.16, 0.42], [0.28, 0.32], [0.16, 0.26], [0.02, 0.32]], VERDE]),
  brujula: trazos([giro(0.32, [0, 0], 0, 6.28, 18), AMBAR, 0.015], [[[0, 0.26], [0.06, 0], [0, -0.26], [-0.06, 0], [0, 0.26]], ROJO], [[[0.2, 0], [0, 0.05], [-0.2, 0], [0, -0.05], [0.2, 0]], AZUL, 0.009]),
  ondas: trazos([recta([0, -0.42], [0, 0.1]), AMBAR, 0.015], [[[-0.16, -0.42], [0, -0.08], [0.16, -0.42]], AMBAR], [giro(0.05, [0, 0.14], 0, 6.28, 8), ROJO], ...[0.16, 0.27, 0.38].flatMap((r) => [[giro(r, [0, 0.14], -0.7, 0.7, 7), AZUL, 0.01] as const, [giro(r, [0, 0.14], Math.PI - 0.7, Math.PI + 0.7, 7), AZUL, 0.01] as const])),
  jarron: trazos([[[-0.1, 0.4], [-0.06, 0.26], [-0.22, 0.04], [-0.18, -0.22], [-0.08, -0.38], [0.08, -0.38], [0.18, -0.22], [0.22, 0.04], [0.06, 0.26], [0.1, 0.4], [-0.1, 0.4]], AZUL, 0.014], [[[-0.21, 0.02], [-0.1, -0.05], [0, 0.02], [0.1, -0.05], [0.21, 0.02]], AMBAR]),
  llama: trazos([[[0, 0.46], [0.16, 0.24], [0.19, 0.06], [0.1, -0.08], [0, -0.11], [-0.1, -0.08], [-0.19, 0.06], [-0.1, 0.2], [0, 0.46]], AMBAR, 0.015], [[[0, 0.16], [0.07, 0.04], [0, -0.04], [-0.07, 0.04], [0, 0.16]], ROJO], [[[-0.1, -0.16], [-0.1, -0.46], [0.1, -0.46], [0.1, -0.16], [-0.1, -0.16]], BLANCO]),
  pajaro: trazos([[[-0.38, 0.06], [-0.2, 0.06], [-0.04, -0.14], [0.14, -0.12], [0.24, 0.06], [0.2, 0.22], [0.08, 0.24], [0.02, 0.1], [-0.2, 0.06]], AZUL, 0.014], [[[0.23, 0.18], [0.36, 0.14], [0.24, 0.1]], AMBAR], [[[-0.1, 0.06], [-0.18, 0.34], [0.05, 0.12]], MENTA], [recta([-0.3, -0.24], [0.34, -0.24]), VERDE]),
  peon: trazos([giro(0.13, [0, 0.27], -0.9, Math.PI + 0.9, 12), BLANCO, 0.015], [recta([-0.14, 0.14], [0.14, 0.14]), BLANCO], [[[-0.07, 0.13], [-0.09, -0.12], [-0.22, -0.3], [-0.22, -0.4], [0.22, -0.4], [0.22, -0.3], [0.09, -0.12], [0.07, 0.13]], BLANCO, 0.015]),
  llave: trazos([giro(0.15, [0, 0.3]), AMBAR, 0.016], [giro(0.06, [0, 0.3], 0, 6.28, 8), AMBAR, 0.009], [recta([0, 0.15], [0, -0.46]), AMBAR, 0.016], [[[0, -0.24], [0.14, -0.24], [0.14, -0.33], [0, -0.33]], AMBAR], [recta([0, -0.44], [0.13, -0.44]), AMBAR]),
  barco: trazos([[[-0.34, -0.16], [-0.22, -0.34], [0.22, -0.34], [0.34, -0.16], [-0.34, -0.16]], AMBAR, 0.014], [recta([0, -0.16], [0, 0.46]), AMBAR], [[[0.03, 0.42], [0.2, 0.16], [0.28, -0.08], [0.03, -0.08], [0.03, 0.42]], BLANCO], [[[-0.03, 0.36], [-0.14, 0.12], [-0.2, -0.08], [-0.03, -0.08], [-0.03, 0.36]], AZUL], [[[-0.4, -0.44], [-0.2, -0.4], [0, -0.45], [0.2, -0.4], [0.4, -0.44]], AZUL]),
  hoja: trazos([[[0, -0.44], [0.24, -0.1], [0.22, 0.2], [0, 0.46], [-0.22, 0.2], [-0.24, -0.1], [0, -0.44]], VERDE, 0.015], [recta([0, -0.54], [0, 0.3]), VERDE], ...[-0.14, 0.04, 0.2].map((y) => [[[-0.14, y + 0.09], [0, y - 0.04], [0.14, y + 0.09]] as Par[], MENTA, 0.009] as const)),
};

/** Cada oficio. El resto, en generos.ts. */
export const OFICIOS: readonly Oficio[] = [
  { neon: NEON.sombrero, tono: LILA, pared: 0x5a4a62, genero: [sombrero], centro: isla(sombrero, 0.8, 4) },
  { nombre: 'café', neon: NEON.cafe, tono: AMBAR, pared: 0x6a4a34, genero: [taza, tarro, taza], centro: cafetera, terraza: true },
  { neon: NEON.paraguas, tono: AZUL, pared: 0x3a5464, genero: [paragueroLleno], centro: fila(paragueroLleno, 1.3, 3), cuelga: (o, p, _t, i, azar) => paraguas(o, p, 0.52, de(JOYA, azar()), de(CLARO, azar() + i * 0.1)) },
  { nombre: 'acuario', neon: NEON.pez, tono: AMBAR, pared: 0x1c4450, genero: [pecera], centro: acuarioGrande },
  { neon: NEON.vestido, tono: ROSA, pared: 0x7a5a5e, genero: [rollo, sombrero], centro: fila(vestido, 1.7, 3) },
  { nombre: 'barbería', neon: NEON.tijeras, tono: BLANCO, pared: 0x4a5a52, genero: [botella, tarro], centro: barberia },
  { nombre: 'caramelos', neon: NEON.caramelo, tono: ROSA, pared: 0x8a5a68, genero: [tarro, bombones], centro: isla(bombones, 0.8, 5) },
  { nombre: 'lámparas', neon: NEON.bombilla, tono: AMBAR, pared: 0x3c3430, genero: [luzPequena], centro: fila(luzPequena, 1.3, 4), cuelga: (o, p, t, i, azar) => { palo(o, mas(p, 0, 0.6), p, 0.008, HIERRO); torno(o, en([[0.03, 0], [0.12, -0.08], [0.2, -0.22], [0.19, -0.26]], t * 1.6), { tono: de([0xffb45e, 0xff8a7a, 0x7ad8c8, 0xa89aff], azar() + i * 0.2), brillo: 2.2 }, p, 14); } },
  { neon: NEON.manzana, tono: ROJO, pared: 0x5a6a4a, genero: [fruta], centro: isla(fruta, 0.6, 3) },
  { neon: NEON.mascara, tono: LILA, pared: 0x4a2434, genero: [mascara], centro: isla(mascara, 0.9, 4) },
  { nombre: 'bar', neon: NEON.copa, tono: AZUL, pared: 0x24344a, genero: [botella, botella, botella], centro: barra },
  { neon: NEON.jarron, tono: AZUL, pared: 0x6a6254, genero: [jarron], centro: fila(jarron, 1.3, 3, 1.8) },
  { nombre: 'juguetes', neon: NEON.cometa, tono: ROJO, pared: 0x5a6a7a, genero: [osito, cubos, peonza, maqueta], centro: caballito },
  { neon: NEON.diamante, tono: AZUL, pared: 0x2a2a42, genero: [collar, sortija], centro: isla(collar, 0.85, 5) },
  { nombre: 'botica', neon: NEON.mortero, tono: VERDE, pared: 0x3a5444, genero: [tarro, botella], centro: pianoDeBotes },
  { neon: NEON.camara, tono: BLANCO, pared: 0x54483c, genero: [camara], centro: fila(camara, 1.9, 3) },
  { neon: NEON.tacon, tono: ROSA, pared: 0x6a4450, genero: [zapato], centro: isla(zapato, 0.6, 4) },
  { neon: NEON.brujula, tono: AMBAR, pared: 0x5a4a30, genero: [globoMundo, maleta, montonLibros], centro: fila(maleta, 1.2, 3) },
  { neon: NEON.tetera, tono: MENTA, pared: 0x4a625a, genero: [tetera, taza], centro: isla(tetera, 0.75, 4), terraza: true },
  { nombre: 'pájaros', neon: NEON.pajaro, tono: AZUL, pared: 0x5a6250, genero: [jaula, planta], centro: fila(jaula, 1.5, 3) },
  { nombre: 'muebles', neon: NEON.sillon, tono: ROJO, pared: 0x5e4838, genero: [luzPequena, jarron], centro: sillones },
  { neon: NEON.gafas, tono: AZUL, pared: 0x5a6468, genero: [gafas], centro: isla(gafas, 0.85, 5) },
  { nombre: 'vinos', neon: NEON.uvas, tono: LILA, pared: 0x4a3024, genero: [botella], centro: botellero, terraza: true },
  { neon: NEON.ondas, tono: AZUL, pared: 0x3e4650, genero: [radio], centro: isla(radio, 0.7, 3) },
  { nombre: 'arte', neon: NEON.paleta, tono: BLANCO, pared: 0x6e685e, genero: [cuadro], centro: caballete },
  { neon: NEON.llama, tono: AMBAR, pared: 0x3a2c2a, genero: [vela], centro: isla(vela, 0.7, 5) },
  { neon: NEON.carrete, tono: ROSA, pared: 0x5c5468, genero: [rollo], centro: fila(rollo, 1.4, 3, 2.1) },
  { neon: NEON.peon, tono: BLANCO, pared: 0x38302e, genero: [ajedrez, cubos], centro: isla(ajedrez, 0.75, 6) },
  { neon: NEON.llave, tono: AMBAR, pared: 0x4c4236, genero: [llave, engranada], centro: isla(llave, 0.85, 5) },
  { nombre: 'barcos', neon: NEON.barco, tono: AMBAR, pared: 0x2c4c5c, genero: [maqueta, globoMundo], centro: fila(maqueta, 1.7, 2, 2) },
  { neon: NEON.hoja, tono: VERDE, pared: 0x34503c, genero: [planta], centro: fila(planta, 1.1, 4) },
];

/** El local: paredes, baldas llenas al fondo, lo de en medio y la luz. `luz` 0 es cerrado: se adivina y ya. */
export function local(o: Obra, [u0, u1]: Tramo, alto: number, oficio: Oficio, semilla: number, luz: number) {
  if (oficio.interior) return oficio.interior(o, [u0, u1], alto, semilla, luz);
  const azar = dado(semilla);
  const [m, w, fondo] = [(u0 + u1) / 2, u1 - u0, 2.7];
  const f = Math.max(0.12, luz);
  const pared = laca(new THREE.Color(oficio.pared).lerp(new THREE.Color(0x4a3e34), 0.5).getHex(), 0.75);
  const madera = semilla % 3 ? NOGAL : laca(0x2c2a2c, 0.3);
  const focos = [[m, alto - 0.8, -1.3, 0xffd2a0, 6 * f], [u0 + w * 0.22, 1.7, -0.7, 0xffcb94, 2.4 * f], [u1 - w * 0.22, 1.7, -0.7, 0xffcb94, 2.4 * f]] as const;
  o.dentro(focos, () => {
    o.caja('macizo', [u0, u1], [0, 0.04], [-fondo, -0.1], { tono: semilla % 2 ? 0x7a6450 : 0xa89c8c, aspero: 0.15 });
    o.caja('macizo', [u0, u1], [alto - 0.04, alto], [-fondo, -0.1], laca(0x5a4a3a, 0.8));
    o.caja('macizo', [u0, u1], [0, alto], [-fondo - 0.08, -fondo], pared);
    for (const u of [u0, u1 - 0.04]) o.caja('macizo', [u, u + 0.04], [0, alto], [-fondo, -0.1], pared);
    const baldas = Math.min(4, Math.floor((alto - 1.2) / 0.62));
    const cuantos = Math.max(3, Math.round(w / (oficio.holgado?.paso ?? (BASTO ? 0.72 : 0.52))));
    for (let k = 0; k < baldas; k++) {
      const y = 0.95 + k * 0.62;
      o.caja('macizo', [u0 + 0.15, u1 - 0.15], [y - 0.035, y], [-fondo, -fondo + 0.42], madera);
      o.caja('macizo', [u0 + 0.15, u1 - 0.15], [y - 0.05, y - 0.035], [-fondo + 0.36, -fondo + 0.4], { ...LUZ, brillo: 1.6 * f });
      for (let i = 0; i < cuantos; i++) oficio.genero[(i + k) % oficio.genero.length](o, v(u0 + 0.35 + ((i + 0.5) * (w - 0.7)) / cuantos, y, -fondo + 0.22), oficio.holgado?.talla ?? 0.5 + azar() * 0.1, i + k * 2, azar);
    }
    // La tarima del escaparate, con lo mejor.
    const delante = Math.max(2, Math.round(w / 1.15));
    o.caja('macizo', [u0 + 0.05, u1 - 0.05], [0, 0.42], [-0.62, -0.12], madera);
    for (let i = 0; i < delante; i++) oficio.genero[(i + semilla) % oficio.genero.length](o, v(u0 + ((i + 0.5) * w) / delante, 0.42, -0.36), 0.62, i + semilla, azar);
    oficio.centro?.(o, v(m, 0.04, -1.4), Math.min(1.25, w / 4), semilla, azar);
    if (oficio.cuelga) for (let i = 0; i < Math.round(w / 1.1); i++) oficio.cuelga(o, v(u0 + ((i + 0.5) * w) / Math.round(w / 1.1), alto - 0.55 - (i % 2) * 0.25, -0.75 - (i % 2) * 0.4), 1, i, azar);
    else if (semilla % 2) lampara(o, v(m, alto - 0.04, -1.2), 0.42, f, 5);
    else for (let i = 0; i < 3; i++) bola(o, v(u0 + ((i + 0.5) * w) / 3, alto - 0.5, -1), 0.14, { tono: 0xffdcae, brillo: 3 * f }, 'macizo', 12);
  });
}
