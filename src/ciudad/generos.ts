/** Más oficios, para que en toda la vuelta no haya dos tiendas que vendan lo mismo. */
import * as THREE from 'three/webgpu';
import {
  AMBAR, aro, AZUL, BLANCO, caja, CLARO, de, en, fila, giro, isla, JOYA, laca, lamina, LILA, mas, MENTA, palo, recta, ROJO, ROSA, sitio, sobrio, trazos, VERDE, type Oficio, type Pieza,
} from './escaparates';
import { DISCOS, PORTADAS } from './materiales';
import { v, type Acabado, type Obra } from './obra';
import { BASTO, bola, BRONCE, HIERRO, LATON, mostrador, NOGAL, ORO, torno, trozos, type Par } from './rico';

const MIMBRE = laca(0x9a7444, 0.8);

const seta: Pieza = (o, p, t, i, azar) => {
  for (const [x, h, r] of i % 2 ? [[-0.12, 0.4, 0.17], [0.13, 0.26, 0.12]] : [[0, 0.5, 0.22], [0.2, 0.2, 0.09]]) {
    const q = mas(p, x * t, 0);
    torno(o, en([[0.035, h], [0.045, h * 0.5], [0.07, 0]], t), laca(0xe4d8c0, 0.7), q, 9);
    torno(o, en([[0, h + r * 0.75], [r * 0.6, h + r * 0.55], [r, h + 0.02], [r * 0.95, h - 0.02], [0.03, h + 0.01]], t), laca(de([0xa8482c, 0xc8a070, 0x8a6a4a, 0xd8c8a8], azar()), 0.45), q, 14);
  }
};
const pan: Pieza = (o, p, t, i) => {
  const miga = laca([0xb8783a, 0xa8642c, 0xc89048][i % 3], 0.75);
  if (i % 3 === 0) {
    torno(o, en([[0.2, 0.3], [0.17, 0.02], [0.17, 0]], t), MIMBRE, p, 12);
    for (let k = 0; k < 4; k++) o.tubo([mas(p, (k - 1.5) * 0.07 * t, t * 0.1), mas(p, (k - 1.5) * 0.14 * t, t * 0.72, (k % 2) * 0.05)], t * 0.045, miga, { lados: 6, pasos: 2 });
  } else for (const x of [-0.17, 0.17]) {
    o.poner('macizo', new THREE.SphereGeometry(t * 0.16, trozos(12, 7), trozos(8, 5)).scale(1, 0.62, 1.1).translate(p.x + x * t, p.y + t * 0.09, p.z), miga);
    if (i % 3 === 1) bola(o, mas(p, 0, t * 0.27), t * 0.12, miga, 'macizo', 9);
  }
};
const queso: Pieza = (o, p, t, i) => {
  const [corteza, dentro] = [laca([0xc88a2c, 0xa8482c, 0xe0d4b8][i % 3], 0.5), laca(0xe8cc84, 0.6)];
  const abre = i % 2 ? 1.1 : 0;
  o.poner('macizo', new THREE.CylinderGeometry(t * 0.26, t * 0.27, t * 0.2, trozos(20, 12), 1, false, abre, Math.PI * 2 - abre).translate(p.x, p.y + t * 0.1, p.z), corteza);
  if (abre) for (const g of [0, 1.1]) o.poner('macizo', new THREE.BoxGeometry(0.008, t * 0.19, t * 0.26).translate(0, t * 0.1, t * 0.13).rotateY(g).translate(p.x, p.y, p.z), dentro);
  o.poner('macizo', new THREE.CylinderGeometry(t * 0.15, t * 0.15, t * 0.14, trozos(14, 9)).translate(p.x, p.y + t * 0.28, p.z), laca(0xe4dcc8, 0.7));
};
const helado: Pieza = (o, p, t, i, azar) => {
  torno(o, en([[0.02, 0.16], [0.02, 0.03], [0.13, 0.01], [0.13, 0]], t), LATON, p, 10);
  torno(o, en([[0.13, 0.5], [0.12, 0.46], [0.02, 0.14]], t), laca(0xb8803c, 0.7), p, 10);
  for (const [x, y] of [[-0.05, 0.54], [0.06, 0.6], [0, 0.7]].slice(0, 2 + (i % 2))) bola(o, mas(p, x * t, y * t), t * 0.11, laca(de([0xf0e0c8, 0xd89a9a, 0x6a4228, 0xb8c8a0], azar()), 0.5), 'macizo', 9);
};
const tintero: Pieza = (o, p, t, i, azar) => {
  torno(o, en([[0.05, 0.24], [0.05, 0.2], [0.14, 0.16], [0.15, 0.02], [0.14, 0]], t), { ...laca(de([0x1c2c5a, 0x24242a, 0x5a1c28], azar()), 0.04), metal: 0.3 }, p, 12);
  torno(o, en([[0.055, 0.25], [0.06, 0.22], [0.055, 0.2]], t), LATON, p, 10);
  const pluma = laca([0xe8e0d0, 0x2a3440, 0x8a7a68][i % 3], 0.8);
  o.tubo([mas(p, 0, t * 0.1), mas(p, t * 0.06, t * 0.45), mas(p, t * 0.24, t * 0.85)], (k) => t * (0.012 + 0.05 * Math.max(0, Math.sin((k - 0.3) * 4.4))), pluma, { lados: 4, pasos: 9 });
};
const globo: Pieza = (o, p, t, _i, azar) => {
  const [a, b] = [de(JOYA, azar()), de(CLARO, azar())];
  for (let k = 0; k < 8; k++) o.poner('macizo', new THREE.SphereGeometry(t * 0.24, trozos(3, 1), trozos(8, 5), (k / 8) * 6.283, 6.283 / 8, 0, 2.3).scale(1, 1.15, 1).translate(p.x, p.y + t * 0.62, p.z), laca(k % 2 ? a : b, 0.5));
  for (const s of [-1, 1]) palo(o, mas(p, s * t * 0.16, t * 0.44), mas(p, s * t * 0.07, t * 0.16), 0.004, LATON);
  caja(o, p, t * 0.16, t * 0.15, t * 0.13, MIMBRE);
};
const campana: Pieza = (o, p, t, i) => {
  const metal: Acabado = { ...[ORO, BRONCE, LATON][i % 3], aspero: 0.15 };
  torno(o, en([[0, 0.5], [0.06, 0.48], [0.12, 0.4], [0.15, 0.2], [0.23, 0.06], [0.24, 0.02], [0.2, 0.02]], t), metal, p, 18);
  aro(o, mas(p, 0, t * 0.54), t * 0.05, t * 0.014, metal);
};
const concha: Pieza = (o, p, t, i, azar) => {
  const nacar: Acabado = { tono: de([0xe8d8c8, 0xd8b0a0, 0xc8c0d0], azar()), metal: 0.2, aspero: 0.2 };
  torno(o, en([[0.02, 0.1], [0.12, 0.02], [0.13, 0]], t), NOGAL, p, 10);
  if (i % 2) for (let k = 0; k < 7; k++) {
    const g = (k - 3) * 0.32;
    o.tubo([mas(p, 0, t * 0.1), mas(p, Math.sin(g) * t * 0.14, t * (0.1 + Math.cos(g) * 0.2), 0.03), mas(p, Math.sin(g) * t * 0.28, t * (0.1 + Math.cos(g) * 0.4))], (q) => t * (0.012 + 0.045 * q), nacar, { lados: 5, pasos: 4 });
  } else o.tubo(Array.from({ length: 13 }, (_, k, g = k * 0.95) => mas(p, Math.cos(g) * t * 0.15 * (1 - k / 14), t * (0.14 + k * 0.035), Math.sin(g) * t * 0.12 * (1 - k / 14))), (q) => t * (0.1 * (1 - q) + 0.012), nacar, { lados: 7, pasos: trozos(26, 14) });
};
const cristalDeRoca: Pieza = (o, p, t, _i, azar) => {
  const roca: Acabado = { tono: de([0x9a8ac8, 0x8ac0d8, 0xe0d8d0, 0xd0a060], azar()), aspero: 0.05, metal: 0.2, brillo: 0.45 };
  torno(o, en([[0, 0.1], [0.17, 0.08], [0.21, 0]], t), laca(0x3a3634, 0.9), p, 8);
  for (let k = 0; k < 5; k++) {
    const h = t * (0.24 + azar() * 0.34) * (k ? 0.75 : 1.2);
    o.poner('macizo', new THREE.CylinderGeometry(0, t * 0.055, h * 0.3, 6).translate(0, h * 0.65, 0), roca, new THREE.Matrix4().makeRotationZ(k ? (k - 2.5) * 0.35 : 0).setPosition(p.x, p.y + t * 0.07, p.z));
    o.poner('macizo', new THREE.CylinderGeometry(t * 0.055, t * 0.05, h * 0.5, 6, 1, true).translate(0, h * 0.25, 0), roca, new THREE.Matrix4().makeRotationZ(k ? (k - 2.5) * 0.35 : 0).setPosition(p.x, p.y + t * 0.07, p.z));
  }
};
const abanico: Pieza = (o, p, t, _i, azar) => {
  const tela = de(JOYA, azar());
  const c = mas(p, 0, t * 0.12);
  for (const [r, g, tono] of [[0.5, 0, tela], [0.42, 0.004, de(CLARO, azar())], [0.24, 0.008, tela]]) o.poner('macizo', new THREE.CircleGeometry(t * r, trozos(20, 10), 0.35, Math.PI - 0.7).translate(c.x, c.y, c.z + g), laca(tono, 0.7));
  for (let k = 0; k < 9; k++) { const g = 0.35 + (k / 8) * (Math.PI - 0.7); palo(o, mas(c, 0, 0, 0.012), mas(c, Math.cos(g) * t * 0.5, Math.sin(g) * t * 0.5, 0.012), 0.005, ORO); }
  torno(o, en([[0.03, 0.12], [0.12, 0.02], [0.12, 0]], t), NOGAL, p, 9);
};
const automata: Pieza = (o, p, t, i) => {
  const chapa: Acabado = { ...[LATON, BRONCE, HIERRO][i % 3], aspero: 0.3 };
  caja(o, mas(p, 0, t * 0.2), t * 0.26, t * 0.28, t * 0.18, chapa);
  caja(o, mas(p, 0, t * 0.52), t * 0.2, t * 0.17, t * 0.16, chapa);
  palo(o, mas(p, 0, t * 0.69), mas(p, 0, t * 0.8), 0.006, ORO);
  for (const s of [-1, 1]) {
    bola(o, mas(p, s * t * 0.05, t * 0.61, t * 0.085), t * 0.024, { tono: 0xffd090, brillo: 3 }, 'macizo', 6);
    caja(o, mas(p, s * t * 0.07, 0), t * 0.08, t * 0.2, t * 0.12, HIERRO);
    o.tubo([mas(p, s * t * 0.14, t * 0.42), mas(p, s * t * 0.22, t * 0.32), mas(p, s * t * 0.19, t * 0.2, t * 0.06)], t * 0.025, HIERRO, { lados: 5, pasos: 5 });
  }
};
const telescopio: Pieza = (o, p, t, i) => {
  for (const g of [0.4, 2.5, 4.6]) palo(o, mas(p, 0, t * 0.42), mas(p, Math.cos(g) * t * 0.22, 0, Math.sin(g) * t * 0.16), 0.012, NOGAL);
  const s = i % 2 ? 1 : -1;
  const [a, b] = [mas(p, -s * t * 0.26, t * 0.34, 0.02), mas(p, s * t * 0.3, t * 0.72, 0.02)];
  const punto = (k: number) => a.clone().lerp(b, k);
  palo(o, a, punto(0.4), t * 0.035, LATON);
  palo(o, punto(0.4), punto(0.75), t * 0.05, laca(0x24303c, 0.3));
  palo(o, punto(0.75), b, t * 0.062, LATON);
};
const perfume: Pieza = (o, p, t, i, azar) => {
  const vidrio: Acabado = { tono: de([0xd8b080, 0xc8a0a8, 0x9ab8c8, 0xd8d0c0], azar()), metal: 0.2, aspero: 0.04, brillo: 0.5 };
  if (i % 3 === 0) bola(o, mas(p, 0, t * 0.17), t * 0.17, vidrio, 'macizo', 12);
  else if (i % 3 === 1) caja(o, p, t * 0.28, t * 0.3, t * 0.13, vidrio);
  else torno(o, en([[0.04, 0.38], [0.18, 0.12], [0.16, 0]], t), vidrio, p, 6);
  torno(o, en([[0, 0.52], [0.05, 0.48], [0.05, 0.42], [0.03, 0.4], [0.035, 0.3]], t), ORO, p, 9);
};
const alfombra: Pieza = (o, p, t, i, azar) => {
  const tono = de(JOYA, azar());
  if (i % 2) for (const x of [-0.2, 0, 0.2]) palo(o, mas(p, x * t, 0), mas(p, x * t * 0.9, t * 0.8, -0.04), t * 0.085, laca(x ? tono : de(JOYA, azar()), 0.95));
  else {
    caja(o, p, t * 0.6, t * 0.86, 0.02, laca(tono, 0.95));
    for (const [k, g] of [[0.8, 0.006], [0.62, 0.012]]) caja(o, mas(p, 0, t * 0.43 * (1 - k), g), t * 0.6 * k, t * 0.86 * k, 0.02, laca(k > 0.7 ? sobrio(0xc8a868) : tono, 0.95));
    o.poner('macizo', new THREE.CircleGeometry(t * 0.13, 6).scale(1, 1.5, 1).translate(p.x, p.y + t * 0.43, p.z + 0.026), laca(sobrio(0xc8a868), 0.95));
  }
};
const mariposa: Pieza = (o, p, t, _i, azar) => {
  caja(o, p, t * 0.66, t * 0.62, 0.05, NOGAL);
  caja(o, mas(p, 0, t * 0.05, 0.006), t * 0.56, t * 0.52, 0.05, laca(0xe0d8c4, 0.9));
  const ala: Acabado = { tono: de([0x3a6a9a, 0xc88a3a, 0x7a6aa8, 0x4a8a80], azar()), metal: 0.4, aspero: 0.3, brillo: 0.3 };
  for (const s of [-1, 1]) for (const [x, y, r, g] of [[0.11, 0.38, 0.12, 0.6], [0.08, 0.22, 0.08, -0.6]]) o.poner('macizo', new THREE.CircleGeometry(t * r, 10).scale(1.15, 0.75, 1).rotateZ(s * g).translate(p.x + s * x * t, p.y + y * t, p.z + 0.036), ala);
  palo(o, mas(p, 0, t * 0.16, 0.038), mas(p, 0, t * 0.42, 0.038), t * 0.014, HIERRO);
};
const maquina: Pieza = (o, p, t, i) => {
  const chapa = laca([0x1c1c20, 0x2c3a3c, 0x4a2428][i % 3], 0.2);
  caja(o, p, t * 0.56, t * 0.1, t * 0.42, chapa);
  caja(o, mas(p, 0, t * 0.1, -t * 0.08), t * 0.5, t * 0.2, t * 0.2, chapa);
  o.poner('macizo', new THREE.CylinderGeometry(t * 0.05, t * 0.05, t * 0.62, trozos(12, 7)).rotateZ(Math.PI / 2).translate(p.x, p.y + t * 0.33, p.z - t * 0.08), HIERRO);
  caja(o, mas(p, 0, t * 0.34, -t * 0.1), t * 0.36, t * 0.26, 0.006, laca(0xf0e8d8, 0.9));
  for (let y = 0; y < 3; y++) for (let k = 0; k < (BASTO ? 4 : 8); k++) bola(o, mas(p, ((k + 0.5) / (BASTO ? 4 : 8) - 0.5) * t * 0.48, t * (0.11 + 0.03 * (2 - y)), t * (0.08 + y * 0.05)), t * 0.019, LATON, 'macizo', 5);
};
const cesta: Pieza = (o, p, t, i) => {
  const a = 1 + (i % 3) * 0.2;
  torno(o, en([[0.17 * a, 0.3], [0.19 * a, 0.27], [0.2 * a, 0.16], [0.14 * a, 0]], t), MIMBRE, p, 14);
  for (const y of [0.06, 0.14, 0.22]) aro(o, mas(p, 0, y * t), t * 0.2 * a * (0.8 + y * 0.8), t * 0.012, laca(0x6a4a28, 0.8), Math.PI / 2);
  o.tubo([mas(p, -t * 0.18 * a, t * 0.28), mas(p, 0, t * 0.62), mas(p, t * 0.18 * a, t * 0.28)], t * 0.016, MIMBRE, { lados: 5, pasos: 10 });
};
const cactus: Pieza = (o, p, t, i) => {
  torno(o, en([[0.15, 0.2], [0.16, 0.17], [0.11, 0]], t), laca([0xa86a48, 0xb8b0a0, 0x4a5458][i % 3], 0.8), p, 12);
  const verde = laca([0x3a5a40, 0x4a6a4a, 0x5a7060][i % 3], 0.7);
  if (i % 3 === 0) bola(o, mas(p, 0, t * 0.32), t * 0.16, verde, 'macizo', 9);
  else {
    o.tubo([mas(p, 0, t * 0.18), mas(p, 0, t * 0.5), mas(p, 0, t * 0.76)], (k) => t * 0.07 * (1 - k ** 6 * 0.8), verde, { lados: 8, pasos: 6 });
    for (const s of i % 3 === 1 ? [-1, 1] : [1]) o.tubo([mas(p, 0, t * 0.38), mas(p, s * t * 0.16, t * 0.4), mas(p, s * t * 0.17, t * 0.6)], t * 0.042, verde, { lados: 7, pasos: 7 });
  }
};
const especia: Pieza = (o, p, t, _i, azar) => {
  torno(o, en([[0.23, 0.17], [0.21, 0.05], [0.1, 0]], t), BRONCE, p, 14);
  torno(o, en([[0, 0.42], [0.08, 0.3], [0.21, 0.16]], t), laca(de([0xb8502c, 0xc88a2c, 0x6a4a2c, 0x8a8a4a, 0xa83a2c], azar()), 1), p, 14);
};
const bolaNieve: Pieza = (o, p, t, i, azar) => {
  torno(o, en([[0.16, 0.12], [0.2, 0.05], [0.21, 0]], t), i % 2 ? LATON : NOGAL, p, 14);
  bola(o, mas(p, 0, t * 0.3), t * 0.2, { tono: 0x8ab0c8, metal: 0.3, aspero: 0.03, brillo: 0.4 }, 'macizo', 14);
  for (let k = 0; k < 6; k++) bola(o, mas(p, (azar() - 0.5) * t * 0.22, t * (0.2 + azar() * 0.22), t * 0.17), t * 0.014, { tono: 0xffffff, brillo: 1.6 }, 'macizo', 5);
};
const farolillo: Pieza = (o, p, t, i, azar) => {
  const papel: Acabado = { tono: de([0xffc890, 0xffe0b8, 0xf0a878], azar()), brillo: 0.55 };
  torno(o, en(i % 2 ? [[0.07, 0.6], [0.2, 0.48], [0.24, 0.32], [0.2, 0.16], [0.07, 0.05]] : [[0.1, 0.72], [0.16, 0.62], [0.16, 0.16], [0.1, 0.05]], t), papel, p, 14);
  for (const y of i % 2 ? [0.05, 0.6] : [0.05, 0.72]) torno(o, en([[0, y + 0.03], [0.1, y + 0.03], [0.1, y - 0.03], [0, y - 0.03]], t), NOGAL, p, 12);
};
const cuenco: Pieza = (o, p, t, _i, azar) => {
  torno(o, en([[0.24, 0.24], [0.2, 0.1], [0.08, 0.04], [0.09, 0]], t), laca(de([0x7a2a24, 0x24303c, 0xe0d8c8], azar()), 0.15), p, 16);
  o.poner('macizo', new THREE.CircleGeometry(t * 0.225, trozos(16, 9)).rotateX(-Math.PI / 2).translate(p.x, p.y + t * 0.21, p.z), laca(0xd8a860, 0.4));
  for (const x of [0.03, 0.08]) palo(o, mas(p, x * t, t * 0.2), mas(p, (x + 0.24) * t, t * 0.5, -0.03), 0.007, NOGAL);
};
/** Un disco (los de Madonna los pidió el 31-12-2026, como discos y no como carteles): la funda de pie y el vinilo asomando. */
const funda = (o: Obra, p: THREE.Vector3, t: number, trozo: readonly number[], material: string, brillo: number) => {
  const m = sitio(p.x, p.y + t / 2, p.z, 0, -0.1);
  const pon = (geo: THREE.BufferGeometry, x: number, z: number, acabado: Acabado) => o.poner('macizo', geo.translate(x, 0, z), acabado, m);
  pon(new THREE.CylinderGeometry(t * 0.48, t * 0.48, 0.006, trozos(36, 18)).rotateX(Math.PI / 2), t * 0.27, -0.004, { tono: 0x18181b, metal: 0.4, aspero: 0.22 });
  pon(new THREE.BoxGeometry(t, t, 0.018), 0, 0.006, laca(0xd8d2c8, 0.6));
  lamina(o, t, t, trozo, brillo, m.multiply(new THREE.Matrix4().setPosition(0, 0, 0.017)), material);
};
/** Baldas y escaparate, con fundas de verdad, ni cuadrados lisos ni vinilos sueltos, y ninguna repetida (lo pidió el 31-12-2026): va gastando DISCOS. */
let gastados = 0;
const disco: Pieza = (o, p, t) => {
  if (import.meta.env.DEV && gastados === DISCOS.length) console.warn('Faltan discos: empiezan a repetirse');
  funda(o, mas(p, -t * 0.08, 0), t * 0.7, DISCOS[gastados++ % DISCOS.length], 'disco', 1);
};
const gramofono: Pieza = (o, p, t) => {
  // Los de Madonna, en fila tras el cristal, a la altura de los ojos: una balda a cada lado de la puerta, que está en medio.
  const [paso, y] = [0.72, 1.22];
  for (const s of [-1, 1]) {
    const [m, largo] = [p.x + s * 2.3, paso * 1.5];
    o.caja('macizo', [m - largo, m + largo], [y - 0.03, y], [-0.6, -0.36], NOGAL);
    o.caja('macizo', [m - largo, m + largo], [y, y + 0.035], [-0.375, -0.36], LATON);
    for (const l of [-1, 1]) palo(o, v(m + l * largo * 0.94, 0.42, -0.5), v(m + l * largo * 0.94, y, -0.5), 0.018, LATON);
    for (let k = 0; k < 3; k++) funda(o, v(m + (k - 1.1) * paso, y, -0.45), 0.5, PORTADAS[s < 0 ? k : k + 3], 'caratula', 1.35);
  }
  mostrador(o, p.x, p.z, t * 0.8, 0.45, 0.75);
  const q = mas(p, 0, 0.75, -0.15);
  caja(o, q, 0.42, 0.2, 0.38, NOGAL);
  o.tubo([mas(q, 0.12, 0.2, -0.1), mas(q, 0.14, 0.5, -0.12), mas(q, 0.02, 0.68), mas(q, -0.14, 0.8, 0.16)], (k) => 0.02 + 0.2 * k ** 4, { ...LATON, aspero: 0.15 }, { lados: 14, pasos: 14 });
};

const estrella = (r: number, [x, y]: Par, n = 5): Par[] => Array.from({ length: n * 2 + 1 }, (_, i, g = Math.PI / 2 + (i * Math.PI) / n) => [x + Math.cos(g) * r * (i % 2 ? 0.45 : 1), y + Math.sin(g) * r * (i % 2 ? 0.45 : 1)] as const);
export const MAS_OFICIOS: readonly Oficio[] = [
  { neon: trazos([[[-0.34, 0.04], [-0.24, 0.28], [0, 0.38], [0.24, 0.28], [0.34, 0.04], [0, -0.02], [-0.34, 0.04]], AMBAR, 0.015], [[[-0.08, 0], [-0.06, -0.24], [-0.1, -0.38], [0.1, -0.38], [0.06, -0.24], [0.08, 0]], BLANCO]), tono: AMBAR, pared: 0x54483a, genero: [seta, cesta], centro: isla(seta, 0.7, 4) },
  { neon: trazos([[[-0.36, -0.06], [-0.24, 0.16], [0, 0.22], [0.24, 0.16], [0.36, -0.06], [0.2, -0.18], [-0.2, -0.18], [-0.36, -0.06]], AMBAR, 0.015], ...[-0.14, 0, 0.14].map((x) => [recta([x - 0.04, 0.0], [x + 0.05, 0.13]), BLANCO] as const)), tono: AMBAR, pared: 0x6a543c, genero: [pan], centro: isla(pan, 0.8, 4), terraza: true },
  { neon: trazos([[[-0.34, -0.2], [0.34, -0.2], [0.34, 0.04], [-0.34, -0.02], [-0.34, -0.2]], AMBAR, 0.015], [[[-0.34, -0.02], [0.1, 0.26], [0.34, 0.04]], AMBAR], [giro(0.05, [-0.1, -0.11], 0, 6.28, 7), BLANCO], [giro(0.04, [0.16, -0.08], 0, 6.28, 7), BLANCO]), tono: AMBAR, pared: 0x5c5040, genero: [queso], centro: isla(queso, 0.75, 4) },
  { neon: trazos([[[-0.17, 0.04], [0, -0.46], [0.17, 0.04], [-0.17, 0.04]], AMBAR, 0.014], [giro(0.18, [0, 0.06], 0, Math.PI, 10), BLANCO, 0.015], [giro(0.12, [0, 0.24], -0.2, Math.PI + 0.2, 9), ROSA]), tono: BLANCO, pared: 0x5c5a58, genero: [helado], centro: isla(helado, 0.8, 4) },
  { neon: trazos([[[-0.18, -0.42], [-0.04, -0.1], [0.02, 0.24], [0.24, 0.5], [0.2, 0.12], [0.06, -0.12], [-0.06, -0.14]], BLANCO, 0.014], [recta([-0.18, -0.42], [0.18, 0.38]), BLANCO, 0.009], [[[-0.3, -0.46], [0, -0.42], [0.28, -0.46]], AZUL]), tono: BLANCO, pared: 0x44464c, genero: [tintero], centro: isla(tintero, 0.8, 5) },
  { nombre: 'globos', neon: trazos([giro(0.27, [0, 0.16], -0.9, Math.PI + 0.9, 14), AMBAR, 0.015], [[[0, 0.43], [-0.1, 0.16], [-0.06, -0.08]], BLANCO, 0.009], [[[0, 0.43], [0.1, 0.16], [0.06, -0.08]], BLANCO, 0.009], [[[-0.16, -0.06], [-0.08, -0.28], [0.08, -0.28], [0.16, -0.06]], AMBAR], [[[-0.08, -0.28], [-0.08, -0.4], [0.08, -0.4], [0.08, -0.28], [-0.08, -0.28]], AMBAR]), tono: AMBAR, pared: 0x4c5660, genero: [globo], centro: fila(globo, 1.7, 3) },
  { neon: trazos([[[-0.32, -0.2], [-0.2, -0.06], [-0.16, 0.2], [0, 0.34], [0.16, 0.2], [0.2, -0.06], [0.32, -0.2], [-0.32, -0.2]], AMBAR, 0.016], [giro(0.05, [0, -0.28], 0, 6.28, 8), BLANCO], [giro(0.05, [0, 0.4], 0, 6.28, 8), AMBAR]), tono: AMBAR, pared: 0x443c36, genero: [campana], centro: fila(campana, 1.6, 3) },
  { neon: trazos([[[0, -0.34], [-0.34, 0], [-0.24, 0.24], [0, 0.32], [0.24, 0.24], [0.34, 0], [0, -0.34]], ROSA, 0.015], ...[-0.17, 0, 0.17].map((x) => [recta([0, -0.32], [x, 0.24]), BLANCO, 0.009] as const)), tono: ROSA, pared: 0x4c5458, genero: [concha], centro: isla(concha, 0.8, 5) },
  { neon: trazos([[[-0.1, -0.36], [-0.12, 0.16], [0, 0.44], [0.12, 0.16], [0.1, -0.36], [-0.1, -0.36]], AZUL, 0.015], [[[-0.12, -0.12], [-0.3, 0.12], [-0.26, -0.2], [-0.1, -0.36]], LILA], [[[0.12, -0.12], [0.28, 0.06], [0.26, -0.2], [0.1, -0.36]], LILA]), tono: AZUL, pared: 0x34363e, genero: [cristalDeRoca], centro: fila(cristalDeRoca, 1.7, 3) },
  { neon: trazos([giro(0.42, [0, -0.2], 0.4, Math.PI - 0.4, 12), LILA, 0.015], ...[0.4, 0.98, 1.57, 2.16, Math.PI - 0.4].map((g) => [recta([0, -0.2], [Math.cos(g) * 0.42, -0.2 + Math.sin(g) * 0.42]), BLANCO, 0.009] as const)), tono: LILA, pared: 0x504850, genero: [abanico], centro: fila(abanico, 1.5, 3) },
  { neon: trazos([[[-0.2, 0.34], [-0.2, 0.08], [0.2, 0.08], [0.2, 0.34], [-0.2, 0.34]], AZUL, 0.015], [giro(0.04, [-0.09, 0.22], 0, 6.28, 7), AMBAR], [giro(0.04, [0.09, 0.22], 0, 6.28, 7), AMBAR], [[[-0.26, 0], [-0.2, -0.34], [0.2, -0.34], [0.26, 0], [-0.26, 0]], AZUL, 0.015], [recta([0, 0.34], [0, 0.5]), BLANCO]), tono: AZUL, pared: 0x40464a, genero: [automata, automata, tintero], centro: fila(automata, 1.7, 3) },
  { nombre: 'telescopios', neon: trazos([giro(0.26, [-0.04, 0.02], 0.9, 5.4, 12), AMBAR, 0.015], [giro(0.22, [0.06, 0.03], 1.2, 5.0, 10), AMBAR], [estrella(0.1, [0.2, 0.2]), BLANCO], [estrella(0.06, [0.26, -0.08]), AZUL, 0.009]), tono: AMBAR, pared: 0x2c3648, genero: [telescopio, telescopio, bolaNieve], centro: fila(telescopio, 2, 2, 2) },
  { neon: trazos([[[-0.22, -0.34], [-0.26, -0.02], [-0.1, 0.12], [0.1, 0.12], [0.26, -0.02], [0.22, -0.34], [-0.22, -0.34]], ROSA, 0.015], [[[-0.07, 0.12], [-0.07, 0.26], [0.07, 0.26], [0.07, 0.12]], BLANCO], ...[0.18, 0.3, 0.42].map((y) => [recta([0.18, 0.26], [0.36, y - 0.04]), AZUL, 0.009] as const)), tono: ROSA, pared: 0x5a5054, genero: [perfume], centro: isla(perfume, 0.85, 6) },
  { neon: trazos([[[-0.24, 0.36], [-0.24, -0.36], [0.24, -0.36], [0.24, 0.36], [-0.24, 0.36]], AMBAR, 0.014], [[[0, 0.22], [0.13, 0], [0, -0.22], [-0.13, 0], [0, 0.22]], LILA], ...[-0.36, 0.36].flatMap((y) => [-0.16, 0, 0.16].map((x) => [recta([x, y], [x, y * 1.22]), BLANCO, 0.009] as const))), tono: AMBAR, pared: 0x54443a, genero: [alfombra], centro: fila(alfombra, 1.7, 3, 2.6) },
  { neon: trazos(...[-1, 1].flatMap((s) => [[[[0, 0.04], [s * 0.18, 0.32], [s * 0.38, 0.24], [s * 0.28, 0.02], [0, 0]] as Par[], AZUL, 0.015] as const, [[[0, 0], [s * 0.24, -0.06], [s * 0.24, -0.28], [s * 0.08, -0.24], [0, -0.06]] as Par[], LILA] as const]), [recta([0, 0.2], [0, -0.26]), BLANCO]), tono: AZUL, pared: 0x4c4a42, genero: [mariposa], centro: fila(mariposa, 1.6, 3) },
  { neon: trazos([[[-0.3, 0.06], [-0.36, -0.28], [0.36, -0.28], [0.3, 0.06], [-0.3, 0.06]], BLANCO, 0.015], [[[-0.17, 0.08], [-0.17, 0.38], [0.17, 0.38], [0.17, 0.08]], AMBAR], [recta([-0.36, 0.1], [0.36, 0.1]), BLANCO], [recta([-0.2, -0.06], [0.2, -0.06]), AZUL, 0.009], [recta([-0.24, -0.17], [0.24, -0.17]), AZUL, 0.009]), tono: BLANCO, pared: 0x4a463e, genero: [maquina], centro: isla(maquina, 0.75, 3) },
  { neon: trazos([[[-0.32, 0.04], [-0.22, -0.32], [0.22, -0.32], [0.32, 0.04], [-0.32, 0.04]], AMBAR, 0.015], [giro(0.27, [0, 0.04], 0, Math.PI, 12), AMBAR], [recta([-0.27, -0.14], [0.27, -0.14]), BLANCO, 0.009]), tono: AMBAR, pared: 0x5a5244, genero: [cesta], centro: fila(cesta, 1.5, 3) },
  { neon: trazos([[[-0.09, -0.22], [-0.09, 0.32], [0, 0.42], [0.09, 0.32], [0.09, -0.22]], VERDE, 0.015], [[[-0.09, -0.02], [-0.24, 0], [-0.24, 0.2]], VERDE, 0.015], [[[0.09, 0.08], [0.24, 0.1], [0.24, 0.28]], VERDE, 0.015], [[[-0.17, -0.22], [-0.12, -0.44], [0.12, -0.44], [0.17, -0.22], [-0.17, -0.22]], AMBAR]), tono: VERDE, pared: 0x54524a, genero: [cactus], centro: fila(cactus, 1.6, 4) },
  { neon: trazos([[[-0.32, -0.04], [-0.2, -0.26], [0.2, -0.26], [0.32, -0.04], [-0.32, -0.04]], AMBAR, 0.015], [[[-0.24, -0.02], [0, 0.34], [0.24, -0.02]], ROJO]), tono: AMBAR, pared: 0x5c4634, genero: [especia, cuenco], centro: isla(especia, 0.7, 4) },
  { neon: trazos([giro(0.27, [0, 0.1], -1.1, Math.PI + 1.1, 16), AZUL, 0.015], [[[-0.2, -0.16], [-0.26, -0.34], [0.26, -0.34], [0.2, -0.16], [-0.2, -0.16]], AMBAR], ...[[-0.1, 0.16], [0.08, 0.24], [0.1, 0], [-0.06, -0.02]].map(([x, y]) => [estrella(0.04, [x, y], 3), BLANCO, 0.009] as const)), tono: AZUL, pared: 0x3e464e, genero: [bolaNieve], centro: isla(bolaNieve, 0.85, 5) },
  { neon: trazos([[[-0.1, 0.32], [-0.24, 0.18], [-0.27, 0], [-0.24, -0.18], [-0.1, -0.32], [0.1, -0.32], [0.24, -0.18], [0.27, 0], [0.24, 0.18], [0.1, 0.32], [-0.1, 0.32]], AMBAR, 0.015], ...[-0.14, 0, 0.14].map((y) => [recta([-0.25, y], [0.25, y]), ROJO, 0.009] as const), [recta([0, -0.32], [0, -0.52]), BLANCO]), tono: AMBAR, pared: 0x3c3632, genero: [farolillo], centro: fila(farolillo, 1.5, 3), cuelga: (o, p, _t, i, azar) => farolillo(o, mas(p, 0, -0.1), 0.8, i, azar) },
  { neon: trazos([[[-0.34, 0.04], [-0.22, -0.26], [0.22, -0.26], [0.34, 0.04], [-0.34, 0.04]], ROJO, 0.015], [recta([0, 0.08], [0.32, 0.44]), BLANCO], [recta([0.08, 0.06], [0.4, 0.36]), BLANCO], [[[-0.16, 0.12], [-0.1, 0.24], [-0.2, 0.34], [-0.14, 0.46]], BLANCO, 0.009]), tono: AMBAR, pared: 0x4a3a30, genero: [cuenco], centro: isla(cuenco, 0.95, 4), terraza: true },
  { nombre: 'discos', neon: trazos([giro(0.34, [0, 0], 0, 6.28, 18), AZUL, 0.015], [giro(0.22, [0, 0], 0.3, 2.4, 8), AZUL, 0.009], [giro(0.1, [0, 0], 0, 6.28, 9), AMBAR], [giro(0.02, [0, 0], 0, 6.28, 5), BLANCO]), tono: MENTA, pared: 0x443e3c, genero: [disco], holgado: { talla: 0.7, paso: 0.86 }, centro: gramofono },
];
