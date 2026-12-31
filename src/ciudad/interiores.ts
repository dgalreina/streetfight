/**
 * Por dentro, las tiendas del primer tramo, cada una como el sitio que es (31-12-2026: con el molde común, cuatro baldas y cosas sueltas, las vio
 * vacías y al azar). Cada una llena su pared del fondo hasta arriba, tiene su mueble principal en medio y algo que contar tras el cristal.
 */
import * as THREE from 'three/webgpu';
import {
  aro, barril, botella, caballito, caja, CLARO, cubos, de, jarron, JOYA, laca, lamina, luzPequena, maqueta, mas, osito, palo, peonza, planta, sitio, tarro, taza, tetera, type Oficio, type Pieza,
} from './escaparates';
import { VISTAS } from './materiales';
import { dado, v, type Acabado, type Obra } from './obra';
import { BASTO, bola, BRONCE, butaca, HIERRO, LATON, LUZ, mostrador, NOGAL, ORO, torno, trozos, type Par, type Tramo } from './rico';
import { reloj } from './casas';

type Azar = () => number;
export interface Local { o: Obra; u0: number; u1: number; m: number; w: number; alto: number; f: number; azar: Azar }
export const FONDO = 2.75;
const ESPEJO: Acabado = { tono: 0xa8b4c0, metal: 0.9, aspero: 0.08, brillo: 0.22 };
const MARMOL = laca(0xe4dccd, 0.12);

// --- Lo que comparten ---

interface Aire { pared: number; zocalo?: Acabado; suelo?: Acabado; techo?: number; damero?: number; luz?: number; fuerza?: number; /** Sin la tira de luz de la cornisa. */ sinTira?: boolean; /** Más luces suyas: [u, y, d, tono, fuerza]. */ mas?: readonly (readonly [number, number, number, number, number])[] }
/** El local vacío, pero acabado: paredes con zócalo de paneles y pilastras, cornisa, vigas en el techo y su luz. */
export function sala(o: Obra, [u0, u1]: Tramo, alto: number, semilla: number, luz: number, { pared, zocalo = NOGAL, suelo = laca(0x6a5644, 0.15), techo = 0x3c342c, damero, luz: tono = 0xffd2a0, fuerza = 1, mas: otras = [], sinTira = false }: Aire, hacer: (l: Local) => void) {
  const [m, w, f] = [(u0 + u1) / 2, u1 - u0, Math.max(0.12, luz)];
  const k = f * fuerza;
  o.dentro([[m, alto - 0.6, -1.1, tono, 8 * k], [u0 + w * 0.2, 2.3, -0.9, tono, 5 * k], [u1 - w * 0.2, 2.3, -0.9, tono, 5 * k], [m, 1.3, -1.9, tono, 2.5 * k], ...otras.map(([u, y, d, c, q]) => [u, y, d, c, q * f] as const)], () => {
    const lisa = laca(pared, 0.75);
    o.caja('macizo', [u0, u1], [0, 0.04], [-FONDO, -0.1], suelo);
    if (damero !== undefined) for (let i = 0; i < Math.floor(w / 0.46); i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) o.caja('macizo', [u0 + i * 0.46, u0 + (i + 1) * 0.46], [0.04, 0.043], [-FONDO + j * 0.52, -FONDO + (j + 1) * 0.52], laca(damero, 0.15));
    o.caja('macizo', [u0, u1], [alto - 0.04, alto], [-FONDO, -0.1], laca(techo, 0.8));
    o.caja('macizo', [u0, u1], [0, alto], [-FONDO - 0.08, -FONDO], lisa);
    for (const u of [u0, u1 - 0.04]) o.caja('macizo', [u, u + 0.04], [0, alto], [-FONDO, -0.1], lisa);
    o.caja('macizo', [u0, u1], [0.04, 0.95], [-FONDO, -FONDO + 0.03], zocalo);
    o.caja('macizo', [u0, u1], [0.95, 1], [-FONDO, -FONDO + 0.06], LATON);
    o.caja('macizo', [u0, u1], [alto - 0.22, alto - 0.04], [-FONDO, -FONDO + 0.14], zocalo);
    if (!sinTira) o.caja('macizo', [u0, u1], [alto - 0.25, alto - 0.22], [-FONDO, -FONDO + 0.09], { ...LUZ, tono, brillo: 1.8 * f });
    const vigas = Math.round(w / 1.7);
    for (let i = 1; i < vigas; i++) o.caja('macizo', [u0 + (i * w) / vigas - 0.05, u0 + (i * w) / vigas + 0.05], [alto - 0.16, alto - 0.04], [-FONDO, -0.15], zocalo);
    hacer({ o, u0, u1, m, w, alto, f, azar: dado(semilla) });
  });
}

/** Un mueble de pared lleno: fondo, costados, cornisa, y en cada balda las piezas que quepan, pegadas unas a otras. */
function armario({ o, f, azar }: Local, [a, b]: Tramo, [y0, y1]: Tramo, filas: number, pieza: Pieza, talla: number, paso: number, { madera = NOGAL, fondo = 0x2c231c, brillo = 0, d = -FONDO }: { madera?: Acabado; fondo?: number; brillo?: number; d?: number } = {}) {
  const h = (y1 - y0) / filas;
  o.caja('macizo', [a, b], [y0, y1], [d + 0.03, d + 0.05], { tono: fondo, aspero: 0.7, brillo: brillo * f });
  for (const u of [a, b]) o.caja('macizo', [u - 0.04, u + 0.04], [0.04, y1 + 0.02], [d, d + 0.42], madera);
  o.caja('macizo', [a - 0.09, b + 0.09], [y1, y1 + 0.1], [d, d + 0.48], madera);
  o.caja('macizo', [a - 0.09, b + 0.09], [y1 + 0.1, y1 + 0.12], [d, d + 0.49], LATON);
  const n = Math.max(2, Math.floor((b - a - 0.1) / (paso * (BASTO ? 1.25 : 1))));
  for (let k = 0; k < filas; k++) {
    const y = y0 + k * h;
    o.caja('macizo', [a, b], [y - 0.03, y], [d, d + 0.38], madera);
    o.caja('macizo', [a + 0.04, b - 0.04], [y + h - 0.05, y + h - 0.035], [d + 0.3, d + 0.33], { ...LUZ, brillo: 1.5 * f });
    for (let i = 0; i < n; i++) pieza(o, v(a + 0.05 + ((i + 0.5) * (b - a - 0.1)) / n, y, d + 0.21), talla, i + k, azar);
  }
}
/** Una lámpara colgada: el cable y su campana. */
function campana({ o, alto, f }: Local, u: number, y: number, d: number, r: number, tono = 0xffc684, metal: Acabado = LATON) {
  palo(o, v(u, alto - 0.04, d), v(u, y + r * 0.9, d), 0.008, HIERRO);
  torno(o, [[0.02, r * 0.95], [r * 0.3, r * 0.8], [r * 0.9, r * 0.2], [r, 0]], metal, v(u, y, d), 16);
  bola(o, v(u, y + r * 0.12, d), r * 0.42, { tono, brillo: 3.2 * f }, 'macizo', 10);
}
/** La tarima de detrás del cristal. */
const tarima = ({ o, u0, u1 }: Local, alto = 0.34, madera: Acabado = NOGAL) => {
  o.caja('macizo', [u0 + 0.05, u1 - 0.05], [0, alto], [-0.6, -0.12], madera);
  o.caja('macizo', [u0 + 0.05, u1 - 0.05], [alto, alto + 0.02], [-0.61, -0.11], LATON);
};
const repartir = (n: number, [a, b]: Tramo, hacer: (u: number, i: number) => void) => { for (let i = 0; i < n; i++) hacer(a + ((i + 0.5) * (b - a)) / n, i); };
/** Una silla de madera curvada, como las de la terraza. */
function silla(o: Obra, u: number, d: number, giro: number, tela: Acabado, y = 0.04) {
  const m = sitio(u, y, d, giro);
  const p = (x: number, h: number, z: number) => v(x, h, z).applyMatrix4(m);
  o.poner('macizo', new THREE.CylinderGeometry(0.2, 0.19, 0.045, trozos(16, 9)).translate(0, 0.45, 0), tela, m);
  for (const s of [-1, 1]) {
    o.tubo([p(s * 0.17, 0, -0.18), p(s * 0.17, 0.45, -0.16), p(s * 0.15, 0.8, -0.2), p(0, 0.93, -0.22)], 0.014, NOGAL, { lados: 5, pasos: 10 });
    palo(o, p(s * 0.15, 0.44, 0.13), p(s * 0.18, 0, 0.17), 0.014, NOGAL);
  }
  o.tubo([p(-0.1, 0.46, -0.17), p(-0.08, 0.72, -0.2), p(0, 0.8, -0.21), p(0.08, 0.72, -0.2), p(0.1, 0.46, -0.17)], 0.01, NOGAL, { lados: 4, pasos: 10 });
}
const veladorDentro = (o: Obra, u: number, d: number, r = 0.32, encima: Acabado = MARMOL) => torno(o, [[0, 0.76], [r, 0.76], [r + 0.01, 0.74], [r - 0.02, 0.72], [0.04, 0.7], [0.03, 0.1], [0.2, 0.03], [0.21, 0]], encima, v(u, 0.04, d), 22);
const taburete = (o: Obra, u: number, d: number, cuero: number) => {
  torno(o, [[0, 0.76], [0.17, 0.75], [0.185, 0.71], [0.17, 0.67]], laca(cuero, 0.4), v(u, 0.04, d), 14);
  torno(o, [[0.17, 0.67], [0.03, 0.64], [0.025, 0.05], [0.18, 0.02], [0.19, 0]], LATON, v(u, 0.04, d), 14);
  aro(o, v(u, 0.3, d), 0.14, 0.01, LATON, Math.PI / 2);
};
/** Una barra larga: paneles, zócalo de latón, encimera de mármol y reposapiés. */
function barraLarga(o: Obra, [a, b]: Tramo, d: number, alto: number, madera: Acabado = NOGAL, encima: Acabado = MARMOL) {
  o.caja('macizo', [a, b], [0.04, alto - 0.06], [d - 0.25, d + 0.2], madera);
  o.caja('macizo', [a - 0.06, b + 0.06], [alto - 0.06, alto], [d - 0.3, d + 0.28], encima);
  o.caja('macizo', [a, b], [0.04, 0.14], [d + 0.2, d + 0.22], LATON);
  repartir(Math.max(3, Math.round((b - a) / 0.55)), [a, b], (u) => {
    const s = 0.2;
    o.tubo([[-s, 0.24], [-s, alto * 0.62], [0, alto - 0.16], [s, alto * 0.62], [s, 0.24], [-s, 0.24]].map(([x, y]) => v(u + x, y, d + 0.21)), 0.009, LATON, { lados: 4, pasos: 5, recto: true });
  });
  palo(o, v(a, 0.24, d + 0.32), v(b, 0.24, d + 0.32), 0.018, LATON);
}
const copa: Pieza = (o, p, t) => torno(o, ([[0.11, 0.46], [0.13, 0.34], [0.09, 0.22], [0.015, 0.18], [0.015, 0.03], [0.1, 0.01], [0.1, 0]] as Par[]).map(([a, b]) => [a * t, b * t] as const), { tono: 0xb8ccd8, metal: 0.5, aspero: 0.05, brillo: 0.35 }, p, 10);
const espejo = (o: Obra, u: number, y: number, d: number, a: number, b: number) => {
  o.poner('macizo', new THREE.CircleGeometry(1, trozos(36, 18)).scale(a, b, 1).translate(u, y, d + 0.012), ESPEJO);
  o.poner('macizo', new THREE.TorusGeometry(1, 0.045, trozos(6, 3), trozos(40, 18)).scale(a, b, 0.8).translate(u, y, d + 0.02), LATON);
};
const pastel: Pieza = (o, p, t, i, azar) => {
  torno(o, [[0, t * 0.3], [t * 0.3, t * 0.3], [t * 0.31, t * 0.1], [t * 0.36, t * 0.08], [t * 0.36, t * 0.05], [0.02, t * 0.04], [t * 0.14, 0]], laca([0x6a3a20, 0xe8c8b8, 0xe8dcc0][i % 3], 0.35), p, 14);
  for (let k = 0; k < 6; k++) bola(o, mas(p, Math.cos(k) * t * 0.22, t * 0.32, Math.sin(k) * t * 0.22), t * 0.045, laca(de([0xa8242c, 0xf0e4d0], azar()), 0.3), 'macizo', 6);
};

// --- Tienda a tienda ---

const cafe: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x5a4030, damero: 0x2c2622, suelo: laca(0xa8987e, 0.14) }, (l) => {
  const { u0, u1, m, w, f, azar } = l;
  // Detrás de la barra, tazas y teteras hasta arriba, entre dos espejos.
  armario(l, [m - w * 0.24, m + w * 0.24], [1.15, alto - 0.55], 4, (a, p, t, i, z) => (i % 4 === 3 ? tetera : i % 4 === 1 ? tarro : taza)(a, p, t, i, z), 0.42, 0.24);
  for (const s of [-1, 1]) { espejo(o, m + s * w * 0.37, 1.95, -FONDO, Math.min(0.62, w * 0.09), 0.85); luzDePared(l, m + s * w * 0.37 - s * 0.85, 2); }
  o.caja('macizo', [m - w * 0.26, m + w * 0.26], [0.04, 1], [-FONDO, -FONDO + 0.45], NOGAL);
  barraLarga(o, [m - w * 0.3, m + w * 0.3], -1.6, 1.05);
  // La cafetera de latón, con su águila, y la vitrina de pasteles.
  const c = v(m - w * 0.17, 1.05, -1.6);
  caja(o, c, 0.8, 0.1, 0.4, HIERRO);
  caja(o, mas(c, 0, 0.28), 0.8, 0.26, 0.36, { ...LATON, aspero: 0.12 });
  torno(o, [[0, 0.42], [0.03, 0.4], [0.04, 0.34], [0.16, 0.28], [0.2, 0.12], [0.2, 0]], { ...LATON, aspero: 0.1 }, mas(c, 0, 0.54), 18);
  for (const x of [-0.25, 0, 0.25]) { palo(o, mas(c, x, 0.3, 0.2), mas(c, x, 0.27, 0.36), 0.018, NOGAL); taza(o, mas(c, x, 0.1, 0.14), 0.34, 0, azar); }
  const g = v(m + w * 0.14, 1.05, -1.55);
  for (const y of [0.02, 0.26]) { caja(o, mas(g, 0, y), 1.3, 0.02, 0.36, LATON); repartir(5, [g.x - 0.62, g.x + 0.62], (u, i) => pastel(o, v(u, g.y + y + 0.02, g.z), 0.32, i, azar)); }
  for (const x of [-0.65, 0.65]) palo(o, mas(g, x, 0, 0.17), mas(g, x, 0.5, 0.17), 0.012, LATON);
  repartir(5, [m - w * 0.3, m + w * 0.3], (u) => campana(l, u, alto - 1.35, -1.5, 0.17));
  // Mesas puestas, con sus sillas y su planta en las esquinas.
  repartir(Math.max(2, Math.round(w / 2.4)), [u0 + 0.3, u1 - 0.3], (u, i) => {
    veladorDentro(o, u, -0.72);
    for (const s of [-1, 1]) silla(o, u + s * 0.52, -0.75, -s * 1.4, laca(0x7a2c2c, 0.6));
    for (const s of [-1, 1]) taza(o, v(u + s * 0.14, 0.8, -0.68), 0.36, i, azar);
    luzPequena(o, v(u, 0.8, -0.8), 0.42, 0, () => 0.1);
  });
  for (const u of [u0 + 0.35, u1 - 0.35]) planta(o, v(u, 0.04, -2.2), 1, 0, azar);
});

/** Un aplique: brazo de latón y tulipa. */
function luzDePared({ o, f }: Local, u: number, y: number) {
  o.tubo([v(u, y - 0.18, -FONDO + 0.02), v(u, y - 0.2, -FONDO + 0.14), v(u, y - 0.02, -FONDO + 0.16)], 0.012, LATON, { lados: 5, pasos: 8 });
  torno(o, [[0.05, 0.2], [0.085, 0.12], [0.06, 0.02], [0.02, 0]], { tono: 0xffcf94, brillo: 2.8 * f }, v(u, y - 0.02, -FONDO + 0.16), 12);
}

const bar: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x2c3440, zocalo: laca(0x33221a, 0.25), suelo: laca(0x3c2e26, 0.12), techo: 0x201c1c }, (l) => {
  const { u0, u1, m, w, azar } = l;
  const oscura = laca(0x33221a, 0.22);
  // La pared de botellas, con luz ámbar por detrás, en tres cuerpos.
  repartir(3, [u0 + 0.35, u1 - 0.35], (u, i) => {
    const mitad = (w - 0.7) / 6 - 0.12;
    armario(l, [u - mitad, u + mitad], [1.1, alto - (i === 1 ? 0.45 : 0.75)], i === 1 ? 5 : 4, botella, 0.52, 0.17, { madera: oscura, fondo: 0xd88a3c, brillo: 0.55 });
  });
  o.caja('macizo', [u0 + 0.3, u1 - 0.3], [0.04, 1.02], [-FONDO, -FONDO + 0.45], oscura);
  const [a, b] = [u0 + 0.8, u1 - 0.8];
  barraLarga(o, [a, b], -1.55, 1.1, oscura, laca(0x5a2c1c, 0.08));
  repartir(Math.round((b - a) / 0.75), [a, b], (u, i) => { taburete(o, u, -0.95, 0x6a2024); if (i % 2) copa(o, v(u + 0.1, 1.1, -1.45), 0.5, 0, azar); else botella(o, v(u, 1.1, -1.6), 0.45, i, azar); });
  // Los grifos y el botellero de copas colgadas.
  for (const x of [-0.16, 0, 0.16]) { palo(o, v(m + x, 1.1, -1.6), v(m + x, 1.42, -1.6), 0.02, LATON); palo(o, v(m + x, 1.38, -1.6), v(m + x, 1.36, -1.46), 0.014, LATON); bola(o, v(m + x, 1.47, -1.6), 0.03, laca(0x7a1f24, 0.2), 'macizo', 8); }
  for (const d of [-1.7, -1.4]) palo(o, v(a, 2.5, d), v(b, 2.5, d), 0.014, LATON);
  for (const u of [a, m, b]) palo(o, v(u, alto - 0.05, -1.55), v(u, 2.5, -1.55), 0.012, LATON);
  repartir(Math.round((b - a) / 0.24), [a + 0.1, b - 0.1], (u) => torno(o, [[0.05, 0], [0.05, -0.01], [0.007, -0.02], [0.007, -0.1], [0.05, -0.13], [0.055, -0.2], [0.045, -0.25]], { tono: 0xb8ccd8, metal: 0.5, aspero: 0.05, brillo: 0.4 }, v(u, 2.48, -1.55), 9));
  repartir(4, [a, b], (u) => campana(l, u, 1.95, -1.25, 0.15, 0xffae5e));
});

/** El sillón de barbero, de espaldas a la calle. */
function sillonBarbero(o: Obra, u: number, d: number, giro: number) {
  const m = sitio(u, 0.04, d, giro);
  const cuero = laca(0x7a2024, 0.24);
  const pon = (w: number, h: number, f: number, x: number, y: number, z: number, ac: Acabado, gx = 0) => o.poner('macizo', new THREE.BoxGeometry(w, h, f), ac, m.clone().multiply(sitio(x, y, z, 0, gx)));
  torno(o, [[0.07, 0.42], [0.07, 0.12], [0.3, 0.05], [0.32, 0]], { ...LATON, aspero: 0.14 }, v(0, 0, 0).applyMatrix4(m), 20);
  pon(0.56, 0.14, 0.54, 0, 0.5, 0, cuero);
  pon(0.5, 0.62, 0.12, 0, 0.88, -0.3, cuero, -0.16);
  pon(0.28, 0.17, 0.11, 0, 1.32, -0.39, cuero, -0.16);
  for (const s of [-1, 1]) {
    pon(0.09, 0.06, 0.5, s * 0.33, 0.74, 0.02, cuero);
    pon(0.03, 0.26, 0.05, s * 0.33, 0.6, 0.18, LATON);
    palo(o, v(s * 0.1, 1.15, -0.36).applyMatrix4(m), v(s * 0.1, 1.28, -0.4).applyMatrix4(m), 0.012, LATON);
  }
  pon(0.42, 0.03, 0.2, 0, 0.2, 0.5, LATON, 0.5);
  pon(0.4, 0.3, 0.04, 0, 0.35, 0.33, cuero, -0.35);
}
/** El poste de rayas que anuncia al barbero. */
function poste(o: Obra, u: number, y: number, d: number, alto: number, f: number) {
  o.poner('macizo', new THREE.CylinderGeometry(0.085, 0.085, alto, 16).translate(u, y + alto / 2, d), { tono: 0xf2ece0, brillo: 0.9 * f });
  for (const [fase, tono] of [[0, 0xb8302c], [Math.PI, 0x2c4a8a]]) o.tubo(Array.from({ length: 25 }, (_, i) => v(u + Math.cos(fase + i * 0.7) * 0.082, y + (i / 24) * alto, d + Math.sin(fase + i * 0.7) * 0.082)), 0.022, { tono, brillo: 0.5 * f, aspero: 0.3 }, { lados: 4, pasos: 60 });
  for (const h of [0, alto]) torno(o, h ? [[0, 0.16], [0.07, 0.12], [0.11, 0.04], [0.11, -0.02]] : [[0.11, 0.02], [0.11, -0.04], [0.05, -0.1], [0, -0.12]], LATON, v(u, y + h, d), 14);
}
const barberia: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x4e5e56, damero: 0x1e2224, suelo: laca(0xd8d0c0, 0.1), techo: 0x54504a, luz: 0xffdcb4, fuerza: 1.15 }, (l) => {
  const { u0, u1, w, f, azar } = l;
  const n = Math.max(3, Math.round(w / 2.1));
  o.caja('macizo', [u0 + 0.3, u1 - 0.3], [0.62, 0.9], [-FONDO, -FONDO + 0.4], NOGAL);
  o.caja('macizo', [u0 + 0.25, u1 - 0.25], [0.9, 0.95], [-FONDO, -FONDO + 0.45], MARMOL);
  repartir(n, [u0 + 0.3, u1 - 0.3], (u) => {
    // Cada puesto: su espejo con bombillas, sus frascos, su lavabo y su sillón.
    o.caja('macizo', [u - 0.62, u + 0.62], [1.15, 2.75], [-FONDO + 0.01, -FONDO + 0.05], NOGAL);
    o.caja('macizo', [u - 0.52, u + 0.52], [1.24, 2.65], [-FONDO + 0.05, -FONDO + 0.06], ESPEJO);
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) bola(o, v(u + s * 0.57, 1.3 + k * 0.26, -FONDO + 0.08), 0.034, { ...LUZ, tono: 0xffe0b0, brillo: 3.6 * f }, 'macizo', 7);
    for (let k = 0; k < 6; k++) (k % 3 === 2 ? tarro : botella)(o, v(u - 0.42 + k * 0.1, 0.95, -FONDO + 0.2 + (k % 2) * 0.1), 0.3, k, azar);
    torno(o, [[0.17, 0.09], [0.19, 0.08], [0.14, 0], [0, 0.01]], MARMOL, v(u + 0.36, 0.95, -FONDO + 0.25), 16);
    sillonBarbero(o, u, -1.5, Math.PI + 0.12);
    campana(l, u, alto - 1.1, -1.5, 0.2, 0xffe0b0, laca(0x2a3a34, 0.2));
  });
  for (const u of [u0 + 0.28, u1 - 0.28]) poste(o, u, 1.1, -0.5, 1.1, f);
  // El banco de espera, con toallas y un perchero.
  repartir(2, [u0 + 1, u1 - 1], (u, i) => {
    caja(o, v(u, 0.36, -0.55), 1.5, 0.1, 0.42, laca(0x4a3026, 0.4));
    for (const s of [-1, 1]) for (const z of [-0.7, -0.4]) palo(o, v(u + s * 0.68, 0.04, z), v(u + s * 0.68, 0.38, z), 0.018, LATON);
    for (let k = 0; k < 4; k++) caja(o, v(u + (i ? 0.5 : -0.5), 0.46 + k * 0.055, -0.55), 0.34, 0.05, 0.26, laca(k % 2 ? 0xe8dcc8 : 0x5a7a72, 0.9));
  });
});

/** Un sofá: asiento, respaldo, brazos redondos y cojines. */
function sofa(o: Obra, u: number, d: number, giro: number, w: number, tono: number, cojin: number) {
  const m = sitio(u, 0.04, d, giro);
  const tela = laca(tono, 0.8);
  const pon = (forma: THREE.BufferGeometry, x: number, y: number, z: number, ac: Acabado, gx = 0, gz = 0) => o.poner('macizo', forma.rotateZ(gz), ac, m.clone().multiply(sitio(x, y, z, 0, gx)));
  pon(new THREE.BoxGeometry(w, 0.22, 0.74), 0, 0.24, 0, tela);
  for (const s of [-1, 1]) {
    pon(new THREE.BoxGeometry(w / 2 - 0.02, 0.15, 0.66), (s * w) / 4, 0.42, 0.05, tela);
    pon(new THREE.BoxGeometry(w / 2 - 0.02, 0.44, 0.17), (s * w) / 4, 0.68, -0.3, tela, -0.16);
    pon(new THREE.CylinderGeometry(0.11, 0.11, 0.76, trozos(14, 8)).rotateX(Math.PI / 2), s * (w / 2 + 0.03), 0.56, 0, tela);
    pon(new THREE.BoxGeometry(0.17, 0.42, 0.74), s * (w / 2 + 0.03), 0.34, 0, tela);
    pon(new THREE.BoxGeometry(0.36, 0.36, 0.12), s * w * 0.32, 0.66, -0.14, laca(cojin, 0.9), -0.3, s * 0.2);
    for (const z of [-0.3, 0.3]) pon(new THREE.CylinderGeometry(0.025, 0.018, 0.14, 7), s * (w / 2 - 0.08), 0.07, z, LATON);
  }
}
/** Una lámpara de pie. */
function deSuelo(o: Obra, u: number, d: number, alto: number, tono: number, f: number) {
  torno(o, [[0.012, alto - 0.3], [0.014, 0.06], [0.15, 0.02], [0.16, 0]], LATON, v(u, 0.04, d), 14);
  torno(o, [[0.13, alto], [0.25, alto - 0.36]], { tono, brillo: 1.3 * f }, v(u, 0.04, d), 18);
}
/** Un cuadro con marco dorado: un trozo de las vidrieras y flores de la ciudad, que hacen de pintura. */
type Lienzo = keyof typeof VISTAS;
function lienzo(o: Obra, u: number, y: number, d: number, h: number, cual: Lienzo, [x0, y0, a, b]: readonly number[], f: number, gx = 0) {
  const [px, py, pw, ph] = VISTAS[cual];
  const w = (h * pw * a) / (ph * b);
  const m = sitio(u, y + h / 2, d, 0, gx);
  o.poner('macizo', new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.05).translate(0, 0, 0.025), ORO, m);
  o.poner('macizo', new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.02).translate(0, 0, 0.05), laca(0x1c1814, 0.6), m);
  lamina(o, w, h, [px + pw * x0, py + ph * y0, pw * a, ph * b], 0.95 * f, m.clone().multiply(sitio(0, 0, 0.063)), 'vista');
  return w;
}
const alfombra = (o: Obra, u: number, d: number, a: number, b: number, tono: number) => {
  for (const [k, t, h] of [[1, tono, 0.05], [0.86, 0xc8b08a, 0.054], [0.8, tono, 0.058]] as const) o.poner('macizo', new THREE.CylinderGeometry(1, 1, 0.01, trozos(36, 18)).scale(a * k, 1, b * k).translate(u, h, d), laca(t, 0.95));
};
const muebles: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x5c5044, suelo: laca(0x7a5434, 0.2) }, (l) => {
  const { u0, u1, m, w, f, azar } = l;
  // A la izquierda, un salón puesto; a la derecha, un comedor.
  const a = u0 + w * 0.26;
  const b = u1 - w * 0.25;
  alfombra(o, a, -1.3, w * 0.21, 0.95, 0x5a2a2c);
  sofa(o, a, -2.15, 0, Math.min(1.9, w * 0.24), 0x2f5450, 0xc08a48);
  butaca(o, a + w * 0.17, 0.04, -1.2, -1, 0x9a5a34);
  veladorDentro(o, a - 0.05, -1.15, 0.36, NOGAL);
  jarron(o, v(a - 0.05, 0.8, -1.15), 0.5, 0, () => 0.1);
  deSuelo(o, a - w * 0.19, -2.1, 1.75, 0xffc684, f);
  lienzo(o, a, 1.5, -FONDO, 1.15, 'pantalla', [0, 0.18, 1, 0.55], f);
  campana(l, a, alto - 1, -1.3, 0.3);
  alfombra(o, b, -1.45, w * 0.2, 0.9, 0x2c3e50);
  o.caja('macizo', [b - w * 0.14, b + w * 0.14], [0.74, 0.8], [-1.85, -1.05], NOGAL);
  for (const s of [-1, 1]) for (const z of [-1.75, -1.15]) torno(o, [[0.04, 0.72], [0.025, 0.5], [0.045, 0.3], [0.02, 0]], NOGAL, v(b + s * w * 0.12, 0.04, z), 9);
  for (const s of [-1, 1]) for (const x of [-0.07, 0.07]) silla(o, b + x * w, -1.45 + s * 0.6, s > 0 ? Math.PI : 0, laca(0xb89468, 0.8));
  jarron(o, v(b, 0.8, -1.45), 0.55, 2, () => 0.9);
  for (const s of [-1, 1]) taza(o, v(b + s * 0.45, 0.8, -1.4), 0.4, 0, azar);
  campana(l, b, alto - 1.35, -1.45, 0.34);
  // El aparador, con lámparas y un espejo encima.
  o.caja('macizo', [b - w * 0.13, b + w * 0.13], [0.14, 0.92], [-FONDO, -FONDO + 0.42], laca(0x3c2418, 0.18));
  for (let k = 0; k < 4; k++) { const u = b - w * 0.13 + ((k + 0.5) * w * 0.26) / 4; aro(o, v(u, 0.55, -FONDO + 0.43), 0.035, 0.007, LATON); o.caja('macizo', [u + w * 0.0325 - 0.004, u + w * 0.0325 + 0.004], [0.18, 0.88], [-FONDO + 0.41, -FONDO + 0.425], LATON); }
  for (const s of [-1, 1]) luzPequena(o, v(b + s * w * 0.1, 0.92, -FONDO + 0.22), 0.7, 0, () => 0.05);
  espejo(o, b, 1.95, -FONDO, 0.55, 0.75);
  // Entre los dos, un reloj sobre una librería baja llena de jarrones.
  armario(l, [m - 0.55, m + 0.55], [0.5, 2.3], 3, jarron, 0.5, 0.36);
  reloj(o, v(m, 2.75, -FONDO + 0.1), 0.24);
  tarima(l, 0.2);
  repartir(Math.round(w / 2.2), [u0 + 0.4, u1 - 0.4], (u, i) => (i % 2 ? luzPequena(o, v(u, 0.22, -0.36), 1, i % 3, azar) : butaca(o, u, 0.22, -0.4, i % 4 ? 0.5 : -0.4, [0x6a2a34, 0x34505c, 0x8a6a34][i % 3])));
});

/** Un pez: cuerpo, cola y aleta. */
function pez(o: Obra, p: THREE.Vector3, t: number, s: number, tono: number, f: number) {
  const escama: Acabado = { tono, brillo: 1.25 * f, aspero: 0.3 };
  o.poner('macizo', new THREE.SphereGeometry(t, 9, 6).scale(1.5, 0.8, 0.4).translate(p.x, p.y, p.z), escama);
  const cola = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-1.1, 0.8), new THREE.Vector2(-0.8, 0), new THREE.Vector2(-1.1, -0.8)]);
  o.poner('macizo', new THREE.ShapeGeometry(cola).scale(t * s, t, 1).translate(p.x - s * t * 1.3, p.y, p.z + 0.004), escama);
  o.poner('macizo', new THREE.CircleGeometry(t * 0.5, 3).rotateZ(0.5).translate(p.x, p.y + t * 0.7, p.z), escama);
  bola(o, v(p.x + s * t * 0.95, p.y + t * 0.15, p.z + t * 0.3), t * 0.13, laca(0x101014, 0.1), 'macizo', 5);
}
/** Un tanque: agua que se aclara hacia arriba, arena, corales, algas, peces y burbujas. */
function tanque({ o, f, azar }: Local, [a, b]: Tramo, [y0, y1]: Tramo, d: number, peces: number) {
  const [w, h] = [b - a, y1 - y0];
  const tiras = 7;
  for (let k = 0; k < tiras; k++) o.caja('macizo', [a, b], [y0 + (k * h) / tiras, y0 + ((k + 1) * h) / tiras], [d - 0.42, d - 0.4], { tono: new THREE.Color(0x0a3a66).lerp(new THREE.Color(0x4fc4d8), k / (tiras - 1)).getHex(), brillo: (0.35 + k * 0.1) * f });
  o.caja('macizo', [a, b], [y0, y0 + 0.07], [d - 0.4, d], laca(0xc8ac7c, 0.95));
  for (const u of [a, b]) o.caja('macizo', [u - 0.035, u + 0.035], [y0 - 0.06, y1 + 0.1], [d - 0.42, d + 0.03], HIERRO);
  o.caja('macizo', [a, b], [y1, y1 + 0.1], [d - 0.42, d + 0.03], HIERRO);
  o.caja('macizo', [a, b], [y1 - 0.02, y1], [d - 0.3, d - 0.1], { tono: 0xd8f4ff, brillo: 3 * f });
  o.caja('macizo', [a - 0.035, b + 0.035], [y0 - 0.08, y0], [d - 0.42, d + 0.03], LATON);
  repartir(Math.round(w / 0.24), [a + 0.1, b - 0.1], (u, i) => {
    const z = d - 0.12 - azar() * 0.2;
    if (i % 3 === 0) for (let k = 0; k < 4; k++) { const g = (k - 1.5) * 0.4; o.tubo([v(u, y0 + 0.06, z), v(u + g * 0.12, y0 + h * 0.12, z), v(u + g * 0.3, y0 + h * (0.2 + azar() * 0.12), z + 0.03)], (t) => 0.024 * (1 - t * 0.5), { tono: [0xe8785a, 0xc86a9a, 0xe8b04a][i % 9 === 0 ? 0 : i % 2 ? 1 : 2], brillo: 0.45 * f, aspero: 0.7 }, { lados: 5, pasos: 6 }); }
    else if (i % 3 === 1) for (const x of [-0.04, 0.03]) { const s = h * (0.3 + azar() * 0.4); o.tubo([0, 0.33, 0.66, 1].map((t, k) => v(u + x + (k % 2 ? 0.04 : -0.02), y0 + 0.05 + s * t, z)), (t) => 0.018 * (1 - t * 0.7), { tono: 0x3a9a5a, brillo: 0.35 * f, aspero: 0.6 }, { lados: 4, pasos: 9 }); }
    else bola(o, v(u, y0 + 0.08, z), 0.05 + azar() * 0.06, laca(0x6a6a70, 0.8), 'macizo', 7);
  });
  for (let k = 0; k < peces; k++) pez(o, v(a + 0.2 + azar() * (w - 0.4), y0 + h * (0.28 + azar() * 0.6), d - 0.06 - azar() * 0.2), 0.045 + azar() ** 2 * 0.07, azar() < 0.5 ? 1 : -1, [0xff9a3a, 0xffe08a, 0xe85a4a, 0xd8f0ff, 0x7ab8ff][Math.floor(azar() * 5)], f);
  if (!BASTO) for (let k = 0; k < 9; k++) bola(o, v(a + w * 0.2 + (k % 2) * 0.03, y0 + h * (0.15 + k * 0.09), d - 0.08), 0.012, { tono: 0xe8fbff, brillo: 1.6 * f }, 'macizo', 5);
}
const acuario: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x16303c, zocalo: laca(0x1c262c, 0.25), suelo: laca(0x22343c, 0.08), techo: 0x141e24, luz: 0x8ad4e8, fuerza: 0.7 }, (l) => {
  const { u0, u1, m, w } = l;
  const tercio = (w - 0.5) / 3;
  // La pared entera es agua: un tanque grande en medio y dos a cada lado.
  tanque(l, [m - tercio * 0.62, m + tercio * 0.62], [0.75, alto - 0.55], -FONDO + 0.45, 12);
  for (const s of [-1, 1]) {
    const lado: Tramo = s < 0 ? [u0 + 0.2, m - tercio * 0.62 - 0.14] : [m + tercio * 0.62 + 0.14, u1 - 0.2];
    tanque(l, lado, [0.75, 1.75], -FONDO + 0.45, 7);
    tanque(l, lado, [2.0, alto - 0.55], -FONDO + 0.45, 6);
  }
  // Delante, dos columnas de agua y una fila de peceras.
  for (const s of [-1, 1]) {
    const u = m + s * w * 0.27;
    o.poner('macizo', new THREE.CylinderGeometry(0.3, 0.3, alto - 1, trozos(26, 14)).translate(u, 0.4 + (alto - 1) / 2, -1.35), { tono: 0x2a8ab0, brillo: 0.6 * l.f, aspero: 0.05 });
    for (const y of [0.04, alto - 0.6]) torno(l.o, [[0.32, 0.36], [0.36, 0.32], [0.36, 0]], HIERRO, v(u, y, -1.35), 22);
    for (let k = 0; k < 7; k++) { const g = 0.5 + ((k * 2.4) % 2.2); pez(l.o, v(u + Math.cos(g) * 0.31, 0.75 + k * ((alto - 1.8) / 7), -1.35 + Math.sin(g) * 0.31), 0.06, k % 2 ? 1 : -1, [0xffa03a, 0xffe08a, 0xe8604a][k % 3], l.f); }
  }
  tarima(l, 0.4, laca(0x1c262c, 0.25));
  repartir(Math.round(w / 1.5), [u0 + 0.2, u1 - 0.2], (u) => tanque(l, [u - 0.55, u + 0.55], [0.5, 1.05], -0.16, 4));
});

const arte: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x9a9082, zocalo: laca(0x8c8274, 0.6), suelo: laca(0x6a4c34, 0.12), techo: 0x5a544c, luz: 0xffe0bc }, (l) => {
  const { u0, u1, m, w, f } = l;
  // Cuadros grandes, cada uno con su foco, en un carril del techo.
  const obras: [Lienzo, readonly number[], number][] = [['flor', [0, 0, 1, 1], 1.5], ['vidriera', [0, 0.05, 1, 0.4], 1.25], ['pantalla', [0, 0, 1, 1], 1.95], ['vidriera', [0, 0.5, 1, 0.45], 1.25], ['hoja', [0, 0, 1, 1], 1.5]];
  const n = Math.min(obras.length, Math.max(3, Math.round(w / 1.9)));
  palo(o, v(u0 + 0.2, alto - 0.3, -1.3), v(u1 - 0.2, alto - 0.3, -1.3), 0.025, HIERRO);
  repartir(n, [u0 + 0.2, u1 - 0.2], (u, i) => {
    const [cual, trozo, h] = obras[(i + (n < 5 ? 1 : 0)) % obras.length];
    lienzo(o, u, 2 - h / 2, -FONDO + 0.04, h, cual, trozo, f);
    o.poner('macizo', new THREE.CylinderGeometry(0.05, 0.075, 0.2, 10).rotateX(0.7).translate(u, alto - 0.42, -1.36), HIERRO);
    bola(o, v(u, alto - 0.5, -1.44), 0.05, { tono: 0xffe6c0, brillo: 4 * f }, 'macizo', 8);
  });
  // Esculturas en sus peanas: una cinta, un nudo, una figura y unas alas.
  repartir(4, [u0 + 0.5, u1 - 0.5], (u, i) => {
    const d = -1.45 + (i % 2) * 0.35;
    caja(o, v(u, 0.04, d), 0.46, 0.95, 0.46, laca(0xd8d0c4, 0.5));
    const p = v(u, 0.99, d);
    if (i === 0) o.poner('macizo', new THREE.TorusKnotGeometry(0.2, 0.05, trozos(90, 40), trozos(8, 5), 2, 3).translate(p.x, p.y + 0.34, p.z), { ...ORO, aspero: 0.14 });
    else if (i === 1) o.tubo(Array.from({ length: 16 }, (_, k) => mas(p, Math.cos(k * 0.75) * (0.24 - k * 0.012), 0.04 + k * 0.05, Math.sin(k * 0.75) * (0.24 - k * 0.012))), (t) => 0.05 * (1 - t * 0.7), laca(0x1c1c20, 0.08), { lados: 8, pasos: 50 });
    else if (i === 2) { torno(o, [[0.05, 0.62], [0.045, 0.56], [0.14, 0.48], [0.13, 0.36], [0.085, 0.27], [0.14, 0.14], [0.11, 0]], MARMOL, p, 18); bola(o, mas(p, 0, 0.74), 0.095, MARMOL, 'macizo', 14); }
    else for (const s of [-1, 1]) for (let k = 0; k < 5; k++) o.tubo([mas(p, 0, 0.05), mas(p, s * (0.12 + k * 0.03), 0.3 + k * 0.05, -0.03), mas(p, s * (0.34 - k * 0.05), 0.34 + k * 0.12, -0.05)], (t) => 0.026 * (1 - t * 0.85), BRONCE, { lados: 5, pasos: 9 });
  });
  caja(o, v(m, 0.36, -0.95), 1.6, 0.1, 0.42, laca(0x3a2c24, 0.4));
  for (const s of [-1, 1]) caja(o, v(m + s * 0.68, 0.04, -0.95), 0.06, 0.34, 0.38, HIERRO);
  // Tras el cristal, dos caballetes.
  for (const s of [-1, 1]) {
    const u = m + s * w * 0.33;
    for (const k of [-1, 1]) palo(o, v(u, 2.1, -0.52), v(u + k * 0.42, 0.04, -0.32), 0.02, NOGAL);
    palo(o, v(u, 2.05, -0.55), v(u, 0.04, -0.95), 0.02, NOGAL);
    caja(o, v(u, 0.8, -0.36), 0.8, 0.04, 0.1, NOGAL);
    lienzo(o, u, 0.86, -0.4, 1.05, s < 0 ? 'pantalla' : 'vidriera', s < 0 ? [0, 0.3, 1, 0.45] : [0, 0.28, 1, 0.42], f, -0.09);
  }
});

/** Un botellero de rombos, con los culos de las botellas asomando. */
function rombos({ o, azar }: Local, [a, b]: Tramo, [y0, y1]: Tramo) {
  const d = -FONDO + 0.02;
  o.caja('macizo', [a, b], [y0, y1], [d, d + 0.03], laca(0x1c120c, 0.8));
  const paso = BASTO ? 0.62 : 0.5;
  const [nx, ny] = [Math.round((b - a) / paso), Math.round((y1 - y0) / paso)];
  const [px, py] = [(b - a) / nx, (y1 - y0) / ny];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const [u, y] = [a + (i + 0.5) * px, y0 + (j + 0.5) * py];
    for (const s of [-1, 1]) o.poner('macizo', new THREE.BoxGeometry(Math.hypot(px, py), 0.028, 0.34).rotateZ(s * Math.atan2(py, px)).translate(u, y, d + 0.19), NOGAL);
    for (const [x, z] of [[0, -0.2], [-0.12, -0.36], [0.12, -0.36], [0, 0.34], [-0.36, -0.06], [0.36, 0.06]]) {
      if (azar() < 0.12) continue;
      const c = v(u + x * px, y + z * py, d + 0.3);
      o.poner('macizo', new THREE.CylinderGeometry(0.042, 0.042, 0.16, 9).rotateX(Math.PI / 2).translate(c.x, c.y, c.z), { tono: [0x2c4a34, 0x3a2018, 0x24382c][Math.floor(azar() * 3)], metal: 0.3, aspero: 0.08, brillo: 0.12 });
      o.poner('macizo', new THREE.CylinderGeometry(0.018, 0.018, 0.08, 7).rotateX(Math.PI / 2).translate(c.x, c.y, c.z + 0.11), laca([0x8a2430, 0xc8a050, 0x2a2a30][Math.floor(azar() * 3)], 0.3));
    }
  }
  for (const u of [a, b]) o.caja('macizo', [u - 0.04, u + 0.04], [0.04, y1 + 0.05], [d, d + 0.4], NOGAL);
  for (const y of [y0 - 0.03, y1]) o.caja('macizo', [a - 0.05, b + 0.05], [y, y + 0.05], [d, d + 0.42], NOGAL);
}
const vinos: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x4a3026, suelo: laca(0x5a4638, 0.3), techo: 0x2c1e16 }, (l) => {
  const { u0, u1, m, w, azar } = l;
  rombos(l, [u0 + 0.25, m - w * 0.14], [0.6, alto - 0.5]);
  rombos(l, [m + w * 0.14, u1 - 0.25], [0.6, alto - 0.5]);
  // En medio, la mesa de catas bajo un arco de botellas, con toneles a los lados.
  armario(l, [m - w * 0.11, m + w * 0.11], [1.1, alto - 0.55], 4, botella, 0.52, 0.17, { fondo: 0xb87a3c, brillo: 0.4 });
  o.caja('macizo', [m - w * 0.12, m + w * 0.12], [0.04, 1.05], [-FONDO, -FONDO + 0.45], NOGAL);
  o.caja('macizo', [m - 1.1, m + 1.1], [0.92, 0.99], [-1.75, -1.2], laca(0x6a4224, 0.3));
  for (const s of [-1, 1]) barril(o, v(m + s * 0.7, 0.04, -1.47), 1.45, 0, azar);
  for (let k = 0; k < 5; k++) (k % 2 ? botella : copa)(o, v(m - 0.8 + k * 0.4, 0.99, -1.45), 0.55, k, azar);
  for (const s of [-1, 1]) {
    // Toneles tumbados, en pirámide.
    const u = m + s * w * 0.32;
    for (const [x, y] of [[-0.42, 0.36], [0.42, 0.36], [0, 1.05]]) {
      const c = sitio(u + x, 0.04 + y, -1.65);
      o.poner('macizo', new THREE.CylinderGeometry(0.36, 0.36, 0.7, trozos(20, 12)).rotateX(Math.PI / 2), laca(0x6a4224, 0.55), c);
      o.poner('macizo', new THREE.CylinderGeometry(0.31, 0.31, 0.72, trozos(20, 12)).rotateX(Math.PI / 2), laca(0x8a5c34, 0.6), c);
      for (const z of [-0.2, 0.2, 0.34]) o.poner('macizo', new THREE.TorusGeometry(0.362, 0.014, 4, trozos(22, 12)).translate(0, 0, z), HIERRO, c);
      palo(o, v(u + x, 0.04 + y - 0.16, -1.29), v(u + x, 0.04 + y - 0.16, -1.2), 0.018, LATON);
    }
  }
  repartir(3, [m - 1.1, m + 1.1], (u) => campana(l, u, 2.1, -1.47, 0.15, 0xffb868));
  tarima(l);
  repartir(Math.round(w / 0.62), [u0 + 0.2, u1 - 0.2], (u, i) => (i % 4 === 2 ? caja(o, v(u, 0.36, -0.36), 0.44, 0.22, 0.3, laca(0x9a7444, 0.8)) : botella(o, v(u, 0.36, -0.36), 0.72, i, azar)));
});

const deLoza: Pieza = (o, p, t, i, azar) => {
  if (i % 3 === 1) return botella(o, p, t * 0.95, i, azar);
  torno(o, ([[0, 0.7], [0.03, 0.68], [0.04, 0.62], [0.13, 0.57], [0.14, 0.52], [0.1, 0.5], [0.17, 0.4], [0.17, 0.14], [0.11, 0.04], [0.13, 0]] as Par[]).map(([a, b]) => [a * t, b * t] as const), laca(i % 3 ? 0x34505c : 0xeae2d2, 0.12), p, 12);
  torno(o, ([[0.173, 0.34], [0.177, 0.27], [0.173, 0.2]] as Par[]).map(([a, b]) => [a * t, b * t] as const), ORO, p, 12);
};
const botica: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x3a4c40, damero: 0x2c3a34, suelo: laca(0xb0a48c, 0.14) }, (l) => {
  const { u0, u1, m, w, azar } = l;
  // La cajonera de la botica, con su tirador en cada cajón, y encima los albarelos hasta el techo.
  const [a, b] = [u0 + 0.25, u1 - 0.25];
  o.caja('macizo', [a, b], [0.04, 1.3], [-FONDO, -FONDO + 0.5], NOGAL);
  const n = Math.round((b - a) / (BASTO ? 0.42 : 0.3));
  repartir(n, [a, b], (u) => { for (let k = 0; k < 4; k++) { const y = 0.16 + k * 0.285; caja(o, v(u, y, -FONDO + 0.5), (b - a) / n - 0.04, 0.24, 0.025, laca(0x7a5030, 0.28)); bola(o, v(u, y + 0.12, -FONDO + 0.525), 0.017, LATON, 'macizo', 6); } });
  o.caja('macizo', [a - 0.05, b + 0.05], [1.3, 1.35], [-FONDO, -FONDO + 0.55], MARMOL);
  repartir(3, [a, b], (u, i) => { const h = (b - a) / 6 - 0.07; armario(l, [u - h, u + h], [1.45, alto - (i === 1 ? 0.45 : 0.7)], i === 1 ? 4 : 3, deLoza, 0.6, 0.25); });
  // La escalera de mano, en su carril.
  const e = m + w * 0.27;
  for (const s of [-0.2, 0.2]) palo(o, v(e + s, 0.04, -1.75), v(e + s, alto - 0.8, -FONDO + 0.46), 0.022, laca(0x8a5c34, 0.4));
  for (let k = 1; k < 9; k++) { const t = k / 9; palo(o, v(e - 0.2, 0.04 + (alto - 0.84) * t, -1.75 - (FONDO - 2.21) * t), v(e + 0.2, 0.04 + (alto - 0.84) * t, -1.75 - (FONDO - 2.21) * t), 0.016, laca(0x8a5c34, 0.4)); }
  // El mostrador, con la balanza y el almirez.
  barraLarga(o, [m - w * 0.24, m + w * 0.16], -1.3, 1);
  const c = v(m - w * 0.12, 1, -1.3);
  torno(o, [[0.012, 0.6], [0.015, 0.05], [0.13, 0.02], [0.14, 0]], LATON, c, 14);
  palo(o, mas(c, -0.32, 0.55), mas(c, 0.32, 0.55), 0.012, LATON);
  for (const s of [-1, 1]) { for (const x of [-0.1, 0.1]) palo(o, mas(c, s * 0.32, 0.55), mas(c, s * 0.32 + x, 0.2), 0.004, LATON); torno(o, [[0.12, 0.03], [0.09, 0.005], [0, 0]], LATON, mas(c, s * 0.32, 0.18), 14); }
  const q = v(m + w * 0.05, 1, -1.28);
  torno(o, [[0.13, 0.24], [0.15, 0.24], [0.1, 0.06], [0.12, 0]], MARMOL, q, 16);
  palo(o, mas(q, 0, 0.1), mas(q, 0.16, 0.42), 0.022, MARMOL);
  repartir(3, [m - w * 0.24, m + w * 0.16], (u) => campana(l, u, alto - 1.5, -1.3, 0.17, 0xffd8a0, laca(0x2c5a44, 0.15)));
  tarima(l);
  repartir(Math.round(w / 0.75), [u0 + 0.2, u1 - 0.2], (u, i) => (i % 4 === 3 ? planta(o, v(u, 0.36, -0.36), 0.55, i, azar) : deLoza(o, v(u, 0.36, -0.36), 0.85, i, azar)));
});

const deJuguete: Pieza = (o, p, t, i, azar) => [osito, cubos, maqueta, osito, peonza][i % 5](o, p, t, i, azar);
const juguetes: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x5c6a78, suelo: laca(0x9a7448, 0.25), techo: 0x4a4a4c }, (l) => {
  const { u0, u1, m, w, azar } = l;
  for (const [a, b] of [[u0 + 0.25, m - 0.95], [m + 0.95, u1 - 0.25]]) armario(l, [a, b], [0.5, alto - 0.6], 5, deJuguete, 0.55, 0.36);
  // La casa de muñecas, abierta y encendida, y un oso enorme.
  const c = v(m, 0.6, -FONDO + 0.05);
  caja(o, v(m, 0.04, -FONDO + 0.3), 1.5, 0.56, 0.6, NOGAL);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
    const q = v(c.x - 0.45 + x * 0.45, c.y + y * 0.42, -FONDO + 0.04);
    caja(o, q, 0.42, 0.39, 0.02, { tono: [0xd8a890, 0x9ab4b8, 0xe0c890][(x + y) % 3], brillo: 0.5 * l.f });
    caja(o, mas(q, 0, 0, 0.2), 0.44, 0.02, 0.4, NOGAL);
    [cubos, luzPequena, jarron][(x * 2 + y) % 3](o, mas(q, 0, 0.02, 0.2), 0.3, 0, azar);
  }
  for (const x of [-0.69, -0.225, 0.225, 0.69]) caja(o, mas(c, x, 0, 0.2), 0.03, 1.28, 0.4, laca(0xe8dcc8, 0.5));
  for (const s of [-1, 1]) o.poner('macizo', new THREE.BoxGeometry(0.95, 0.05, 0.5).rotateZ(-s * 0.62).translate(m + s * 0.36, c.y + 1.52, c.z + 0.22), laca(0x7a2c2c, 0.5));
  osito(o, v(m + w * 0.27, 0.04, -1.45), 1.7, 0, () => 0.3);
  caballito(o, v(m - w * 0.2, 0.04, -1.4), 0.95, 0, azar);
  // El tren, dando la vuelta a la tarima, y una avioneta y globos colgados.
  tarima(l);
  for (const z of [-0.46, -0.32]) palo(o, v(u0 + 0.2, 0.38, z), v(u1 - 0.2, 0.38, z), 0.01, HIERRO);
  repartir(5, [m - 1.35, m + 1.35], (u, i) => {
    const tono = laca([0x9a2c28, 0x2c4a6a, 0x3a6a4a, 0xc09040, 0x2c4a6a][i], 0.25);
    caja(o, v(u, 0.44, -0.39), 0.44, i ? 0.18 : 0.14, 0.2, tono);
    if (!i) { o.poner('macizo', new THREE.CylinderGeometry(0.085, 0.085, 0.34, 12).rotateZ(Math.PI / 2).translate(u - 0.04, 0.66, -0.39), HIERRO); caja(o, v(u + 0.14, 0.58, -0.39), 0.16, 0.24, 0.2, tono); palo(o, v(u - 0.15, 0.72, -0.39), v(u - 0.15, 0.86, -0.39), 0.025, LATON); } else bola(o, v(u, 0.62, -0.39), 0.08, laca(de(JOYA, azar()), 0.4), 'macizo', 8);
    for (const s of [-0.13, 0.13]) o.poner('macizo', new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12).rotateX(Math.PI / 2).translate(u + s, 0.43, -0.28), LATON);
  });
  for (const s of [-1, 1]) repartir(2, s < 0 ? [u0 + 0.2, m - 1.6] : [m + 1.6, u1 - 0.2], (u, i) => deJuguete(o, v(u, 0.36, -0.36), 0.8, i * 3 + (s > 0 ? 1 : 0), azar));
  repartir(6, [u0 + 0.5, u1 - 0.5], (u, i) => {
    const y = alto - 0.75 - (i % 3) * 0.22;
    palo(o, v(u, alto - 0.05, -1.1), v(u, y + 0.1, -1.1), 0.004, HIERRO);
    if (i % 2) { caja(o, v(u, y, -1.1), 0.12, 0.12, 0.6, laca(0x9a2c28, 0.3)); for (const h of [0, 0.16]) caja(o, v(u, y + h, -1), 0.85, 0.02, 0.17, laca(0xe0d0b0, 0.5)); aro(o, v(u, y + 0.06, -0.79), 0.12, 0.012, LATON); }
    else { bola(o, v(u, y + 0.05, -1.1), 0.21, laca(de(JOYA, azar()), 0.4), 'macizo', 16); torno(o, [[0.06, 0.1], [0.07, 0], [0.05, -0.03]], NOGAL, v(u, y - 0.38, -1.1), 9); for (const k of [-1, 1]) palo(o, v(u + k * 0.17, y - 0.03, -1.1), v(u + k * 0.06, y - 0.29, -1.1), 0.004, HIERRO); }
  });
});

/** Un pájaro posado. */
function pajaro(o: Obra, p: THREE.Vector3, t: number, s: number, tono: number, f: number) {
  const pluma: Acabado = { tono, aspero: 0.6, brillo: 0.3 * f };
  o.tubo([mas(p, -s * t * 1.5, -t * 0.4), mas(p, -s * t * 0.5, 0), mas(p, s * t * 0.4, t * 0.45), mas(p, s * t * 0.62, t * 0.85)], (k) => t * (0.12 + Math.sin(k * 2.7) * 0.4), pluma, { lados: 7, pasos: 9 });
  bola(o, mas(p, s * t * 0.66, t * 0.95), t * 0.33, pluma, 'macizo', 9);
  o.poner('macizo', new THREE.ConeGeometry(t * 0.1, t * 0.35, 6).rotateZ(-s * Math.PI / 2).translate(p.x + s * t * 1.1, p.y + t * 0.92, p.z), laca(0xe0a040, 0.4));
}
const PLUMAS = [0xe8b83a, 0x4a9ac8, 0xd85a44, 0x6ab06a, 0xe8e0d0];
/** Una jaula de verdad: cúpula, aros, base, columpio y pájaro. */
function jaulon({ o, f }: Local, p: THREE.Vector3, r: number, h: number, i: number) {
  torno(o, [[r, 0.05], [r + 0.02, 0.03], [r + 0.02, 0]], LATON, p, 18);
  const n = BASTO ? 9 : 16;
  for (let k = 0; k < n; k++) { const g = (k / n) * 2 * Math.PI; o.tubo([[r, 0.03], [r, h * 0.6], [r * 0.75, h * 0.85], [0, h]].map(([a, y]) => mas(p, Math.cos(g) * a, y, Math.sin(g) * a)), 0.006, LATON, { lados: 3, pasos: 9 }); }
  for (const y of [h * 0.3, h * 0.6]) aro(o, mas(p, 0, y), r, 0.008, LATON, Math.PI / 2);
  bola(o, mas(p, 0, h + 0.03), 0.035, LATON, 'macizo', 8);
  palo(o, mas(p, -r * 0.6, h * 0.34), mas(p, r * 0.6, h * 0.34), 0.008, NOGAL);
  pajaro(o, mas(p, 0, h * 0.34 + r * 0.14), r * 0.3, i % 2 ? 1 : -1, PLUMAS[i % 5], f);
}
const pajareria: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x4a5a48, suelo: laca(0x8a7050, 0.3) }, (l) => {
  const { u0, u1, m, w, f, azar } = l;
  // El árbol de en medio, lleno de pájaros sueltos.
  const base = v(m, 0.04, -1.75);
  torno(o, [[0.42, 0.42], [0.46, 0.4], [0.36, 0]], BRONCE, base, 20);
  const tronco = [mas(base, 0, 0.35), mas(base, 0.06, 1), mas(base, -0.04, 1.6), mas(base, 0.05, alto - 1)];
  o.tubo(tronco, (t) => 0.09 * (1 - t * 0.6), laca(0x5a4230, 0.9), { lados: 8, pasos: 16 });
  for (let k = 0; k < 9; k++) {
    const s = k % 2 ? 1 : -1;
    const y = 0.95 + k * ((alto - 1.9) / 9);
    const largo = w * 0.17 * (1 - k * 0.05);
    const p = [mas(base, 0, y), mas(base, s * largo * 0.55, y + 0.22, 0.12), mas(base, s * largo, y + 0.26, 0.2)];
    o.tubo(p, (t) => 0.035 * (1 - t * 0.7), laca(0x5a4230, 0.9), { lados: 5, pasos: 8 });
    pajaro(o, mas(p[1], 0, 0.1), 0.1, s, PLUMAS[k % 5], f);
    if (k % 2) pajaro(o, mas(p[2], -s * 0.12, 0.08), 0.085, -s, PLUMAS[(k + 2) % 5], f);
    for (let j = 0; j < (BASTO ? 5 : 11); j++) o.poner('macizo', new THREE.SphereGeometry(0.075, 5, 4).scale(1.4, 0.35, 0.8).rotateZ(azar() * 3).translate(p[2].x - s * azar() * largo * 0.7, p[2].y + (azar() - 0.3) * 0.3, p[2].z + (azar() - 0.5) * 0.35), laca(j % 2 ? 0x3a6a3a : 0x4f8246, 0.6));
  }
  // Jaulas en la pared, colgadas del techo y de pie.
  for (const s of [-1, 1]) {
    armario(l, s < 0 ? [u0 + 0.25, m - w * 0.22] : [m + w * 0.22, u1 - 0.25], [0.55, alto - 0.6], 3, (a, p, _t, i) => jaulon({ ...l, o: a }, mas(p, 0, 0, 0.02), 0.19, 0.6, i), 1, 0.5);
    for (const [x, y, r] of [[0.16, 1.9, 0.26], [0.3, 1.55, 0.3], [0.42, 2.05, 0.24]]) {
      const p = v(m + s * w * x, y, -1.15);
      palo(o, v(p.x, alto - 0.05, p.z), mas(p, 0, r * 2.9), 0.007, LATON);
      jaulon(l, p, r, r * 2.8, Math.round(x * 50) + s);
    }
  }
  tarima(l);
  repartir(Math.round(w / 1.05), [u0 + 0.2, u1 - 0.2], (u, i) => (i % 2 ? planta(o, v(u, 0.36, -0.36), 0.6, i, azar) : jaulon(l, v(u, 0.36, -0.37), 0.22, 0.72, i)));
});

/** Una tulipa colgada, de ocho formas. */
function tulipa({ o, alto, f }: Local, u: number, y: number, d: number, t: number, i: number) {
  palo(o, v(u, alto - 0.04, d), v(u, y + t, d), 0.007, LATON);
  const vidrio: Acabado = { tono: [0xffbe74, 0xffd8a8, 0xffa860, 0x9cc8e8, 0xffcf90, 0xc8b0f0][i % 6], brillo: 1.25 * f };
  const perfil: Par[][] = [[[0.1, 1], [0.5, 0.6], [0.95, 0.1], [0.85, 0]], [[0.12, 1], [0.62, 0.86], [0.8, 0.45], [0.5, 0.05], [0, 0]], [[0.15, 1], [0.3, 0.7], [0.32, 0.4], [0.75, 0]], [[0.1, 1], [1.1, 0.42], [1.15, 0.34], [0.95, 0.3]]];
  torno(o, perfil[i % 4].map(([a, b]) => [a * t * 0.9, b * t] as const), vidrio, v(u, y, d), 18);
  torno(o, [[0.02, t * 0.2], [t * 0.16, t * 0.1], [t * 0.17, 0]], LATON, v(u, y + t * 0.94, d), 12);
}
const lamparas: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x3a322e, suelo: laca(0x4a3a30, 0.1), techo: 0x241e1c, fuerza: 1.1 }, (l) => {
  const { u0, u1, m, w, f, azar } = l;
  // El techo, cuajado de lámparas a distintas alturas.
  for (let k = 0; k < 3; k++) repartir(Math.round(w / 0.85), [u0 + 0.2, u1 - 0.2], (u, i) => tulipa(l, u + (k % 2) * 0.3 - 0.15, alto - 0.75 - ((i * 7 + k * 5) % 5) * 0.21, -0.6 - k * 0.7, 0.24 + ((i + k) % 3) * 0.05, i * 2 + k));
  // Al fondo, lámparas de mesa en su mueble, apliques y, de pie, las altas.
  armario(l, [m - w * 0.22, m + w * 0.22], [0.95, 2.6], 3, luzPequena, 0.6, 0.38);
  o.caja('macizo', [m - w * 0.22, m + w * 0.22], [0.04, 0.92], [-FONDO, -FONDO + 0.42], NOGAL);
  for (const s of [-1, 1]) {
    for (const x of [0.28, 0.35, 0.42]) { luzDePared(l, m + s * w * x, 1.75); luzDePared(l, m + s * w * x, 2.4); }
    for (const [x, h, d] of [[0.29, 1.6, -2.1], [0.37, 1.85, -1.5], [0.44, 1.5, -2]]) deSuelo(o, m + s * w * x, d, h, [0xffc684, 0xffb05e, 0xffd8a8][Math.round(h * 10) % 3], f);
    veladorDentro(o, m + s * w * 0.15, -1.3, 0.36, NOGAL);
    luzPequena(o, v(m + s * w * 0.15, 0.8, -1.3), 0.95, 1, azar);
  }
  tarima(l);
  repartir(Math.round(w / 0.8), [u0 + 0.2, u1 - 0.2], (u, i) => luzPequena(o, v(u, 0.36, -0.36), 0.8, i, azar));
});

/** Un tarro de cristal lleno de caramelos, bola a bola. */
const deCaramelos: Pieza = (o, p, t, i, azar) => {
  const tono = [0xc84a5a, 0xe8a83a, 0xe8dcc8, 0x6aa8a0, 0x8a4a2c, 0xd888a0][(i * 5) % 6];
  torno(o, ([[0.16, 0.5], [0.18, 0.44], [0.18, 0.03], [0, 0.02]] as Par[]).map(([a, b]) => [a * t, b * t] as const), { tono, aspero: 0.12, brillo: 0.22 }, p, 12);
  if (!BASTO) for (let k = 0; k < 9; k++) bola(o, mas(p, ((k % 3) - 1) * t * 0.1, t * (0.09 + Math.floor(k / 3) * 0.13), t * 0.16), t * 0.05, laca(new THREE.Color(tono).lerp(new THREE.Color(0xffffff), azar() * 0.35).getHex(), 0.15), 'macizo', 6);
  torno(o, ([[0, 0.66], [0.035, 0.63], [0.03, 0.58], [0.15, 0.55], [0.17, 0.5]] as Par[]).map(([a, b]) => [a * t, b * t] as const), LATON, p, 12);
};
/** Una piruleta gigante, en espiral. */
function piruleta(o: Obra, p: THREE.Vector3, alto: number, r: number, i: number) {
  palo(o, p, mas(p, 0, alto - r), 0.02, laca(0xf0e6d4, 0.5));
  const c = mas(p, 0, alto);
  o.poner('macizo', new THREE.CylinderGeometry(r, r, 0.05, trozos(28, 16)).rotateX(Math.PI / 2).translate(c.x, c.y, c.z), laca(0xf0e4d0, 0.15));
  o.tubo(Array.from({ length: 26 }, (_, k) => mas(c, Math.cos(k * 0.62) * r * 0.92 * (k / 25), Math.sin(k * 0.62) * r * 0.92 * (k / 25), 0.028)), r * 0.075, laca([0xb83a48, 0xc87a2c, 0x4a8a8a][i % 3], 0.12), { lados: 5, pasos: 70 });
}
const caramelos: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, { pared: 0x7a5a5c, damero: 0x8a5a5c, suelo: laca(0xe0d4c0, 0.12), techo: 0x6a5a50, luz: 0xffdcb8 }, (l) => {
  const { u0, u1, m, w, azar } = l;
  armario(l, [u0 + 0.25, u1 - 0.25], [1.1, alto - 0.55], 5, deCaramelos, 0.62, 0.27, { fondo: 0xd8b8a0, brillo: 0.18 });
  o.caja('macizo', [u0 + 0.25, u1 - 0.25], [0.04, 1.05], [-FONDO, -FONDO + 0.45], laca(0xd8c8b4, 0.3));
  barraLarga(o, [m - w * 0.27, m + w * 0.27], -1.5, 0.95, laca(0x8a4a50, 0.25));
  // Encima, bandejas de bombones en pisos y la máquina de bolas.
  for (const s of [-1, 1]) {
    const c = v(m + s * w * 0.16, 0.95, -1.5);
    for (const [r, y] of [[0.3, 0], [0.22, 0.2], [0.14, 0.38]]) {
      torno(o, [[r, 0.03], [r + 0.01, 0.02], [0.03, 0.01], [0.03, 0]], LATON, mas(c, 0, y), 18);
      const n = Math.round(r * 40);
      for (let k = 0; k < n; k++) bola(o, mas(c, Math.cos((k / n) * 6.283) * r * 0.82, y + 0.06, Math.sin((k / n) * 6.283) * r * 0.82), 0.035, laca([0x4a2414, 0xe8d0b0, 0xb84a58][k % 3], 0.2), 'macizo', 6);
    }
    palo(o, c, mas(c, 0, 0.5), 0.012, LATON);
    // La máquina de bolas, de pie.
    const q = v(m + s * w * 0.38, 0.04, -1.35);
    torno(o, [[0.2, 0.9], [0.22, 0.86], [0.14, 0.74], [0.16, 0.5], [0.05, 0.42], [0.05, 0.08], [0.24, 0.03], [0.25, 0]], laca(0x9a2c30, 0.15), q, 18);
    for (let k = 0; k < (BASTO ? 24 : 60); k++) { const [a, h] = [k * 2.4, 1 - (2 * (k + 0.5)) / (BASTO ? 24 : 60)]; const r = Math.sqrt(1 - h * h) * 0.24; bola(o, mas(q, Math.cos(a) * r, 1.13 + h * 0.24, Math.sin(a) * r), BASTO ? 0.06 : 0.042, laca(de(CLARO.concat(JOYA), azar()), 0.12), 'macizo', 6); }
    torno(o, [[0, 0.12], [0.04, 0.1], [0.16, 0.03], [0.17, 0]], LATON, mas(q, 0, 1.36), 14);
  }
  repartir(4, [m - w * 0.3, m + w * 0.3], (u) => campana(l, u, alto - 1.3, -1.5, 0.19, 0xffe0b8, laca(0xe0d0bc, 0.2)));
  tarima(l, 0.34, laca(0xd8c8b4, 0.3));
  repartir(Math.round(w / 0.7), [u0 + 0.2, u1 - 0.2], (u, i) => {
    if (i % 3 === 1) for (let k = 0; k < 3; k++) { const t = 0.36 - k * 0.09; caja(o, v(u, 0.36 + k * 0.2, -0.36), t, 0.19, t, laca([0x8a3a48, 0xe0d0b4, 0x4a6a70][k], 0.35)); caja(o, v(u, 0.36 + k * 0.2, -0.36), 0.04, 0.195, t + 0.01, LATON); }
    else if (i % 3 === 2) deCaramelos(o, v(u, 0.36, -0.36), 0.95, i, azar);
    else piruleta(o, v(u, 0.36, -0.36), 0.95 + (i % 2) * 0.25, 0.26, i);
  });
});

/** Por el `nombre` de su oficio. */
export const INTERIORES: Record<string, Oficio['interior']> = { café: cafe, bar, barbería: barberia, muebles, acuario, arte, vinos, botica, juguetes, pájaros: pajareria, lámparas: lamparas, caramelos };
