/**
 * Las piezas trabajadas (lo pidió el 30-12-2026: más detallado y más recargado). La arquitectura es la misma en PC y en móvil, también lo pidió;
 * en el móvil, `FINO` baja los triángulos de las curvas y quita lo que ahí no se vería.
 * Molduras barridas por un camino, hierro que se enrosca, hojas y lirios con cuerpo, y la tienda de la marquesina entera (láminas d1 y d3).
 */
import * as THREE from 'three/webgpu';
import { CALIDAD } from './calidad';
import { dado, enMetros, v, type Acabado, type Obra } from './obra';

export type Tramo = readonly [number, number];
export type Par = readonly [number, number];

export const PAVON: Acabado = { tono: 0x4a4f58, metal: 0.9, aspero: 0.24 };
export const HIERRO: Acabado = { tono: 0x34322f, metal: 0.9, aspero: 0.34 };
export const ORO: Acabado = { tono: 0xd2ab74, metal: 1, aspero: 0.2 };
export const BRONCE: Acabado = { tono: 0x8d6a40, metal: 1, aspero: 0.3 };
export const NACAR: Acabado = { tono: 0xc4b592, metal: 0.25, aspero: 0.16 };
export const ESMALTE: Acabado = { tono: 0x4c8a3a, metal: 0.1, aspero: 0.16, brillo: 0.08 };
export const LUZ: Acabado = { tono: 0xffc684, brillo: 5 };
export const VIDRIO: Acabado = { tono: 0xffffff };
const CALOR = 0xffcd98;
const FINO = CALIDAD.detalle;
export const BASTO = FINO < 1;
/** Cuántos trozos lleva una curva que en el PC lleva `n`. */
export const trozos = (n: number, minimo = 5) => Math.max(minimo, Math.round(n * FINO));
/** Construye con los tubos a esa finura. */
export function conFinura(o: Obra, hacer: () => void) {
  o.fino = FINO;
  hacer();
  o.fino = 1;
}

/**
 * Barre un perfil por un camino. En `planta`, el camino va visto desde arriba y el perfil es [cuánto sale, altura]; en `alzado`, el camino
 * va de frente y el perfil es [cuánto sale hacia fuera, cuánto hacia la calle]. El perfil, de abajo arriba (o del muro a la calle).
 */
export function moldura(o: Obra, camino: readonly Par[], perfil: readonly Par[], acabado: Acabado, { alzado = false, cerrado = false, material = 'macizo' } = {}) {
  const n = camino.length;
  const tramos = cerrado ? n : n - 1;
  const fuera = Array.from({ length: tramos }, (_, i) => {
    const [a, b] = [camino[i], camino[(i + 1) % n]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as const;
  });
  // En cada punto, hacia dónde se sale (el inglete) y la normal de cada lado, que se funden si no hay esquina.
  const nudo = (i: number) => {
    const antes = fuera[cerrado ? (i - 1 + tramos) % tramos : Math.max(0, i - 1)];
    const luego = fuera[cerrado ? i % tramos : Math.min(tramos - 1, i)];
    const [x, y] = [antes[0] + luego[0], antes[1] + luego[1]];
    const l = Math.hypot(x, y) || 1;
    const medio = [x / l, y / l] as const;
    const junto = medio[0] * luego[0] + medio[1] * luego[1];
    return { medio, k: 1 / Math.max(0.5, junto), suave: junto > 0.93 };
  };
  const nudos = camino.map((_, i) => nudo(i));
  const lados = perfil.slice(1).map(([a, b], j) => {
    const [x, y] = [b - perfil[j][1], perfil[j][0] - a].map((q) => (alzado ? -q : q));
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l] as const;
  });
  const normal = (j: number, otro: number) => {
    const [a, b] = [lados[j], lados[otro]];
    if (!b || a[0] * b[0] + a[1] * b[1] < 0.72) return a;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l] as const;
  };
  const [sitios, normales]: number[][] = [[], []];
  const punto = (i: number, tramo: number, j: number, q: readonly [number, number]) => {
    const { medio, k, suave } = nudos[i % n];
    const [sale, alto] = perfil[j];
    const [x, y] = [camino[i % n][0] + medio[0] * sale * k, camino[i % n][1] + medio[1] * sale * k];
    const f = suave ? medio : fuera[tramo];
    sitios.push(...(alzado ? [x, y, alto] : [x, alto, y]));
    normales.push(...(alzado ? [f[0] * q[0], f[1] * q[0], q[1]] : [f[0] * q[0], q[1], f[1] * q[0]]));
  };
  for (let i = 0; i < tramos; i++) {
    for (let j = 0; j < lados.length; j++) {
      const [abajo, arriba] = [normal(j, j - 1), normal(j, j + 1)];
      for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) punto(i + di, i, j + dj, dj ? arriba : abajo);
    }
  }
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.Float32BufferAttribute(sitios, 3));
  forma.setAttribute('normal', new THREE.Float32BufferAttribute(normales, 3));
  if (material === 'piedra') {
    forma.setAttribute('uv', new THREE.Float32BufferAttribute((sitios.length / 3) * 2, 2));
    enMetros(forma);
  }
  o.poner(material, forma, acabado);
}

/** Un arco de perfil, para escocias y boceles: de `a` a `b`, abombado `sale`. */
export const curvo = ([a, b]: Par, [c, d]: Par, sale: number, cuantos = 5, n = BASTO ? 2 : cuantos): Par[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n;
  const k = Math.sin(t * Math.PI) * sale;
  const l = Math.hypot(c - a, d - b) || 1;
  return [a + (c - a) * t + ((d - b) / l) * k, b + (d - b) * t - ((c - a) / l) * k] as const;
});

/** El borde de una plancha de esquinas redondas que sale de la pared, de izquierda a derecha. */
export function volado([u0, u1]: Tramo, vuelo: number, r: number, n = trozos(9, 4)): Par[] {
  const sale: Par[] = [[u0, 0]];
  for (let i = 0; i <= n; i++) {
    const g = (i / n) * (Math.PI / 2);
    sale.push([u0 + r - Math.cos(g) * r, vuelo - r + Math.sin(g) * r]);
  }
  const tramos = Math.ceil((u1 - u0) / 1.2);
  for (let i = 1; i < tramos; i++) sale.push([u0 + r + ((u1 - u0 - 2 * r) * i) / tramos, vuelo]);
  for (let i = n; i >= 0; i--) {
    const g = (i / n) * (Math.PI / 2);
    sale.push([u1 - r + Math.cos(g) * r, vuelo - r + Math.sin(g) * r]);
  }
  sale.push([u1, 0]);
  return sale;
}

export const torno = (o: Obra, perfil: readonly Par[], acabado: Acabado, sitio = v(0, 0, 0), lados = 24, material = 'macizo') => {
  // De abajo arriba: si no, sale del revés.
  const forma = new THREE.LatheGeometry([...perfil].reverse().map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), trozos(lados, 6)).translate(sitio.x, sitio.y, sitio.z);
  if (material === 'cristal') sinGotas(forma);
  o.poner(material, forma, acabado);
};
export const bola = (o: Obra, sitio: THREE.Vector3, r: number, acabado: Acabado, material = 'macizo', lados = 14) => {
  const n = trozos(lados, 4);
  const forma = new THREE.SphereGeometry(r, n, Math.max(3, Math.ceil(n * 0.7))).translate(sitio.x, sitio.y, sitio.z);
  if (material === 'cristal') sinGotas(forma);
  o.poner(material, forma, acabado);
};
export function sinGotas(forma: THREE.BufferGeometry) {
  const { uv } = forma.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0, 0);
}

/** Una curva que se va cerrando como un látigo: sale de `p` con ese ángulo y su curvatura pasa de `k0` a `k1`. Es la línea Art Nouveau. */
export function latigo([x, y]: Par, angulo: number, largo: number, k0: number, k1: number, n = 14): Par[] {
  const puntos: Par[] = [[x, y]];
  const fino = 6;
  let [g, a, b] = [angulo, x, y];
  for (let i = 0; i < n * fino; i++) {
    const t = i / (n * fino);
    g += ((k0 + (k1 - k0) * t * t) * largo) / (n * fino);
    a += (Math.cos(g) * largo) / (n * fino);
    b += (Math.sin(g) * largo) / (n * fino);
    if (i % fino === fino - 1) puntos.push([a, b]);
  }
  return puntos;
}

/** Hierro forjado: el látigo, que adelgaza y acaba en una bolita. `pone` lo lleva a su plano. */
export function rizo(o: Obra, camino: readonly Par[], grueso: number, acabado: Acabado, pone: (a: number, b: number) => THREE.Vector3, lados = 5, punta = true) {
  const puntos = camino.map(([a, b]) => pone(a, b));
  o.tubo(puntos, (t) => grueso * (1 - t * 0.55), acabado, { lados, pasos: Math.round(camino.length * 1.7) });
  if (punta && (!BASTO || grueso > 0.015)) bola(o, puntos.at(-1)!, grueso * 1.25, acabado, 'macizo', 6);
}

/** Hojas que nacen a los dos lados de un tallo ya dibujado, más pequeñas hacia la punta. */
export function hojear(o: Obra, camino: readonly Par[], pone: (a: number, b: number) => THREE.Vector3, cuantas: number, largo: number, tonos: readonly Acabado[], hasta = 0.72) {
  const cara = new THREE.Vector3().crossVectors(pone(1, 0).sub(pone(0, 0)), pone(0, 1).sub(pone(0, 0)));
  for (let i = 0; i < cuantas; i++) {
    const t = 0.08 + ((i + 0.5) / cuantas) * (hasta - 0.08);
    const k = Math.min(camino.length - 2, Math.floor(t * (camino.length - 1)));
    const [[a, b], [c, e]] = [camino[k], camino[k + 1]];
    const g = Math.atan2(e - b, c - a) + (i % 2 ? 0.75 : -0.75);
    const f = t * (camino.length - 1) - k;
    const l = largo * (1.1 - t * 0.5);
    hojaViva(o, pone(a + (c - a) * f, b + (e - b) * f), pone(Math.cos(g), Math.sin(g)).sub(pone(0, 0)).addScaledVector(cara, 0.18), cara, l, l * 0.4, tonos[i % tonos.length], 0.65);
  }
}

/** Una hoja con cuerpo: nervio hundido, bordes que se levantan y punta que cae. */
export function hojaViva(o: Obra, sitio: THREE.Vector3, hacia: THREE.Vector3, cara: THREE.Vector3, largo: number, ancho: number, acabado: Acabado, cae = 0.5, onda = 0.04) {
  // Cuanto más pequeña, menos trozos: de lejos no se nota y hay miles.
  const [L, A] = BASTO ? [largo > 0.2 ? 4 : 3, 2] : largo > 0.4 ? [9, 4] : largo > 0.2 ? [6, 2] : [4, 2];
  const f = hacia.clone().normalize();
  const lado = new THREE.Vector3().crossVectors(f, cara).normalize();
  const arriba = new THREE.Vector3().crossVectors(lado, f);
  const forma = new THREE.PlaneGeometry(1, 1, A, L);
  const { position } = forma.attributes;
  const q = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const [x, t] = [position.getX(i) * 2, position.getY(i) + 0.5];
    const w = Math.sin(Math.PI * Math.min(1, t * 0.97 + 0.02) ** 0.72) * (1 + Math.sin(t * 22) * onda);
    q.copy(sitio)
      .addScaledVector(f, (Math.sin(t * cae * 1.6) / (cae * 1.6)) * largo)
      .addScaledVector(lado, (x * w * ancho) / 2)
      .addScaledVector(arriba, (-(1 - Math.cos(t * cae * 1.6)) / (cae * 1.6)) * largo + Math.abs(x) ** 1.4 * w * ancho * 0.2);
    position.setXYZ(i, q.x, q.y, q.z);
  }
  forma.computeVertexNormals();
  // El revés: la misma, un pelo por detrás y mirando al otro lado.
  const reves = forma.clone();
  const { position: p2, normal: n2 } = reves.attributes;
  for (let i = 0; i < p2.count; i++) {
    n2.setXYZ(i, -n2.getX(i), -n2.getY(i), -n2.getZ(i));
    p2.setXYZ(i, p2.getX(i) + n2.getX(i) * 0.004, p2.getY(i) + n2.getY(i) * 0.004, p2.getZ(i) + n2.getZ(i) * 0.004);
  }
  o.poner('macizo', forma, acabado);
  if (!BASTO) o.poner('macizo', reves, { ...acabado, brillo: 0 });
  if (largo < (BASTO ? 0.4 : 0.17)) return;
  const nervio = [0.02, 0.35, 0.7, 0.96].map((t) => sitio.clone().addScaledVector(f, (Math.sin(t * cae * 1.6) / (cae * 1.6)) * largo).addScaledVector(arriba, (-(1 - Math.cos(t * cae * 1.6)) / (cae * 1.6)) * largo));
  o.tubo(nervio, (t) => ancho * 0.03 * (1.1 - t), ORO, { lados: largo > 0.3 ? 4 : 3, pasos: largo > 0.3 ? 6 : 4 });
}

/** Un lirio abierto, mirando a `hacia`: seis pétalos que se vuelven y los estambres. */
export function lirio(o: Obra, sitio: THREE.Vector3, hacia: THREE.Vector3, r: number, acabado: Acabado = NACAR, giro = 0) {
  const eje = hacia.clone().normalize();
  const x = new THREE.Vector3().crossVectors(eje, Math.abs(eje.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0)).normalize();
  const y = new THREE.Vector3().crossVectors(eje, x);
  for (let i = 0; i < 6; i++) {
    const g = giro + (i / 6) * 2 * Math.PI;
    const radial = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g));
    const sale = eje.clone().multiplyScalar(i % 2 ? 0.95 : 0.7).addScaledVector(radial, 1);
    hojaViva(o, sitio.clone().addScaledVector(radial, r * 0.05), sale, eje.clone().addScaledVector(radial, -1), r * 1.15, r * (i % 2 ? 0.5 : 0.36), acabado, 0.95, 0.02);
    if (BASTO || r < 0.12) continue;
    const fin = sitio.clone().addScaledVector(eje, r * 0.8).addScaledVector(radial, r * 0.2);
    o.tubo([sitio, sitio.clone().addScaledVector(eje, r * 0.45).addScaledVector(radial, r * 0.05), fin], r * 0.016, ORO, { lados: 3, pasos: 3 });
    bola(o, fin, r * 0.045, { ...ORO, brillo: 0.4 }, 'macizo', 4);
  }
}

/** Un paño de reja: un lirio en medio, dos tallos que se abren y se enroscan, y hojas. */
function reja(o: Obra, [u0, u1]: Tramo, [y0, y1]: Tramo, d: number) {
  const [m, w, h] = [(u0 + u1) / 2, u1 - u0, y1 - y0];
  const pone = (a: number, b: number) => v(a, b, d);
  o.tubo([v(m, y0, d), v(m, y0 + h * 0.62, d)], 0.012, HIERRO, { lados: 5, pasos: 2, recto: true });
  lirio(o, v(m, y0 + h * 0.6, d + 0.01), v(0, 0.75, 1), h * 0.2, { ...ORO, aspero: 0.3 });
  for (const s of [-1, 1]) {
    const espejo = (c: Par[]): Par[] => c.map(([a, b]) => [m + s * a, y0 + b]);
    rizo(o, espejo(latigo([0, 0], 1.35, w * 0.95, -1.2 / w, 9.5 / w, 16)), 0.014, HIERRO, pone);
    rizo(o, espejo(latigo([0, h * 0.16], 0.2, w * 0.75, 1.4 / w, 14 / w, 14)), 0.012, HIERRO, pone);
    rizo(o, espejo(latigo([w * 0.47, 0], 1.75, h * 1.05, 0.4 / h, 8 / h, 12)), 0.011, HIERRO, pone);
    rizo(o, espejo(latigo([w * 0.47, h], -1.9, h * 0.62, -0.6 / h, -12 / h, 10)), 0.01, HIERRO, pone);
    for (const [a, b, g] of [[0.12, 0.3, 0.7], [0.28, 0.5, 1.2], [0.36, 0.2, 0.4]]) hojaViva(o, v(m + s * a * w, y0 + b * h, d + 0.008), v(s * Math.cos(g), Math.sin(g), 0.15), v(0, 0, 1), 0.13, 0.055, BRONCE, 0.5);
  }
}

/** Balcón entero: losa con molduras, ménsulas debajo, barandilla de hierro y pasamanos con remates. */
export function balcon(o: Obra, u: Tramo, [y0, y1]: Tramo, vuelo: number, panos: number, r = 0.45) {
  const borde = volado(u, vuelo, r);
  const h = y1 - y0;
  moldura(o, borde, [[-0.5, y0], [-0.14, y0], ...curvo([-0.14, y0 + 0.02], [-0.02, y0 + h * 0.36], -0.05), [0, y0 + h * 0.38], [0, y0 + h * 0.7], [0.03, y0 + h * 0.72], ...curvo([0.03, y0 + h * 0.74], [0.03, y1 - 0.03], 0.045), [0, y1], [-vuelo + 0.02, y1]], PAVON);
  moldura(o, borde, curvo([0.004, y0 + h * 0.41], [0.004, y0 + h * 0.46], 0.014, 3), ORO);
  // Una hilera de cuentas.
  for (let i = 1; i < borde.length; i++) {
    const [a, b] = [borde[i - 1], borde[i]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (BASTO ? 0.26 : 0.13)));
    for (let k = 0; k < n; k++) bola(o, v(a[0] + ((b[0] - a[0]) * k) / n, y0 + h * 0.55, a[1] + ((b[1] - a[1]) * k) / n), 0.024, ORO, 'macizo', 6);
  }
  const baranda = volado([u[0] + 0.05, u[1] - 0.05], vuelo - 0.05, r - 0.05);
  const sube = (y: number) => baranda.map(([a, d]) => v(a, y, d));
  o.tubo(sube(y1 + 1.02), 0.036, { ...PAVON, aspero: 0.16 }, { lados: 8, pasos: 60 });
  o.tubo(sube(y1 + 0.93), 0.012, ORO, { lados: 4, pasos: 60 });
  for (const y of [0.8, 0.1]) o.tubo(sube(y1 + y), 0.014, HIERRO, { lados: 4, pasos: 60 });
  const [a, b] = [u[0] + r + 0.05, u[1] - r - 0.05];
  const w = (b - a) / panos;
  for (let i = 0; i <= panos; i++) {
    const x = a + i * w;
    torno(o, [[0, 1.16], [0.02, 1.15], [0.034, 1.12], [0.02, 1.085], [0.03, 1.06], [0.022, 1.03], [0.018, 0.98], [0.018, 0.5], [0.03, 0.47], [0.018, 0.44], [0.018, 0.1], [0.034, 0.05], [0.034, 0]], i % 2 ? HIERRO : BRONCE, v(x, y1, vuelo - 0.05), 9);
    if (i < panos) reja(o, [x + 0.03, x + w - 0.03], [y1 + 0.1, y1 + 0.8], vuelo - 0.05);
  }
}

/** Ménsula de látigos bajo un vuelo: sale de la pared y se enrosca. */
export function mensula(o: Obra, u: number, y: number, sale: number, alto: number) {
  const pone = (a: number, b: number) => v(u, b, a);
  for (const k of [-0.035, 0.035]) {
    const suya = (a: number, b: number) => pone(a, b).setX(u + k);
    rizo(o, latigo([0.03, y - alto], 1.5, alto + sale * 0.75, -0.6 / sale, -1.1 / sale, 16), 0.026, BRONCE, suya, 6, false);
  }
  rizo(o, latigo([0.03, y - alto * 0.55], 0.5, sale * 1.3, 0.6 / sale, 8.5 / sale, 16), 0.018, ORO, pone);
  hojaViva(o, v(u, y - alto * 0.92, 0.05), v(0, 1, 0.35), v(0, 0, 1), alto * 0.55, 0.16, BRONCE, 0.7);
}

/** Pilastra: basa, fuste acanalado con un lirio de bronce que trepa, y capitel de hojas. */
export function pilastra(o: Obra, u: number, w: number, [y0, y1]: Tramo, d: number, semilla: number) {
  const azar = dado(semilla);
  const cara: Par[] = [[u - w / 2, 0], [u - w / 2, d], [u + w / 2, d], [u + w / 2, 0]];
  const alto = y1 - y0;
  moldura(o, cara, [[0, y0], [0, y1]], PAVON);
  moldura(o, cara, [[0, y0], [0.09, y0], [0.09, y0 + 0.24], ...curvo([0.075, y0 + 0.26], [0.045, y0 + 0.36], 0.02), ...curvo([0.045, y0 + 0.38], [0, y0 + 0.5], -0.02)], { ...PAVON, aspero: 0.2 });
  moldura(o, cara, curvo([0.005, y0 + 0.52], [0.005, y0 + 0.56], 0.016, 3), ORO);
  moldura(o, cara, [...curvo([0, y1 - 0.42], [0.07, y1 - 0.2], -0.03), [0.09, y1 - 0.18], [0.09, y1 - 0.05], [0.06, y1]], { ...PAVON, aspero: 0.2 });
  moldura(o, cara, curvo([0.005, y1 - 0.47], [0.005, y1 - 0.43], 0.016, 3), ORO);
  // Los junquillos del fuste.
  const juncos = Math.max(2, Math.round(w / 0.09));
  for (let i = 0; i <= juncos; i++) {
    const x = u - w / 2 + 0.03 + ((w - 0.06) * i) / juncos;
    o.tubo([v(x, y0 + 0.62, d), v(x, y1 - 0.52, d)], 0.013, i % 3 ? HIERRO : BRONCE, { lados: 5, pasos: 3, recto: true });
  }
  // El tallo, que se cruza consigo mismo.
  const fin = y0 + alto * 0.74;
  for (const s of [-1, 1]) {
    const tallo = Array.from({ length: 15 }, (_, i) => v(u + s * Math.sin((i / 14) * Math.PI * 3) * w * 0.3 * (1 - i / 30), y0 + 0.55 + ((fin - y0 - 0.55) * i) / 14, d + 0.035 + s * Math.cos((i / 14) * Math.PI * 3) * 0.018));
    o.tubo(tallo, (t) => 0.02 - t * 0.008, s > 0 ? ORO : BRONCE, { lados: 6, pasos: 44 });
    for (let i = 1; i < 14; i += 2) {
      const lado = tallo[i].x > u ? 1 : -1;
      hojaViva(o, tallo[i], v(lado * (0.5 + azar() * 0.5), 0.8, 0.35), v(0, 0, 1), 0.2 + azar() * 0.1, 0.085, i % 4 === 1 ? NACAR : BRONCE, 0.7);
    }
  }
  lirio(o, v(u, fin + 0.02, d + 0.05), v(0, 0.35, 1), Math.min(0.24, w * 0.5));
  for (let i = -1; i <= 1; i++) hojaViva(o, v(u + i * w * 0.32, y1 - 0.46, d), v(i * 0.25, 1, 0.22), v(0, 0, 1), 0.34, w * 0.36, BRONCE, 0.75);
}

/** Ventanal: cristal, junquillos finos y, arriba, el dibujo de látigos y hojas que hacen los plomos. */
export function ventanal(o: Obra, [u0, u1]: Tramo, [y0, y1]: Tramo, hojas: number, d: number, dibujo = 0.75) {
  const w = (u1 - u0) / hojas;
  const marco: Par[] = [[u0, y0], [u0, y1], [u1, y1], [u1, y0]];
  moldura(o, marco, [[-0.1, d - 0.1], [-0.1, d], ...curvo([-0.09, d + 0.01], [-0.03, d + 0.05], 0.02), [0, d + 0.05], [0.02, d]], PAVON, { alzado: true, cerrado: true });
  const forma = new THREE.PlaneGeometry(u1 - u0, y1 - y0, hojas, 2);
  const { uv } = forma.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (u1 - u0), uv.getY(i) * (y1 - y0));
  o.poner('cristal', forma.translate((u0 + u1) / 2, (y0 + y1) / 2, d - 0.05), VIDRIO);
  const pone = (a: number, b: number) => v(a, b, d - 0.01);
  const corte = y1 - 0.1 - dibujo;
  for (let i = 1; i < hojas; i++) {
    const u = u0 + i * w;
    const gordo = i % 3 === 0;
    o.caja('macizo', [u - (gordo ? 0.036 : 0.016), u + (gordo ? 0.036 : 0.016)], [y0 + 0.1, gordo ? y1 - 0.1 : corte + 0.03], [d - 0.08, d + 0.02], HIERRO);
    if (gordo) o.tubo([v(u, y0 + 0.1, d + 0.03), v(u, y1 - 0.1, d + 0.03)], 0.013, ORO, { lados: 5, pasos: 2, recto: true });
  }
  o.caja('macizo', [u0 + 0.1, u1 - 0.1], [corte - 0.018, corte + 0.018], [d - 0.07, d + 0.015], HIERRO);
  o.caja('macizo', [u0 + 0.1, u1 - 0.1], [y0 + 0.42, y0 + 0.45], [d - 0.07, d + 0.012], HIERRO);
  if (dibujo < 0.2) return;
  // En cada hoja, dos látigos que se juntan en ojiva y un ojo de esmalte.
  for (let i = 0; i < hojas; i++) {
    const [a, b, m] = [u0 + i * w, u0 + (i + 1) * w, u0 + (i + 0.5) * w];
    for (const [x, s] of [[a, 1], [b, -1]] as const) {
      const c = latigo([0, 0], 1.45, dibujo * 1.12, -0.4 / dibujo, -3.4 / dibujo, 9).map(([p, q]) => [x + s * p * (w / (dibujo * 1.05)), Math.min(y1 - 0.08, corte + q)] as const);
      rizo(o, c, 0.013, HIERRO, pone, 4, false);
    }
    o.poner('macizo', new THREE.TorusGeometry(Math.min(0.09, w * 0.2), 0.009, trozos(5, 3), trozos(18, 12)).translate(m, y1 - 0.27, d - 0.01), ORO);
    bola(o, v(m, y1 - 0.27, d - 0.02), Math.min(0.05, w * 0.12), { tono: i % 2 ? 0x8f7bff : 0x5fc8d8, aspero: 0.1, brillo: 0.9 }, 'macizo', 8);
  }
}

// --- Lo que se vende en la tienda ---

export const LATON: Acabado = { tono: 0xd8a860, metal: 0.85, aspero: 0.2, brillo: 0.1 };
export const NOGAL: Acabado = { tono: 0x5a3a24, aspero: 0.32 };
const LINO: Acabado = { tono: 0xd8c6a4, aspero: 0.8 };
const LOMOS = [0x6b2f2a, 0x2f4a52, 0x7a5a2c, 0x3f3a5a, 0x4d5a34, 0x8a7a5c];

/** Esfera de cristal en su peana, con algo dentro que luce. */
function orbe(o: Obra, p: THREE.Vector3, r: number, tono: number) {
  torno(o, [[0, 0.09], [0.02, 0.085], [0.024, 0.05], [0.05, 0.03], [0.062, 0.012], [0.062, 0]].map(([a, b]) => [a * (r / 0.12), b * (r / 0.12)] as const), LATON, p, 16);
  const c = p.clone().add(v(0, r * 0.7 + r, 0));
  bola(o, c, r, { tono: 0xffffff, brillo: 0.18 }, 'cristal', 20);
  bola(o, c, r * 0.3, { tono, brillo: 2.2 }, 'macizo', 10);
  if (!BASTO) for (const g of [0.3, 1.4, 2.5]) o.poner('macizo', new THREE.TorusGeometry(r * 0.62, r * 0.018, trozos(4, 3), trozos(22, 12)), LATON, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(g, g * 2, 0)).setPosition(c));
}

/** Racimo de cuarzos: prismas de seis caras con punta. */
function cuarzo(o: Obra, p: THREE.Vector3, alto: number, tono: number, azar: () => number) {
  torno(o, [[0, 0.02], [alto * 0.36, 0.02], [alto * 0.4, 0]], NOGAL, p, 14);
  for (let i = 0; i < 6; i++) {
    const [r, h] = [alto * (0.07 + azar() * 0.05), alto * (i ? 0.35 + azar() * 0.4 : 1)];
    const forma = new THREE.CylinderGeometry(r * 0.92, r, h * 0.78, 6, 1).translate(0, h * 0.39, 0).toNonIndexed();
    const pico = new THREE.ConeGeometry(r * 0.92, h * 0.22, 6, 1).translate(0, h * 0.89, 0).toNonIndexed();
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(i ? 0.25 + azar() * 0.35 : 0.04, azar() * 6.28, 0, 'YXZ')).setPosition(p.x + (i ? (azar() - 0.5) * alto * 0.3 : 0), p.y + 0.015, p.z + (i ? (azar() - 0.5) * alto * 0.3 : 0));
    for (const [f, luce] of [[forma, 0.55], [pico, 1.2]] as const) {
      f.computeVertexNormals();
      o.poner('macizo', f, { tono, aspero: 0.08, brillo: luce }, m);
    }
  }
}

/** Frasco de perfume, de cuatro formas. */
function frasco(o: Obra, p: THREE.Vector3, alto: number, tono: number, cual: number) {
  const cuerpos: Par[][] = [
    [[0.05, 0.62], [0.07, 0.6], [0.2, 0.5], [0.27, 0.34], [0.24, 0.12], [0.16, 0.02], [0, 0]],
    [[0.06, 0.66], [0.07, 0.62], [0.17, 0.58], [0.18, 0.54], [0.18, 0.03], [0.16, 0], [0, 0]],
    [[0.05, 0.7], [0.06, 0.6], [0.1, 0.45], [0.24, 0.2], [0.26, 0.08], [0.2, 0], [0, 0]],
    [[0.05, 0.64], [0.08, 0.6], [0.22, 0.56], [0.12, 0.34], [0.23, 0.1], [0.23, 0], [0, 0]],
  ];
  const s = (par: Par): Par => [par[0] * alto, par[1] * alto];
  torno(o, cuerpos[cual % 4].map(s), { tono: new THREE.Color(tono).multiplyScalar(0.62).getHex(), metal: 0.55, aspero: 0.05, brillo: 0.3 }, p, 18);
  torno(o, ([[0.075, 0.7], [0.08, 0.68], [0.075, 0.62]] as Par[]).map(s), LATON, p, 12);
  bola(o, p.clone().add(v(0, alto * 0.82, 0)), alto * 0.13, { ...LATON, tono: cual % 2 ? 0xd8a860 : 0xe8e0f0 }, 'macizo', 10);
}

/** Campana de cristal con una flor dentro. */
function campana(o: Obra, p: THREE.Vector3, alto: number, tono: number) {
  const r = alto * 0.3;
  torno(o, [[r * 1.05, 0.045], [r * 1.15, 0.03], [r * 1.2, 0]], NOGAL, p, 22);
  torno(o, [[0, 0.046], [r * 1.05, 0.045]], LINO, p, 22);
  torno(o, [[0.001, alto], [r * 0.4, alto * 0.98], [r * 0.8, alto * 0.88], [r, alto * 0.68], [r, 0.05]], { tono: 0xffffff, brillo: 0.12 }, p, 22, 'cristal');
  bola(o, p.clone().add(v(0, alto + 0.02, 0)), 0.02, LATON, 'macizo', 8);
  const flor = p.clone().add(v(0.01, alto * 0.58, 0));
  o.tubo([p.clone().setY(p.y + 0.04), p.clone().add(v(-0.015, alto * 0.3, 0)), flor], 0.006, { tono: 0x4c7a34, brillo: 0.15 }, { lados: 4, pasos: 6 });
  lirio(o, flor, v(0.1, 0.6, 1), alto * 0.17, { tono, aspero: 0.4, brillo: 0.6 });
  for (const s of [-1, 1]) hojaViva(o, p.clone().add(v(0, alto * 0.18, 0)), v(s, 1.1, 0.3), v(0, 0, 1), alto * 0.24, alto * 0.07, { ...ESMALTE, brillo: 0.3 });
}

/** Libros de pie, alguno vencido, y dos tumbados. */
export function libros(o: Obra, [u0, u1]: Tramo, y: number, d: number, azar: () => number) {
  let u = u0;
  while (u < u1 - 0.04) {
    const [w, h, f] = [(0.026 + azar() * 0.03) * (BASTO ? 1.7 : 1), 0.2 + azar() * 0.1, 0.15 + azar() * 0.04];
    const tono = LOMOS[Math.floor(azar() * LOMOS.length)];
    o.caja('macizo', [u, u + w - 0.003], [y, y + h], [d - f, d], { tono, aspero: 0.55 });
    if (!BASTO) for (const k of [0.18, 0.78]) o.caja('macizo', [u, u + w - 0.003], [y + h * k, y + h * k + 0.008], [d, d + 0.002], LATON);
    u += w;
    if (azar() < 0.09) u += 0.06;
  }
}

/** La esfera armilar grande, con sus aros grabados, la eclíptica inclinada y su pie. */
export function armilar(o: Obra, p: THREE.Vector3, r: number) {
  torno(o, [[0, 0.52], [0.03, 0.5], [0.05, 0.44], [0.025, 0.38], [0.035, 0.3], [0.075, 0.2], [0.05, 0.13], [0.17, 0.06], [0.2, 0.035], [0.2, 0]].map(([a, b]) => [a * r * 1.6, b * r * 1.4] as const), LATON, p, 22);
  const c = p.clone().add(v(0, r * 1.72, 0));
  const aro = (radio: number, ancho: number, giro: THREE.Euler) => {
    const cinta = new THREE.LatheGeometry([[radio, -ancho], [radio + 0.012, -ancho], [radio + 0.012, ancho], [radio, ancho], [radio, -ancho]].map(([a, b]) => new THREE.Vector2(a, b)), trozos(48));
    o.poner('macizo', cinta, { ...LATON, brillo: 0.35 }, new THREE.Matrix4().makeRotationFromEuler(giro).setPosition(c));
  };
  aro(r, r * 0.05, new THREE.Euler(Math.PI / 2, 0, 0));
  aro(r * 0.96, r * 0.045, new THREE.Euler(0.41, 0, 0.2));
  aro(r * 0.92, r * 0.03, new THREE.Euler(Math.PI / 2, 0, 1.1));
  aro(r * 0.88, r * 0.03, new THREE.Euler(Math.PI / 2, 0, 2.2));
  for (const [h, k] of [[0.42, 0.86], [-0.42, 0.86]]) o.poner('macizo', new THREE.TorusGeometry(r * k, r * 0.016, trozos(5, 3), trozos(40, 12)).rotateX(Math.PI / 2 + 0.41).translate(c.x, c.y + h * r, c.z), LATON);
  const eje = v(0, 1, -0.41).normalize();
  o.tubo([c.clone().addScaledVector(eje, -r * 1.16), c.clone().addScaledVector(eje, r * 1.16)], r * 0.018, LATON, { lados: 6, pasos: 1, recto: true });
  for (const s of [-1, 1]) bola(o, c.clone().addScaledVector(eje, s * r * 1.18), r * 0.05, LATON, 'macizo', 8);
  bola(o, c, r * 0.24, { tono: 0xffd28a, brillo: 2.6 }, 'macizo', 20);
  for (const [k, g, t] of [[0.45, 0.6, 0x8f7bff], [0.6, 2.6, 0x5fc8d8], [0.72, 4.4, 0xe07a5a]]) bola(o, c.clone().add(v(Math.cos(g) * r * k, Math.sin(g) * r * k * 0.35, Math.sin(g) * r * k)), r * 0.06, { tono: t, brillo: 1 }, 'macizo', 10);
}

type Genero = 'orbe' | 'cuarzo' | 'frasco' | 'campana';
const VIVOS = [0x8f7bff, 0xffb45e, 0x5fc8d8, 0xb06ad8, 0xffd9a0];
/** Pone género en fila, sin repetir el de al lado. */
export function genero(o: Obra, [u0, u1]: Tramo, y: number, d: number, cuantos: number, talla: number, azar: () => number, cuales: readonly Genero[] = ['orbe', 'frasco', 'cuarzo', 'campana', 'frasco']) {
  const de = Math.floor(azar() * cuales.length);
  if (BASTO) cuantos = Math.max(1, Math.round(cuantos * 0.7));
  for (let i = 0; i < cuantos; i++) {
    const p = v(u0 + ((i + 0.5) * (u1 - u0)) / cuantos + (azar() - 0.5) * 0.04, y, d + (azar() - 0.5) * 0.06);
    const tono = VIVOS[Math.floor(azar() * VIVOS.length)];
    const cual = cuales[(de + i) % cuales.length];
    const t = talla * (0.85 + azar() * 0.3);
    if (cual === 'orbe') orbe(o, p, t * 0.3, tono);
    else if (cual === 'cuarzo') cuarzo(o, p, t * 0.95, tono, azar);
    else if (cual === 'campana') campana(o, p, t * 1.15, tono);
    else for (const k of [-1, 0, 1]) frasco(o, p.clone().add(v(k * t * 0.36, 0, Math.abs(k) * 0.05)), t * (k ? 0.55 : 0.8), VIVOS[Math.floor(azar() * VIVOS.length)], Math.floor(azar() * 4));
  }
}

/** Mostrador curvo con paneles, zócalo y encimera de mármol. */
export function mostrador(o: Obra, u: number, d: number, w: number, f: number, alto: number) {
  const borde: Par[] = Array.from({ length: 33 }, (_, i) => {
    const g = Math.PI - (i / 32) * Math.PI;
    return [u + Math.sign(Math.cos(g)) * Math.abs(Math.cos(g)) ** 0.55 * w, d + Math.sin(g) ** 0.55 * f] as const;
  });
  moldura(o, borde, [[-0.05, 0], [-0.05, 0.09], [0, 0.1], ...curvo([0, 0.12], [-0.03, 0.2], 0.012), [-0.03, alto - 0.16], ...curvo([-0.03, alto - 0.14], [0.03, alto - 0.05], -0.02)], NOGAL);
  moldura(o, borde, [[0.03, alto - 0.05], ...curvo([0.05, alto - 0.045], [0.05, alto - 0.005], 0.012), [0.03, alto], [-Math.min(w, f) * 0.98, alto]], { tono: 0xe8dcc8, aspero: 0.12 });
  for (const y of [0.105, alto - 0.17]) moldura(o, borde, curvo([-0.02, y], [-0.02, y + 0.022], 0.012, 3), LATON);
  // Tiras de latón y lirios en los paneles.
  for (let i = 2; i < 31; i += 4) {
    const [a, b] = borde[i];
    o.tubo([v(a, 0.2, b - 0.02), v(a, alto - 0.18, b - 0.02)], 0.011, LATON, { lados: 5, pasos: 1, recto: true });
    const [c, e] = borde[i + 2 > 32 ? 32 : i + 2];
    if (i < 29) hojaViva(o, v(c, 0.28, e - 0.015), v(0, 1, 0.03), v(0, 0, 1), alto * 0.5, 0.11, LATON, 0.12, 0);
  }
}

/** Lámpara de techo: flores de cristal que cuelgan de un ramo de latón. */
export function lampara(o: Obra, c: THREE.Vector3, r: number, luz: number, flores = 7) {
  torno(o, [[0.02, 0], [0.05, -0.02], [0.12, -0.03], [0.13, 0]].map(([a, b]) => [a * 1.4, b] as const).reverse(), LATON, c, 16);
  o.tubo([c, c.clone().add(v(0, -r * 0.55, 0))], 0.014, LATON, { lados: 6, pasos: 1, recto: true });
  for (let i = 0; i < flores; i++) {
    const g = (i / flores) * 2 * Math.PI;
    const pone = (a: number, b: number) => v(c.x + Math.cos(g) * a, c.y - r * 0.5 + b, c.z + Math.sin(g) * a);
    const c2 = latigo([0, 0], -0.4, r * 1.25, 2.2 / r, -4.6 / r, 12);
    rizo(o, c2, 0.012, LATON, pone, 5, false);
    const [a, b] = c2.at(-1)!;
    const fin = pone(a, b);
    torno(o, ([[0.02, 0.02], [0.05, -0.02], [0.085, -0.1], [0.09, -0.15], [0.12, -0.19]] as Par[]).map(([x, y]) => [x * r * 1.5, y * r * 1.5] as const), { tono: 0xffdba6, brillo: 1.7 * luz }, fin, 12);
    bola(o, fin.clone().add(v(0, -r * 0.2, 0)), r * 0.055, { tono: 0xffe9c4, brillo: 5 * luz }, 'macizo', 8);
  }
}

/** Hornacina en la pared del fondo: arco con moldura, luz por detrás y baldas llenas. */
function hornacina(o: Obra, u: number, w: number, [y0, y1]: Tramo, fondo: number, azar: () => number, baldas: number) {
  const [r, base] = [w / 2, y1 - w / 2];
  const arco: Par[] = [[u - r, y0], [u - r, base], ...Array.from({ length: 13 }, (_, i) => [u - Math.cos((i / 12) * Math.PI) * r, base + Math.sin((i / 12) * Math.PI) * r] as const), [u + r, base], [u + r, y0]];
  moldura(o, arco, [[-0.02, fondo - 0.02], [-0.02, fondo + 0.06], ...curvo([0, fondo + 0.07], [0.08, fondo + 0.07], -0.02, 4), [0.1, fondo + 0.05], [0.12, fondo]], { ...LATON, brillo: 0.25 }, { alzado: true });
  const cara = new THREE.ShapeGeometry(new THREE.Shape(arco.map(([a, b]) => new THREE.Vector2(a, b))), 8).translate(0, 0, fondo + 0.012);
  o.poner('macizo', cara, { tono: 0xb98246, aspero: 0.8, brillo: 0.16 });
  o.tubo(arco.map(([a, b]) => v(u + (a - u) * 0.95, Math.max(y0, b - 0.03), fondo + 0.04)), 0.016, { ...LUZ, brillo: 3.2 }, { lados: 4, pasos: 40 });
  for (let i = 0; i < baldas; i++) {
    const y = y0 + 0.02 + (i * (base - y0)) / (baldas - 0.6);
    o.caja('macizo', [u - r + 0.05, u + r - 0.05], [y, y + 0.03], [fondo, fondo + 0.36], NOGAL);
    o.caja('macizo', [u - r + 0.05, u + r - 0.05], [y - 0.004, y + 0.034], [fondo + 0.36, fondo + 0.37], LATON);
    if (azar() < 0.4) {
      libros(o, [u - r + 0.1, u + 0.02], y + 0.03, fondo + 0.28, azar);
      genero(o, [u + 0.05, u + r - 0.1], y + 0.03, fondo + 0.18, 1, 0.34, azar);
    } else genero(o, [u - r + 0.1, u + r - 0.1], y + 0.03, fondo + 0.18, Math.max(2, Math.round(w / 0.42)), 0.33, azar);
  }
}

/** La sala de abajo, entera. */
function interior(o: Obra, [u0, u1]: Tramo, alto: number, fondo: number) {
  const azar = dado(37);
  const m = (u0 + u1) / 2;
  const luces: [number, number, number, number, number][] = [[m, alto - 1, -2.2, 0xffd6a0, 7], [u0 + 1.2, 2.6, -3, 0xffc684, 4], [u1 - 1.2, 2.6, -3, 0xffc684, 4], [m - 1.6, 2.4, -1, 0xffd6a0, 2.6], [m + 1.6, 2.4, -1, 0xffd6a0, 2.6], [m, 1.9, -2.1, 0xffc070, 1.6]];
  o.dentro(luces, () => {
    // Suelo de piedra pulida con aros de latón, techo artesonado y paredes de nogal.
    o.caja('macizo', [u0, u1], [0, 0.03], [-fondo, -0.12], { tono: 0x8d7a62, aspero: 0.1 });
    for (const r of [1.05, 1.15, 1.9]) o.poner('macizo', new THREE.RingGeometry(r, r + 0.035, 64).rotateX(-Math.PI / 2).translate(m, 0.034, -2.2), LATON);
    o.caja('macizo', [u0, u1], [alto - 0.04, alto], [-fondo, -0.12], { tono: 0x5c4632, aspero: 0.6 });
    for (const [r, h, luz] of [[2.1, 0.06, 0], [1.95, 0.12, 4], [1.25, 0.05, 0], [1.12, 0.14, 4]]) {
      const forma = new THREE.TorusGeometry(r, luz ? 0.028 : 0.05, trozos(6, 3), trozos(64, 12)).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(m, alto - h, -2.2);
      o.poner('macizo', forma, luz ? { ...LUZ, brillo: luz } : LATON);
    }
    o.caja('macizo', [u0, u1], [0, alto], [-fondo - 0.1, -fondo], { tono: 0x4a3222, aspero: 0.5 });
    for (const u of [u0 - 0.04, u1]) o.caja('macizo', [u, u + 0.04], [0, alto], [-fondo, -0.12], { tono: 0x5a3f2a, aspero: 0.5 });
    moldura(o, [[u0, -0.12], [u0, -fondo], [u1, -fondo], [u1, -0.12]].map(([a, b]) => [a, b] as const).reverse(), [[0, alto - 0.35], ...curvo([0.02, alto - 0.33], [0.16, alto - 0.1], -0.05), [0.18, alto - 0.05]].map(([a, b]) => [a, b] as const), { tono: 0x7a5c3a, aspero: 0.4 });
    const n = 5;
    const w = (u1 - u0) / n;
    for (let i = 0; i < n; i++) {
      const u = u0 + (i + 0.5) * w;
      hornacina(o, u, w * 0.74, [0.7, alto - 0.55 + (i === 2 ? 0.12 : 0)], -fondo, azar, 4);
      o.caja('macizo', [u - w * 0.42, u + w * 0.42], [0.03, 0.62], [-fondo, -fondo + 0.42], NOGAL);
      for (const s of [-1, 1]) {
        o.caja('macizo', [u + s * w * 0.2 - w * 0.17, u + s * w * 0.2 + w * 0.17], [0.12, 0.54], [-fondo + 0.42, -fondo + 0.435], { ...NOGAL, tono: 0x6d4a30 });
        bola(o, v(u + s * w * 0.05, 0.34, -fondo + 0.45), 0.016, LATON, 'macizo', 6);
      }
      if (i === 0) continue;
      // Entre hornacinas, un tallo con su luz.
      const x = u0 + i * w;
      o.tubo([v(x, 0.6, -fondo + 0.06), v(x - 0.04, 1.6, -fondo + 0.08), v(x + 0.03, 2.5, -fondo + 0.12), v(x, 3, -fondo + 0.24)], 0.016, LATON, { lados: 5, pasos: 16 });
      torno(o, [[0.012, 0.03], [0.05, -0.02], [0.075, -0.12], [0.1, -0.15]], { tono: 0xffdba6, brillo: 2.2 }, v(x, 3, -fondo + 0.26), 12);
      hojaViva(o, v(x, 1.8, -fondo + 0.09), v(0.7, 1, 0.2), v(0, 0, 1), 0.26, 0.09, LATON);
      hojaViva(o, v(x, 1.4, -fondo + 0.08), v(-0.7, 1, 0.2), v(0, 0, 1), 0.26, 0.09, LATON);
    }
    // El mostrador de en medio, con la armilar, y uno a cada lado.
    mostrador(o, m, -2.5, 1.15, 0.75, 0.92);
    armilar(o, v(m, 0.92, -2.25), 0.5);
    genero(o, [m - 1.05, m - 0.45], 0.92, -2.2, 2, 0.34, azar, ['campana', 'orbe']);
    genero(o, [m + 0.45, m + 1.05], 0.92, -2.2, 2, 0.34, azar, ['cuarzo', 'campana']);
    for (const s of [-1, 1]) {
      const u = m + s * 2.35;
      mostrador(o, u, -1.7, 0.72, 0.55, 0.82);
      genero(o, [u - 0.6, u + 0.6], 0.82, -1.5, 3, 0.42, azar, s < 0 ? ['orbe', 'cuarzo', 'orbe'] : ['cuarzo', 'orbe', 'campana']);
      lampara(o, v(u, alto - 0.05, -1.8), 0.42, 0.8, 5);
      // En la pared de cada lado, dos baldas.
      const pared = s < 0 ? [u0, u0 + 0.34] as const : [u1 - 0.34, u1] as const;
      for (const y of [1.3, 1.95, 2.6]) {
        o.caja('macizo', pared, [y, y + 0.03], [-3.6, -0.9], NOGAL);
        for (const d of [-3.2, -2.6, -2, -1.4]) genero(o, [pared[0], pared[1]], y + 0.03, d, 1, 0.32, azar);
      }
    }
    lampara(o, v(m, alto - 0.05, -2.2), 0.75, 1, 9);
  });
}

/** Vitrina estrecha al lado de la puerta: baldas de cristal con género hasta arriba. */
function vitrina(o: Obra, u: Tramo, y: Tramo, semilla: number) {
  const azar = dado(semilla);
  const m = (u[0] + u[1]) / 2;
  o.dentro([[m, y[1] - 0.4, 0, 0xffd6a0, 2.4], [m, 1.6, 0.05, 0xffc684, 1.6], [m, 0.7, 0.05, 0xffc684, 0.8]], () => {
    o.caja('macizo', u, y, [-0.62, -0.56], { tono: 0x6a4a30, aspero: 0.5 });
    for (const s of [0, 1]) o.caja('macizo', [u[s] - (s ? 0.03 : 0), u[s] + (s ? 0 : 0.03)], y, [-0.56, 0.02], { tono: 0x4a3524, aspero: 0.5 });
    o.caja('macizo', u, [y[0], y[0] + 0.5], [-0.56, 0], NOGAL);
    o.caja('macizo', u, [y[0] + 0.5, y[0] + 0.53], [-0.56, 0.02], LATON);
    for (let i = 0; i < 6; i++) o.tubo([v(u[0] + 0.12 + i * 0.25, y[0] + 0.55, -0.55), v(u[0] + 0.12 + i * 0.25, y[1], -0.55)], 0.012, { ...LUZ, brillo: i % 2 ? 0 : 1.6, tono: i % 2 ? 0xb98a50 : 0xffc684 }, { lados: 4, pasos: 1, recto: true });
    genero(o, [u[0] + 0.12, u[1] - 0.12], y[0] + 0.53, -0.26, 3, 0.44, azar);
    for (const [k, h] of [1.4, 2.05, 2.7].entries()) {
      o.caja('macizo', [u[0] + 0.05, u[1] - 0.05], [h, h + 0.02], [-0.5, -0.06], { tono: 0xcfe6e4, aspero: 0.05, brillo: 0.2 });
      genero(o, [u[0] + 0.12, u[1] - 0.12], h + 0.02, -0.27, 3 + (k % 2), 0.36, azar);
    }
    lampara(o, v(m, y[1], -0.28), 0.24, 0.9, 5);
  });
}

/** Sala de arriba, a media luz: cortinas, librería, butacas y lámparas. */
export function salon(o: Obra, [u0, u1]: Tramo, [y0, y1]: Tramo, semilla: number, luz: number) {
  const azar = dado(semilla);
  const [fondo, m] = [3.4, (u0 + u1) / 2];
  o.dentro([[m, y1 - 0.7, -1.6, 0xffd09a, 5 * luz], [u0 + 1.8, y0 + 1.5, -1.5, 0xffc07a, 2.4 * luz], [u1 - 1.8, y0 + 1.5, -1.5, 0xffc07a, 2.4 * luz]], () => {
    o.caja('macizo', [u0, u1], [y0, y0 + 0.03], [-fondo, -0.1], NOGAL);
    o.caja('macizo', [u0, u1], [y1 - 0.03, y1], [-fondo, -0.1], { tono: 0x6a5440, aspero: 0.7 });
    o.caja('macizo', [u0, u1], [y0, y1], [-fondo - 0.1, -fondo], { tono: 0x54402e, aspero: 0.7 });
    for (const u of [u0, u1 - 0.04]) o.caja('macizo', [u, u + 0.04], [y0, y1], [-fondo, -0.1], { tono: 0x54402e, aspero: 0.7 });
    // Cortinas recogidas a los lados y en medio.
    for (const [a, b] of [[u0 + 0.05, u0 + 0.8], [m - 0.35, m + 0.35], [u1 - 0.8, u1 - 0.05]]) {
      const forma = new THREE.PlaneGeometry(b - a, y1 - y0 - 0.1, trozos(40), trozos(8, 4));
      const { position } = forma.attributes;
      for (let i = 0; i < position.count; i++) {
        const [x, y] = [position.getX(i), position.getY(i) / (y1 - y0) + 0.5];
        const ata = 1 - 0.5 * Math.exp(-(((y - 0.42) / 0.16) ** 2));
        position.setXYZ(i, (a + b) / 2 + x * ata, y0 + 0.05 + y * (y1 - y0 - 0.1), -0.32 + Math.sin(x * 52) * 0.045 * ata);
      }
      forma.computeVertexNormals();
      o.poner('macizo', forma, { tono: semilla % 2 ? 0x8a3a3a : 0x3f5a6a, aspero: 0.9, brillo: 0.05 * luz });
      o.poner('macizo', new THREE.TorusGeometry((b - a) * 0.27, 0.02, trozos(5, 3), trozos(20, 12)).rotateX(Math.PI / 2).scale(1, 1, 0.35).translate((a + b) / 2, y0 + 0.05 + 0.42 * (y1 - y0), -0.32), ORO);
    }
    for (let k = 0; k < 4; k++) {
      const y = y0 + 0.35 + k * 0.45;
      o.caja('macizo', [m - 2.4, m + 2.4], [y - 0.03, y], [-fondo, -fondo + 0.3], NOGAL);
      libros(o, [m - 2.3, m - 0.7 + azar()], y, -fondo + 0.24, azar);
      libros(o, [m + 0.6, m + 2.3], y, -fondo + 0.24, azar);
    }
    for (const u of [u0 + 1.9, u1 - 1.9]) {
      for (const s of [-1, 1]) butaca(o, u + s * 0.85, y0 + 0.03, -1.5, -s * 1.1, semilla % 2 ? 0x5a3038 : 0x34505c);
      torno(o, [[0, 0.56], [0.34, 0.56], [0.36, 0.54], [0.34, 0.52], [0.05, 0.5], [0.03, 0.3], [0.05, 0.08], [0.2, 0.03], [0.22, 0]], NOGAL, v(u, y0 + 0.03, -1.45), 22);
      torno(o, [[0.02, 0.62], [0.12, 0.56], [0.22, 0.4], [0.24, 0.36]], { tono: 0xffcf8c, brillo: 2.6 * luz }, v(u, y0 + 0.6, -1.45), 18);
      torno(o, [[0.012, 0.4], [0.016, 0.1], [0.07, 0.02], [0.075, 0]], ORO, v(u, y0 + 0.59, -1.45), 12);
    }
    lampara(o, v(m, y1 - 0.03, -1.6), 0.5, luz, 7);
  });
}

export function butaca(o: Obra, u: number, y: number, d: number, giro: number, tono: number) {
  const tela: Acabado = { tono, aspero: 0.85 };
  const m = new THREE.Matrix4().makeRotationY(giro).setPosition(u, y, d);
  o.poner('macizo', new THREE.CylinderGeometry(0.34, 0.32, 0.2, 20, 1).translate(0, 0.34, 0.02), tela, m);
  // El respaldo la abraza, y baja hacia los brazos.
  const respaldo = new THREE.CylinderGeometry(0.44, 0.38, 0.62, 24, 3, true, Math.PI * 0.38, Math.PI * 1.24);
  const { position } = respaldo.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, h, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const atras = Math.max(0, -z / 0.44);
    position.setXYZ(i, x, (h + 0.31) * (0.62 + 0.55 * atras) + 0.24, z);
  }
  respaldo.computeVertexNormals();
  const dentro = respaldo.clone().scale(0.86, 0.98, 0.86);
  const { normal } = dentro.attributes;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  o.poner('macizo', respaldo, tela, m);
  o.poner('macizo', dentro, tela, m);
  for (const [a, b] of [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) o.poner('macizo', new THREE.CylinderGeometry(0.02, 0.012, 0.25, 6).translate(a, 0.125, b), ORO, m);
}

const PORTAL = trozos(72);
/** El camino de la puerta: hombros bajos y centro alto (lámina d1). */
function portal([u0, u1]: Tramo, cima: number, hombro: number, aparte = 0): Par[] {
  const [m, w] = [(u0 + u1) / 2, u1 - u0];
  const medio = [[0, 0], [0, hombro - 0.5], [0.02, hombro + 0.05], [0.09, hombro + 0.42], [0.155, hombro + 0.75], [0.2, cima - 0.45], [0.27, cima - 0.12], [0.36, cima]];
  const puntos = [...medio.map(([f, y]) => new THREE.Vector2(u0 + f * w, y)), new THREE.Vector2(m, cima + 0.03), ...[...medio].reverse().map(([f, y]) => new THREE.Vector2(u1 - f * w, y))];
  return seguir(puntos, aparte);
}

/** Una curva por esos puntos o, con `aparte`, otra igual por fuera de ella. */
export function seguir(puntos: readonly THREE.Vector2[], aparte = 0): Par[] {
  const curva = new THREE.CatmullRomCurve3(puntos.map((q) => v(q.x, q.y)), false, 'centripetal').getPoints(PORTAL);
  return curva.map((q, i) => {
    if (!aparte) return [q.x, Math.max(0, q.y)] as const;
    const [a, b] = [curva[Math.max(0, i - 1)], curva[Math.min(PORTAL, i + 1)]];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return [q.x - ((b.y - a.y) / l) * aparte, Math.max(0, q.y + ((b.x - a.x) / l) * aparte)] as const;
  });
}

/** Rótulo que sale de la fachada: un óvalo de hierro con un lirio de neón, por las dos caras. */
export type Neon = (linea: (puntos: readonly Par[], tono: number, grueso?: number) => void) => void;
const LIRIO_NEON: Neon = (linea) => {
  for (const g of [-1.05, -0.55, 0, 0.55, 1.05]) {
    const [ca, sa] = [Math.sin(g), Math.cos(g)];
    linea([[0, 0], [0.07, 0.17], [0.075, 0.3], [0, 0.46], [-0.075, 0.3], [-0.07, 0.17], [0, 0]].map(([a, b]) => [a * sa + b * ca, -0.05 + b * sa - a * ca] as const), Math.abs(g) > 0.8 ? 0x58d0ff : 0xb48cff);
  }
  linea([[0, -0.05], [0.03, -0.35], [-0.02, -0.68]], 0x6be08a);
  for (const k of [-1, 1]) linea([[0.02, -0.45], [k * 0.16, -0.32], [k * 0.24, -0.12]], 0x6be08a, 0.01);
};
export function rotulo(o: Obra, u: number, y: number, d: number, neon = LIRIO_NEON, luz = 0xb48cff) {
  const pone = (a: number, b: number) => v(u, y + b, d + a);
  o.tubo([v(u, y + 1.02, 0), v(u, y + 1.08, d * 0.6), v(u, y + 0.98, d)], 0.03, HIERRO, { lados: 6, pasos: 12 });
  rizo(o, latigo([-d + 0.02, 0.35], 1.1, 1.3, -0.4, 5.5, 16), 0.02, BRONCE, pone);
  const ovalo = Array.from({ length: 28 }, (_, i) => pone(Math.cos((i / 28) * 2 * Math.PI) * 0.52, Math.sin((i / 28) * 2 * Math.PI) * 0.82));
  o.tubo(ovalo, 0.045, PAVON, { lados: 7, pasos: 56, cerrado: true });
  for (const s of [-1, 1]) {
    o.tubo(ovalo.map((q) => q.clone().add(v(s * 0.045, 0, 0))), 0.014, { tono: 0xffc684, brillo: 3.6 }, { lados: 4, pasos: 56, cerrado: true });
    const forma = new THREE.CircleGeometry(1, 36).scale(0.5, 0.8, 1).rotateY((s * Math.PI) / 2).translate(u + s * 0.02, y, d);
    o.poner('macizo', forma, { tono: 0x1b1d2a, metal: 0.4, aspero: 0.2 });
    // El lirio, en tubo de neón.
    neon((puntos, tono, grueso = 0.012) => o.tubo(puntos.map(([a, b]) => v(u + s * 0.05, y + b, d + s * a)), grueso, { tono, brillo: 4 }, { lados: 4, pasos: BASTO ? puntos.length * 6 : puntos.length * 4 }));
  }
  o.foco(u, y, d + 0.5, luz, 2.4, true);
}

/** Bajante de agua con codos, abrazaderas y bote, y los cables que corren a su lado. */
export function bajante(o: Obra, u: number, alto: number, d: number) {
  o.tubo([v(u, 0.35, d + 0.16), v(u, 0.55, d + 0.03), v(u, 0.8, d), v(u, alto - 0.9, d), v(u, alto - 0.55, d + 0.05), v(u, alto - 0.3, d + 0.24)], 0.06, BRONCE, { lados: 10, pasos: 40 });
  for (let y = 1.1; y < alto - 1; y += 1.7) {
    torno(o, [[0.062, 0.06], [0.082, 0.05], [0.082, 0.01], [0.062, 0]], PAVON, v(u, y, d), 12);
    o.caja('macizo', [u - 0.1, u + 0.1], [y + 0.01, y + 0.05], [d - 0.12, d - 0.03], PAVON);
    for (const s of [-1, 1]) bola(o, v(u + s * 0.085, y + 0.03, d - 0.02), 0.014, ORO, 'macizo', 6);
  }
  torno(o, [[0.17, 0.32], [0.19, 0.3], [0.19, 0.26], [0.13, 0.12], [0.07, 0]], BRONCE, v(u, alto - 0.75, d), 16);
  for (const [k, g] of [[0.13, 0.014], [0.165, 0.01], [0.19, 0.012]]) {
    const cable = Array.from({ length: 13 }, (_, i) => v(u + k + Math.sin(i * 1.7 + k * 40) * 0.012, 0.9 + ((alto - 1.6) * i) / 12, d - 0.05 + (i % 3 ? 0.02 : 0)));
    o.tubo(cable, g, { tono: 0x17181b, aspero: 0.5 }, { lados: 5, pasos: 36 });
  }
  // Caja de registro con su piloto.
  o.caja('macizo', [u + 0.1, u + 0.42], [1.35, 1.85], [d - 0.12, d + 0.02], PAVON);
  o.caja('macizo', [u + 0.13, u + 0.39], [1.38, 1.82], [d + 0.02, d + 0.03], HIERRO);
  bola(o, v(u + 0.34, 1.74, d + 0.035), 0.012, { tono: 0x58d0ff, brillo: 5 }, 'macizo', 6);
}

/** Crestería del tejado: látigos, lirios y agujas contra el cielo. */
export function cresteria(o: Obra, [u0, u1]: Tramo, y: number, d: number) {
  const n = Math.round((u1 - u0) / 1.15);
  const w = (u1 - u0) / n;
  const pone = (a: number, b: number) => v(a, b, d);
  o.tubo([v(u0, y + 0.04, d), v(u1, y + 0.04, d)], 0.03, HIERRO, { lados: 5, pasos: 14, recto: true });
  for (let i = 0; i <= n; i++) {
    const u = u0 + i * w;
    torno(o, [[0, 0.98], [0.012, 0.8], [0.012, 0.66], [0.04, 0.6], [0.012, 0.54], [0.016, 0.3], [0.045, 0.2], [0.03, 0]], BRONCE, v(u, y, d), 8);
    if (i === n) break;
    for (const s of [-1, 1]) {
      const c = (de: Par[]): Par[] => de.map(([a, b]) => [u + w / 2 + s * a, y + b]);
      rizo(o, c(latigo([w * 0.48, 0.04], 1.9, w * 0.95, 1 / w, 6.5 / w, 12)), 0.017, HIERRO, pone);
      rizo(o, c(latigo([0, 0.04], 1.3, w * 0.55, -1 / w, -9 / w, 10)), 0.013, BRONCE, pone);
    }
    lirio(o, v(u + w / 2, y + 0.36, d), v(0, 1, 0.5), 0.14, { ...ORO, aspero: 0.3 });
  }
}

/** Jardinera de balcón: caja de hierro con hojas y flores que cuelgan. */
export function colgante(o: Obra, u: number, w: number, y: number, d: number, semilla: number, finas = false) {
  const azar = dado(semilla);
  moldura(o, [[u - w / 2, d - 0.1], [u - w / 2, d + 0.12], [u + w / 2, d + 0.12], [u + w / 2, d - 0.1]], [[-0.03, y], [0, y + 0.02], [0.02, y + 0.17], [0.035, y + 0.18], [0.035, y + 0.2], [-0.1, y + 0.2]], BRONCE);
  const verdes = [0x2f6a2c, 0x46803a, 0x24502a, 0x679444];
  for (let i = 0; i < w * (BASTO ? 24 : 44); i++) {
    const [x, g] = [u + (azar() - 0.5) * w * 0.95, azar() * 2.6 - 1.3];
    const cuelga = azar() < 0.4;
    const base = v(x, y + 0.2 - (cuelga ? azar() * 0.42 : 0), d + 0.02 + (cuelga ? 0.14 : (azar() - 0.5) * 0.16));
    hojita(o, base, v(Math.sin(g), cuelga ? -0.7 : 0.9 + azar(), Math.cos(g) * 0.8 + 0.2), 0.15 + azar() * 0.1, 0.07, verdes[i % 4], finas);
  }
  // De cerca, ramilletes de flores con sus pétalos; las demás, lirios menudos.
  if (finas) {
    const rosas = [0xf2a3c0, 0xf8c9da, 0xe587aa, 0xf9e6ee];
    for (let i = 0, n = Math.round(w * 6); i < n; i++) {
      const [x, alto] = [u + ((i + 0.2 + azar() * 0.6) / n - 0.5) * w * 0.9, y + 0.27 - azar() * 0.34];
      for (let k = 0; k < 3 + (i % 2); k++) {
        const g = k * 2.3 + azar();
        flor(o, v(x + Math.cos(g) * 0.05 * Math.min(1, k), alto + Math.sin(g) * 0.045 * Math.min(1, k), d + 0.22 - k * 0.008), v((azar() - 0.5) * 1.1, 0.25 + (azar() - 0.5) * 0.8, 1), 0.036 + azar() * 0.016, rosas[(i + (k > 2 ? 1 : 0)) % 4], azar() * 6);
      }
    }
    return;
  }
  for (let i = 0; i < w * 7; i++) lirio(o, v(u + (azar() - 0.5) * w * 0.9, y + 0.24 - azar() * 0.34, d + 0.2), v(azar() - 0.5, 0.4, 1), 0.05 + azar() * 0.025, { tono: azar() < 0.6 ? 0xf6eefc : 0xd9b6f0, aspero: 0.5, brillo: 0.04 });
}

/** Una flor de cinco pétalos redondeados, en copa: más oscura en el centro, con su botón amarillo. */
function flor(o: Obra, c: THREE.Vector3, hacia: THREE.Vector3, r: number, tono: number, giro: number) {
  const eje = hacia.normalize();
  const x = new THREE.Vector3().crossVectors(eje, v(0, 1, 0)).normalize();
  const y = new THREE.Vector3().crossVectors(eje, x);
  const n = BASTO ? 3 : 4;
  for (let p = 0; p < 5; p++) {
    const g = giro + (p / 5) * 2 * Math.PI;
    const sale = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g));
    const lado = new THREE.Vector3().crossVectors(eje, sale);
    const [s, color, orden]: number[][] = [[], [], []];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = r * (i === n ? 0.24 : 0.12 + 0.52 * Math.sin((Math.PI / 2) * Math.min(1, t * 1.35)));
      for (const k of [-1, 0, 1]) {
        // La punta, redonda: los bordes se quedan algo más cortos que el medio.
        const q = c.clone().addScaledVector(sale, r * (t - (i === n && k ? 0.1 : 0))).addScaledVector(lado, k * w).addScaledVector(eje, r * 0.4 * t * t + Math.abs(k) * w * 0.3);
        s.push(q.x, q.y, q.z);
        const luz = 0.5 + 0.6 * t;
        color.push(luz, luz * (0.75 + 0.25 * t), luz * (0.85 + 0.15 * t));
      }
      if (i < n) for (const k of [0, 1]) {
        const a = i * 3 + k;
        orden.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
    }
    const forma = new THREE.BufferGeometry();
    forma.setAttribute('position', new THREE.Float32BufferAttribute(s, 3));
    forma.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    forma.setIndex(orden);
    forma.computeVertexNormals();
    const reves = forma.clone();
    const { normal } = reves.attributes;
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    // Hacia dentro del abanico el revés es el que se ve según por dónde se mire: van los dos.
    for (const lados of [forma, reves]) o.poner('macizo', lados, { tono, aspero: 0.55, brillo: 0.07 });
  }
  for (let k = 0; k < 3; k++) {
    const g = giro + k * 2.1;
    bola(o, c.clone().addScaledVector(x, Math.cos(g) * r * 0.12).addScaledVector(y, Math.sin(g) * r * 0.12).addScaledVector(eje, r * 0.16), r * 0.11, { tono: 0xf0c04a, brillo: 0.35 }, 'macizo', 5);
  }
}

/**
 * Hoja de planta, vista por las dos caras: ancha por abajo, en punta, vencida por su peso, con el nervio claro. `fina`, las que se ven de cerca.
 * La luz le resbala seguida (31-12-2026: con cada triángulo a su aire, parecían de papel doblado).
 */
export function hojita(o: Obra, p: THREE.Vector3, hacia: THREE.Vector3, largo: number, ancho: number, tono: number, fina = false) {
  const f = hacia.normalize();
  const lado = new THREE.Vector3().crossVectors(f, v(0, 0.3, 1)).normalize();
  const alza = new THREE.Vector3().crossVectors(lado, f).normalize();
  const n = fina ? 10 : BASTO ? 3 : 4;
  const cruz = fina ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1];
  const [s, color, orden]: number[][] = [[], [], []];
  const q = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // La fina, como de hiedra: más ancha y con sus picos.
    const w = i === n ? 0 : Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * t) ** 0.72) * (ancho / 2) * (fina ? 1.25 + 0.3 * Math.cos(t * Math.PI * 5) : 1);
    for (const k of cruz) {
      // En los picos, los bordes tiran hacia la punta.
      q.copy(p).addScaledVector(f, t * largo + (fina ? Math.abs(k) * w * (0.35 - 0.6 * (1 - t) ** 3) : 0)).addScaledVector(lado, k * w).addScaledVector(alza, -t * t * largo * 0.28 + Math.abs(k) * w * 0.38);
      s.push(q.x, q.y, q.z);
      // En la base se tapan unas a otras: más oscura.
      const luz = (0.62 + 0.5 * t) * (k ? 0.92 : 1.3);
      color.push(luz, luz, luz * (k ? 1 : 0.8));
    }
    const m = cruz.length;
    if (i < n) for (let k = 0; k < m - 1; k++) {
      const a = i * m + k;
      orden.push(a, a + 1, a + m);
      orden.push(a + 1, a + m + 1, a + m);
    }
  }
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.Float32BufferAttribute(s, 3));
  forma.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  forma.setIndex(orden);
  forma.computeVertexNormals();
  const reves = forma.clone();
  const { normal } = reves.attributes;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  o.poner('macizo', forma, { tono, aspero: 0.35 });
  o.poner('macizo', reves, { tono, aspero: 0.45 });
  if (!fina) return;
  const nervio = [0.02, 0.35, 0.65, 0.9].map((t) => p.clone().addScaledVector(f, t * largo).addScaledVector(alza, -t * t * largo * 0.28 + 0.003));
  o.tubo(nervio, (t) => 0.0028 * (1.2 - t), { tono: 0x6f9448, aspero: 0.5 }, { lados: 3, pasos: 4 });
}

interface Tienda {
  u: Tramo;
  puerta: Tramo;
  cima: number;
  hombro: number;
  /** De cada planta, su losa y su techo. */
  plantas: readonly (readonly [Tramo, Tramo])[];
  remate: Tramo;
  vitrinas: readonly Tramo[];
}

/** La tienda de la marquesina (lámina d1, izquierda), entera menos la marquesina, que la pone fachadas.ts. Alturas: cada planta, su suelo y su techo. */
export function tienda(o: Obra, medidas: Tienda) {
  conFinura(o, () => hacerTienda(o, medidas));
}

function hacerTienda(o: Obra, { u, puerta, cima, hombro, plantas, remate, vitrinas }: Tienda) {
  const [u0, u1] = u;
  const bajo = plantas[0][0][0];
  const m = (puerta[0] + puerta[1]) / 2;

  // El muro, con sus tres huecos, y encima recuadros con moldura.
  const muro = new THREE.Shape([new THREE.Vector2(u0, 0), new THREE.Vector2(u1, 0), new THREE.Vector2(u1, bajo), new THREE.Vector2(u0, bajo)]);
  const hueco = portal(puerta, cima, hombro);
  muro.holes.push(new THREE.Path([...hueco].reverse().map(([a, b]) => new THREE.Vector2(a, b))));
  const altos: Tramo = [0.34, cima - 0.35];
  const ventana = ([a, b]: Tramo): Par[] => {
    const r = (b - a) * 0.32;
    const arco = (cx: number, g0: number, g1: number) => Array.from({ length: 9 }, (_, i) => [cx + Math.cos(g0 + ((g1 - g0) * i) / 8) * r, altos[1] - r + Math.sin(g0 + ((g1 - g0) * i) / 8) * r] as const);
    return [[a, altos[0]], ...arco(a + r, Math.PI, Math.PI / 2), ...arco(b - r, Math.PI / 2, 0), [b, altos[0]]];
  };
  for (const w of vitrinas) muro.holes.push(new THREE.Path([...ventana(w)].reverse().map(([a, b]) => new THREE.Vector2(a, b))));
  o.alzado('macizo', muro, [-0.25, 0.02], { ...PAVON, tono: 0x3a3e46 });

  // El arco: varias molduras una dentro de otra, el tubo de luz y un junquillo de oro a cada lado.
  moldura(o, portal(puerta, cima, hombro, 0.02), [[0, -0.3], [0, 0.05], ...curvo([0.01, 0.06], [0.07, 0.1], 0.02, 4), [0.1, 0.1], [0.11, 0.07], [0.19, 0.07], ...curvo([0.2, 0.07], [0.27, 0.07], -0.035, 5), [0.29, 0.05], [0.3, 0.02]], PAVON, { alzado: true });
  for (const [aparte, d, g] of [[0.035, 0.11, 0.014], [0.24, 0.115, 0.012], [0.31, 0.04, 0.014]]) o.tubo(portal(puerta, cima, hombro, aparte).map(([a, b]) => v(a, b, d)), g, ORO, { lados: 5, pasos: 110 });
  o.tubo(portal(puerta, cima, hombro, 0.15).map(([a, b]) => v(a, b, 0.095)), 0.034, LUZ, { lados: 7, pasos: 110 });
  // En los hombros del arco, un ramo que cae; en la clave, el lirio grande.
  const pone = (a: number, b: number) => v(a, b, 0.09);
  lirio(o, v(m, cima + 0.4, 0.14), v(0, 0.12, 1), 0.3);
  for (const s of [-1, 1]) {
    const c = (de: Par[]): Par[] => de.map(([a, b]) => [m + s * a, b]);
    // Siguen el arco por fuera: caen por el hombro y bajan hasta media puerta.
    const sigue = portal(puerta, cima, hombro, 0.4).filter(([a, b]) => (a - m) * s > 0.15 && b > 1.5);
    if (s < 0) sigue.reverse();
    const tallo = sigue.map(([a, b], i) => [a + s * Math.sin(i * 0.55) * 0.035, b + Math.sin(i * 0.55) * 0.03] as const);
    rizo(o, tallo, 0.03, ORO, pone, 7);
    hojear(o, tallo, pone, 17, 0.27, [NACAR, BRONCE, ESMALTE, NACAR, BRONCE], 0.97);
    const alto1 = c(latigo([0.2, cima + 0.42], 0.55, 1.9, -0.6, -6.2, 20));
    rizo(o, alto1, 0.022, BRONCE, pone, 6);
    hojear(o, alto1, pone, 6, 0.22, [ESMALTE, NACAR]);
    const caido = c(latigo([1.95, cima - 0.55], 0.5, 1.5, -0.4, -7.5, 18));
    rizo(o, caido, 0.02, BRONCE, pone, 6);
    hojear(o, caido, pone, 5, 0.2, [NACAR, BRONCE]);
    lirio(o, v(m + s * 1.05, cima + 0.62, 0.12), v(s * 0.4, 0.3, 1), 0.16);
    lirio(o, v(m + s * 2.15, cima - 0.42, 0.12), v(s * 0.5, 0.25, 1), 0.15);
    // Aplique a cada lado de la puerta.
    const x = m + s * ((puerta[1] - puerta[0]) / 2 + 0.17);
    o.tubo([v(x, hombro - 1.35, 0.1), v(x, hombro - 1, 0.2), v(x, hombro - 0.7, 0.27)], 0.016, ORO, { lados: 6, pasos: 10 });
  }

  // Sobre las vitrinas, un recuadro repujado; bajo la losa, un friso de lirios.
  for (const w of vitrinas) {
    const [a, b, y] = [w[0] - 0.02, w[1] + 0.02, altos[1] + 0.2];
    moldura(o, [[a, y], [a, bajo - 0.1], [b, bajo - 0.1], [b, y]], [[-0.05, 0.02], [-0.045, 0.045], ...curvo([-0.035, 0.05], [0, 0.05], -0.012, 3), [0.01, 0.02]], PAVON, { alzado: true, cerrado: true });
    for (const s of [-1, 1]) rizo(o, latigo([0, y + 0.08], 0.7, 0.95, 0.3, -8, 12).map(([x, h]) => [(a + b) / 2 + s * x, h] as const), 0.012, ORO, (x, h) => v(x, h, 0.05), 5);
  }
  // La puerta: junquillos, traviesa con dibujo y dos hojas con tiradores curvos.
  const [p0, p1] = [m - 1.02, m + 1.02];
  const techo = (x: number) => {
    let mayor = 0;
    for (let i = 1; i < hueco.length; i++) {
      const [[a, ya], [b, yb]] = [hueco[i - 1], hueco[i]];
      if ((a <= x && b >= x) || (b <= x && a >= x)) mayor = Math.max(mayor, ya + ((yb - ya) * (x - a)) / (b - a || 1));
    }
    return mayor;
  };
  const d = -0.16;
  const cristal = new THREE.ShapeGeometry(new THREE.Shape(hueco.map(([a, b]) => new THREE.Vector2(a, b))), 4).translate(0, 0, d);
  o.poner('cristal', cristal, VIDRIO);
  const varas = 12;
  for (let i = 1; i < varas; i++) {
    const x = puerta[0] + ((puerta[1] - puerta[0]) * i) / varas;
    const enPuerta = x > p0 - 0.05 && x < p1 + 0.05;
    o.caja('macizo', [x - 0.016, x + 0.016], [enPuerta ? 2.72 : 0, techo(x)], [d - 0.03, d + 0.045], HIERRO);
    o.tubo([v(x, enPuerta ? 2.72 : 0.4, d + 0.05), v(x, techo(x) - 0.05, d + 0.05)], 0.009, ORO, { lados: 4, pasos: 1, recto: true });
  }
  for (const [y, h] of [[0, 0.3], [2.6, 0.12]]) {
    const [a, b] = y ? [puerta[0] + 0.02, puerta[1] - 0.02] : [puerta[0], p0];
    for (const [c, e] of y ? [[a, b]] : [[a, b], [p1, puerta[1]]]) {
      o.caja('macizo', [c, e], [y, y + h], [d - 0.05, d + 0.07], PAVON);
      o.caja('macizo', [c, e], [y + h - 0.02, y + h + 0.012], [d - 0.05, d + 0.085], ORO);
    }
  }
  const enCristal = (a: number, b: number) => v(a, b, d + 0.02);
  for (const s of [-1, 1]) {
    // El dibujo sobre la traviesa: dos látigos que suben hacia el arco.
    const c = (de: Par[]): Par[] => de.map(([a, b]) => [m + s * a, b]);
    const sube = c(latigo([0.05, 2.75], 1.35, 2.3, -1.1, 3.8, 20));
    rizo(o, sube, 0.018, BRONCE, enCristal, 5);
    hojear(o, sube, (x, y) => v(x, y, d + 0.03), 6, 0.2, [NACAR, ESMALTE]);
    rizo(o, c(latigo([1.1, 2.75], 1.5, 1.9, -0.9, 4.6, 18)), 0.016, BRONCE, enCristal, 5);
    // Cada hoja: bastidor con moldura, zócalo repujado y tirador.
    const [a, b] = s < 0 ? [p0, m - 0.012] : [m + 0.012, p1];
    moldura(o, [[a, 0.02], [a, 2.58], [b, 2.58], [b, 0.02]], [[-0.1, d - 0.03], [-0.1, d + 0.05], ...curvo([-0.09, d + 0.06], [-0.05, d + 0.075], 0.012, 3), [0, d + 0.075], [0, d - 0.03]], { ...PAVON, aspero: 0.18 }, { alzado: true, cerrado: true });
    o.caja('macizo', [a + 0.09, b - 0.09], [0.1, 0.62], [d - 0.02, d + 0.03], BRONCE);
    lirio(o, v((a + b) / 2, 0.34, d + 0.03), v(0, 0.1, 1), 0.17, ORO);
    for (const k of [-1, 1]) rizo(o, latigo([0, 0.2], 0.6, 0.5, 1, 9, 10).map(([x, y]) => [(a + b) / 2 + k * x, y] as const), 0.012, ORO, (x, y) => v(x, y, d + 0.04), 5);
    const t = m + s * 0.17;
    o.tubo([v(t, 0.85, d + 0.07), v(t + s * 0.02, 0.95, d + 0.17), v(t + s * 0.07, 1.25, d + 0.2), v(t - s * 0.02, 1.6, d + 0.2), v(t + s * 0.04, 1.85, d + 0.17), v(t + s * 0.02, 1.95, d + 0.07)], (q) => 0.018 + Math.sin(q * Math.PI) * 0.008, ORO, { lados: 8, pasos: 26 });
    hojaViva(o, v(t + s * 0.06, 1.3, d + 0.21), v(s * 0.3, 1, 0.1), v(0, 0, 1), 0.2, 0.07, NACAR);
    for (const y of [0.35, 1.3, 2.2]) torno(o, [[0, 0.08], [0.018, 0.075], [0.018, -0.075], [0, -0.08]], ORO, v(s < 0 ? a : b, y, d + 0.08), 8);
  }
  // Umbral de piedra con su raya de luz.
  moldura(o, [[p0 - 0.35, 0], [p0 - 0.25, 0.42], [p1 + 0.25, 0.42], [p1 + 0.35, 0]], [[0, 0], [0, 0.04], [-0.02, 0.055], [-0.42, 0.055]], { tono: 0x8b8780, aspero: 0.25 });
  interior(o, [puerta[0] - 0.6, puerta[1] + 0.6], cima + 0.3, 4.6);

  // Las vitrinas de los lados.
  for (const [i, w] of vitrinas.entries()) {
    const borde = ventana(w);
    moldura(o, borde, [[-0.03, -0.1], [-0.03, 0.03], ...curvo([-0.02, 0.05], [0.03, 0.09], 0.02, 4), [0.06, 0.09], ...curvo([0.07, 0.07], [0.12, 0.04], -0.015, 3), [0.13, 0.02]], PAVON, { alzado: true });
    o.tubo(borde.map(([a, b]) => v(a, b, 0.085)), 0.011, ORO, { lados: 5, pasos: 50 });
    const forma = new THREE.ShapeGeometry(new THREE.Shape(borde.map(([a, b]) => new THREE.Vector2(a, b))), 4).translate(0, 0, -0.02);
    o.poner('cristal', forma, VIDRIO);
    const c = (w[0] + w[1]) / 2;
    for (const s of [-1, 1]) {
      const c1 = (de: Par[]): Par[] => de.map(([a, b]) => [c + s * a, b]);
      rizo(o, c1(latigo([(w[1] - w[0]) / 2, altos[1] - 1.5], 1.7, 1.5, 0.5, 4.4, 14)), 0.014, HIERRO, (a, b) => v(a, b, 0.005), 5);
      rizo(o, c1(latigo([0, altos[1] - 1.1], 1.2, 1.05, -1, 5, 12)), 0.012, BRONCE, (a, b) => v(a, b, 0.005), 5);
      hojaViva(o, v(c + s * 0.12, altos[1] - 0.72, 0.01), v(s * 0.6, 1, 0.1), v(0, 0, 1), 0.2, 0.08, NACAR);
    }
    o.caja('macizo', [c - 0.012, c + 0.012], [altos[0], altos[1] - 1.1], [-0.03, 0.02], HIERRO);
    // Alféizar con ménsulas y zócalo.
    moldura(o, [[w[0] - 0.12, 0], [w[0] - 0.12, 0.16], [w[1] + 0.12, 0.16], [w[1] + 0.12, 0]], [[-0.1, 0.24], ...curvo([-0.06, 0.25], [0, 0.29], -0.015, 3), [0, 0.33], [-0.16, 0.345]], { ...PAVON, aspero: 0.18 });
    vitrina(o, [w[0] - 0.05, w[1] + 0.05], [0.2, altos[1] + 0.1], 51 + i * 7);
    o.foco(c, 1.9, 0.9, CALOR, 3.4);
  }
  for (const x of [puerta[0] + 0.5, m, puerta[1] - 0.5]) o.foco(x, 1.9, 0.9, CALOR, 4);

  // Pilastras a los dos lados y entre los huecos; zócalo corrido.
  pilastra(o, u0 + 0.24, 0.42, [0, bajo], 0.14, 5);
  pilastra(o, u1 - 0.26, 0.42, [0, bajo], 0.14, 6);
  for (const [a, b] of [[u0, puerta[0] - 0.02], [puerta[1] + 0.02, u1]]) moldura(o, [[a, 0.02], [b, 0.02]], [[0.05, 0], [0.05, 0.16], ...curvo([0.045, 0.17], [0, 0.24], -0.012, 3)], PAVON);

  // Las plantas de arriba.
  plantas.forEach(([losa, techoP], i) => {
    const suelo = losa[1];
    salon(o, [u0 + 0.1, u1 - 0.1], [suelo, techoP[0]], 11 + i, i ? 0.45 : 0.85);
    ventanal(o, [u0 + 0.45, u1 - 0.45], [suelo + 0.02, techoP[0] - 0.02], 14, 0.3, 0.7);
    for (const s of [0, 1]) pilastra(o, s ? u1 - 0.24 : u0 + 0.24, 0.4, [suelo, techoP[0]], 0.4, 20 + i * 2 + s);
    balcon(o, [u0 - 0.1, u1 + 0.1], losa, 0.86, 8);
    if (i) for (let k = 0; k < 7; k++) mensula(o, u0 + 0.5 + (k * (u1 - u0 - 1)) / 6, losa[0], 0.62, 0.55);
    for (const [k, x] of [u0 + 2.1, m, u1 - 2.1].entries()) if ((i + k) % 2 === 0) colgante(o, x, 1.3, suelo + 0.72, 0.86, 70 + i * 3 + k);
    for (const x of [u0 + 1.8, m, u1 - 1.8]) o.foco(x, suelo + 1.2, 1.1, CALOR, i ? 0.8 : 1.6);
  });
  // El remate: cornisa grande con hojas debajo, y la crestería.
  const [r0, r1] = remate;
  const h = r1 - r0;
  const cornisa = volado([u0 - 0.12, u1 + 0.12], 0.62, 0.4);
  moldura(o, cornisa, [[-0.62, r0], [-0.3, r0], ...curvo([-0.28, r0 + 0.02], [-0.04, r0 + h * 0.5], -0.1), [0, r0 + h * 0.52], [0, r0 + h * 0.72], ...curvo([0.03, r0 + h * 0.75], [0.09, r1 - 0.04], -0.02), [0.09, r1], [-0.62, r1]], PAVON);
  for (const y of [r0 + h * 0.62, r1 - 0.02]) moldura(o, cornisa, curvo([y > r1 - 0.1 ? 0.09 : 0.003, y - 0.02], [y > r1 - 0.1 ? 0.09 : 0.003, y + 0.02], 0.014, 3), ORO);
  for (let i = 0; i < 26; i++) hojaViva(o, v(u0 + 0.35 + (i * (u1 - u0 - 0.7)) / 25, r0 + 0.02, 0.36), v(0, 1, 0.75), v(0, 0, 1), 0.27, 0.2, BRONCE, 0.8);
  cresteria(o, [u0 + 0.2, u1 - 0.2], r1, 0.42);
  bajante(o, u0 - 0.72, r0, 0.24);
  rotulo(o, u1 + 0.12, plantas[0][0][1] + 1.35, 0.95);
}

/** La farola de la lámina d3: funda abierta que enseña la luz, dos brazos que suben juntos y se abren, y una campana de cristal con costillas. */
export const farola = (o: Obra) => conFinura(o, () => hacerFarola(o));

/** Una barra que se dobla de lado, en el plano de `y` y `z`: ovalada, con lo ancha y lo gruesa que sea en cada sitio. */
function cinta(o: Obra, curva: THREE.Curve<THREE.Vector3>, ancho: (t: number) => number, canto: (t: number) => number, acabado: Acabado, pasos: number, lados: number) {
  const [P, L] = [trozos(pasos, 10), trozos(lados, 6)];
  const forma = new THREE.PlaneGeometry(1, 1, L, P);
  const { position, normal } = forma.attributes;
  for (let i = 0; i < position.count; i++) {
    const [g, t] = [(position.getX(i) + 0.5) * 2 * Math.PI, position.getY(i) + 0.5];
    const [q, va, a, b] = [curva.getPointAt(t), curva.getTangentAt(t), ancho(t), canto(t)];
    const [x, z] = [Math.cos(g), Math.sin(g)];
    position.setXYZ(i, q.x + x * a, q.y - va.z * z * b, q.z + va.y * z * b);
    const n = v(x * b, -va.z * z * a, va.y * z * a).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  o.poner('macizo', forma, acabado);
}

function hacerFarola(o: Obra) {
  torno(o, [[0, 0.12], [0.3, 0.12], [0.32, 0.105], [0.32, 0.085], [0.36, 0.075], [0.375, 0.05], [0.375, 0]], { ...PAVON, aspero: 0.2 }, undefined, 44);
  torno(o, [[0.325, 0.108], [0.334, 0.097], [0.325, 0.086]], ORO, undefined, 44);
  for (let i = 0; i < 8; i++) {
    const g = (i / 8) * 2 * Math.PI;
    const forma = new THREE.CylinderGeometry(0.022, 0.024, 0.025, 6).translate(Math.cos(g) * 0.275, 0.132, Math.sin(g) * 0.275);
    o.poner('macizo', forma, ORO);
  }
  torno(o, [[0.2, 0.34], [0.215, 0.32], [0.215, 0.18], [0.235, 0.14], [0.26, 0.12]], PAVON, undefined, 40);
  torno(o, [[0.217, 0.35], [0.226, 0.335], [0.217, 0.32]], ORO, undefined, 40);
  const LISO: Acabado = { tono: 0x3b3e44, metal: 1, aspero: 0.14 };
  // La funda de abajo y la de arriba, cortadas al bies: por delante se abren y se ve la luz.
  const funda = (abajo: (g: number) => number, arriba: (g: number) => number, r: (y: number) => number, filo: 'arriba' | 'abajo') => {
    const forma = new THREE.CylinderGeometry(1, 1, 1, trozos(48, 20), trozos(16, 10), true);
    const { position } = forma.attributes;
    const linea: THREE.Vector3[] = [];
    for (let i = 0; i < position.count; i++) {
      const g = Math.atan2(position.getX(i), position.getZ(i));
      const t = position.getY(i) + 0.5;
      const y = abajo(g) + (arriba(g) - abajo(g)) * t;
      position.setXYZ(i, Math.sin(g) * r(y), y, Math.cos(g) * r(y));
    }
    forma.computeVertexNormals();
    // La de arriba, del mismo metal que los brazos: donde se juntan no se nota.
    o.poner('macizo', forma, filo === 'abajo' ? LISO : { ...PAVON, aspero: 0.17 });
    for (let i = 0; i < 40; i++) {
      const g = (i / 40) * 2 * Math.PI;
      const y = (filo === 'arriba' ? arriba : abajo)(g);
      linea.push(v(Math.sin(g) * r(y), y, Math.cos(g) * r(y)));
    }
    o.tubo(linea, 0.011, ORO, { lados: 5, pasos: 80, cerrado: true });
  };
  const frente = (g: number) => Math.max(0, Math.cos(g)) ** 0.7;
  // Por arriba se va cerrando hasta perderse entre los dos brazos, que salen de dentro: sin escalón.
  const grueso = (y: number) => 0.2 - 0.05 * THREE.MathUtils.smoothstep(y, 0.3, 2.6) - 0.09 * THREE.MathUtils.smoothstep(y, 2.6, 3.7);
  funda(() => 0.33, (g) => 2.5 - 1.72 * frente(g - 0.25), grueso, 'arriba');
  funda((g) => 2.45 + 0.28 * frente(g + 0.3) - 0.25 * frente(g + Math.PI), () => 3.7, (y) => grueso(y) + 0.006, 'abajo');
  torno(o, [[0.128, 2.72], [0.148, 0.5]], { ...LUZ, brillo: 2.6 }, undefined, 24);
  for (const g of [-0.75, -0.1, 0.55, 1.2]) o.tubo([0.5, 1.5, 2.6].map((y) => v(Math.sin(g) * (grueso(y) - 0.012), y, Math.cos(g) * (grueso(y) - 0.012))), 0.011, ORO, { lados: 5, pasos: 6 });
  // Del tronco nacen dos brazos que suben juntos y se van abriendo: el de delante abraza la campana por detrás y se posa en su corona; el de
  // atrás, una hoja ancha con su raya de luz, llega a la punta, dobla y pasa por encima hasta el borde de delante.
  const c = v(0, 5.42, 1.12);
  const [delante, detras, arco] = [
    [[2.5, 0.05], [3.1, 0.052], [3.6, 0.075], [4.1, 0.14], [4.6, 0.24], [5.05, 0.33], [5.4, 0.375], [5.66, 0.46], [5.82, 0.66], [5.85, 0.9], [5.8, 1.08]],
    [[2.5, -0.05], [3.1, -0.055], [3.6, -0.1], [4.1, -0.22], [4.6, -0.41], [5.05, -0.63], [5.45, -0.85], [5.74, -1]],
    [[5.6, -0.93], [5.74, -1], [5.86, -1.03], [5.97, -0.96], [6.1, -0.74], [6.27, -0.25], [6.31, 0.32], [6.2, 0.9], [5.95, 1.4], [5.66, 1.71], [5.41, 1.83]],
  ].map((l) => new THREE.CatmullRomCurve3(l.map(([y, z]) => v(0, y, z)), false, 'centripetal'));
  const suave = THREE.MathUtils.smoothstep;
  cinta(o, delante, (t) => 0.088 - 0.056 * suave(t, 0.12, 0.8), (t) => 0.066 - 0.036 * suave(t, 0.1, 0.8), LISO, 46, 14);
  const [anchoDetras, cantoDetras] = [(t: number) => 0.088 + 0.012 * Math.sin(Math.PI * t) - 0.05 * suave(t, 0.7, 1), (t: number) => 0.066 - 0.034 * suave(t, 0.15, 0.85)];
  cinta(o, detras, anchoDetras, cantoDetras, LISO, 40, 16);
  cinta(o, arco, (t) => 0.038 + 0.014 * suave(t, 0.1, 0.35) - 0.03 * suave(t, 0.5, 1), (t) => 0.032 - 0.014 * suave(t, 0.4, 1), LISO, 56, 12);
  // Pegado a un brazo: `x` hacia el lado y `sale` hacia la campana.
  const junto = (curva: THREE.Curve<THREE.Vector3>, t0: number, t1: number, n: number, x: (t: number) => number, sale: (t: number) => number) => Array.from({ length: n + 1 }, (_, i) => {
    const t = t0 + ((t1 - t0) * i) / n;
    const va = curva.getTangentAt(t);
    return curva.getPointAt(t).add(v(x(t), -va.z * sale(t), va.y * sale(t)));
  });
  const luz = new THREE.CatmullRomCurve3(junto(detras, 0.3, 0.97, 16, () => 0, cantoDetras), false, 'centripetal');
  cinta(o, luz, (t) => 0.006 + 0.036 * Math.sin(Math.PI * Math.min(1, t * 1.1)) ** 0.6, () => 0.012, { ...LUZ, brillo: 3 }, 36, 8);
  for (const s of [-1, 1]) {
    o.tubo(junto(detras, 0.22, 0.985, 18, (t) => s * anchoDetras(t) * 0.72, (t) => cantoDetras(t) * 0.8), 0.009, ORO, { pasos: 40, lados: 5 });
    o.tubo(junto(delante, 0.16, 0.97, 20, (t) => s * (0.088 - 0.056 * suave(t, 0.12, 0.8)) * 0.8, (t) => -(0.066 - 0.036 * suave(t, 0.1, 0.8)) * 0.7), 0.008, ORO, { pasos: 46, lados: 5 });
  }
  o.tubo(junto(arco, 0.12, 0.98, 24, () => 0, (t) => -(0.032 - 0.014 * suave(t, 0.4, 1))), 0.01, ORO, { pasos: 56, lados: 5 });
  bola(o, v(0, 5.4, 1.84), 0.034, ORO, 'macizo', 10);
  // Sin hojas ni zarcillos: en la lámina no los lleva (lo señaló el 31-12-2026).

  // La campana.
  torno(o, [[0, 0.5], [0.02, 0.49], [0.035, 0.455], [0.02, 0.42], [0.04, 0.4], [0.05, 0.36]], ORO, c, 16);
  torno(o, [[0, 0.37], [0.2, 0.36], [0.215, 0.345], [0.2, 0.325], [0.13, 0.31], [0.15, 0.29], [0.25, 0.272], [0.27, 0.26], [0.27, 0.235], [0.46, 0.17], [0.62, 0.08], [0.7, 0.01], [0.715, -0.005], [0.71, -0.035], [0.66, -0.045]], { ...PAVON, aspero: 0.16 }, c, 56);
  for (const [r, y] of [[0.272, 0.248], [0.716, -0.018]]) o.poner('macizo', new THREE.TorusGeometry(r, 0.012, trozos(6, 3), trozos(56, 12)).rotateX(Math.PI / 2).translate(c.x, c.y + y, c.z), ORO);
  if (!BASTO) for (let i = 0; i < 32; i++) bola(o, v(c.x + Math.cos((i / 32) * 2 * Math.PI) * 0.665, c.y + 0.052, c.z + Math.sin((i / 32) * 2 * Math.PI) * 0.665), 0.014, ORO, 'macizo', 6);
  // Más cálida por el borde que por el centro.
  const CUENCO = trozos(12, 6);
  const cuenco: Par[] = Array.from({ length: CUENCO + 1 }, (_, i, g = (i / CUENCO) * 0.49 * Math.PI) => [0.655 * Math.cos(g), -0.04 - 0.285 * Math.sin(g)]);
  const corte = Math.round(CUENCO * 0.4);
  torno(o, cuenco.slice(0, corte + 1), { tono: 0xffbf80, brillo: 1.7 }, c, 48);
  torno(o, cuenco.slice(corte), { tono: 0xffd3a0, brillo: 2.5 }, c, 48);
  for (let i = 0; i < 8; i++) {
    const g = (i / 8) * 2 * Math.PI;
    o.tubo(cuenco.map(([r, y]) => v(c.x + Math.cos(g) * (r + 0.006), c.y + y - 0.006, c.z + Math.sin(g) * (r + 0.006))), 0.012, BRONCE, { lados: 5, pasos: 20 });
  }
  torno(o, [[0.05, -0.32], [0.06, -0.335], [0.03, -0.36], [0.02, -0.39], [0, -0.41]], ORO, c, 14);
  o.foco(c.x, c.y - 0.9, c.z, 0xffd09e, 26, true);
  o.foco(0, 1.6, 0.6, 0xffd09e, 3, true);
  o.tope(0, 0, 0.26, 5.4);
}
