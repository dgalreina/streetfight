/**
 * Los edificios de la calle, copiados de las láminas de frente (referencias/escenario, d1 y d2). Las medidas salen de ahí: X e Y pasan de
 * puntos de la lámina a metros. `d` es hacia la calle; 0, la línea de la pared.
 */
import * as THREE from 'three/webgpu';
import { balcones, vidriera } from './casas';
import { enfrente } from './enfrente';
import { VISTAS } from './materiales';
import { ALTO, X, Y } from './medidas';
import { dado, v, type Acabado, type Obra } from './obra';
import { hojaViva, tienda } from './rico';

export const METAL: Acabado = { tono: 0x6a7079, metal: 0.9, aspero: 0.27 };
export const NEGRO: Acabado = { tono: 0x33373e, metal: 0.75, aspero: 0.32 };
export const ORO: Acabado = { tono: 0xd2ab74, metal: 1, aspero: 0.22 };
const BARRA: Acabado = { tono: 0x3a3733, metal: 0.9, aspero: 0.3 };
const PIEDRA: Acabado = { tono: 0xffffff };
export const CALIDA: Acabado = { tono: 0xffc684, brillo: 5 };
export const CIAN: Acabado = { tono: 0x4fd8ff, brillo: 4.5 };
/** El de las torres, más suave que el neón de la calle. */
export const CELESTE: Acabado = { tono: 0x5cb4e6, brillo: 1.5 };
const CALOR = 0xffcd98;

type Tramo = readonly [number, number];

/** Rectángulo de esquinas redondas. */
export function redondo([x0, x1]: Tramo, [y0, y1]: Tramo, r: number | readonly number[]) {
  const [a, b, c, d] = typeof r === 'number' ? [r, r, r, r] : r; // Abajo izquierda, abajo derecha, arriba derecha, arriba izquierda.
  const s = new THREE.Shape();
  s.moveTo(x0 + a, y0).lineTo(x1 - b, y0);
  if (b) s.absarc(x1 - b, y0 + b, b, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - c);
  if (c) s.absarc(x1 - c, y1 - c, c, 0, Math.PI / 2, false);
  s.lineTo(x0 + d, y1);
  if (d) s.absarc(x0 + d, y1 - d, d, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + a);
  if (a) s.absarc(x0 + a, y0 + a, a, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** No todo está abierto (lo pidió el 30-12-2026, algo más oscura): cuánto alumbra cada sala, siempre igual para el mismo sitio. */
let tanda = 0;
export const cambiarTanda = (n: number) => (tanda = n);
const APAGADA = 0.07;
function encendida(semilla: number) {
  // Las plantas de la calle de las puertas grandes, siempre.
  if (semilla === 3 || semilla === 71) return tanda === 0 || semilla === 71 ? 0.85 : APAGADA;
  const suerte = Math.abs(Math.sin(semilla * 12.9898 + tanda * 78.233) * 43758.5453) % 1;
  return suerte < 0.5 ? APAGADA : 0.6 + suerte * 0.35;
}

type Mueble = 'tienda' | 'salon' | 'armilar' | 'hoja' | 'flor';

/** Lo que se ve tras un cristal: una sala con fondo de listones, aros de luz en el techo y sus muebles. */
function sala(o: Obra, [u0, u1]: Tramo, [y0, y1]: Tramo, muebles: readonly Mueble[], semilla: number, fondo = 3, plena = 1) {
  const fuerza = plena * encendida(semilla);
  const cerrada = fuerza < 0.2;
  o.abierto = 0.12;
  const azar = dado(semilla);
  const ancho = u1 - u0;
  // La luz de dentro se apunta como brillo: así no depende de los focos de la calle.
  const lisa = (tono: number, brillo: number): Acabado => ({ tono, aspero: 0.7, brillo: brillo * fuerza });
  o.caja('macizo', [u0, u1], [y0, y0 + 0.03], [-fondo, -0.1], { tono: 0x9a8468, aspero: 0.14, brillo: 0.3 * fuerza });
  o.caja('macizo', [u0, u1], [y1 - 0.03, y1], [-fondo, -0.1], lisa(0x74624a, 0.35));
  o.caja('macizo', [u0, u1], [y0, y1], [-fondo - 0.1, -fondo], lisa(0x3c3226, 0.16));
  for (const u of [u0, u1 - 0.04]) o.caja('macizo', [u, u + 0.04], [y0, y1], [-fondo, -0.1], lisa(0x5c503e, 0.22));
  const listones = Math.round(ancho / 0.42);
  for (let i = 0; i < listones; i++) {
    const u = u0 + ((i + 0.5) * ancho) / listones;
    const claro = azar();
    // Bañados desde arriba: se apagan hacia el suelo.
    for (let k = 0; k < 4; k++) {
      const [a, b] = [y0 + ((y1 - y0) * k) / 4, y0 + ((y1 - y0) * (k + 1)) / 4];
      o.caja('macizo', [u - 0.13, u + 0.13], [a, b], [-fondo, -fondo + 0.08], lisa(0xb0905e, (0.05 + claro ** 3 * 0.42) * (0.45 + k * 0.5)));
    }
    if (claro > 0.6) o.caja('macizo', [u + 0.17, u + 0.2], [y0 + 0.3, y1 - 0.3], [-fondo, -fondo + 0.05], { ...CALIDA, brillo: 2.6 * fuerza });
  }
  const aros = Math.max(1, Math.round(ancho / 4.5));
  for (let i = 0; i < aros; i++) {
    const [cu, r] = [u0 + ((i + 0.5) * ancho) / aros, Math.min(1.5, ancho / aros / 2.6)];
    for (const [k, cual] of [[1, 0], [0.55, 0.22]]) {
      const aro = Array.from({ length: 14 }, (_, j) => v(cu + Math.cos((j / 14) * 2 * Math.PI) * r * k, y1 - 0.35 - cual, -fondo / 2 + Math.sin((j / 14) * 2 * Math.PI) * r * k * 0.7));
      o.tubo(aro, 0.035, { ...CALIDA, brillo: cerrada ? 0.05 : 4 * fuerza }, { cerrado: true, pasos: 24, lados: 4 });
    }
  }
  const hueco = ancho / muebles.length;
  muebles.forEach((cual, i) => {
    const u = u0 + hueco * (i + 0.5);
    const d = -1.35 - azar() * 0.4;
    if (cual === 'salon') return mesa(o, u, y0, d, azar, fuerza);
    const alto = 0.95;
    cilindro(o, u, y0, d, Math.min(0.62, hueco * 0.36), alto, lisa(0x8a7a68, 0.16));
    cilindro(o, u, y0 + alto, d, Math.min(0.66, hueco * 0.38), 0.05, lisa(0xffdfb0, 0.6));
    if (cual === 'armilar') return armilar(o, u, y0 + alto + 0.95, d, cerrada ? 0.12 : 1);
    if (cual === 'hoja' || cual === 'flor') {
      const w = cual === 'hoja' ? 0.75 : 1.05;
      o.cartel('cristalina', [u - w, u + w], [y0 + alto, y0 + alto + w * 2.72], d, VISTAS[cual], { tono: 0xffffff, brillo: cerrada ? 0.7 : 1.5 });
      return;
    }
    for (let k = -1; k <= 1; k++) esfera(o, u + k * 0.36, y0 + alto + 0.2 + (k ? 0 : 0.14), d, k ? 0.13 : 0.24, azar() < 0.4 ? 0x7d68e8 : 0xe8b56c, 0.6 * fuerza);
    // Estantería detrás, con cosas que brillan.
    for (let h = 1; h < 4; h++) {
      const y = y0 + 0.5 + h * 0.62;
      if (y > y1 - 0.8) break;
      o.caja('macizo', [u - 0.75, u + 0.75], [y, y + 0.03], [-fondo + 0.1, -fondo + 0.42], lisa(0xc09056, 0.8));
      for (let k = 0; k < 3; k++) esfera(o, u - 0.5 + k * 0.5 + azar() * 0.1, y + 0.14, -fondo + 0.26, 0.07 + azar() * 0.05, azar() < 0.45 ? 0x8a78f0 : 0xf0c07c, 0.9 * fuerza);
    }
  });
  o.abierto = 1;
}

function cilindro(o: Obra, u: number, y: number, d: number, r: number, alto: number, acabado: Acabado, lados = 18, arriba = r) {
  o.poner('macizo', new THREE.CylinderGeometry(arriba, r, alto, lados, 1).translate(u, y + alto / 2, d), acabado);
}
const esfera = (o: Obra, u: number, y: number, d: number, r: number, tono: number, brillo: number) => o.poner('macizo', new THREE.SphereGeometry(r, 10, 7).translate(u, y, d), { tono, aspero: 0.1, brillo });

function armilar(o: Obra, u: number, y: number, d: number, luz: number) {
  for (const giro of [0, 1.1, 2.2]) {
    const m = new THREE.Matrix4().makeRotationY(giro).setPosition(u, y, d);
    o.poner('macizo', new THREE.TorusGeometry(0.62, 0.025, 5, 28), { ...ORO, brillo: 1.1 * luz }, m);
  }
  o.poner('macizo', new THREE.TorusGeometry(0.72, 0.03, 5, 28), { ...ORO, brillo: 1.1 * luz }, new THREE.Matrix4().makeRotationX(1.35).setPosition(u, y, d));
  esfera(o, u, y, d, 0.16, 0xffd28a, 3 * luz);
}

function mesa(o: Obra, u: number, y: number, d: number, azar: () => number, fuerza: number) {
  const oscuro: Acabado = { tono: 0x4b4038, aspero: 0.6, brillo: 0.22 * fuerza };
  cilindro(o, u, y + 0.68, d, 0.6, 0.05, { ...oscuro, tono: 0x80613f }, 16);
  cilindro(o, u, y, d, 0.05, 0.7, oscuro, 6);
  for (const lado of [-1, 1]) {
    o.poner('macizo', new THREE.CylinderGeometry(0.36, 0.3, 0.75, 12, 1, false).translate(u + lado * 1.05, y + 0.38, d), oscuro);
  }
  cilindro(o, u, y + 0.73, d, 0.025, 0.3, ORO, 6);
  if (azar() < 0.5) esfera(o, u, y + 1.15, d, 0.15, 0xffe3b5, 3.4 * fuerza);
  else o.poner('macizo', new THREE.SphereGeometry(0.27, 14, 6, 0, 2 * Math.PI, 0, Math.PI / 2).translate(u, y + 1.0, d), { tono: 0xffdba6, brillo: 2.8 * fuerza });
}

/** Barrotes finos y cristal, de lado a lado. */
function barrotes(o: Obra, [u0, u1]: Tramo, [y0, y1]: Tramo, cuantos: number, traviesas: readonly number[] = [], d = 0) {
  for (let i = 0; i <= cuantos; i++) {
    const u = u0 + ((u1 - u0) * i) / cuantos;
    const gordo = i % 3 === 0 ? 0.05 : 0.026;
    o.caja('macizo', [u - gordo, u + gordo], [y0, y1], [d - 0.09, d + 0.03], BARRA);
    if (i % 3 === 0) o.caja('macizo', [u - 0.012, u + 0.012], [y0, y1], [d + 0.03, d + 0.045], ORO);
  }
  for (const y of [y0 + 0.05, ...traviesas, y1 - 0.05]) o.caja('macizo', [u0, u1], [y - 0.045, y + 0.045], [d - 0.09, d + 0.04], BARRA);
  const forma = new THREE.PlaneGeometry(u1 - u0, y1 - y0, Math.ceil((u1 - u0) / 1.5), 1);
  const { uv } = forma.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (u1 - u0), uv.getY(i) * (y1 - y0));
  o.poner('cristal', forma.translate((u0 + u1) / 2, (y0 + y1) / 2, d - 0.03), { tono: 0xffffff });
}

/** Cornisa entre plantas: plancha oscura de esquinas redondas con un filo dorado. */
function cornisa(o: Obra, [u0, u1]: Tramo, [y0, y1]: Tramo, vuelo: number, r = 0.35, oro = true) {
  const plancha = (mas: number) => redondo([u0 - mas, u1 + mas], [-0.3, vuelo + mas], [0, 0, r, r]);
  o.planta('macizo', plancha(0), [y0, y1], METAL);
  o.planta('macizo', plancha(0.05), [y1 - 0.09, y1], { ...METAL, aspero: 0.18 });
  if (oro) o.planta('macizo', plancha(0.025), [y0 + 0.02, y0 + 0.055], ORO);
}

function baranda(o: Obra, [u0, u1]: Tramo, y: number, d: number) {
  const r = 0.3;
  const linea = (h: number) => [v(u0, h, 0), v(u0, h, d - r), v(u0 + r, h, d), v((u0 + u1) / 2, h, d), v(u1 - r, h, d), v(u1, h, d - r), v(u1, h, 0)];
  for (const [h, g] of [[y + 1, 0.035], [y + 0.72, 0.014], [y + 0.12, 0.018]]) o.tubo(linea(h), g, h > y + 0.9 ? METAL : BARRA, { pasos: 26, lados: 5 });
  const n = Math.round((u1 - u0) / 1.05);
  for (let i = 0; i <= n; i++) {
    const u = u0 + 0.12 + ((u1 - u0 - 0.24) * i) / n;
    o.caja('macizo', [u - 0.014, u + 0.014], [y, y + 1], [d - 0.03, d - 0.005], BARRA);
  }
}

/** Barra de luz vertical, con sus remates. */
function regleta(o: Obra, u: number, [y0, y1]: Tramo, d: number, foco = 3) {
  o.caja('macizo', [u - 0.075, u + 0.075], [y0, y1], [d, d + 0.09], CALIDA);
  for (const y of [y0, y1 - 0.14]) o.caja('macizo', [u - 0.1, u + 0.1], [y, y + 0.14], [d, d + 0.12], ORO);
  const n = Math.max(1, Math.round((y1 - y0) / 2.2));
  for (let i = 0; i < n; i++) o.foco(u, y0 + ((i + 0.5) * (y1 - y0)) / n, d + 0.45, CALOR, foco / n + 0.5, true);
}

/** Línea de neón que sigue ese camino. */
function neon(o: Obra, puntos: readonly THREE.Vector3[], tono: Acabado, grueso = 0.055) {
  o.tubo(puntos, grueso, tono, { pasos: puntos.length * 6, lados: 6 });
}

/** El arco de luz de las puertas: hombros bajos y centro alto, como en la lámina. */
function contornoPuerta([u0, u1]: Tramo, [y0, y1]: Tramo, hombro: number) {
  const s: THREE.Vector3[] = [];
  const m = (u0 + u1) / 2;
  const w = u1 - u0;
  const medio = [[0, y0], [0, hombro - 0.5], [0.02, hombro + 0.05], [0.09, hombro + 0.42], [0.155, hombro + 0.75], [0.2, y1 - 0.45], [0.27, y1 - 0.12], [0.36, y1]];
  for (const [f, y] of medio) s.push(v(u0 + f * w, y));
  s.push(v(m, y1 + 0.03));
  for (const [f, y] of [...medio].reverse()) s.push(v(u1 - f * w, y));
  return s;
}

function puerta(o: Obra, pared: Tramo, alto: number, hueco: Tramo, cima: number, hombro: number, muebles: readonly Mueble[], semilla: number) {
  const camino = contornoPuerta(hueco, [0, cima], hombro);
  const curva = new THREE.CatmullRomCurve3(camino, false, 'centripetal').getPoints(60).map((q) => new THREE.Vector2(q.x, Math.max(0, q.y)));
  const muro = redondo(pared, [0, alto], 0);
  muro.holes.push(new THREE.Path([...curva].reverse()));
  o.alzado('macizo', muro, [-0.25, 0.02], NEGRO);
  neon(o, camino.map((q) => v(q.x, q.y, 0.09)), CALIDA, 0.06);
  for (const [g, aparte] of [[0.035, 0.11], [0.03, -0.1]]) {
    const m = (hueco[0] + hueco[1]) / 2;
    o.tubo(camino.map((q) => v(q.x + Math.sign(q.x - m) * aparte, q.y + (q.y > hombro ? aparte : 0), 0.07)), g, ORO, { pasos: 60, lados: 5 });
  }
  sala(o, [hueco[0] - 0.4, hueco[1] + 0.4], [0.02, cima + 0.25], muebles, semilla, 3.6, 1.15);
  barrotes(o, hueco, [0, cima], 9, [], -0.18);
  const m = (hueco[0] + hueco[1]) / 2;
  for (const u of [hueco[0] + 0.4, m, hueco[1] - 0.4]) o.foco(u, 1.9, 0.9, CALOR, 1.6 + 2.8 * encendida(semilla));
}

/** Planta con cristales de lado a lado. */
function piso(o: Obra, u: Tramo, y: Tramo, cuantos: number, muebles: readonly Mueble[], semilla: number, { d = 0, traviesas = [] as number[], fuerza = 0.8, foco = 1.6 } = {}) {
  sala(o, u, y, muebles, semilla, 3 + d, fuerza);
  barrotes(o, u, y, cuantos, traviesas, d);
  const n = Math.max(1, Math.round((u[1] - u[0]) / 3));
  for (let i = 0; i < n; i++) o.foco(u[0] + ((i + 0.5) * (u[1] - u[0])) / n, (y[0] + y[1]) / 2, d + 0.9, CALOR, foco * encendida(semilla));
}

/** Hoja de metal o de cristal de la marquesina. */
function hoja(o: Obra, sitio: THREE.Vector3, giro: number, largo: number, tono: number) {
  hojaViva(o, sitio, v(-Math.sin(giro), Math.cos(giro), 0.12), v(0, 0, 1), largo * 1.1, largo * 0.46, { tono, metal: 0.05, aspero: 0.16, brillo: 0.12 }, 0.7);
}

/** La marquesina de cristal con ménsulas como enredaderas (lámina d3). */
export function marquesina(o: Obra, [u0, u1]: Tramo, y: number, vuelo: number, r: number, columnas = true) {
  const fuera = redondo([u0, u1], [0, vuelo], [0, 0, r, r]);
  fuera.holes.push(redondo([u0 + 0.14, u1 - 0.14], [0, vuelo - 0.14], [0, 0, r - 0.14, r - 0.14]));
  o.planta('macizo', fuera, [y, y + 0.42], { ...METAL, aspero: 0.2 }, 20);
  for (const h of [y - 0.03, y + 0.4]) {
    const filo = redondo([u0 - 0.05, u1 + 0.05], [0, vuelo + 0.05], [0, 0, r, r]);
    filo.holes.push(redondo([u0 + 0.1, u1 - 0.1], [0, vuelo - 0.1], [0, 0, r - 0.1, r - 0.1]));
    o.planta('macizo', filo, [h, h + 0.05], h < y ? ORO : METAL, 20);
  }
  const forma = new THREE.ShapeGeometry(redondo([u0 + 0.1, u1 - 0.1], [0, vuelo - 0.1], [0, 0, r, r]), 16).rotateX(Math.PI / 2).translate(0, y + 0.14, 0);
  o.poner('cristal', forma, { tono: 0xffffff, brillo: 0.12 });
  const [m, w] = [(u0 + u1) / 2, u1 - u0];
  for (let i = 1; i < 8; i++) {
    const u = u0 + (w * i) / 8;
    const corto = Math.abs(u - m) > w / 2 - r ? vuelo - r * 0.45 : vuelo;
    o.tubo([v(u, y + 0.1, 0), v(u + (u - m) * 0.03, y + 0.02, corto * 0.55), v(u + (u - m) * 0.05, y + 0.08, corto - 0.08)], 0.028, ORO, { lados: 5, pasos: 8 });
  }
  for (const f of [0.35, 0.7]) o.tubo([v(u0 + 0.12, y + 0.06, vuelo * f), v(m, y + 0.05, vuelo * f), v(u1 - 0.12, y + 0.06, vuelo * f)], 0.022, ORO, { lados: 5, pasos: 10 });
  for (const lado of [-1, 1]) {
    const e = lado < 0 ? u0 + 0.35 : u1 - 0.35;
    const q = (a: number, h: number, d: number) => v(e - lado * a, h, d); // `a`, hacia el centro.
    const tallo = (t: number) => 0.075 - 0.045 * t;
    if (columnas) {
      for (const [a, d] of [[0, 0.28], [0.13, 0.22], [-0.11, 0.2]]) o.tubo([q(a, 0, d), q(a * 0.9, y * 0.5, d), q(a, y - 1.6, d)], 0.055, a ? METAL : ORO, { lados: 7, pasos: 6 });
      o.caja('macizo', [e - 0.05, e + 0.05], [0.75, 2.5], [0.3, 0.37], CALIDA);
      cilindro(o, e, 0, 0.24, 0.24, 0.75, METAL, 16, 0.2);
      cilindro(o, e, 0, 0.24, 0.29, 0.1, ORO, 16);
      o.foco(e, 1.7, 0.9, CALOR, 4);
      o.tope(e, 0.24, 0.27, y);
    }
    // Hacia la calle y hacia el centro.
    o.tubo([q(0, y - 1.7, 0.28), q(0, y - 1, 0.5), q(0.05, y - 0.45, 1.1), q(0.1, y - 0.08, 2), q(0.15, y - 0.02, vuelo * 0.8)], tallo, ORO, { pasos: 24, lados: 7 });
    o.tubo([q(0, y - 1.8, 0.25), q(0.12, y - 1.05, 0.3), q(0.65, y - 0.42, 0.34), q(1.4, y - 0.12, 0.36), q(2.3, y - 0.04, 0.36)], tallo, ORO, { pasos: 24, lados: 7 });
    // Los zarcillos.
    const rizo = (a: number, h: number, d: number, radio: number, vueltas: number, plano: number) =>
      Array.from({ length: 14 }, (_, i) => {
        const [t, g] = [i / 13, (i / 13) * vueltas * 2 * Math.PI];
        const k = radio * (1 - t * 0.75);
        return plano ? q(a, h + Math.sin(g) * k, d + Math.cos(g) * k * 1.4) : q(a + Math.cos(g) * k * 1.5, h + Math.sin(g) * k, d);
      });
    for (const [a, h, d, radio, plano] of [[1.35, y - 0.32, 0.34, 0.2, 0], [0.55, y - 0.24, 0.36, 0.17, 0], [0.62, y - 0.95, 0.3, 0.16, 0], [0.08, y - 0.3, 1.75, 0.2, 1], [0.06, y - 0.7, 1.15, 0.15, 1]]) {
      o.tubo(rizo(a, h, d, radio, 1.3, plano), (t) => 0.026 - t * 0.01, ORO, { pasos: 30, lados: 5 });
    }
    for (const [a, h, d, giro, largo, tono] of [[0.05, y - 1.25, 0.42, 0.9, 0.42, 0xe9dcc0], [0.35, y - 0.72, 0.38, -0.5, 0.46, 0xe9dcc0], [0.02, y - 0.85, 0.4, 1.3, 0.34, 0x4d7a35], [0.9, y - 0.42, 0.38, 0.4, 0.36, 0x4d7a35], [-0.02, y - 1.65, 0.36, 0.5, 0.3, 0xe9dcc0], [0.2, y - 1.05, 0.36, -1.2, 0.3, 0x5f8c3e]]) {
      hoja(o, q(a, h, d), giro * lado, largo, tono);
    }
  }
  for (const f of [0.2, 0.5, 0.8]) o.foco(u0 + w * f, y - 0.5, vuelo * 0.6, CALOR, 3);
}

/** La torre que sigue hacia arriba, retranqueada. */
export function encima(o: Obra, u: Tramo, desde: number, alto: number, atras: number, semilla: number, lineas: readonly number[] = []) {
  // Dos cuerpos, con costillas y una terraza donde se retranquea.
  const corte = desde + alto * 0.42;
  bloque(o, u, [desde, corte], [-14, -atras], semilla, 0.55);
  bloque(o, [u[0] + 0.7, u[1] - 0.7], [corte, desde + alto], [-14, -atras - 1.8], semilla + 11, 0.55);
  const costillas = Math.max(2, Math.round((u[1] - u[0]) / 2.4));
  for (let i = 0; i <= costillas; i++) {
    const x = u[0] + 0.12 + ((u[1] - u[0] - 0.24) * i) / costillas;
    o.caja('macizo', [x - 0.12, x + 0.12], [desde, corte + 0.9], [-atras - 0.1, -atras + 0.22], METAL);
    const x2 = u[0] + 0.8 + ((u[1] - u[0] - 1.6) * i) / costillas;
    o.caja('macizo', [x2 - 0.1, x2 + 0.1], [corte, desde + alto + 1.5], [-atras - 1.9, -atras - 1.62], METAL);
  }
  o.caja('macizo', [u[0], u[1]], [corte - 0.1, corte + 0.75], [-atras - 0.1, -atras + 0.12], METAL);
  const jardin = dado(semilla + 3);
  for (let x = u[0] + 0.5; x < u[1] - 0.3; x += 0.7 + jardin() * 0.8) {
    const r = 0.35 + jardin() * 0.4;
    o.poner('macizo', new THREE.IcosahedronGeometry(r, 1).translate(x, corte + 0.7 + r * 0.5, -atras - 0.6), { tono: [0x24452a, 0x35582e, 0x1c3a28][Math.floor(jardin() * 3)], aspero: 0.9, brillo: 0.05 });
  }
  for (const l of lineas) {
    const x = u[0] + (u[1] - u[0]) * l;
    o.caja('macizo', [x - 0.04, x + 0.04], [desde + 1, corte - 0.4], [-atras + 0.18, -atras + 0.26], CELESTE);
    o.caja('macizo', [x - 0.04, x + 0.04], [corte + 1, desde + alto * 0.9], [-atras - 1.66, -atras - 1.58], CELESTE);
  }
}

/** Un volumen con ventanas: la imagen va en metros, para que todas midan igual. */
export function bloque(o: Obra, [u0, u1]: Tramo, [y0, y1]: Tramo, [d0, d1]: Tramo, semilla: number, brillo = 1, tono = 0x252b34) {
  const [w, h, f] = [u1 - u0, y1 - y0, d1 - d0];
  const forma = new THREE.BoxGeometry(w, h, f, Math.max(1, Math.ceil(w / 6)), 1, 1);
  const { uv, normal } = forma.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (Math.abs(normal.getX(i)) > 0.5 ? f : w), Math.abs(normal.getY(i)) > 0.5 ? 0 : uv.getY(i) * h);
  o.poner('torre', forma.translate((u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2), { tono, aspero: (semilla % 97) / 97, brillo });
}

/** La tienda de la marquesina, donde aún no se ha puesto la trabajada (rico.ts). */
function tiendaSencilla(o: Obra) {
  o.caja('macizo', [0, X(62)], [0, ALTO], [-0.6, 0.12], NEGRO);
  for (const [a, b] of [[240, 160], [470, 392]]) regleta(o, X(27), [Y(a), Y(b)], 0.12, 2);
  puerta(o, [X(62), X(632)], Y(540), [X(182), X(504)], Y(568), Y(690), ['tienda', 'armilar', 'tienda'], 3);
  for (const [a, b, cual] of [[92, 172, 'hoja'], [508, 588, 'tienda']] as const) {
    // Por delante del muro: un escaparate que sale un palmo.
    sala(o, [X(a), X(b)], [0.25, Y(585)], [cual], a, 0.05, 1);
    barrotes(o, [X(a), X(b)], [0.2, Y(582)], 3, [], 0.12);
    o.foco(X((a + b) / 2), 2.2, 0.9, CALOR, 2.5);
  }
  cornisa(o, [X(56), X(628)], [Y(540), Y(500)], 0.3, 0.3);
  piso(o, [X(70), X(628)], [Y(450), Y(280)], 15, ['salon', 'tienda', 'salon'], 11, { d: 0.3 });
  cornisa(o, [X(56), X(632)], [Y(500), Y(450)], 0.75, 0.6);
  baranda(o, [X(62), X(630)], Y(450), 0.72);
  cornisa(o, [X(52), X(630)], [Y(280), Y(250)], 0.75, 0.6);
  baranda(o, [X(62), X(630)], Y(250), 0.72);
  piso(o, [X(70), X(628)], [Y(250), Y(76)], 15, ['salon', 'salon', 'tienda'], 12, { d: 0.3 });
  cornisa(o, [X(48), X(632)], [Y(76), Y(38)], 0.8, 0.6);
}

/** El de los balcones, donde aún no se ha puesto el trabajado (casas.ts). */
function balconesSencillos(o: Obra, b0: number, b1: number, esquina: number) {
  o.caja('macizo', [b0, X(1052)], [0, ALTO], [-0.6, 0.15], NEGRO);
  piso(o, [X(1052), b1 - 0.15], [0.15, Y(580)], 13, ['tienda', 'armilar', 'flor'], 31, { traviesas: [Y(634)], fuerza: 1.1, foco: 4.5 });
  o.caja('macizo', [b0, b1], [0, 0.16], [-0.6, 0.12], METAL);
  cornisa(o, [b0, b1 - 0.02], [Y(580), Y(540)], 0.55, 0.5);
  o.caja('macizo', [X(1412), esquina], [Y(540), ALTO], [-0.6, 0.2], NEGRO);
  piso(o, [X(1056), X(1412)], [Y(515), Y(328)], 8, ['tienda', 'salon', 'salon'], 32);
  piso(o, [X(1056), X(1400)], [Y(250), Y(84)], 7, ['salon', 'salon'], 33, { d: -0.5 });
  for (const [a, b] of [[540, 515], [328, 250], [84, 40]]) cornisa(o, [b0, X(1430)], [Y(a), Y(b)], 0.4, 0.2);
  baranda(o, [X(1034), X(1404)], Y(250), 0.38);
  for (const px of [1048, 1382]) regleta(o, X(px), [Y(212), Y(158)], 0.02, 1);
  // La torrecilla redonda de la esquina.
  const eje = (esquina + b1) / 2;
  const rt = (b1 - esquina) / 2;
  for (const [a, b] of [[540, 508], [312, 262], [76, 10]]) cilindro(o, eje, Y(a), -0.3, rt, Y(b) - Y(a), { ...METAL, aspero: 0.2 }, 28);
  for (const [a, b, s] of [[508, 312, 41], [262, 76, 42]]) {
    cilindro(o, eje, Y(a), -0.3, rt * 0.72, Y(b) - Y(a), { tono: 0x8a6238, brillo: 0.55 }, 20);
    for (let i = 1; i < 6; i++) o.poner('macizo', new THREE.TorusGeometry(rt * 0.75, 0.025, 4, 24).rotateX(Math.PI / 2).translate(eje, Y(a) + ((Y(b) - Y(a)) * i) / 6, -0.3), { ...CALIDA, brillo: 2.4 });
    for (let i = 0; i < 16; i++) {
      const g = (i / 16) * 2 * Math.PI;
      const [cu, cd] = [eje + Math.cos(g) * rt * 0.95, -0.3 + Math.sin(g) * rt * 0.95];
      if (cd > -0.5) o.caja('macizo', [cu - 0.02, cu + 0.02], [Y(a), Y(b)], [cd - 0.03, cd + 0.03], BARRA);
    }
    o.foco(eje, (Y(a) + Y(b)) / 2, 1.2, CALOR, 1.5 + s * 0);
  }
}

/** El lado izquierdo: la tienda de la marquesina, la vidriera y el edificio de los balcones. */
export function ladoIzquierdo(o: Obra, conTorres = true) {
  // La tienda.
  if (tanda === 0) {
    o.caja('macizo', [0, 1], [0, ALTO], [-0.6, 0.12], NEGRO);
    regleta(o, 0.62, [7.6, 9.6], 0.12, 2);
    tienda(o, { u: [1, X(632)], puerta: [3.55, 9.15], cima: Y(568), hombro: Y(690), plantas: [[[Y(540), Y(450)], [Y(280), Y(250)]], [[Y(280), Y(250)], [Y(76), Y(38)]]], remate: [Y(76), Y(38)], vitrinas: [[1.62, 2.95], [9.75, 11.08]] });
  } else tiendaSencilla(o);
  marquesina(o, [X(22), X(650)], Y(492), 2.3, 1.5);

  // La vidriera.
  const [p0, p1, p2, p3] = [X(634), X(702), X(944), X(1016)];
  for (const [a, b] of [[p0, p1], [p2, p3]]) {
    o.caja('piedra', [a, b], [0, ALTO], [-0.6, 0.35], PIEDRA);
    o.caja('piedra', [a - 0.04, b + 0.04], [0, 0.95], [-0.6, 0.45], PIEDRA);
    o.topeCaja([a - 0.04, b + 0.04], [-0.3, 0.45], 5);
    o.caja('piedra', [a - 0.05, b + 0.05], [ALTO - 0.45, ALTO], [-0.6, 0.48], PIEDRA);
    for (const [c, d] of [[742, 652], [640, 527], [515, 411], [406, 264], [260, 122]]) regleta(o, (a + b) / 2 - 0.05, [Y(c), Y(d)], 0.35, 2.4);
  }
  const [vm, vr] = [X(824), X(98)];
  const arco = (mas: number, sale: THREE.Shape | THREE.Path) => {
    const [r, pie, cima] = [vr + mas, Y(498) - mas, Y(236)];
    sale.moveTo(vm - r, pie).lineTo(vm + r, pie).lineTo(vm + r, cima).absarc(vm, cima, r, 0, Math.PI, false).lineTo(vm - r, pie);
    return sale;
  };
  const muro = redondo([p1, p2], [Y(548), ALTO], 0);
  muro.holes.push(arco(0.12, new THREE.Path()) as THREE.Path);
  o.alzado('piedra', muro, [-0.5, 0], PIEDRA, 28);
  const molde = (de: number, a: number, d: Tramo, acabado: Acabado, material = 'macizo') => {
    const s = arco(a, new THREE.Shape()) as THREE.Shape;
    s.holes.push(arco(de, new THREE.Path()) as THREE.Path);
    o.alzado(material, s, d, acabado, 28);
  };
  molde(0.12, 0.42, [0, 0.1], PIEDRA, 'piedra');
  molde(0, 0.14, [-0.4, 0.03], METAL);
  molde(-0.03, 0.02, [-0.3, 0.06], ORO);
  const luz = new THREE.ShapeGeometry(arco(0, new THREE.Shape()) as THREE.Shape, 28);
  const { position, uv } = luz.attributes;
  const [x, y, w, h] = VISTAS.vidriera;
  const [pie, cima] = [Y(498), Y(236) + vr];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x + ((position.getX(i) - vm + vr) / (2 * vr)) * w, 1 - y - (1 - (position.getY(i) - pie) / (cima - pie)) * h);
  o.poner('vista', luz.translate(0, 0, -0.16), { tono: 0xffffff, brillo: 0.95 });
  for (const h2 of [0.15, 0.4, 0.65, 0.9]) o.foco(vm, pie + (cima - pie) * h2, 0.9, h2 > 0.3 ? 0x9a78ff : 0xffcf9a, 2.6);
  o.caja('piedra', [p1, p2], [Y(548), Y(508)], [-0.5, 0.22], PIEDRA);
  o.caja('macizo', [p1, p2], [Y(556), Y(548)], [-0.5, 0.12], METAL);
  // Su escaparate, con la esquina curva.
  const [e0, e1] = [[p1 + 0.35, p2 - 0.08], [0.2, Y(574)]] as const;
  const frente = redondo([p1, p2], [0, Y(556)], 0);
  frente.holes.push(redondo(e0, e1, [0.3, 0.12, 0.12, 1.35]));
  o.alzado('piedra', frente, [-0.3, 0], PIEDRA);
  const marco = redondo([e0[0] - 0.12, e0[1] + 0.06], [e1[0] - 0.1, e1[1] + 0.12], [0.35, 0.14, 0.14, 1.45]);
  marco.holes.push(redondo(e0, e1, [0.3, 0.12, 0.12, 1.35]));
  o.alzado('macizo', marco, [-0.15, 0.12], METAL);
  if (tanda === 0) vidriera(o, { pilares: [[p0, p1], [p2, p3]], alto: ALTO, arco: { m: vm, r: vr, pie: Y(498), curva: Y(236) }, hueco: [e0, e1], repisa: [Y(556), Y(508)] });
  else piso(o, [e0[0] - 0.2, e0[1] + 0.05], [0.2, e1[1]], 6, ['tienda', 'hoja'], 21, { d: -0.1, traviesas: [Y(634)], fuerza: 1.1, foco: 4 });

  // El de los balcones.
  const [b0, b1] = [X(1016), X(1536)];
  const esquina = X(1440);
  if (tanda === 0) balcones(o, { u: [b0 + 0.08, b1], esquina, bajo: Y(580), plantas: [[Y(515), Y(328)], [Y(250), Y(84)]], alto: ALTO });
  else balconesSencillos(o, b0, b1, esquina);
  neon(o, [v(X(1190), Y(301), 0.46), v(X(1300), Y(301), 0.46), v(X(1400), Y(300), 0.46), v(X(1420), Y(285), 0.47), v(X(1424), Y(262), 0.47), v(X(1424), Y(160), 0.4), v(X(1425), Y(60), 0.4), v(X(1440), Y(30), 0.45), v(X(1465), Y(20), 0.6), v(X(1500), Y(20), 0.6)], CIAN);
  neon(o, [v(X(1330), Y(543), 0.6), v(X(1440), Y(543), 0.6), v(X(1520), Y(543), 0.6)], CIAN, 0.045);
  for (const [a, b] of [[1300, 301], [1424, 200], [1424, 90], [1430, 543]]) o.foco(X(a), Y(b), 1, 0x4fd0ff, 1.8, true);

  // Sin torres encima se ve el cielo, con las de lejos y el tren.
  if (!conTorres) return;
  encima(o, [0, X(632)], ALTO, 46, 1.2, 5, [0.96]);
  encima(o, [X(634), X(1016)], ALTO, 30, 0.4, 29);
  encima(o, [X(1018), X(1536)], ALTO, 62, 2.2, 53, [0.08, 0.5]);
}

/** El lado derecho: más oscuro y tranquilo, con la pantalla de la flor. */
function derechoSencillo(o: Obra) {
  // La esquina redonda.
  const [c0, c1] = [X(16), X(268)];
  for (const [i, [a, b]] of ([[876, 624], [580, 364], [320, 110]] as const).entries()) {
    piso(o, [c0 + 0.1, c1], [Y(a) + 0.05, Y(b)], 7, i ? ['salon'] : ['tienda', 'hoja'], 61 + i, { fuerza: i ? 0.75 : 1.05, foco: i ? 1.6 : 4 });
    if (i) baranda(o, [c0 + 0.12, c1 - 0.05], Y(a), 0.16);
  }
  for (const [a, b] of [[624, 580], [364, 320], [110, 44]]) cornisa(o, [c0, c1], [Y(a), Y(b)], 0.3, 0.3);
  o.caja('macizo', [c0, c1], [0, 0.32], [-0.6, 0.15], METAL);

  // El cuerpo de la pantalla y la entrada.
  const [q0, q1] = [X(270), X(732)];
  const [s0, s1] = [[X(348), X(656)], [Y(547), Y(77)]] as const;
  puerta(o, [q0, q1], Y(560), [X(322), X(686)], Y(608), Y(715), ['tienda', 'armilar', 'tienda'], 71);
  const alto = redondo([q0, q1], [Y(560), ALTO], 0);
  alto.holes.push(redondo(s0, s1, [0, 0, 1.1, 0.8]));
  o.alzado('macizo', alto, [-0.3, 0.02], NEGRO);
  const marco = redondo([s0[0] - 0.09, s0[1] + 0.09], [s1[0] - 0.09, s1[1] + 0.09], [0, 0, 1.15, 0.85]);
  marco.holes.push(redondo(s0, s1, [0, 0, 1.1, 0.8]));
  o.alzado('macizo', marco, [-0.1, 0.12], METAL);
  o.cartel('vista', s0, s1, -0.02, VISTAS.pantalla, { tono: 0xffffff, brillo: 1.5 });
  for (const [f, tono] of [[0.2, 0x4fb8ff], [0.5, 0x8a6bff], [0.8, 0x9a70ff]] as const) for (const u of [s0[0] + 1.2, s0[1] - 1.2]) o.foco(u, s1[0] + (s1[1] - s1[0]) * f, 1.4, tono, 5);
  for (const px of [309, 695]) regleta(o, X(px), [Y(482), Y(192)], 0.02, 3);
  for (const u of [q0 + 0.05, q1 - 0.05]) o.caja('macizo', [u - 0.12, u + 0.12], [0, ALTO], [-0.3, 0.16], METAL);
  cornisa(o, [q0, q1], [Y(56), Y(40)], 0.22, 0.05);

  // Los ventanales.
  const [r0, r1] = [X(734), X(1112)];
  for (const [i, [a, b]] of ([[874, 628], [580, 364], [318, 108]] as const).entries()) {
    piso(o, [r0, r1], [Y(a) + 0.05, Y(b)], 10, i ? ['salon', 'salon', 'salon'] : ['tienda', 'hoja', 'tienda'], 81 + i, { fuerza: i ? 0.7 : 1, foco: i ? 1.5 : 3.6 });
    if (i) baranda(o, [r0 + 0.05, r1 - 0.05], Y(a), 0.14);
  }
  for (const [a, b] of [[628, 580], [364, 318], [108, 44]]) cornisa(o, [r0, r1], [Y(a), Y(b)], 0.25, 0.05);
  o.caja('macizo', [r0, r1], [0, 0.32], [-0.6, 0.12], METAL);

  // El arco azul y el mirador curvo.
  const [t0, t1] = [X(1114), X(1174)];
  o.caja('macizo', [t0, t1], [0, ALTO - 1], [-0.6, 0.3], METAL);
  const arco = new THREE.Shape();
  arco.moveTo(t0, Y(200)).lineTo(t1, Y(200)).lineTo(t1, Y(180)).quadraticCurveTo(t1, Y(104), X(1250), Y(104)).lineTo(X(1536), Y(104)).lineTo(X(1536), Y(46)).lineTo(X(1230), Y(46)).quadraticCurveTo(t0, Y(50), t0, Y(200));
  o.alzado('macizo', arco, [-0.6, 0.36], { ...METAL, aspero: 0.2 }, 16);
  neon(o, [v(X(1143), Y(580), 0.38), v(X(1143), Y(400), 0.38), v(X(1143), Y(240), 0.4), v(X(1146), Y(170), 0.42), v(X(1172), Y(110), 0.42), v(X(1222), Y(86), 0.42), v(X(1300), Y(82), 0.42), v(X(1420), Y(82), 0.42), v(X(1532), Y(82), 0.42)], CIAN, 0.06);
  for (const [a, b] of [[1143, 520], [1143, 380], [1143, 230], [1190, 105], [1330, 82], [1470, 82]]) o.foco(X(a), Y(b), 1.1, 0x4fd0ff, 2.2, true);
  for (const [i, [a, b]] of ([[874, 628], [580, 364], [318, 112]] as const).entries()) {
    piso(o, [X(1178), X(1344)], [Y(a) + 0.05, Y(b)], 5, i ? ['salon'] : ['hoja'], 91 + i, { fuerza: 0.85, foco: i ? 1.3 : 3.4 });
    piso(o, [X(1362), X(1424)], [Y(a) + 0.05, Y(b)], 2, ['tienda'], 95 + i, { fuerza: 0.85, foco: i ? 0.8 : 1.6 });
  }
  for (const [a, b] of [[628, 580], [364, 318]]) {
    cornisa(o, [X(1176), X(1346)], [Y(a), Y(b)], 0.4, 0.4);
    cornisa(o, [X(1360), X(1428)], [Y(a), Y(b)], 0.2, 0.05);
  }
  o.caja('macizo', [X(1346), X(1361)], [0, Y(104)], [-0.6, 0.2], NEGRO);
  o.caja('macizo', [X(1176), X(1428)], [0, 0.32], [-0.6, 0.14], METAL);
  // La celosía, con la luz por detrás.
  o.caja('macizo', [X(1426), X(1536)], [0, Y(104)], [-0.6, -0.12], NEGRO);
  for (let i = 0; i < 17; i++) {
    const u = X(1436) + i * 0.105;
    o.caja('macizo', [u, u + 0.055], [0.95, Y(110)], [-0.12, 0.12], NEGRO);
  }
  for (const [a, b] of [[808, 720], [552, 460], [298, 210]]) {
    o.caja('macizo', [X(1434), X(1530)], [Y(a), Y(a) + 0.09], [-0.1, 0.02], CALIDA);
    o.caja('macizo', [X(1434), X(1530)], [Y(a), Y(b)], [-0.12, -0.1], { tono: 0xffa860, brillo: 0.55 });
    o.foco(X(1482), Y(a) + 0.5, 0.6, CALOR, 1.6);
  }
  o.caja('macizo', [X(1428), X(1536)], [0, 0.95], [-0.6, 0.2], METAL);

}

/** El lado derecho (lámina d2): en el primer tramo, el trabajado (enfrente.ts). */
export function ladoDerecho(o: Obra, conTorres = true) {
  if (tanda === 0) enfrente(o);
  else derechoSencillo(o);
  if (!conTorres) return;
  encima(o, [0, X(268)], ALTO, 38, 0.8, 67, [0.95]);
  encima(o, [X(270), X(732)], ALTO, 70, 1.6, 13, [0.5]);
  encima(o, [X(734), X(1536)], ALTO, 42, 0.9, 83, [0.3]);
}
