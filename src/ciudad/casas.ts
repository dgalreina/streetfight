/** Los otros edificios trabajados de la acera izquierda (láminas d1 y d4): la vidriera, con una floristería, y el de los balcones, con una librería. */
import * as THREE from 'three/webgpu';
import { VISTAS } from './materiales';
import { Y } from './medidas';
import { dado, v, type Acabado, type Obra } from './obra';
import { letrero } from './letreros';
import {
  balcon, BASTO, bola, BRONCE, colgante, conFinura, cresteria, curvo, ESMALTE, hojaViva, hojear, hojita, HIERRO, lampara, latigo, LATON, libros, lirio, LUZ, mensula,
  moldura, mostrador, NACAR, NOGAL, ORO, PAVON, pilastra, rizo, salon, sinGotas, torno, trozos, ventanal, VIDRIO, volado, type Neon, type Par, type Tramo,
} from './rico';

const CALOR = 0xffcd98;
const SILLAR: Acabado = { tono: 0xffffff };
/** Lo tallado en la piedra: del mismo color, pero sin la imagen. */
const TALLA: Acabado = { tono: 0x8b8279, aspero: 0.5 };
const BARRO = [0x9a5236, 0xb8a58c, 0x3f5560, 0x6d4a5c];
const VERDES = [0x2f6a2c, 0x46803a, 0x24502a, 0x679444];
const FLORES = [0xf4ecfa, 0xd9a8f0, 0xf3a8c0, 0xffd08a, 0x9fb4ff];

/** Una maceta con su mata y sus flores; `cuelga`, para las que penden. */
export function maceta(o: Obra, p: THREE.Vector3, talla: number, azar: () => number, cuelga = false) {
  const tono = BARRO[Math.floor(azar() * BARRO.length)];
  torno(o, ([[0, 0.3], [0.17, 0.3], [0.18, 0.34], [0.21, 0.34], [0.21, 0.28], [0.17, 0.26], [0.12, 0.02], [0.13, 0], [0, 0]] as Par[]).map(([a, b]) => [a * talla, b * talla]), { tono, aspero: 0.45 }, p, 14);
  const flor = FLORES[Math.floor(azar() * FLORES.length)];
  const alta = azar() < 0.35 && !cuelga;
  const hojas = BASTO ? 10 : 22;
  for (let i = 0; i < hojas; i++) {
    const [g, k] = [azar() * 2 * Math.PI, azar()];
    const cae = cuelga && k < 0.6;
    const base = p.clone().add(v(Math.sin(g) * 0.13 * talla, (0.32 - (cae ? k * 0.75 : 0)) * talla, Math.cos(g) * 0.13 * talla));
    if (cae) base.add(v(Math.sin(g) * 0.1 * talla, 0, Math.cos(g) * 0.1 * talla));
    hojita(o, base, v(Math.sin(g) * (alta ? 0.35 : 0.8), cae ? -0.7 : 0.7 + k * 0.6, Math.cos(g) * (alta ? 0.35 : 0.8)), (alta ? 0.6 : 0.36) * talla * (0.7 + k * 0.5), (alta ? 0.1 : 0.15) * talla, VERDES[i % 4]);
  }
  for (let i = 0; i < (BASTO ? 2 : 4); i++) {
    const g = azar() * 2 * Math.PI;
    const fin = p.clone().add(v(Math.sin(g) * 0.16 * talla, (alta ? 0.8 : 0.55) * talla * (0.85 + azar() * 0.3), Math.cos(g) * 0.16 * talla));
    o.tubo([p.clone().setY(p.y + 0.3 * talla), p.clone().lerp(fin, 0.6).setY(p.y + 0.55 * talla), fin], 0.008 * talla, { tono: 0x3f7030 }, { lados: 3, pasos: 4 });
    lirio(o, fin, v(Math.sin(g) * 0.5, 0.6, 0.9), 0.13 * talla, { tono: flor, aspero: 0.5, brillo: 0.1 }, azar());
  }
}

/** Un cubo de latón lleno de ramos. */
function cubo(o: Obra, p: THREE.Vector3, talla: number, azar: () => number) {
  torno(o, ([[0.13, 0.4], [0.17, 0.41], [0.165, 0.39], [0.125, 0.02], [0.125, 0]] as Par[]).map(([a, b]) => [a * talla, b * talla]), azar() < 0.5 ? LATON : { ...PAVON, tono: 0x7c8894 }, p, 16);
  const tono = FLORES[Math.floor(azar() * FLORES.length)];
  const n = BASTO ? 5 : 10;
  for (let i = 0; i < n; i++) {
    const [g, r] = [i * 2.4, 0.2 * Math.sqrt((i + 0.5) / n) * talla];
    const fin = p.clone().add(v(Math.sin(g) * r, (0.72 - r * 0.6 + azar() * 0.08) * talla, Math.cos(g) * r));
    lirio(o, fin, v(Math.sin(g) * 0.7, 1, Math.cos(g) * 0.7 + 0.3), 0.1 * talla, { tono, aspero: 0.5, brillo: 0.08 }, azar());
    hojita(o, p.clone().add(v(Math.sin(g) * 0.1 * talla, 0.38 * talla, Math.cos(g) * 0.1 * talla)), v(Math.sin(g) * 0.6, 1, Math.cos(g) * 0.6), 0.32 * talla, 0.06 * talla, VERDES[i % 4]);
  }
}

/** La floristería, bajo la vidriera. */
function floristeria(o: Obra, [u0, u1]: Tramo, alto: number) {
  const azar = dado(91);
  const [m, fondo] = [(u0 + u1) / 2, 3.2];
  o.dentro([[m, alto - 0.8, -1.5, 0xffd6a0, 6], [u0 + 0.8, 2, -1.1, 0xffc684, 2.6], [u1 - 0.8, 2, -1.1, 0xffc684, 2.2], [u1 - 1, 1.6, -0.5, 0x9a80ff, 1.4]], () => {
    // Baldosas a dos tonos, paredes de estuco y techo de vigas.
    const losa = 0.42;
    for (let i = 0; i * losa < u1 - u0; i++) for (let j = 0; j * losa < fondo - 0.1; j++) o.caja('macizo', [u0 + i * losa, Math.min(u1, u0 + (i + 1) * losa)], [0.12, 0.2], [-Math.min(fondo, (j + 1) * losa + 0.1), -j * losa - 0.1], { tono: (i + j) % 2 ? 0x9f9484 : 0x3f4a48, aspero: 0.14 });
    o.caja('macizo', [u0, u1], [0.2, alto], [-fondo - 0.1, -fondo], { tono: 0x5f6e5c, aspero: 0.8 });
    for (const u of [u0 - 0.04, u1]) o.caja('macizo', [u, u + 0.04], [0.2, alto], [-fondo, -0.12], { tono: 0x55644f, aspero: 0.8 });
    o.caja('macizo', [u0, u1], [alto - 0.04, alto], [-fondo, -0.12], { tono: 0x6f6350, aspero: 0.7 });
    for (let i = 0; i < 6; i++) o.caja('macizo', [u0 + 0.3 + i * 0.75, u0 + 0.42 + i * 0.75], [alto - 0.2, alto - 0.04], [-fondo, -0.2], NOGAL);
    // Estantería escalonada al fondo, con un arco de hierro por el que trepan hojas.
    for (const [k, y] of [0.75, 1.45, 2.15, 2.85].entries()) {
      o.caja('macizo', [u0 + 0.15, u1 - 0.15], [y, y + 0.04], [-fondo, -fondo + 0.62 - k * 0.08], NOGAL);
      o.caja('macizo', [u0 + 0.15, u1 - 0.15], [y - 0.03, y - 0.015], [-fondo + 0.5 - k * 0.08, -fondo + 0.53 - k * 0.08], { ...LUZ, brillo: 2 });
      for (let i = 0; i < 7; i++) maceta(o, v(u0 + 0.45 + i * ((u1 - u0 - 0.9) / 6), y + 0.04, -fondo + 0.32 - k * 0.04), 0.62 + azar() * 0.25, azar, k === 3);
    }
    for (const u of [u0 + 0.15, m, u1 - 0.15]) o.tubo([v(u, 0.2, -fondo + 0.6), v(u, 3.3, -fondo + 0.36)], 0.02, HIERRO, { lados: 5, pasos: 1, recto: true });
    // Mostrador con papel y ramos, y cubos por el suelo y en los escalones del escaparate.
    mostrador(o, m - 0.75, -1.9, 0.85, 0.5, 1.05);
    cubo(o, v(m - 1.2, 1.05, -1.7), 0.75, azar);
    maceta(o, v(m - 0.35, 1.05, -1.65), 0.7, azar);
    for (const [k, [h, d]] of [[0.2, -0.42], [0.42, -0.8]].entries()) {
      if (k) o.caja('macizo', [u0 + 0.1, m + 0.35], [0.2, h], [d - 0.2, d + 0.2], NOGAL);
      for (let i = 0; i < 4; i++) cubo(o, v(u0 + 0.4 + i * 0.52 + k * 0.1, h, d), 0.95, azar);
    }
    // La hoja de luz, en su pedestal de cristal (lámina d1).
    const x = u1 - 0.95;
    torno(o, [[0, 0.95], [0.42, 0.95], [0.44, 0.92], [0.42, 0.88], [0.4, 0.1], [0.46, 0.04], [0.46, 0]], { tono: 0x6f7f9c, metal: 0.5, aspero: 0.08, brillo: 0.35 }, v(x, 0.2, -0.95), 28);
    for (const y of [0.22, 1.13]) o.poner('macizo', new THREE.TorusGeometry(0.45, 0.012, 5, trozos(32, 14)).rotateX(Math.PI / 2).translate(x, y, -0.95), { tono: 0x9fc8ff, brillo: 3 });
    o.cartel('cristalina', [x - 0.72, x + 0.72], [1.15, 1.15 + 1.96], -0.95, VISTAS.hoja, { tono: 0xffffff, brillo: 1.7 });
    // Del techo, cestas y dos lámparas.
    for (const [u, y, d] of [[u0 + 0.55, 3.1, -0.7], [u0 + 1.5, 3.35, -1.2], [m + 0.45, 3.2, -0.8], [u1 - 0.35, 3.3, -1.6]]) {
      maceta(o, v(u, y, d), 0.8, azar, true);
      for (const s of [-1, 1]) o.tubo([v(u + s * 0.15, y + 0.25, d), v(u, alto - 0.04, d)], 0.005, HIERRO, { lados: 3, pasos: 1, recto: true });
    }
    lampara(o, v(m - 0.5, alto - 0.05, -1.6), 0.5, 1, 6);
  });
}

/** La vidriera: relieve sobre la piedra que ya está puesta (fachadas.ts), y su tienda. */
export function vidriera(o: Obra, medidas: Vidriera) {
  conFinura(o, () => hacerVidriera(o, medidas));
}
interface Vidriera {
  pilares: readonly Tramo[];
  alto: number;
  /** El arco: centro, radio, dónde empieza y dónde se curva. */
  arco: { m: number; r: number; pie: number; curva: number };
  /** El hueco de la tienda. */
  hueco: readonly [Tramo, Tramo];
  repisa: Tramo;
}

function hacerVidriera(o: Obra, { pilares, alto, arco: { m, r, pie, curva }, hueco, repisa }: Vidriera) {
  const piedra = { material: 'piedra' };
  for (const [a, b] of pilares) {
    const cara: Par[] = [[a, 0.2], [a, 0.35], [b, 0.35], [b, 0.2]];
    moldura(o, cara, [[0.12, 0], [0.12, 0.55], ...curvo([0.13, 0.57], [0.13, 0.69], 0.03), ...curvo([0.11, 0.71], [0.03, 0.95], -0.04), [0.03, 1.02], [0, 1.05]], SILLAR, piedra);
    moldura(o, cara, curvo([0.115, 0.7], [0.115, 0.725], 0.012, 3), BRONCE);
    // Capitel: collarino, corona de hojas talladas y ábaco.
    moldura(o, cara, curvo([0, alto - 1.42], [0, alto - 1.34], 0.035, 4), SILLAR, piedra);
    moldura(o, cara, [...curvo([0, alto - 1.3], [0.14, alto - 0.62], -0.05, 6), [0.17, alto - 0.6], [0.17, alto - 0.48], [0, alto - 0.46]], SILLAR, piedra);
    for (let i = 0; i < 4; i++) hojaViva(o, v(a + ((i + 0.5) * (b - a)) / 4, alto - 1.32, 0.36), v(0, 1, 0.28), v(0, 0, 1), 0.6, 0.3, TALLA, 0.9);
    for (const s of [0, 1]) rizo(o, latigo([0, alto - 1.2], 1.4, 0.75, -1, 13, 12).map(([x, y]) => [s ? b - 0.08 - x : a + 0.08 + x, y] as const), 0.03, TALLA, (x, y) => v(x, y, 0.42), 6);
    // El fuste: un recuadro hundido y dos tallos que suben a los lados de la luz.
    const [c, e, y0, y1] = [a + 0.13, b - 0.13, 1.3, alto - 1.65];
    moldura(o, [[c, y0], [c, y1], [e, y1], [e, y0]], [[-0.05, 0.35], [-0.045, 0.375], ...curvo([-0.03, 0.385], [0.01, 0.385], -0.014, 3), [0.03, 0.35]], SILLAR, { ...piedra, alzado: true, cerrado: true });
    for (const s of [-1, 1]) {
      const eje = (a + b) / 2 + s * 0.31;
      const tallo = Array.from({ length: 30 }, (_, i) => [eje + Math.sin(i * 0.62) * 0.055, y0 + 0.12 + ((y1 - y0 - 0.5) * i) / 29] as const);
      const pone = (x: number, y: number) => v(x, y, 0.37);
      rizo(o, tallo, 0.02, TALLA, pone, 5, false);
      hojear(o, tallo, pone, 22, 0.25, [TALLA], 0.98);
      lirio(o, v(tallo.at(-1)![0], y1 - 0.34, 0.38), v(0, 0.5, 1), 0.17, TALLA);
    }
  }
  const [izq, der] = [pilares[0][1], pilares[1][0]];

  // El arco: dos boceles de piedra, el marco de bronce y un filo de oro.
  const vueltas = trozos(28, 24);
  const linea: Par[] = [[m - r, pie], [m - r, curva], ...Array.from({ length: vueltas + 1 }, (_, i) => {
    const g = Math.PI * (1 - i / vueltas);
    return [m + Math.cos(g) * r, curva + Math.sin(g) * r] as const;
  }), [m + r, curva], [m + r, pie]];
  moldura(o, linea, [[0.14, 0.03], ...curvo([0.15, 0.06], [0.27, 0.14], 0.05), [0.29, 0.12], ...curvo([0.3, 0.12], [0.44, 0.12], -0.05), [0.45, 0.1], [0.47, 0]], SILLAR, { ...piedra, alzado: true });
  moldura(o, linea, [[-0.02, -0.16], [-0.02, 0], ...curvo([0, 0.02], [0.07, 0.07], 0.025, 4), [0.1, 0.07], [0.14, 0.03]], { ...BRONCE, tono: 0x6d5238 }, { alzado: true });
  for (const [aparte, d] of [[-0.015, 0.005], [0.12, 0.065]]) o.tubo(linea.map(([a, b]) => {
    const [x, y] = [a - m, Math.max(0, b - curva)];
    const l = Math.hypot(x, y) || 1;
    return v(a + (x / l) * aparte, b + (y / l) * aparte, d);
  }), 0.013, ORO, { lados: 5, pasos: 90 });
  // La clave y las enjutas talladas.
  const clave = new THREE.Shape([[-0.2, r + 0.02], [0.2, r + 0.02], [0.3, r + 0.62], [-0.3, r + 0.62]].map(([a, b]) => new THREE.Vector2(m + a, curva + b)));
  o.alzado('piedra', clave, [0, 0.24], SILLAR);
  lirio(o, v(m, curva + r + 0.32, 0.25), v(0, 0.1, 1), 0.28, NACAR);
  const pone = (x: number, y: number) => v(x, y, 0.02);
  for (const s of [-1, 1]) {
    const c = (de: Par[]): Par[] => de.map(([a, b]) => [m + s * a, curva + b]);
    const largo = c(latigo([0.4, r + 0.5], 0.05, 2.3, -0.7, -4.6, 22));
    rizo(o, largo, 0.034, TALLA, pone, 6);
    hojear(o, largo, pone, 8, 0.3, [TALLA], 0.8);
    const sube = c(latigo([2.12, 0.3], 1.65, 1.7, 0.2, 4.4, 18));
    rizo(o, sube, 0.028, TALLA, pone, 6);
    hojear(o, sube, pone, 7, 0.26, [TALLA], 0.8);
  }
  // Cornisa de coronación, con dentículos.
  const [u0, u1] = [pilares[0][0], pilares[1][1]];
  const corona: Par[] = [[u0 - 0.02, 0], [u0 - 0.02, 0.42], [u1 + 0.02, 0.42], [u1 + 0.02, 0]];
  moldura(o, corona, [[-0.1, alto - 0.46], [0.02, alto - 0.46], [0.02, alto - 0.3], ...curvo([0.12, alto - 0.28], [0.22, alto - 0.12], -0.04), [0.25, alto - 0.1], [0.25, alto + 0.05], [-0.42, alto + 0.08]], SILLAR, piedra);
  const dientes = Math.round((u1 - u0) / (BASTO ? 0.4 : 0.22));
  for (let i = 0; i < dientes; i++) {
    const x = u0 + ((i + 0.5) * (u1 - u0)) / dientes;
    o.caja('macizo', [x - 0.055, x + 0.055], [alto - 0.41, alto - 0.29], [0.42, 0.53], TALLA);
  }

  // La repisa de la vidriera, sobre ménsulas y llena de flores.
  const [ra, rb] = repisa;
  const frente: Par[] = [[izq + 0.02, 0], [izq + 0.02, 0.24], [der - 0.02, 0.24], [der - 0.02, 0]];
  moldura(o, frente, [[-0.05, ra], [0, ra + 0.03], [0, ra + 0.2], ...curvo([0.02, ra + 0.22], [0.12, rb - 0.1], -0.04), [0.15, rb - 0.08], [0.15, rb], [-0.24, rb + 0.02]], SILLAR, piedra);
  for (let i = 0; i < 5; i++) {
    const x = izq + 0.5 + (i * (der - izq - 1)) / 4;
    hojaViva(o, v(x, ra - 0.12, 0.2), v(0, 1, 0.3), v(0, 0, 1), 0.42, 0.26, TALLA, 0.8);
  }
  colgante(o, m, der - izq - 0.7, rb + 0.01, 0.22, 77);

  // El escaparate, con su esquina curva.
  const [[a, b], [c, e]] = hueco;
  const contorno: Par[] = [];
  const esquina = (x: number, y: number, radio: number, de: number) => {
    const n = trozos(radio > 1 ? 14 : 5, radio > 1 ? 7 : 3);
    for (let i = 0; i <= n; i++) contorno.push([x + Math.cos(de - (i / n) * (Math.PI / 2)) * radio, y + Math.sin(de - (i / n) * (Math.PI / 2)) * radio]);
  };
  esquina(a + 0.3, c + 0.3, 0.3, Math.PI * 1.5);
  esquina(a + 1.35, e - 1.35, 1.35, Math.PI);
  esquina(b - 0.12, e - 0.12, 0.12, Math.PI / 2);
  esquina(b - 0.12, c + 0.12, 0.12, 0);
  moldura(o, contorno, [[-0.06, -0.12], [-0.06, 0.05], ...curvo([-0.05, 0.06], [0.03, 0.13], 0.03, 4), [0.06, 0.13], ...curvo([0.07, 0.12], [0.14, 0.05], -0.02, 4), [0.16, 0]], { ...PAVON, aspero: 0.18 }, { alzado: true, cerrado: true });
  const dentro = (aparte: number, d: number) => contorno.map(([x, y]) => v(x + (x > (a + b) / 2 ? -aparte : aparte), y + (y > (c + e) / 2 ? -aparte : aparte), d));
  // Con menos se corta en las esquinas.
  const vuelta = BASTO ? 220 : 110;
  o.tubo(dentro(-0.045, 0.135), 0.013, ORO, { lados: 5, pasos: vuelta, cerrado: true });
  o.tubo(dentro(0.09, 0.055), 0.018, { ...LUZ, brillo: 3 }, { lados: 4, pasos: vuelta, cerrado: true });
  o.poner('cristal', new THREE.ShapeGeometry(new THREE.Shape(contorno.map(([x, y]) => new THREE.Vector2(x, y))), 4).translate(0, 0, -0.06), VIDRIO);
  const [ancho, tras] = [b - a, 3.72];
  for (const f of [0.34, 0.67]) {
    o.caja('macizo', [a + ancho * f - 0.022, a + ancho * f + 0.022], [c, e], [-0.1, 0.02], HIERRO);
    o.tubo([v(a + ancho * f, c, 0.03), v(a + ancho * f, e, 0.03)], 0.01, ORO, { lados: 4, pasos: 1, recto: true });
  }
  o.caja('macizo', [a, b], [tras, tras + 0.04], [-0.1, 0.02], HIERRO);
  for (const [x, s] of [[a + ancho * 0.34, -1], [a + ancho * 0.34, 1], [a + ancho * 0.67, -1], [a + ancho * 0.67, 1]] as const) rizo(o, latigo([0, tras + 0.04], 1.1, 0.95, -0.6, -9, 12).map(([p, q]) => [x + s * p, q] as const), 0.014, BRONCE, (p, q) => v(p, q, 0.01), 4);
  // Unas ramas de hierro que siguen la curva.
  const rama = latigo([a + 0.12, 1.3], 1.52, 3.6, 0.05, -1.5, 24);
  rizo(o, rama, 0.024, ORO, (x, y) => v(x, y, 0.1), 6);
  hojear(o, rama, (x, y) => v(x, y, 0.11), 13, 0.26, [NACAR, ESMALTE, BRONCE], 0.96);
  lirio(o, v(rama[15][0], rama[15][1], 0.13), v(0.3, 0.1, 1), 0.19);
  floristeria(o, [a - 0.2, b + 0.05], e + 0.12);
  for (const f of [0.25, 0.75]) o.foco(a + ancho * f, 1.8, 0.9, CALOR, 4);
}

// --- El de los balcones ---

const CIELO: Acabado = { tono: 0x4fd8ff, brillo: 3 };

/** Reloj de pared, a las diez y diez. */
export function reloj(o: Obra, p: THREE.Vector3, r: number) {
  o.poner('macizo', new THREE.CircleGeometry(r, trozos(32, 14)).translate(p.x, p.y, p.z), { tono: 0xf2e4c4, aspero: 0.5, brillo: 0.35 });
  o.poner('macizo', new THREE.TorusGeometry(r, r * 0.1, trozos(8, 4), trozos(36, 16)).translate(p.x, p.y, p.z), LATON);
  for (let i = 0; i < 12; i++) {
    const g = (i / 12) * 2 * Math.PI;
    o.tubo([0.76, 0.9].map((k) => v(p.x + Math.sin(g) * r * k, p.y + Math.cos(g) * r * k, p.z + 0.006)), r * 0.022, { tono: 0x2a2018 }, { lados: 3, pasos: 1, recto: true });
  }
  for (const [g, l] of [[-1.05, 0.5], [1.05, 0.74]]) o.tubo([v(p.x, p.y, p.z + 0.01), v(p.x + Math.sin(g) * r * l, p.y + Math.cos(g) * r * l, p.z + 0.01)], r * 0.03, { tono: 0x2a2018 }, { lados: 4, pasos: 1, recto: true });
}

/** Libro abierto en su atril. */
function atril(o: Obra, p: THREE.Vector3, talla: number, tono: number) {
  const m = new THREE.Matrix4().makeRotationX(-0.45).setPosition(p.x, p.y + 0.16 * talla, p.z);
  for (const s of [-1, 1]) {
    const hoja = new THREE.PlaneGeometry(0.22 * talla, 0.3 * talla, trozos(6, 3), 1);
    const { position } = hoja.attributes;
    for (let i = 0; i < position.count; i++) {
      const t = position.getX(i) / (0.22 * talla) + 0.5;
      position.setXYZ(i, s * t * 0.22 * talla, position.getY(i), Math.sin(t * Math.PI * 0.8) * 0.045 * talla);
    }
    hoja.computeVertexNormals();
    // El de la izquierda sale mirando atrás.
    if (s < 0) {
      const { normal } = hoja.attributes;
      for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    }
    o.poner('macizo', hoja, { tono: 0xeee2c8, aspero: 0.8, brillo: 0.12 }, m);
  }
  o.poner('macizo', new THREE.BoxGeometry(0.47 * talla, 0.32 * talla, 0.015).translate(0, 0, -0.012), { tono, aspero: 0.5 }, m);
  torno(o, [[0.012, 0.13], [0.012, 0.03], [0.07, 0.015], [0.075, 0]].map(([a, b]) => [a * talla, b * talla] as const), LATON, p, 12);
}

/** Pila de libros tumbados. */
export function pila(o: Obra, p: THREE.Vector3, cuantos: number, azar: () => number) {
  let y = p.y;
  for (let i = 0; i < cuantos; i++) {
    const [h, w] = [0.035 + azar() * 0.03, 0.2 + azar() * 0.06];
    const m = new THREE.Matrix4().makeRotationY((azar() - 0.5) * 0.7).setPosition(p.x, y + h / 2, p.z);
    o.poner('macizo', new THREE.BoxGeometry(w + 0.012, h, 0.17), { tono: [0x6b2f2a, 0x2f4a52, 0x7a5a2c, 0x3f3a5a, 0x4d5a34][Math.floor(azar() * 5)], aspero: 0.5 }, m);
    o.poner('macizo', new THREE.BoxGeometry(w, h * 0.7, 0.175), { tono: 0xdccfae, aspero: 0.9 }, m);
    y += h;
  }
}

/** Globo terráqueo en su aro. */
function globo(o: Obra, p: THREE.Vector3, r: number) {
  torno(o, [[0.02, 0.6], [0.03, 0.4], [0.02, 0.2], [0.14, 0.04], [0.16, 0]].map(([a, b]) => [(a * r) / 0.2, (b * r) / 0.2] as const), NOGAL, p, 14);
  const c = p.clone().add(v(0, r * 4.1, 0));
  const bolaM = new THREE.SphereGeometry(r, trozos(28, 12), trozos(18, 8)).translate(c.x, c.y, c.z);
  o.poner('macizo', bolaM, { tono: 0x3f7a8c, aspero: 0.25, brillo: 0.2 });
  const azar = dado(8);
  for (let i = 0; i < 9; i++) {
    const n = v(azar() - 0.5, azar() - 0.5, azar() * 0.7 + 0.1).normalize();
    const tierra = new THREE.CircleGeometry(r * (0.2 + azar() * 0.25), 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), n)).translate(c.x + n.x * r * 0.985, c.y + n.y * r * 0.985, c.z + n.z * r * 0.985);
    o.poner('macizo', tierra, { tono: 0xc8a562, aspero: 0.5, brillo: 0.15 });
  }
  o.poner('macizo', new THREE.TorusGeometry(r * 1.12, r * 0.05, trozos(6, 4), trozos(36, 16)).rotateZ(0.4).translate(c.x, c.y, c.z), LATON);
}

/** La librería de abajo: paredes de libros hasta el techo, escalera, mesas y, en un extremo, la flor de luz. */
function libreria(o: Obra, [u0, u1]: Tramo, alto: number) {
  const azar = dado(23);
  const [m, fondo] = [(u0 + u1) / 2, 3];
  const luces = [0.12, 0.37, 0.62, 0.87].flatMap((f) => [[u0 + (u1 - u0) * f, alto - 1, -1.5, 0xffd09a, 3.6], [u0 + (u1 - u0) * f, 1.7, -1.1, 0xffc27c, 1.7]] as [number, number, number, number, number][]);
  o.dentro([...luces, [u1 - 1.3, 2.2, -0.6, 0x9a80ff, 1.6]], () => {
    o.caja('macizo', [u0, u1], [0.12, 0.16], [-fondo, -0.1], { tono: 0x6d4a2e, aspero: 0.16 });
    o.caja('macizo', [u0 + 1, u1 - 1], [0.16, 0.17], [-2.1, -0.7], { tono: 0x6a2f34, aspero: 0.95 });
    o.caja('macizo', [u0, u1], [alto - 0.04, alto], [-fondo, -0.1], { tono: 0x54402c, aspero: 0.6 });
    o.caja('macizo', [u0, u1], [0.12, alto], [-fondo - 0.1, -fondo], { tono: 0x3f2a1b, aspero: 0.6 });
    for (const u of [u0, u1 - 0.04]) o.caja('macizo', [u, u + 0.04], [0.12, alto], [-fondo, -0.1], NOGAL);
    // La estantería, con cornisa, columnillas y una barra para la escalera.
    const cuerpos = 6;
    const w = (u1 - u0 - 0.2) / cuerpos;
    for (let i = 0; i <= cuerpos; i++) {
      const u = u0 + 0.1 + i * w;
      o.caja('macizo', [u - 0.05, u + 0.05], [0.16, 3.72], [-fondo, -fondo + 0.4], NOGAL);
      o.tubo([v(u, 0.3, -fondo + 0.41), v(u, 3.6, -fondo + 0.41)], 0.022, { ...LATON, tono: 0xa87e48 }, { lados: 6, pasos: 1, recto: true });
      if (i === cuerpos) break;
      for (let k = 0; k < 8; k++) {
        const y = 0.3 + k * 0.42;
        o.caja('macizo', [u + 0.05, u + w - 0.05], [y - 0.03, y], [-fondo, -fondo + 0.36], NOGAL);
        if (k === 7) continue;
        // Un hueco con luz de vez en cuando.
        if ((i * 3 + k * 5) % 11 === 4) {
          pila(o, v(u + w * 0.3, y, -fondo + 0.22), 3, azar);
          torno(o, [[0.02, 0.27], [0.06, 0.24], [0.1, 0.15]], { tono: 0xffcf8c, brillo: 2.4 }, v(u + w * 0.68, y, -fondo + 0.22), 12);
        } else libros(o, [u + 0.07, u + w - 0.08 - azar() * 0.25], y, -fondo + 0.3, azar);
      }
    }
    moldura(o, [[u0 + 0.02, -fondo], [u0 + 0.02, -fondo + 0.42], [u1 - 0.02, -fondo + 0.42], [u1 - 0.02, -fondo]], [[0, 3.66], ...curvo([0.02, 3.68], [0.12, 3.86], -0.04), [0.14, 3.9]], NOGAL);
    o.tubo([v(u0 + 0.1, 3.2, -fondo + 0.5), v(u1 - 0.1, 3.2, -fondo + 0.5)], 0.016, LATON, { lados: 6, pasos: 1, recto: true });
    for (const s of [0, 0.42]) o.tubo([v(m - 1.6 + s, 0.17, -fondo + 1.05), v(m - 1.6 + s, 3.25, -fondo + 0.5)], 0.024, { ...NOGAL, tono: 0x8a5c36 }, { lados: 5, pasos: 1, recto: true });
    for (let i = 1; i < 10; i++) o.tubo([v(m - 1.6, 0.17 + i * 0.31, -fondo + 1.05 - i * 0.055), v(m - 1.18, 0.17 + i * 0.31, -fondo + 1.05 - i * 0.055)], 0.016, { ...NOGAL, tono: 0x8a5c36 }, { lados: 4, pasos: 1, recto: true });
    // Mesas del escaparate, con lo que se ve de cerca.
    for (const [i, f] of [0.13, 0.4, 0.64].entries()) {
      const u = u0 + (u1 - u0) * f;
      mostrador(o, u, -0.95, 0.85, 0.42, 0.78);
      atril(o, v(u - 0.35 + i * 0.3, 0.78, -0.72), 1.25, [0x6b2f2a, 0x2f4a52, 0x3f3a5a][i]);
      pila(o, v(u + 0.5 - i * 0.45, 0.78, -0.8), 5, azar);
      pila(o, v(u - 0.68, 0.78, -0.95), 3, azar);
      if (i === 1) globo(o, v(u - 0.3, 0.78, -1.05), 0.2);
      else torno(o, [[0.02, 0.62], [0.1, 0.57], [0.2, 0.42], [0.21, 0.38]], { tono: i ? 0x8fd0a0 : 0xffcf8c, brillo: 1.9 }, v(u + 0.15, 0.78, -1.15), 16);
      o.tubo([v(u + 0.15, 0.78, -1.15), v(u + 0.15, 1.35, -1.15)], 0.012, LATON, { lados: 5, pasos: 1, recto: true });
      lampara(o, v(u, alto - 0.05, -1.4), 0.46, 0.9, 6);
    }
    reloj(o, v(m, 4.12, -fondo + 0.46), 0.26);
    const x = u1 - 1.3;
    torno(o, [[0, 0.75], [0.5, 0.75], [0.52, 0.72], [0.5, 0.68], [0.46, 0.1], [0.54, 0.04], [0.54, 0]], { tono: 0x6f7f9c, metal: 0.5, aspero: 0.08, brillo: 0.35 }, v(x, 0.16, -0.95), 28);
    o.poner('macizo', new THREE.TorusGeometry(0.51, 0.012, 5, trozos(32, 14)).rotateX(Math.PI / 2).translate(x, 0.9, -0.95), { tono: 0xb79cff, brillo: 3 });
    o.cartel('cristalina', [x - 1.05, x + 1.05], [0.95, 3.8], -0.95, VISTAS.flor, { tono: 0xffffff, brillo: 1.6 });
  });
}

/** La torrecilla: cristal curvo con aros, una escalera de caracol dentro, ménsula por debajo y cúpula de cobre. */
function torrecilla(o: Obra, u: number, d: number, r: number, pisos: readonly Tramo[], [y0, y1]: Tramo) {
  const c = v(u, 0, d);
  // Nace de la pared como un capullo.
  torno(o, [[r, y0], ...curvo([r * 0.96, y0 - 0.06], [r * 0.2, y0 - 1], 0.16, 7), [0.05, y0 - 1.12], [0, y0 - 1.16]], { ...PAVON, aspero: 0.2 }, c, 32);
  for (let i = 0; i < 9; i++) {
    const g = ((i + 0.5) / 9) * Math.PI;
    hojaViva(o, v(u + Math.cos(g) * r * 0.3, y0 - 0.95, d + Math.sin(g) * r * 0.3), v(Math.cos(g) * 0.75, 1, Math.sin(g) * 0.75), v(Math.cos(g), -0.4, Math.sin(g)), 0.95, 0.3, BRONCE, 0.25);
  }
  bola(o, v(u, y0 - 1.2, d), 0.07, ORO, 'macizo', 12);
  const bandas = [[y0, pisos[0][0]], ...pisos.slice(1).map((p, i) => [pisos[i][1], p[0]]), [pisos.at(-1)![1], y1]];
  for (const [a, b] of bandas) {
    const h = b - a;
    torno(o, [[r - 0.12, b], [r + 0.05, b], [r + 0.07, b - 0.03], [r + 0.05, b - 0.07], ...curvo([r + 0.02, b - 0.09], [r - 0.02, a + h * 0.3], 0.02, 3), [r + 0.04, a + 0.06], [r + 0.04, a], [r - 0.12, a]], { ...PAVON, aspero: 0.18 }, c, 40);
    for (const y of [a + 0.03, b - 0.03]) o.poner('macizo', new THREE.TorusGeometry(r + 0.06, 0.012, trozos(6, 3), trozos(48, 20)).rotateX(Math.PI / 2).translate(u, y, d), ORO);
  }
  for (const [a, b] of pisos) {
    const vidrio = new THREE.CylinderGeometry(r - 0.05, r - 0.05, b - a, trozos(32, 16), 1, true).translate(u, (a + b) / 2, d);
    sinGotas(vidrio);
    o.poner('cristal', vidrio, VIDRIO);
    for (let i = 0; i < 14; i++) {
      const g = (i / 14) * 2 * Math.PI;
      if (Math.sin(g) < -0.35) continue;
      o.tubo([v(u + Math.cos(g) * r, a, d + Math.sin(g) * r), v(u + Math.cos(g) * r, b, d + Math.sin(g) * r)], i % 2 ? 0.014 : 0.024, i % 2 ? ORO : HIERRO, { lados: 5, pasos: 1, recto: true });
    }
    for (const f of [0.3, 0.72]) o.poner('macizo', new THREE.TorusGeometry(r, 0.014, trozos(6, 3), trozos(48, 20)).rotateX(Math.PI / 2).translate(u, a + (b - a) * f, d), HIERRO);
  }
  const [a, b] = [pisos[0][0], pisos.at(-1)![1]];
  o.dentro([[u, a + 1, d + 0.3, 0xffd6a4, 1.1], [u, (a + b) / 2, d + 0.3, 0xffd6a4, 1.1], [u, b - 1, d + 0.3, 0xffd6a4, 1.1]], () => {
    o.poner('macizo', new THREE.CylinderGeometry(r * 0.9, r * 0.9, b - a, trozos(24, 12), 1, true, Math.PI * 0.62, Math.PI * 0.76).scale(-1, 1, 1).translate(u, (a + b) / 2, d), { tono: 0x6a4a2e, aspero: 0.6 });
    o.tubo([v(u, a, d), v(u, b, d)], 0.06, LATON, { lados: 9, pasos: 1, recto: true });
    const pasos = Math.round((b - a) / 0.21);
    const giro = (i: number) => (i / pasos) * Math.PI * 5;
    for (let i = 0; i < pasos; i++) {
      const g = giro(i);
      const peldano = new THREE.CylinderGeometry(r * 0.76, r * 0.76, 0.045, 4, 1, false, 0, 0.52);
      o.poner('macizo', peldano, { tono: 0x7a5c42, aspero: 0.35 }, new THREE.Matrix4().makeRotationY(-g).setPosition(u, a + 0.05 + i * 0.21, d));
      const q = g + 0.26;
      const [x, z] = [u + Math.sin(-q + 0.52) * r * 0.74, d + Math.cos(-q + 0.52) * r * 0.74];
      o.tubo([v(x, a + 0.07 + i * 0.21, z), v(x, a + 0.72 + i * 0.21, z)], 0.008, LATON, { lados: 3, pasos: 1, recto: true });
    }
    const pasamanos = Array.from({ length: pasos }, (_, i) => v(u + Math.sin(-giro(i) + 0.26) * r * 0.74, a + 0.73 + i * 0.21, d + Math.cos(-giro(i) + 0.26) * r * 0.74));
    o.tubo(pasamanos, 0.02, LATON, { lados: 5, pasos: pasos * 2 });
    for (const y of [a + 0.03, b - 0.05]) o.poner('macizo', new THREE.TorusGeometry(r * 0.8, 0.02, 4, trozos(32, 16)).rotateX(Math.PI / 2).translate(u, y, d), { ...LUZ, brillo: 3 });
  });
  // La cúpula: gajos de cobre, linterna y aguja.
  torno(o, [[0, 1.02], [0.12, 1.02], [0.2, 0.98], ...curvo([0.24, 0.95], [r + 0.02, 0.05], 0.2, 8).map(([x, y]) => [x, y] as const), [r + 0.1, 0]].map(([x, y]) => [x, y + y1] as const), { tono: 0x4f8f86, metal: 0.6, aspero: 0.4 }, c, 32);
  for (let i = 0; i < 12; i++) {
    const g = (i / 12) * 2 * Math.PI;
    o.tubo([[r + 0.06, 0.03], [r * 0.86, 0.5], [r * 0.55, 0.82], [0.2, 0.99]].map(([k, y]) => v(u + Math.cos(g) * k, y1 + y, d + Math.sin(g) * k)), 0.016, BRONCE, { lados: 5, pasos: 10 });
  }
  torno(o, [[0.12, 1.42], [0.12, 1.02]], { ...LUZ, brillo: 3.4 }, v(u, y1, d), 12);
  torno(o, [[0, 2.6], [0.012, 2.3], [0.03, 2], [0.07, 1.94], [0.03, 1.86], [0.04, 1.7], [0.2, 1.46], [0.2, 1.4]], BRONCE, v(u, y1, d), 16);
  o.foco(u, y1 + 1.2, d + 0.4, CALOR, 2, true);
}

interface Balcones {
  u: Tramo;
  /** Dónde acaba el cuerpo y empieza la torrecilla. */
  esquina: number;
  bajo: number;
  /** De cada planta, su suelo y su techo. */
  plantas: readonly Tramo[];
  alto: number;
}
const LIBRO: Neon = (linea) => {
  for (const s of [-1, 1]) {
    linea([[0, -0.22], [s * 0.17, -0.15], [s * 0.36, -0.2], [s * 0.36, 0.2], [s * 0.17, 0.25], [0, 0.18], [0, -0.22]], 0x6be0c0, 0.014);
    for (const y of [-0.03, 0.08]) linea([[s * 0.08, y + 0.03], [s * 0.18, y + 0.06], [s * 0.29, y + 0.03]], 0xffc684, 0.009);
  }
};
export function balcones(o: Obra, medidas: Balcones) {
  conFinura(o, () => hacerBalcones(o, medidas));
}

function hacerBalcones(o: Obra, { u: [u0, u1], esquina, bajo, plantas, alto }: Balcones) {
  // Abajo, cuatro lunas entre pilastras, y la librería de lado a lado.
  const pilares = [u0 + 0.3, u0 + (u1 - u0) * 0.27, u0 + (u1 - u0) * 0.52, u0 + (u1 - u0) * 0.77, u1 - 0.22];
  o.caja('macizo', [u0, u0 + 0.3], [0, alto], [-0.6, 0.1], { ...PAVON, tono: 0x3a3e46 });
  for (const [i, p] of pilares.entries()) pilastra(o, p, 0.36, [0, bajo], 0.16, 40 + i);
  for (let i = 0; i < 4; i++) {
    const [a, b] = [pilares[i] + 0.2, pilares[i + 1] - 0.2];
    ventanal(o, [a, b], [0.42, bajo - 0.04], Math.round((b - a) / 0.5), 0.02, 0.8);
    moldura(o, [[a, 0], [a, 0.1], [b, 0.1], [b, 0]], [[-0.02, 0], [-0.02, 0.3], ...curvo([0, 0.32], [0.05, 0.4], -0.015, 3), [0.05, 0.43], [-0.1, 0.45]], { ...PAVON, aspero: 0.18 });
    o.foco((a + b) / 2, 1.9, 0.9, CALOR, 3.6);
  }
  libreria(o, [u0 + 0.35, u1 - 0.1], bajo);
  // Marquesina corrida de la planta baja, con ménsulas; y la cornisa de cada piso.
  const cuerpo: Tramo = [u0, esquina + 0.05];
  const vuela = volado([u0 + 0.02, u1 - 0.02], 0.6, 0.3);
  moldura(o, vuela, [[-0.6, bajo], [-0.16, bajo], ...curvo([-0.15, bajo + 0.02], [-0.02, bajo + 0.26], -0.05), [0, bajo + 0.28], [0, bajo + 0.4], ...curvo([0.03, bajo + 0.42], [0.03, bajo + 0.54], 0.03, 4), [0, bajo + 0.56], [-0.6, bajo + 0.58]], PAVON);
  moldura(o, vuela, curvo([0.004, bajo + 0.32], [0.004, bajo + 0.36], 0.014, 3), ORO);
  for (let i = 0; i < 7; i++) mensula(o, u0 + 0.75 + (i * (cuerpo[1] - u0 - 1.4)) / 6, bajo + 0.02, 0.42, 0.42);

  letrero(o, 'escudo', u0 + 0.42, Y(500), LIBRO, 0x6be0c0);
  const cristales: Tramo = [u0 + 0.72, esquina - 0.55];
  plantas.forEach(([y0, y1], i) => {
    salon(o, [cristales[0] - 0.25, cristales[1] + 0.25], [y0, y1], 14 + i, i ? 0.9 : 0.5);
    ventanal(o, cristales, [y0 + 0.02, y1 - 0.02], 12, i ? -0.1 : 0.06, 0.65);
    for (const [k, x] of [u0 + 0.42, esquina - 0.28].entries()) pilastra(o, x, 0.42, [y0, y1], 0.2, 50 + i * 2 + k);
    for (const f of [0.25, 0.75]) o.foco(cristales[0] + (cristales[1] - cristales[0]) * f, y0 + 1.3, 1, CALOR, i ? 1.6 : 0.9);
  });
  const [primera, segunda] = plantas;
  // Bajo la primera, un antepecho con recuadros de lirios; en la segunda, el balcón.
  moldura(o, [[u0, 0], [u0, 0.14], [cuerpo[1], 0.14], [cuerpo[1], 0]], [[0, bajo + 0.56], [0, primera[0] - 0.08], [0.05, primera[0] - 0.05], [0.05, primera[0]], [-0.2, primera[0]]], PAVON);
  balcon(o, [u0 + 0.1, esquina - 0.05], [primera[1], segunda[0]], 0.72, 6, 0.3);
  for (let k = 0; k < 6; k++) mensula(o, u0 + 0.8 + (k * (esquina - u0 - 1.6)) / 5, primera[1], 0.5, 0.5);
  colgante(o, u0 + (esquina - u0) * 0.3, 1.5, segunda[0] + 0.72, 0.72, 88);
  colgante(o, u0 + (esquina - u0) * 0.7, 1.5, segunda[0] + 0.72, 0.72, 89);
  const corona = volado([u0, esquina + 0.02], 0.5, 0.25);
  const h = alto - segunda[1];
  moldura(o, corona, [[-0.5, segunda[1]], [-0.25, segunda[1]], ...curvo([-0.23, segunda[1] + 0.02], [-0.03, segunda[1] + h * 0.55], -0.08), [0, segunda[1] + h * 0.57], [0, alto - 0.12], ...curvo([0.03, alto - 0.1], [0.06, alto - 0.02], -0.01, 3), [0.06, alto], [-0.5, alto]], PAVON);
  moldura(o, corona, curvo([0.004, alto - 0.2], [0.004, alto - 0.16], 0.014, 3), ORO);
  cresteria(o, [u0 + 0.2, esquina - 0.1], alto, 0.36);

  const rt = (u1 - esquina) / 2;
  torrecilla(o, (esquina + u1) / 2, -0.12, rt, [[primera[0], primera[1] - 0.05], [segunda[0] - 0.3, segunda[1]]], [bajo + 0.56, alto + 0.1]);
  // Abrazaderas del neón, y un aplique que baja la luz al balcón.
  for (const y of [primera[1] + 0.6, segunda[0] + 1, segunda[1] - 0.4]) o.caja('macizo', [esquina - 0.36, esquina - 0.12], [y, y + 0.05], [0.2, 0.46], ORO);
  o.tubo([v(u0 + 0.42, segunda[1] - 0.6, 0.25), v(u0 + 0.42, segunda[1] - 0.45, 0.45), v(u0 + 0.42, segunda[1] - 0.6, 0.6)], 0.014, ORO, { lados: 5, pasos: 10 });
  bola(o, v(u0 + 0.42, segunda[1] - 0.7, 0.6), 0.09, { ...CIELO, tono: 0xffdba6 }, 'macizo', 12);
}
