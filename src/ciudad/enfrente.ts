/** La acera derecha, trabajada (lámina d2): más lisa y curva que la de enfrente. Una relojería en la esquina redonda, el hotel de la pantalla, la tienda de música y la pastelería del arco azul. */
import * as THREE from 'three/webgpu';
import { maceta, pila, reloj } from './casas';
import { VISTAS } from './materiales';
import { ALTO, X, Y } from './medidas';
import { dado, v, type Acabado, type Obra } from './obra';
import { letrero } from './letreros';
import {
  armilar, balcon, BASTO, bola, BRONCE, butaca, colgante, conFinura, cresteria, curvo, ESMALTE, genero, hojaViva, hojear, hojita, HIERRO, lampara, latigo, LATON, libros, lirio, LUZ, mensula,
  moldura, mostrador, NACAR, NOGAL, ORO, PAVON, pilastra, rizo, salon, seguir, sinGotas, torno, trozos, ventanal, VIDRIO, volado, type Neon, type Par, type Tramo,
} from './rico';
import { toldo } from './vida';

const CALOR = 0xffcd98;
const AZUL: Acabado = { tono: 0x4fd8ff, brillo: 4.5 };
const LISO: Acabado = { ...PAVON, aspero: 0.17 };
const MURO: Acabado = { ...PAVON, tono: 0x3a3e46 };
const NEGRO: Acabado = { tono: 0x15151a, metal: 0.2, aspero: 0.08 };

// Los rótulos no llevan letras: se entiende por el dibujo.
const circulo = (r: number, [x, y]: Par = [0, 0]): Par[] => Array.from({ length: 17 }, (_, i) => [x + Math.cos((i / 16) * 2 * Math.PI) * r, y + Math.sin((i / 16) * 2 * Math.PI) * r]);
const CLAVE: Neon = (linea) => linea([[0.01, -0.04], [0.1, -0.1], [0.06, -0.24], [-0.09, -0.25], [-0.2, -0.11], [-0.13, 0.09], [0.07, 0.29], [0.13, 0.48], [0.05, 0.63], [-0.04, 0.47], [0, 0.2], [0.06, -0.2], [0.1, -0.48], [0, -0.63], [-0.1, -0.55], [-0.04, -0.47]], 0xffb060, 0.016);
const PASTEL: Neon = (linea) => {
  linea([[-0.21, -0.1], [-0.18, -0.3], [-0.145, -0.5], [0, -0.52], [0.145, -0.5], [0.18, -0.3], [0.21, -0.1]], 0xffc070);
  for (const x of [-0.07, 0.07]) linea([[x * 1.3, -0.12], [x, -0.48]], 0xffc070, 0.009);
  linea([[-0.2, -0.09], [-0.3, 0], [-0.2, 0.11], [-0.22, 0.21], [-0.09, 0.27], [0, 0.4], [0.09, 0.27], [0.22, 0.21], [0.2, 0.11], [0.3, 0], [0.2, -0.09], [0, -0.06], [-0.2, -0.09]], 0xff7eb0, 0.014);
  linea(circulo(0.06, [0, 0.49]), 0xff4a4a);
};
const RELOJ: Neon = (linea) => {
  linea(circulo(0.34), 0xffc684, 0.016);
  linea([[0, 0], [-0.13, 0.13]], 0x58d0ff, 0.014);
  linea([[0, 0], [0.12, 0.23]], 0x58d0ff, 0.012);
  for (let i = 0; i < 12; i += 3) linea([[Math.sin((i * Math.PI) / 6) * 0.25, Math.cos((i * Math.PI) / 6) * 0.25], [Math.sin((i * Math.PI) / 6) * 0.3, Math.cos((i * Math.PI) / 6) * 0.3]], 0xffc684, 0.01);
};

/** Una caja girada: `m` la pone en su sitio. */
const taco = (o: Obra, w: number, h: number, f: number, acabado: Acabado, m: THREE.Matrix4) => o.poner('macizo', new THREE.BoxGeometry(w, h, f), acabado, m);
const puesto = (x: number, y: number, z: number, gx = 0, gy = 0, gz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(gx, gy, gz)).setPosition(x, y, z);

/** Lo mismo por dentro que por fuera: campanas, copas. */
function doble(o: Obra, forma: THREE.BufferGeometry, fuera: Acabado, dentro: Acabado, m?: THREE.Matrix4) {
  const otra = forma.clone();
  const { normal } = otra.attributes;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  o.poner('macizo', forma, fuera, m);
  o.poner('macizo', otra, dentro, m);
}

/** Puntos a la misma distancia por una pared que se curva, con hacia dónde mira cada uno. */
export function repartir(entero: readonly Par[], paso: number) {
  const camino = entero.filter(([a, b], i) => !i || Math.hypot(a - entero[i - 1][0], b - entero[i - 1][1]) > 1e-4);
  const largos = [0];
  for (let i = 1; i < camino.length; i++) largos.push(largos[i - 1] + Math.hypot(camino[i][0] - camino[i - 1][0], camino[i][1] - camino[i - 1][1]));
  const total = largos.at(-1)!;
  const en = (l: number) => {
    let i = 1;
    while (i < camino.length - 1 && largos[i] < l) i++;
    const [[a, b], [c, e]] = [camino[i - 1], camino[i]];
    const t = (l - largos[i - 1]) / (largos[i] - largos[i - 1]);
    const g = Math.atan2(e - b, c - a);
    return { u: a + (c - a) * t, d: b + (e - b) * t, g };
  };
  const n = Math.max(1, Math.round(total / paso));
  return { n, w: total / n, en };
}

/** Pared de cristal que sigue la curva: junquillos, travesaños y, arriba, las ojivas con su cuenta de esmalte. */
export function cristalera(o: Obra, camino: readonly Par[], [y0, y1]: Tramo, dibujo = 0.6) {
  const { n, w, en } = repartir(camino, 0.46);
  const [s, normales, uvs] = [[], [], []] as number[][];
  const hojas = n * (BASTO ? 1 : 3);
  for (let i = 0; i < hojas; i++) {
    const [a, b] = [en((i / hojas) * n * w), en(((i + 1) / hojas) * n * w)];
    for (const [p, y] of [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]] as const) {
      s.push(p.u + Math.sin(p.g) * 0.05, y, p.d - Math.cos(p.g) * 0.05);
      normales.push(-Math.sin(p.g), 0, Math.cos(p.g));
      uvs.push(((p === a ? i : i + 1) / hojas) * n * w, y - y0);
    }
  }
  const vidrio = new THREE.BufferGeometry();
  vidrio.setAttribute('position', new THREE.Float32BufferAttribute(s, 3));
  vidrio.setAttribute('normal', new THREE.Float32BufferAttribute(normales, 3));
  vidrio.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  o.poner('cristal', vidrio, VIDRIO);
  const corte = y1 - 0.08 - dibujo;
  for (let i = 0; i <= n; i++) {
    const p = en(i * w);
    const gordo = i % 3 === 0;
    const alto = (gordo ? y1 : corte) - y0;
    taco(o, gordo ? 0.07 : 0.026, alto, gordo ? 0.09 : 0.045, HIERRO, puesto(p.u, y0 + alto / 2, p.d, 0, -p.g));
    if (gordo) o.tubo([v(p.u - Math.sin(p.g) * 0.055, y0, p.d + Math.cos(p.g) * 0.055), v(p.u - Math.sin(p.g) * 0.055, y1, p.d + Math.cos(p.g) * 0.055)], 0.012, ORO, { lados: 5, pasos: 1, recto: true });
  }
  for (const y of [y0 + 0.42, corte]) moldura(o, camino, [[-0.05, y - 0.018], [0.02, y - 0.018], [0.02, y + 0.018], [-0.05, y + 0.018]], HIERRO);
  for (let i = 0; i < n; i++) {
    const pone = (a: number, b: number) => {
      const p = en(Math.min(n, Math.max(0, i + a)) * w);
      return v(p.u - Math.sin(p.g) * 0.01, b, p.d + Math.cos(p.g) * 0.01);
    };
    for (const lado of [0, 1]) rizo(o, latigo([0, 0], 1.45, dibujo * 1.1, -0.4 / dibujo, -3.4 / dibujo, 9).map(([a, b]) => [Math.abs(lado - a / (dibujo * 1.05)), Math.min(y1 - 0.05, corte + b)] as const), 0.012, HIERRO, pone, 4, false);
    bola(o, pone(0.5, y1 - 0.2), 0.045, { tono: i % 2 ? 0x8f7bff : 0x5fc8d8, aspero: 0.1, brillo: 0.9 }, 'macizo', 8);
  }
}

/** El vuelo entre dos plantas: molduras lisas, dos hilos de oro y, si se quiere, uno de luz por debajo. */
export function faja(o: Obra, camino: readonly Par[], [y0, y1]: Tramo, sale = 0.16, luz = false) {
  const h = y1 - y0;
  moldura(o, camino, [[-0.25, y0], [sale * 0.4, y0], ...curvo([sale * 0.45, y0 + h * 0.04], [sale, y0 + h * 0.3], 0.03), [sale, y0 + h * 0.72], ...curvo([sale + 0.02, y0 + h * 0.76], [sale + 0.02, y1 - h * 0.06], 0.03, 4), [sale - 0.03, y1], [-0.25, y1]], LISO);
  for (const f of [0.36, 0.66]) moldura(o, camino, curvo([sale + 0.003, y0 + h * f], [sale + 0.003, y0 + h * f + 0.03], 0.012, 3), ORO);
  if (luz) moldura(o, camino, curvo([sale * 0.42, y0 - 0.03], [sale * 0.42, y0 + 0.004], 0.02, 3), { ...LUZ, brillo: 3 });
}

/** Una losa con la planta de la sala: el cristal por delante y recta por detrás. */
function losa(o: Obra, camino: readonly Par[], fondo: number, y: Tramo, acabado: Acabado, aparte = 0.09) {
  const { n, w, en } = repartir(camino, 0.4);
  const borde = Array.from({ length: n + 1 }, (_, i) => en(i * w)).map((p) => new THREE.Vector2(p.u + Math.sin(p.g) * aparte, p.d - Math.cos(p.g) * aparte));
  o.planta('macizo', new THREE.Shape([new THREE.Vector2(borde[0].x, -fondo), new THREE.Vector2(borde.at(-1)!.x, -fondo), ...borde.reverse()]), y, acabado, 1);
}

/** Aro de luz en el techo, con su filo de latón. */
function aro(o: Obra, u: number, y: number, d: number, r: number, brillo = 3.4) {
  for (const [k, g, a] of [[1, 0.026, { ...LUZ, brillo }], [1.05, 0.022, LATON], [0.94, 0.012, LATON]] as const) o.poner('macizo', new THREE.TorusGeometry(r * k, g, trozos(6, 3), trozos(48, 16)).rotateX(Math.PI / 2).translate(u, y, d), a);
}

/** Paredes, suelo y techo de una sala que da a una pared curva. */
function sala(o: Obra, camino: readonly Par[], fondo: number, [y0, y1]: Tramo, { suelo, pared, techo = 0x5c4632 }: { suelo: Acabado; pared: number; techo?: number }) {
  const [a, b] = [camino[0], camino.at(-1)!];
  losa(o, camino, fondo, [y0, y0 + 0.04], suelo);
  losa(o, camino, fondo, [y1 - 0.04, y1], { tono: techo, aspero: 0.7 });
  const lisa: Acabado = { tono: pared, aspero: 0.75 };
  o.caja('macizo', [a[0], b[0]], [y0, y1], [-fondo - 0.1, -fondo], lisa);
  o.caja('macizo', [a[0], a[0] + 0.04], [y0, y1], [-fondo, a[1] - 0.05], lisa);
  o.caja('macizo', [b[0] - 0.04, b[0]], [y0, y1], [-fondo, b[1] - 0.12], lisa);
}

/** Salita de arriba: aros de luz, paneles, una mesa con su lámpara, butacas y una estantería. */
function salita(o: Obra, camino: readonly Par[], y: Tramo, semilla: number, luz: number) {
  const azar = dado(semilla);
  const [a, b] = [camino[0][0], camino.at(-1)![0]];
  const [m, fondo] = [(a + b) / 2 + 0.15, 3];
  o.dentro([[m, y[1] - 0.7, -1.4, 0xffd09a, 5 * luz], [m + 0.6, y[0] + 1.2, -1, 0xffc07a, 2 * luz]], () => {
    sala(o, camino, fondo, y, { suelo: NOGAL, pared: 0x5a4532 });
    for (const [r, h] of [[1.15, 0.12], [0.6, 0.2]]) aro(o, m, y[1] - h, -1.5, r, 3.4 * luz);
    const n = Math.round((b - a) / 0.32);
    for (let i = 1; i < n; i++) o.caja('macizo', [a + (i * (b - a)) / n - 0.05, a + (i * (b - a)) / n + 0.05], [y[0], y[1] - 0.05], [-fondo, -fondo + 0.05], i % 4 ? NOGAL : { ...LUZ, brillo: 1.2 * luz });
    for (let k = 0; k < 4; k++) {
      const h = y[0] + 0.5 + k * 0.5;
      o.caja('macizo', [b - 1.5, b - 0.15], [h - 0.03, h], [-fondo + 0.05, -fondo + 0.36], NOGAL);
      if ((k + semilla) % 3) libros(o, [b - 1.45, b - 0.5 - azar() * 0.3], h, -fondo + 0.32, azar);
      else genero(o, [b - 1.4, b - 0.25], h, -fondo + 0.22, 3, 0.34, azar);
    }
    const tela = semilla % 2 ? 0x34505c : 0x5a3038;
    for (const s of [-1, 1]) butaca(o, m + s * 0.8, y[0] + 0.04, -0.95, -s * 1.1, tela);
    torno(o, [[0, 0.56], [0.36, 0.56], [0.38, 0.54], [0.36, 0.52], [0.05, 0.5], [0.03, 0.3], [0.05, 0.08], [0.2, 0.03], [0.22, 0]], NOGAL, v(m, y[0] + 0.04, -0.95), 22);
    torno(o, [[0.02, 0.62], [0.12, 0.57], [0.23, 0.42], [0.25, 0.37]], { tono: 0xffcf8c, brillo: 2.8 * luz }, v(m, y[0] + 0.6, -0.95), 18);
    torno(o, [[0.012, 0.42], [0.016, 0.1], [0.07, 0.02], [0.075, 0]], ORO, v(m, y[0] + 0.6, -0.95), 12);
  });
}

/** Una planta que trepa: tronco fino y hojas a los dos lados. */
export function enredadera(o: Obra, tallo: readonly THREE.Vector3[], hojas: number, semilla: number, finas = false) {
  const azar = dado(semilla);
  o.tubo(tallo, (t) => 0.03 - t * 0.02, { tono: 0x4a3626, aspero: 0.9 }, { lados: 5, pasos: tallo.length * 4 });
  const curva = new THREE.CatmullRomCurve3([...tallo], false, 'centripetal');
  const cuantas = Math.round(hojas * (BASTO ? (finas ? 0.65 : 0.4) : 1));
  for (let i = 0; i < cuantas; i++) {
    const p = curva.getPoint(0.03 + (0.97 * (i + azar())) / cuantas).add(v((azar() - 0.5) * 0.42, (azar() - 0.5) * 0.3, 0.03 + azar() * 0.1));
    const g = azar() * 5 - 2.5;
    hojita(o, p, v(Math.sin(g), 0.2 - azar(), azar() * 1.1 - 0.2), (0.1 + azar() * 0.14) * (BASTO ? (finas ? 1.15 : 1.4) : 1), BASTO && !finas ? 0.15 : 0.11, [0x173819, 0x224520, 0x122a16, 0x2f5024][i % 4], finas);
  }
}

// --- La relojería ---

/** Rueda dentada, de frente. */
function engranaje(o: Obra, p: THREE.Vector3, r: number, dientes: number, acabado: Acabado, giro = 0) {
  o.poner('macizo', new THREE.RingGeometry(r * 0.72, r * 0.93, trozos(36, 16)).translate(p.x, p.y, p.z + 0.03), acabado);
  for (const k of [0.72, 0.93]) o.poner('macizo', new THREE.TorusGeometry(r * k, 0.02, trozos(6, 3), trozos(36, 16)).translate(p.x, p.y, p.z + 0.02), acabado);
  for (let i = 0; i < dientes; i++) {
    const g = giro + (i / dientes) * 2 * Math.PI;
    taco(o, ((r * 2 * Math.PI) / dientes) * 0.5, r * 0.13, 0.05, acabado, puesto(p.x - Math.sin(g) * r, p.y + Math.cos(g) * r, p.z + 0.01, 0, 0, g));
  }
  for (let i = 0; i < 5; i++) {
    const g = giro + (i / 5) * 2 * Math.PI;
    o.tubo([v(p.x, p.y, p.z + 0.02), v(p.x - Math.sin(g + 0.25) * r * 0.4, p.y + Math.cos(g + 0.25) * r * 0.4, p.z + 0.02), v(p.x - Math.sin(g) * r * 0.74, p.y + Math.cos(g) * r * 0.74, p.z + 0.02)], r * 0.045, acabado, { lados: 5, pasos: 8 });
  }
  bola(o, v(p.x, p.y, p.z + 0.03), r * 0.13, ORO, 'macizo', 10);
}

/** Reloj de caja alta, con su péndulo. */
function relojDePie(o: Obra, u: number, y: number, d: number, alto: number) {
  const w = alto * 0.11;
  o.caja('macizo', [u - w * 1.25, u + w * 1.25], [y, y + alto * 0.16], [d - 0.2, d + 0.14], NOGAL);
  for (const s of [-1, 1]) o.caja('macizo', [u + s * w - 0.03, u + s * w + 0.03], [y + alto * 0.16, y + alto * 0.7], [d - 0.16, d + 0.1], NOGAL);
  o.caja('macizo', [u - w, u + w], [y + alto * 0.16, y + alto * 0.7], [d - 0.16, d - 0.1], { tono: 0x3a2417, aspero: 0.4 });
  o.caja('macizo', [u - w * 1.3, u + w * 1.3], [y + alto * 0.7, y + alto * 0.93], [d - 0.2, d + 0.12], NOGAL);
  o.poner('macizo', new THREE.CylinderGeometry(w * 1.3, w * 1.3, 0.3, trozos(20, 10), 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.55, 1).translate(u, y + alto * 0.93, d - 0.04), NOGAL);
  reloj(o, v(u, y + alto * 0.82, d + 0.13), w * 0.95);
  o.tubo([v(u, y + alto * 0.69, d - 0.02), v(u + 0.05, y + alto * 0.3, d - 0.02)], 0.008, LATON, { lados: 4, pasos: 1, recto: true });
  o.poner('macizo', new THREE.SphereGeometry(w * 0.5, trozos(16, 8), trozos(10, 5)).scale(1, 1, 0.3).translate(u + 0.05, y + alto * 0.28, d - 0.02), LATON);
  for (const s of [-1, 1]) o.poner('macizo', new THREE.CylinderGeometry(0.022, 0.022, alto * 0.12, 8).translate(u + s * w * 0.55, y + alto * 0.5, d - 0.03), LATON);
}

function relojeria(o: Obra, camino: readonly Par[], y: Tramo) {
  const [a, b] = [camino[0][0], camino.at(-1)![0]];
  const [m, fondo] = [(a + b) / 2, 3];
  const azar = dado(12);
  o.dentro([[m, y[1] - 0.8, -1.3, 0xffd6a0, 6], [m - 0.9, 1.7, -0.9, 0xffc684, 2.4], [b - 0.8, 1.9, -1, 0xffc684, 2.4]], () => {
    sala(o, camino, fondo, y, { suelo: { tono: 0x6d4a2e, aspero: 0.16 }, pared: 0x2f4a4a });
    for (const [r, h] of [[1.3, 0.1], [0.8, 0.18]]) aro(o, m + 0.1, y[1] - h, -1.5, r);
    // La pared, llena de relojes de todos los tamaños.
    const pared: [number, number, number][] = [[0.8, 3, 0.3], [1.5, 3.25, 0.2], [2.15, 3.05, 0.26], [0.65, 2.35, 0.2], [1.25, 2.5, 0.26], [2.75, 2.75, 0.18], [3.3, 3.1, 0.24], [3.75, 2.55, 0.2], [0.75, 1.7, 0.22], [3.35, 2, 0.24], [3.85, 1.6, 0.16], [2.85, 1.6, 0.18]];
    for (const [u, h, r] of pared) {
      o.caja('macizo', [a + u - r * 0.5, a + u + r * 0.5], [h - r * 1.7, h - r * 0.9], [-fondo, -fondo + 0.06], NOGAL);
      reloj(o, v(a + u, h, -fondo + 0.09), r);
    }
    relojDePie(o, a + 2.05, 0.1, -fondo + 0.3, 2.5);
    relojDePie(o, b - 0.4, 0.1, -1.5, 2.2);
    // El mecanismo gigante, detrás del cristal.
    mostrador(o, m - 0.15, -1.05, 0.8, 0.45, 0.72);
    engranaje(o, v(m - 0.35, 1.46, -1), 0.62, 22, LATON);
    engranaje(o, v(m + 0.42, 1.92, -1.04), 0.36, 14, BRONCE, 0.12);
    engranaje(o, v(m + 0.38, 1.12, -0.96), 0.27, 11, { ...PAVON, tono: 0x9aa6b4 }, 0.2);
    for (const u of [m - 0.35, m + 0.42]) o.tubo([v(u, 0.72, -1.12), v(u, 1.9, -1.12)], 0.025, HIERRO, { lados: 6, pasos: 1, recto: true });
    // Vitrina con relojitos y campanas de cristal.
    mostrador(o, b - 0.85, -0.75, 0.5, 0.4, 0.8);
    reloj(o, v(b - 1.05, 1.02, -0.62), 0.15);
    genero(o, [b - 0.9, b - 0.45], 0.8, -0.7, 2, 0.34, azar, ['campana', 'orbe']);
    lampara(o, v(m + 0.1, y[1] - 0.05, -1.5), 0.5, 1, 7);
  });
}

// --- El hotel ---

/** El contorno de la entrada: piernas abiertas, hombros que se recogen y techo plano (lámina d2). */
function entrada([u0, u1]: Tramo, cima: number, hombro: number, aparte = 0): Par[] {
  const w = u1 - u0;
  const medio = [[0, 0], [0, hombro - 0.4], [0.006, hombro], [0.035, hombro + 0.36], [0.066, hombro + 0.68], [0.085, cima - 0.5], [0.125, cima - 0.18], [0.19, cima - 0.02], [0.32, cima]];
  return seguir([...medio.map(([f, y]) => new THREE.Vector2(u0 + f * w, y)), ...[...medio].reverse().map(([f, y]) => new THREE.Vector2(u1 - f * w, y))], aparte);
}

function vestibulo(o: Obra, [u0, u1]: Tramo, alto: number) {
  const azar = dado(52);
  const [m, fondo] = [(u0 + u1) / 2, 4.4];
  o.dentro([[m, alto - 0.9, -2, 0xffd6a0, 7], [u0 + 1.1, 2, -1.6, 0xffc684, 3], [u1 - 1.1, 2, -1.6, 0xffc684, 3], [m, 1.8, -3.4, 0xffc070, 3]], () => {
    const paso = 0.6;
    for (let i = 0; i * paso < u1 - u0; i++) for (let j = 0; j * paso < fondo - 0.1; j++) o.caja('macizo', [u0 + i * paso, Math.min(u1, u0 + (i + 1) * paso)], [0, 0.03], [-Math.min(fondo, (j + 1) * paso + 0.1), -j * paso - 0.1], { tono: (i + j) % 2 ? 0xa8977c : 0x4c3b34, aspero: 0.1 });
    o.caja('macizo', [m - 0.7, m + 0.7], [0.03, 0.045], [-3, -0.15], { tono: 0x7a2b34, aspero: 0.95 });
    for (const s of [-1, 1]) o.caja('macizo', [m + s * 0.64 - 0.02, m + s * 0.64 + 0.02], [0.045, 0.05], [-3, -0.15], LATON);
    o.caja('macizo', [u0, u1], [alto - 0.04, alto], [-fondo, -0.1], { tono: 0x6a5440, aspero: 0.6 });
    for (const [r, h] of [[1.7, 0.1], [1.15, 0.18]]) aro(o, m, alto - h, -2, r);
    o.caja('macizo', [u0, u1], [0, alto], [-fondo - 0.1, -fondo], { tono: 0x4a3222, aspero: 0.5 });
    for (const u of [u0, u1 - 0.04]) o.caja('macizo', [u, u + 0.04], [0, alto], [-fondo, -0.1], { tono: 0x5a3f2a, aspero: 0.5 });
    // La recepción: mostrador, casillero con llaves, reloj y timbre.
    mostrador(o, m, -3.3, 1.35, 0.4, 1.05);
    o.caja('macizo', [m - 1.5, m + 1.5], [1.2, 3], [-fondo, -fondo + 0.08], NOGAL);
    for (let i = 0; i <= 10; i++) o.caja('macizo', [m - 1.5 + i * 0.3 - 0.012, m - 1.5 + i * 0.3 + 0.012], [1.2, 3], [-fondo + 0.08, -fondo + 0.24], NOGAL);
    for (let k = 0; k <= 6; k++) o.caja('macizo', [m - 1.5, m + 1.5], [1.2 + k * 0.3 - 0.012, 1.2 + k * 0.3 + 0.012], [-fondo + 0.08, -fondo + 0.24], NOGAL);
    for (let i = 0; i < 60; i++) {
      const [u, y] = [m - 1.35 + (i % 10) * 0.3, 1.2 + Math.floor(i / 10) * 0.3];
      if (azar() < 0.65) o.caja('macizo', [u - 0.012, u + 0.012], [y + 0.1, y + 0.21], [-fondo + 0.2, -fondo + 0.215], LATON);
      if (azar() < 0.35) o.caja('macizo', [u - 0.09, u + 0.06], [y + 0.02, y + 0.13], [-fondo + 0.1, -fondo + 0.11], { tono: 0xe8dcc0, aspero: 0.9 });
    }
    reloj(o, v(m, 3.4, -fondo + 0.06), 0.26);
    bola(o, v(m + 0.4, 1.08, -2.95), 0.06, LATON, 'macizo', 10);
    for (const s of [-1, 1]) {
      torno(o, [[0.02, 0.6], [0.1, 0.55], [0.19, 0.41], [0.2, 0.37]], { tono: 0x8fd0a0, brillo: 1.8 }, v(m + s * 1.05, 1.05, -3.25), 16);
      o.tubo([v(m + s * 1.05, 1.05, -3.25), v(m + s * 1.05, 1.6, -3.25)], 0.012, LATON, { lados: 5, pasos: 1, recto: true });
    }
    // La armilar, en medio, sobre su pedestal redondo.
    torno(o, [[0, 0.78], [0.62, 0.78], [0.65, 0.74], [0.62, 0.7], [0.55, 0.64], [0.55, 0.14], [0.63, 0.06], [0.63, 0]], { tono: 0x8d8478, aspero: 0.15 }, v(m, 0.03, -1.65), 32);
    armilar(o, v(m, 0.81, -1.65), 0.46);
    for (const s of [-1, 1]) {
      // Columnas con capitel de hojas, y a los lados baldas de esferas.
      const u = m + s * 1.75;
      torno(o, [[0.16, alto], [0.25, alto - 0.05], [0.25, alto - 0.12], ...curvo([0.24, alto - 0.14], [0.15, alto - 0.6], -0.04), [0.17, alto - 0.63], [0.14, alto - 0.68], [0.15, 0.4], [0.2, 0.3], [0.24, 0.12], [0.26, 0]], { tono: 0x3d5a50, aspero: 0.12 }, v(u, 0.03, -2.4), 20);
      for (let i = 0; i < 6; i++) {
        const g = (i / 6) * 2 * Math.PI;
        hojaViva(o, v(u + Math.cos(g) * 0.15, alto - 0.62, -2.4 + Math.sin(g) * 0.15), v(Math.cos(g) * 0.35, 1, Math.sin(g) * 0.35), v(Math.cos(g), 0, Math.sin(g)), 0.48, 0.15, LATON, 0.8);
      }
      const x = s < 0 ? u0 + 0.5 : u1 - 0.5;
      for (const h of [0.75, 1.4, 2.05]) {
        o.caja('macizo', [x - 0.36, x + 0.36], [h - 0.03, h], [-1.1, -0.6], NOGAL);
        genero(o, [x - 0.18, x + 0.18], h, -0.82, 1, 0.52, azar, ['orbe', 'campana', 'cuarzo']);
      }
      for (const k of [-0.34, 0.34]) o.tubo([v(x + k, 0, -1.08), v(x + k, 2.6, -1.08)], 0.018, LATON, { lados: 5, pasos: 1, recto: true });
      butaca(o, m + s * 1.55, 0.03, -1.35, -s * 0.7, 0x6a2f38);
      maceta(o, v(m + s * 2.35, 0.03, -2.6), 1.9, azar);
    }
    lampara(o, v(m, alto - 0.05, -2), 0.85, 1.1, 9);
  });
}

/** El cuerpo de la pantalla, con la entrada del hotel. */
function hotel(o: Obra) {
  const [q0, q1] = [X(270), X(732)];
  const puerta: Tramo = [X(318), X(690)];
  const [cima, hombro, m] = [Y(612), Y(722), X(504)];
  const [s0, s1] = [[X(348), X(656)], [Y(547), Y(77)]] as const;

  const muro = new THREE.Shape([[q0, 0], [q1, 0], [q1, ALTO], [q0, ALTO]].map(([a, b]) => new THREE.Vector2(a, b)));
  muro.holes.push(new THREE.Path(entrada(puerta, cima, hombro).reverse().map(([a, b]) => new THREE.Vector2(a, b))));
  // La pantalla: esquinas de arriba muy redondas.
  const contorno = (aparte: number): Par[] => {
    const [a, b, c, e, r] = [s0[0] - aparte, s0[1] + aparte, s1[0] - aparte, s1[1] + aparte, 1 + aparte];
    const arco = (x: number, de: number) => Array.from({ length: trozos(12, 6) + 1 }, (_, i, t = i / trozos(12, 6)) => [x + Math.cos(de - (t * Math.PI) / 2) * r, e - r + Math.sin(de - (t * Math.PI) / 2) * r] as const);
    return [[a, c], ...arco(a + r, Math.PI), ...arco(b - r, Math.PI / 2), [b, c]];
  };
  muro.holes.push(new THREE.Path(contorno(0).reverse().map(([a, b]) => new THREE.Vector2(a, b))));
  o.alzado('macizo', muro, [-0.3, 0.02], MURO);
  o.cartel('vista', s0, s1, -0.02, VISTAS.pantalla, { tono: 0xffffff, brillo: 1.5 });
  // Lo que asoma de la imagen por las esquinas de arriba queda detrás del muro.
  moldura(o, contorno(0), [[-0.02, -0.04], [-0.02, 0.06], ...curvo([0, 0.08], [0.1, 0.17], 0.03, 5), [0.13, 0.17], ...curvo([0.15, 0.16], [0.24, 0.06], -0.03, 4), [0.27, 0.02]], LISO, { alzado: true, cerrado: true });
  for (const [aparte, d] of [[0.02, 0.105], [0.25, 0.075]]) o.tubo(contorno(aparte).map(([a, b]) => v(a, b, d)), 0.014, ORO, { lados: 5, pasos: BASTO ? 200 : 110, cerrado: true });
  for (const [f, tono] of [[0.2, 0x4fb8ff], [0.5, 0x8a6bff], [0.8, 0x9a70ff]] as const) for (const u of [s0[0] + 1.2, s0[1] - 1.2]) o.foco(u, s1[0] + (s1[1] - s1[0]) * f, 1.4, tono, 5);

  // A cada lado, la regleta en su nicho, con remates de bronce, y un tallo que la rodea.
  for (const [px, s] of [[309, -1], [695, 1]]) {
    const [u, y0, y1] = [X(px), Y(486), Y(188)];
    for (const [a, b] of [[u - 0.15, u - 0.11], [u + 0.11, u + 0.15]]) o.caja('macizo', [a, b], [y0 - 0.25, y1 + 0.25], [0, 0.09], LISO);
    o.tubo([v(u, y0, 0.1), v(u, y1, 0.1)], 0.055, { ...LUZ, brillo: 4.4 }, { lados: 9, pasos: 1, recto: true });
    for (const [y, k] of [[y0, -1], [y1, 1], [(y0 + y1) / 2, 0]]) torno(o, k ? [[0, 0.3], [0.03, 0.26], [0.05, 0.18], [0.085, 0.08], [0.085, 0]].map(([r, h]) => [r, k > 0 ? h : h - 0.3] as const) : [[0.075, 0.06], [0.09, 0.03], [0.075, 0]], BRONCE, v(u, y, 0.1), 14);
    for (const f of [0.2, 0.8]) o.foco(u, y0 + (y1 - y0) * f, 0.9, CALOR, 2.6);
    const tallo = Array.from({ length: 30 }, (_, i) => [u + s * Math.sin(i * 0.68) * 0.2, y0 - 0.9 + (i * (y1 - y0 + 1.5)) / 29] as const);
    const pone = (a: number, b: number) => v(a, b, 0.12 + Math.cos(b * 3) * 0.05);
    rizo(o, tallo, 0.022, BRONCE, pone, 6, false);
    hojear(o, tallo, (a, b) => v(a, b, 0.14), 20, 0.25, [NACAR, BRONCE, ESMALTE, BRONCE], 0.98);
    lirio(o, v(tallo[29][0], tallo[29][1], 0.16), v(0, 0.6, 1), 0.2);
    pilastra(o, s < 0 ? q0 + 0.12 : q1 - 0.12, 0.3, [0, ALTO - 0.5], 0.2, 71 + px);
  }

  // La entrada: molduras, el tubo de luz y el vestíbulo.
  moldura(o, entrada(puerta, cima, hombro, 0.02), [[0, -0.3], [0, 0.06], ...curvo([0.01, 0.07], [0.07, 0.13], 0.02, 4), [0.1, 0.13], [0.11, 0.09], [0.2, 0.09], ...curvo([0.21, 0.09], [0.3, 0.09], -0.035, 5), [0.33, 0.06], [0.34, 0.02]], LISO, { alzado: true });
  for (const [aparte, d] of [[0.035, 0.14], [0.26, 0.135], [0.35, 0.05]]) o.tubo(entrada(puerta, cima, hombro, aparte).map(([a, b]) => v(a, b, d)), 0.013, ORO, { lados: 5, pasos: 110 });
  o.tubo(entrada(puerta, cima, hombro, 0.155).map(([a, b]) => v(a, b, 0.115)), 0.042, { ...LUZ, brillo: 4.6 }, { lados: 7, pasos: 110 });
  o.poner('cristal', new THREE.ShapeGeometry(new THREE.Shape(entrada(puerta, cima, hombro).map(([a, b]) => new THREE.Vector2(a, b))), 1).translate(0, 0, -0.16), VIDRIO);
  const techo = (u: number) => {
    const x = u < m ? u : 2 * m - u;
    const c = entrada(puerta, cima, hombro);
    const i = c.findIndex(([a, b]) => a >= x && b > 0.5);
    const [[a0, b0], [a1, b1]] = [c[i - 1], c[i]];
    return b0 + ((b1 - b0) * (x - a0)) / Math.max(1e-4, a1 - a0);
  };
  const hoja = 0.42;
  for (let i = -8; i <= 8; i++) {
    const u = m + i * hoja;
    if (u < puerta[0] + 0.1 || u > puerta[1] - 0.1) continue;
    const gordo = i === 0 || Math.abs(i) === 3 || Math.abs(i) === 6;
    o.caja('macizo', [u - (gordo ? 0.035 : 0.014), u + (gordo ? 0.035 : 0.014)], [0, techo(u)], [-0.2, -0.1], HIERRO);
    if (gordo) o.tubo([v(u, 0, -0.09), v(u, techo(u), -0.09)], 0.012, ORO, { lados: 5, pasos: 1, recto: true });
  }
  for (const y of [0.1, 3.02]) o.caja('macizo', [puerta[0] + 0.05, puerta[1] - 0.05], [y, y + 0.06], [-0.21, -0.09], HIERRO);
  // Tiradores: dos tallos de lirio.
  for (const s of [-1, 1]) {
    const tira = latigo([m + s * 0.09, 0.8], Math.PI / 2 - s * 0.12, 0.95, s * 0.5, -s * 0.5, 12);
    rizo(o, tira, 0.022, ORO, (a, b) => v(a, b, -0.02), 6);
    hojear(o, tira, (a, b) => v(a, b, -0.02), 4, 0.16, [BRONCE, ORO], 0.8);
  }
  vestibulo(o, [puerta[0] - 0.1, puerta[1] + 0.1], cima + 0.15);
  for (const f of [0.2, 0.5, 0.8]) o.foco(puerta[0] + (puerta[1] - puerta[0]) * f, 2.2, 0.9, CALOR, 4);

  // Entre la puerta y la pantalla, una repisa con flores; arriba, la corona.
  const repisa = volado([X(340), X(666)], 0.34, 0.2);
  moldura(o, repisa, [[-0.34, Y(566)], [-0.2, Y(566)], ...curvo([-0.18, Y(565)], [0, Y(556)], -0.03), [0.02, Y(555)], [0.02, Y(550)], [-0.34, Y(550)]], LISO);
  for (const s of [-1, 1]) colgante(o, m + s * 1.75, 1.7, Y(550), 0.2, 60 + s);
  lirio(o, v(m, cima + 0.5, 0.1), v(0, 0.1, 1), 0.24);
  for (const s of [-1, 1]) {
    const rama = latigo([0.16, cima + 0.46], 0.1, 1.9, 0.25, -2.4, 18).map(([a, b]) => [m + s * a, b] as const);
    rizo(o, rama, 0.02, ORO, (a, b) => v(a, b, 0.06), 6);
    hojear(o, rama, (a, b) => v(a, b, 0.07), 8, 0.2, [BRONCE, NACAR], 0.9);
  }
  faja(o, [[q0, 0], [q0, 0.16], [q1, 0.16], [q1, 0]], [Y(58), ALTO], 0.12);
  cresteria(o, [q0 + 0.1, q1 - 0.1], ALTO, 0.1);
}

// --- La tienda de música ---

const VIOLIN: Par[] = [[0, 0], [0.1, 0.005], [0.118, 0.06], [0.1, 0.12], [0.066, 0.17], [0.07, 0.21], [0.092, 0.27], [0.075, 0.335], [0.03, 0.355], [0, 0.355]];
/** Violín o, más grande, chelo: de frente, con su mango, sus cuerdas y sus oídos. */
function violin(o: Obra, p: THREE.Vector3, talla: number, giro: number, tono = 0x6e3416) {
  const m = puesto(p.x, p.y, p.z, 0, 0, giro).scale(v(talla, talla, talla));
  const medio = VIOLIN.map(([a, b]) => new THREE.Vector2(a, b));
  const caja = new THREE.SplineCurve([...medio, ...[...medio].reverse().slice(1).map((q) => new THREE.Vector2(-q.x, q.y))]).getPoints(trozos(40, 18));
  o.poner('macizo', new THREE.ExtrudeGeometry(new THREE.Shape(caja), { depth: 0.045, bevelEnabled: !BASTO, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }), { tono, aspero: 0.16 }, m);
  const pieza = (w: number, h: number, f: number, x: number, y: number, z: number, acabado: Acabado) => o.poner('macizo', new THREE.BoxGeometry(w, h, f).translate(x, y, z), acabado, m);
  pieza(0.026, 0.33, 0.02, 0, 0.43, 0.056, NEGRO);
  pieza(0.034, 0.1, 0.012, 0, 0.05, 0.062, NEGRO);
  pieza(0.05, 0.006, 0.03, 0, 0.15, 0.062, { tono: 0xd8b070, aspero: 0.5 });
  for (const s of [-1, 1]) {
    pieza(0.005, 0.07, 0.003, s * 0.042, 0.155, 0.054, NEGRO);
    pieza(0.04, 0.008, 0.008, s * 0.025, 0.6 + s * 0.012, 0.056, NEGRO);
    pieza(0.002, 0.5, 0.002, s * 0.006, 0.34, 0.073, { tono: 0xe8e0d0, metal: 0.8, aspero: 0.2 });
  }
  o.poner('macizo', new THREE.SphereGeometry(0.022, 8, 6).translate(0, 0.625, 0.05), { tono, aspero: 0.16 }, m);
}

/** Piano de cola: el teclado mira a la izquierda; la curva, a la calle. */
function piano(o: Obra, u: number, d: number) {
  const planta = new THREE.Shape();
  planta.moveTo(0, 0).lineTo(0, 1.45).lineTo(0.55, 1.45).bezierCurveTo(1.05, 1.42, 1.1, 0.95, 1.55, 0.88).bezierCurveTo(1.95, 0.82, 2.05, 0.6, 2.05, 0.3).quadraticCurveTo(2.05, 0, 1.8, 0).lineTo(0, 0);
  const plancha = (grueso: number) => new THREE.ExtrudeGeometry(planta, { depth: grueso, bevelEnabled: false, curveSegments: trozos(14, 5) }).applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  o.poner('macizo', plancha(0.3), NEGRO, puesto(u, 0.78, d));
  o.poner('macizo', plancha(0.012).scale(0.94, 1, 0.92), { ...LATON, tono: 0xc89a50 }, puesto(u + 0.06, 1.075, d + 0.05));
  for (let i = 0; i < (BASTO ? 7 : 18); i++) {
    const z = d + 0.12 + (i * 1.1) / (BASTO ? 7 : 18);
    o.tubo([v(u + 0.4, 1.095, z), v(u + (z > d + 0.8 ? 0.95 : 1.8), 1.095, z * 0.75 + (d + 0.15) * 0.25)], 0.004, { tono: 0xf0e4c8, metal: 0.8, aspero: 0.2 }, { lados: 3, pasos: 1, recto: true });
  }
  // La tapa, abierta por el lado recto, y el palo que la aguanta.
  o.poner('macizo', plancha(0.025), NEGRO, puesto(u, 1.09, d, -0.72));
  o.tubo([v(u + 1.2, 1.08, d + 0.8), v(u + 1.15, 1.72, d + 0.72)], 0.012, LATON, { lados: 5, pasos: 1, recto: true });
  // Teclado, atril y partitura.
  o.caja('macizo', [u - 0.3, u], [0.78, 0.86], [d, d + 1.45], NEGRO);
  o.caja('macizo', [u - 0.27, u - 0.02], [0.86, 0.885], [d + 0.08, d + 1.37], { tono: 0xf4ecd8, aspero: 0.2, brillo: 0.1 });
  for (let i = 0; i < 25; i++) if (![2, 6].includes(i % 7)) o.caja('macizo', [u - 0.17, u - 0.02], [0.885, 0.9], [d + 0.115 + i * 0.05, d + 0.14 + i * 0.05], NEGRO);
  taco(o, 0.02, 0.28, 0.6, NEGRO, puesto(u + 0.14, 1.2, d + 0.72, 0, 0, -0.25));
  for (const s of [-1, 1]) taco(o, 0.01, 0.24, 0.18, { tono: 0xf2e8d0, aspero: 0.9, brillo: 0.12 }, puesto(u + 0.12, 1.21, d + 0.72 + s * 0.1, 0, 0, -0.25));
  for (const [a, b] of [[0.12, 0.15], [0.12, 1.3], [1.75, 0.3]]) torno(o, [[0.05, 0.78], [0.075, 0.7], [0.045, 0.6], [0.03, 0.12], [0.045, 0.07], [0.02, 0]], NEGRO, v(u + a, 0.04, d + b), 10);
  torno(o, [[0, 0.5], [0.2, 0.5], [0.21, 0.45], [0.19, 0.42], [0.03, 0.4], [0.03, 0.06], [0.17, 0.02], [0.17, 0]], { tono: 0x6a2f38, aspero: 0.7 }, v(u - 0.75, 0.04, d + 0.72), 18);
}

/** Gramófono, con la bocina hacia la calle. */
function gramofono(o: Obra, u: number, y: number, d: number) {
  o.caja('macizo', [u - 0.2, u + 0.2], [y, y + 0.17], [d - 0.2, d + 0.2], NOGAL);
  o.poner('macizo', new THREE.CylinderGeometry(0.16, 0.16, 0.02, trozos(24, 12)).translate(u, y + 0.185, d), NEGRO);
  o.poner('macizo', new THREE.CylinderGeometry(0.05, 0.05, 0.022, 12).translate(u, y + 0.186, d), { tono: 0xa83a2c, aspero: 0.6 });
  o.tubo([v(u + 0.12, y + 0.21, d + 0.05), v(u + 0.05, y + 0.24, d - 0.16), v(u, y + 0.42, d - 0.22), v(u, y + 0.52, d - 0.12)], 0.02, LATON, { lados: 6, pasos: 12 });
  const n = 9;
  const bocina = new THREE.LatheGeometry(Array.from({ length: n }, (_, i) => new THREE.Vector2(0.02 + 0.3 * (i / (n - 1)) ** 2.6, (i / (n - 1)) * 0.46)), trozos(24, 12));
  doble(o, bocina, LATON, { ...LATON, brillo: 0.16 }, puesto(u, y + 0.5, d - 0.14, 1.05, 0, 0));
}

function musica(o: Obra, [u0, u1]: Tramo, y1: number) {
  const azar = dado(33);
  const [m, fondo] = [(u0 + u1) / 2, 3.2];
  const camino: Par[] = [[u0, 0], [u1, 0]];
  o.dentro([[u0 + 1.8, y1 - 0.8, -1.4, 0xffd6a0, 6], [u1 - 1.8, y1 - 0.8, -1.4, 0xffd6a0, 6], [m, 1.8, -1, 0xffc684, 2.4], [u0 + 0.8, 1.6, -0.8, 0xffc684, 2]], () => {
    sala(o, camino, fondo, [0, y1], { suelo: { tono: 0x7a5434, aspero: 0.14 }, pared: 0x5a2f34 });
    for (const u of [u0 + 1.8, u1 - 1.8]) {
      aro(o, u, y1 - 0.12, -1.5, 1);
      lampara(o, v(u, y1 - 0.05, -1.5), 0.5, 1, 7);
    }
    // En la pared, violines colgados entre baldas de partituras y discos.
    o.caja('macizo', [u0 + 0.1, u1 - 0.1], [0.04, 0.95], [-fondo, -fondo + 0.08], NOGAL);
    for (let i = 0; i < 7; i++) violin(o, v(m - 1.5 + i * 0.5, 2.15 + (i % 2) * 0.12, -fondo + 0.04), 1.25, 0, [0x6e3416, 0x84481f, 0x552410][i % 3]);
    o.caja('macizo', [m - 1.9, m + 1.9], [3.06, 3.1], [-fondo, -fondo + 0.1], LATON);
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [u0 + 0.12, m - 2] : [m + 2, u1 - 0.12];
      for (let k = 0; k < 6; k++) {
        const y = 0.4 + k * 0.5;
        o.caja('macizo', [a, b], [y - 0.03, y], [-fondo, -fondo + 0.36], NOGAL);
        libros(o, [a + 0.05, b - 0.08 - azar() * 0.3], y, -fondo + 0.3, azar);
      }
      for (const u of [a, b]) o.caja('macizo', [u - 0.03, u + 0.03], [0.04, 3.4], [-fondo, -fondo + 0.38], NOGAL);
    }
    piano(o, m + 0.75, -2);
    // Un chelo y un contrabajo de pie, el gramófono y una mesa de partituras.
    violin(o, v(m - 0.35, 0.16, -1.25), 2, -0.12);
    violin(o, v(m - 1.05, 0.12, -1.6), 2.6, 0.1, 0x552410);
    mostrador(o, u0 + 1.15, -0.95, 0.72, 0.42, 0.8);
    gramofono(o, u0 + 0.85, 0.8, -0.9);
    violin(o, v(u0 + 1.55, 0.86, -0.75), 0.9, 0.2);
    pila(o, v(u0 + 1.3, 0.8, -1.05), 4, azar);
    // Atriles con su partitura.
    for (const [u, d] of [[m + 0.15, -0.7], [u1 - 0.55, -0.55]]) {
      o.tubo([v(u, 0.04, d), v(u, 1.2, d)], 0.012, LATON, { lados: 5, pasos: 1, recto: true });
      for (let i = 0; i < 3; i++) o.tubo([v(u, 0.25, d), v(u + Math.sin(i * 2.1) * 0.24, 0.04, d + Math.cos(i * 2.1) * 0.24)], 0.01, LATON, { lados: 4, pasos: 1, recto: true });
      taco(o, 0.5, 0.34, 0.012, NEGRO, puesto(u, 1.3, d, -0.3));
      for (const s of [-1, 1]) taco(o, 0.21, 0.29, 0.006, { tono: 0xf2e8d0, aspero: 0.9, brillo: 0.15 }, puesto(u + s * 0.11, 1.305, d + 0.015, -0.3));
    }
  });
}

/** Los ventanales: tres pisos entre pilastras. */
function ventanales(o: Obra) {
  const [r0, r1] = [X(734), X(1112)];
  const [m, bajo] = [(r0 + r1) / 2, Y(628)];
  const frente = (a: number, b: number): Par[] => [[a, 0], [a, 0.1], [b, 0.1], [b, 0]];
  for (const [k, u] of [r0 + 0.24, m, r1 - 0.2].entries()) pilastra(o, u, 0.32, [0, bajo], 0.18, 130 + k);
  for (const [a, b] of [[r0 + 0.4, m - 0.16], [m + 0.16, r1 - 0.36]]) {
    ventanal(o, [a, b], [0.42, bajo - 0.03], 7, 0.02, 0.7);
    moldura(o, frente(a, b), [[-0.02, 0], [-0.02, 0.3], ...curvo([0, 0.32], [0.05, 0.4], -0.015, 3), [0.05, 0.43], [-0.1, 0.45]], LISO);
    for (const f of [0.25, 0.75]) o.foco(a + (b - a) * f, 1.9, 0.9, CALOR, 3);
  }
  musica(o, [r0 + 0.1, r1 - 0.1], bajo);
  for (const [i, [a, b]] of ([[580, 364], [318, 108]] as const).entries()) {
    const y: Tramo = [Y(a), Y(b)];
    salon(o, [r0 + 0.1, r1 - 0.1], y, 24 + i, i ? 0.5 : 0.85);
    ventanal(o, [r0 + 0.36, r1 - 0.32], [y[0] + 0.02, y[1] - 0.02], 14, 0.02, 0.55);
    for (const [k, u] of [r0 + 0.2, r1 - 0.16].entries()) pilastra(o, u, 0.3, y, 0.16, 140 + i * 2 + k);
    for (const f of [0.25, 0.75]) o.foco(r0 + (r1 - r0) * f, y[0] + 1.3, 1, CALOR, i ? 0.9 : 1.5);
  }
  for (const [a, b] of [[r0 + 0.42, m - 0.2], [m + 0.2, r1 - 0.38]]) toldo(o, [a, b], bajo - 0.04, 0.95, 0.5, [0x6a1f2c, 0xd8c8a4]);
  letrero(o, 'banderola', r1 - 0.2, Y(490), CLAVE, 0xffb060);
  faja(o, frente(r0, r1), [bajo, Y(580)], 0.3, true);
  for (let i = 0; i < 5; i++) mensula(o, r0 + 0.8 + (i * (r1 - r0 - 1.6)) / 4, bajo + 0.04, 0.34, 0.4);
  balcon(o, [r0 + 0.1, r1 - 0.1], [Y(364), Y(318)], 0.62, 5, 0.3);
  for (const f of [0.22, 0.78]) colgante(o, r0 + (r1 - r0) * f, 1.5, Y(318) + 0.72, 0.62, Math.round(f * 100));
  faja(o, frente(r0, r1), [Y(108), ALTO], 0.2);
  cresteria(o, [r0 + 0.1, r1 - 0.1], ALTO, 0.2);
}

// --- La pastelería ---

const CREMAS = [0xf6e6cc, 0xf0b8c4, 0x7a4a30, 0xc8e0c0, 0xf4d488, 0xd8c4f0];
/** Tarta de varios pisos en su pie de cristal, con guindas. */
function tarta(o: Obra, p: THREE.Vector3, r: number, pisos: number, tono: number) {
  torno(o, [[0, 0.62], [1.2, 0.62], [1.22, 0.56], [0.2, 0.5], [0.12, 0.3], [0.2, 0.1], [0.7, 0]].map(([a, b]) => [a * r, b * r] as const), { tono: 0xd8e4ea, metal: 0.3, aspero: 0.08, brillo: 0.1 }, p, 18);
  let [y, k] = [p.y + r * 0.62, r];
  const crema: Acabado = { tono: CREMAS[(CREMAS.indexOf(tono) + 1) % CREMAS.length], aspero: 0.5, brillo: 0.06 };
  for (let i = 0; i < pisos; i++) {
    const h = r * 0.55;
    torno(o, [[0, h], [k * 0.92, h], [k, h * 0.9], [k, h * 0.55], [k * 1.03, h * 0.5], [k, h * 0.45], [k, 0]], { tono, aspero: 0.5, brillo: 0.06 }, v(p.x, y, p.z), 20);
    const n = Math.round((BASTO ? 6 : 11) * (k / r));
    for (let j = 0; j < n; j++) {
      const g = (j / n) * 2 * Math.PI;
      bola(o, v(p.x + Math.cos(g) * k * 0.84, y + h + r * 0.05, p.z + Math.sin(g) * k * 0.84), r * 0.1, j % 2 ? crema : { tono: 0xb01c2a, aspero: 0.15 }, 'macizo', 7);
    }
    y += h;
    k *= 0.68;
  }
  bola(o, v(p.x, y + r * 0.1, p.z), r * 0.14, { tono: 0xb01c2a, aspero: 0.12 }, 'macizo', 9);
}

/** Torre de pastelitos redondos. */
function torre(o: Obra, p: THREE.Vector3, r: number, alto: number) {
  const filas = 6;
  for (let i = 0; i < filas; i++) {
    const [k, n] = [r * (1 - i / (filas + 0.5)), Math.max(3, 9 - i)];
    for (let j = 0; j < n; j++) {
      const g = ((j + (i % 2) / 2) / n) * 2 * Math.PI;
      const forma = new THREE.SphereGeometry(r * 0.27, trozos(9, 5), trozos(6, 4)).scale(1, 0.62, 1).translate(p.x + Math.cos(g) * k * 0.8, p.y + 0.05 + (i * alto) / filas, p.z + Math.sin(g) * k * 0.8);
      o.poner('macizo', forma, { tono: CREMAS[(i + j) % CREMAS.length], aspero: 0.5, brillo: 0.06 });
    }
  }
}

function pasteleria(o: Obra, camino: readonly Par[], y1: number) {
  const azar = dado(64);
  const [a, b] = [camino[0][0], camino.at(-1)![0]];
  const [m, fondo] = [a + 1.55, 3];
  o.dentro([[m, y1 - 0.8, -1.3, 0xffdcb0, 6], [m - 0.6, 1.8, -0.7, 0xffd0a0, 2], [b - 0.6, 1.9, -0.9, 0xffd0a0, 2.6]], () => {
    sala(o, camino, fondo, [0, y1], { suelo: { tono: 0xb8a48c, aspero: 0.12 }, pared: 0x8a6a70, techo: 0x8a7460 });
    for (const [r, h] of [[1.1, 0.1], [0.65, 0.18]]) aro(o, m, y1 - h, -1.4, r);
    // Al fondo, baldas con panes y tarros.
    for (let k = 0; k < 5; k++) {
      const y = 0.95 + k * 0.5;
      o.caja('macizo', [a + 0.3, b - 0.1], [y - 0.03, y], [-fondo, -fondo + 0.36], NOGAL);
      o.caja('macizo', [a + 0.3, b - 0.1], [y - 0.045, y - 0.03], [-fondo + 0.32, -fondo + 0.35], { ...LUZ, brillo: 2 });
      for (let i = 0; i < 9; i++) {
        const u = a + 0.55 + (i * (b - a - 0.9)) / 8;
        if ((i + k) % 3 === 0) torno(o, [[0, 0.3], [0.03, 0.29], [0.06, 0.25], [0.085, 0.24], [0.09, 0.2], [0.09, 0]], { tono: CREMAS[(i + k) % 6], aspero: 0.15, brillo: 0.08 }, v(u, y, -fondo + 0.18), 10);
        else for (const s of [-1, 1]) o.poner('macizo', new THREE.SphereGeometry(0.1, trozos(10, 6), trozos(6, 4)).scale(1, 0.62, 0.8).translate(u + s * 0.08, y + 0.055, -fondo + 0.17 + azar() * 0.05), { tono: [0xb87434, 0xa05c24, 0xcf9450][(i + k) % 3], aspero: 0.6 });
      }
    }
    // El mostrador del escaparate y el del mirador estrecho, llenos.
    mostrador(o, m, -0.95, 1.15, 0.5, 0.72);
    tarta(o, v(m - 0.05, 0.72, -0.95), 0.32, 3, 0xf6e6cc);
    tarta(o, v(m - 0.78, 0.72, -0.8), 0.22, 1, 0xf0b8c4);
    tarta(o, v(m + 0.72, 0.72, -0.8), 0.22, 2, 0x7a4a30);
    torre(o, v(m + 0.38, 0.72, -0.62), 0.16, 0.42);
    torre(o, v(m - 0.42, 0.72, -0.58), 0.14, 0.36);
    mostrador(o, b - 0.6, -0.75, 0.42, 0.4, 0.95);
    tarta(o, v(b - 0.6, 0.95, -0.7), 0.24, 2, 0xc8e0c0);
    lampara(o, v(m, y1 - 0.05, -1.3), 0.5, 1, 7);
  });
}

/** El arco azul, el mirador curvo que abraza y la celosía por la que trepa una planta. */
function mirador(o: Obra) {
  const [t0, t1] = [X(1114), X(1174)];
  o.caja('macizo', [t0, t1], [0, ALTO - 1], [-0.6, 0.3], LISO);
  const arco = new THREE.Shape();
  arco.moveTo(t0, Y(200)).lineTo(t1, Y(200)).lineTo(t1, Y(180)).quadraticCurveTo(t1, Y(104), X(1250), Y(104)).lineTo(X(1536), Y(104)).lineTo(X(1536), Y(46)).lineTo(X(1230), Y(46)).quadraticCurveTo(t0, Y(50), t0, Y(200));
  o.alzado('macizo', arco, [-0.6, 0.36], LISO, 16);
  // Por el arco corren el neón y, a sus lados, un baquetón y un hilo de oro.
  const linea = (de: number) => [[1143, 640], [1143, 400], [1143, 240], [1146, 170], [1172, 110], [1222, 86], [1300, 82], [1420, 82], [1532, 82]].map(([x, y], i) => {
    const k = Math.min(1, Math.max(0, (i - 2) / 4));
    return v(X(x) + de * (1 - k), Y(y) - de * k, 0.36);
  });
  const sube = (de: number, d: number) => linea(de).map((p, i) => p.setZ(i < 3 ? d : d + 0.06));
  o.tubo(sube(0, 0.36), 0.06, AZUL, { lados: 8, pasos: 70 });
  for (const [de, g, a] of [[0.17, 0.035, PAVON], [-0.17, 0.035, PAVON], [0.26, 0.013, ORO], [-0.26, 0.013, ORO]] as const) o.tubo(sube(de, 0.32), g, a, { lados: 7, pasos: 70 });
  for (const [x, y] of [[1143, 640], [1143, 320], [1300, 82], [1420, 82]]) o.poner('macizo', new THREE.TorusGeometry(0.075, 0.02, trozos(6, 3), trozos(16, 8)).rotateX(y > 100 ? Math.PI / 2 : 0).rotateY(y > 100 ? 0 : Math.PI / 2).translate(X(x), Y(y), y > 100 ? 0.36 : 0.42), BRONCE);
  for (const [a, b] of [[1143, 520], [1143, 380], [1143, 230], [1190, 105], [1330, 82], [1470, 82]]) o.foco(X(a), Y(b), 1.1, 0x4fd0ff, 2.2, true);
  // Al pie, la basa y un lirio grande de bronce.
  moldura(o, [[t0, 0.1], [t0, 0.3], [t1, 0.3], [t1, 0.1]], [[0.08, 0], [0.08, 0.3], ...curvo([0.06, 0.32], [0, 0.5], -0.03, 4)], LISO);
  const [mt, pie] = [(t0 + t1) / 2, 0.6];
  for (const s of [-1, 1]) {
    const tallo = latigo([mt + s * 0.06, pie], Math.PI / 2 - s * 0.3, 2.2, s * 0.9, -s * 2.2, 16);
    rizo(o, tallo, 0.024, BRONCE, (a, b) => v(a, b, 0.33), 6);
    hojear(o, tallo, (a, b) => v(a, b, 0.34), 7, 0.3, [BRONCE, NACAR], 0.9);
  }
  lirio(o, v(mt, 2.3, 0.36), v(0, 0.3, 1), 0.3);

  const [a, b, c] = [X(1178), X(1346), X(1426)];
  const curva = [...volado([a, b], 0.3, 0.3, BASTO ? 5 : 9)];
  o.topeCaja([a, b + 0.28], [0, 0.42], Y(104));
  const estrecho: Par[] = [[b + 0.28, 0.04], [c - 0.08, 0.04]];
  const plantas: [Tramo, Tramo][] = [[[0.32, Y(628)], [Y(628), Y(580)]], [[Y(580), Y(364)], [Y(364), Y(318)]], [[Y(318), Y(112)], [Y(112), Y(104)]]];
  for (const [i, [y, banda]] of plantas.entries()) {
    cristalera(o, curva, y);
    cristalera(o, estrecho, y);
    // La sala pasa por detrás del pilar y acaba contra la jamba.
    const todo: Par[] = [...curva.slice(0, -1), [b, 0.02], [c - 0.06, 0.02]];
    if (i) salita(o, todo, y, 90 + i, i === 1 ? 0.95 : 0.6);
    else pasteleria(o, todo, y[1]);
    if (i < 2) {
      faja(o, curva, banda, 0.14, true);
      faja(o, [[b + 0.2, 0.04], [c, 0.04]], banda, 0.1);
    }
    o.foco((a + b) / 2, y[0] + 1.4, 1.1, CALOR, i ? 1.4 : 3.6);
    if (!i) o.foco((b + c) / 2, 1.8, 0.8, CALOR, 1.8);
  }
  moldura(o, curva, [[0.1, 0], [0.1, 0.2], ...curvo([0.08, 0.22], [0.02, 0.32], -0.02, 3), [-0.12, 0.34]], LISO);
  moldura(o, [[b + 0.26, 0.04], [c, 0.04]], [[0.1, 0], [0.1, 0.2], ...curvo([0.08, 0.22], [0.02, 0.32], -0.02, 3), [-0.12, 0.34]], LISO);
  o.caja('macizo', [c - 0.1, c + 0.05], [0, Y(104)], [-0.6, 0.12], LISO);
  o.tubo([v(c - 0.025, 0.34, 0.125), v(c - 0.025, Y(108), 0.125)], 0.014, ORO, { lados: 5, pasos: 1, recto: true });
  pilastra(o, b + 0.14, 0.24, [0, Y(104)], 0.24, 170);

  letrero(o, 'suelto', b + 0.14, Y(500), PASTEL, 0xff7eb0);

  // La celosía: lamas de bronce con la luz por detrás.
  const [l0, l1] = [X(1428), X(1536)];
  o.caja('macizo', [l0, l1], [0, Y(104)], [-0.6, -0.12], { tono: 0x24211f, metal: 0.6, aspero: 0.4 });
  const lamas = BASTO ? 12 : 17;
  for (let i = 0; i < lamas; i++) o.poner('macizo', new THREE.CylinderGeometry(0.036, 0.036, Y(104) - 0.95, trozos(8, 4), 1, true).scale(1, 1, 2.6).translate(l0 + 0.17 + (i * (l1 - l0 - 0.3)) / (lamas - 1), (Y(104) + 0.95) / 2, 0.02), { ...BRONCE, tono: 0x5e4a36 });
  for (const [y, z] of [[808, 720], [552, 460], [298, 210]]) {
    faja(o, [[l0 + 0.02, 0.02], [l1 - 0.02, 0.02]], [Y(y) - 0.16, Y(y) + 0.02], 0.12);
    o.caja('macizo', [l0 + 0.1, l1 - 0.1], [Y(y), Y(y) + 0.09], [-0.1, 0.02], { ...LUZ, brillo: 2.2 });
    o.caja('macizo', [l0 + 0.1, l1 - 0.1], [Y(y), Y(z)], [-0.12, -0.1], { tono: 0x967250, brillo: 0.22 });
    o.foco(X(1482), Y(y) + 0.5, 0.6, CALOR, 0.8);
  }
  moldura(o, [[l0, 0], [l0, 0.16], [l1, 0.16], [l1, 0]], [[0.06, 0], [0.06, 0.24], ...curvo([0.05, 0.26], [0, 0.36], -0.02, 3), [0, 0.8], ...curvo([0.02, 0.82], [0.02, 0.94], 0.03, 4), [-0.2, 0.96]], LISO);
  colgante(o, (l0 + l1) / 2, l1 - l0 - 0.3, 0.96, 0.08, 190, true);
  enredadera(o, Array.from({ length: 12 }, (_, i) => v(l0 + 0.5 + Math.sin(i * 0.8) * 0.45 + i * 0.04, 1.1 + i * 0.72, 0.16)), 260, 41, true);
  enredadera(o, Array.from({ length: 8 }, (_, i) => v(l1 - 0.4 - Math.sin(i * 0.9) * 0.3, 1.1 + i * 0.6, 0.16)), 130, 42, true);
}

// --- La esquina redonda ---

function esquina(o: Obra) {
  const [c0, c1, r] = [X(16), X(268), 1.4];
  // Hace esquina de verdad: se mete hacia dentro, y un paño ciego tapa el hueco con el de al lado.
  const n = trozos(12, 6);
  const curva: Par[] = [...Array.from({ length: n + 1 }, (_, i, g = Math.PI - ((i / n) * Math.PI) / 2) => [c0 + r + Math.cos(g) * r, 0.14 - r + Math.sin(g) * r] as const), [c1 - 0.26, 0.14]];
  o.caja('macizo', [-0.04, 0.03], [0, ALTO], [-1.7, 0.1], MURO);
  o.caja('macizo', [0, c0 + 0.05], [0, ALTO], [-1.75, 0.1 - r], MURO);
  // La acera sigue hasta el paño ciego: si no, por el hueco de la esquina se veía el cielo.
  const baldosa = new THREE.Shape([[0, 0.2], [c0 + r, 0.2], ...curva.slice(0, n + 1).reverse(), [0, 0.14 - r]].map(([u, d]) => new THREE.Vector2(u, d)));
  o.planta('macizo', baldosa, [0.05, 0.146], { tono: 0x3e3e41, metal: 0.2, aspero: 0.3 }, 1);
  const plantas: [Tramo, Tramo][] = [[[0.32, Y(624)], [Y(624), Y(580)]], [[Y(580), Y(364)], [Y(364), Y(320)]], [[Y(320), Y(110)], [Y(110), ALTO]]];
  for (const [i, [y, banda]] of plantas.entries()) {
    cristalera(o, curva, y);
    if (i) salita(o, curva, y, 80 + i, i === 1 ? 0.9 : 0.55);
    else relojeria(o, curva, [0.1, y[1]]);
    faja(o, curva, banda, i === 2 ? 0.24 : 0.18, i < 2);
    if (i) for (const h of [0.95, 0.12]) moldura(o, curva, curvo([0.17, y[0] + h], [0.17, y[0] + h + 0.05], 0.03, 3), h > 0.5 ? LISO : BRONCE);
    o.foco((c0 + c1) / 2 + 0.3, y[0] + 1.5, 1, CALOR, i ? 1.4 : 4);
  }
  // Antepechos de hierro en los pisos de arriba.
  const { n: palos, w, en } = repartir(curva, BASTO ? 0.32 : 0.16);
  for (const y of [plantas[1][0][0], plantas[2][0][0]]) for (let i = 0; i <= palos; i++) {
    const p = en(i * w);
    const pon = (h: number, s: number) => v(p.u - Math.sin(p.g) * s, y + h, p.d + Math.cos(p.g) * s);
    o.tubo(i % 2 ? [pon(0.15, 0.17), pon(0.45, 0.24), pon(0.7, 0.15), pon(0.95, 0.17)] : [pon(0.15, 0.17), pon(0.95, 0.17)], 0.01, i % 2 ? BRONCE : HIERRO, { lados: 4, pasos: i % 2 ? 7 : 1, recto: i % 2 === 0 });
  }
  moldura(o, curva, [[0.12, 0], [0.12, 0.2], ...curvo([0.1, 0.22], [0.02, 0.32], -0.02, 3), [-0.12, 0.34]], LISO);
  for (const u of [c0 + r + 0.6, c1 - 0.9]) hojaViva(o, v(u, Y(624) - 0.5, 0.17), v(0, 1, 0.2), v(0, 0, 1), 0.6, 0.24, BRONCE, 0.7);
  letrero(o, 'reloj', c1 - 0.05, Y(500), RELOJ, 0xffc684);
  cresteria(o, [c0 + r, c1 - 0.2], ALTO, 0.1);
}

export function enfrente(o: Obra) {
  conFinura(o, () => {
    esquina(o);
    hotel(o);
    ventanales(o);
    mirador(o);
  });
}
