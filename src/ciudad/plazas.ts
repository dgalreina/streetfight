/** Lo de las dos plazas: la tarima de la primera, hecha quiosco; los estrados con sus escaleras y el pedestal de la segunda. Miden lo mismo que sus bloques: se sube y se anda por ellos. */
import * as THREE from 'three/webgpu';
import { redondo } from './fachadas';
import { v, type Acabado, type Obra } from './obra';
import { armilar, BASTO, bola, BRONCE, conFinura, curvo, HIERRO, latigo, lirio, LUZ, moldura, ORO, PAVON, rizo, torno, trozos, type Par } from './rico';

const LOSA: Acabado = { tono: 0x6c6862, aspero: 0.3 };
const HORMIGON: Acabado = { tono: 0x7d7770, aspero: 0.42 };
const CALOR = 0xffcd98;

/** El macizo: losa pulida arriba, canto de oro y una raya de luz bajo el vuelo. */
export const estrado = (o: Obra, w: number, f: number, alto: number) => conFinura(o, () => {
  const planta = (k: number) => redondo([-w / 2 + k, w / 2 - k], [-f / 2 + k, f / 2 - k], 0.06);
  o.planta('macizo', planta(0.03), [0, alto - 0.06], HORMIGON, 2);
  o.planta('macizo', planta(0), [alto - 0.06, alto], LOSA, 2);
  const borde = planta(0.01).getPoints(2).map((q) => v(q.x, alto - 0.075, q.y));
  o.tubo(borde, 0.011, alto > 0.5 ? { ...LUZ, brillo: 2.6 } : ORO, { lados: 4, pasos: borde.length * 2, cerrado: true });
  if (alto < 0.9 || Math.min(w, f) < 2) return;
  // En lo grande, un dibujo de latón en el suelo y paneles en los costados.
  for (const [r, g] of [[0.36, 0.02], [0.3, 0.012]]) o.poner('macizo', new THREE.RingGeometry(Math.min(w, f) * r - g, Math.min(w, f) * r + g, trozos(48, 24)).rotateX(-Math.PI / 2).translate(0, alto + 0.004, 0), ORO);
  for (const s of [-1, 1]) for (const [largo, otro, gira] of [[w, f, false], [f, w, true]] as const) {
    const n = Math.max(1, Math.round(largo / 1.4));
    for (let i = 0; i < n; i++) {
      const u = -largo / 2 + ((i + 0.5) * largo) / n;
      const pone = (a: number, b: number) => (gira ? v((s * otro) / 2, b, u + a) : v(u + a, b, (s * otro) / 2));
      for (const k of [-1, 1]) rizo(o, latigo([0, 0], 1.3, alto * 0.7, -0.6 / alto, -5 / alto, 9).map(([a, b]) => [k * a, alto * 0.14 + b] as const), 0.014, BRONCE, pone, 4);
    }
  }
  for (const [x, z] of [[w / 2 + 0.4, 0], [-w / 2 - 0.4, 0], [0, f / 2 + 0.4], [0, -f / 2 - 0.4]]) o.foco(x, alto * 0.7, z, CALOR, 1.6);
});

/** Quiosco de hierro y cristal sobre la tarima: ocho columnas de tallo, un anillo calado y la cúpula en gajos. */
export const quiosco = (o: Obra, w: number, f: number, piso: number) => conFinura(o, () => {
  const r = Math.min(w, f) / 2 - 0.35;
  const [cae, sube] = [piso + 3.5, piso + 6.1];
  const casco: Par[] = [[r * 1.12, cae], [r * 1.02, cae + 0.35], [r * 0.86, cae + 1.0], [r * 0.55, cae + 1.75], [r * 0.2, sube - 0.12], [0.1, sube]];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const g = ((i + 0.5) / n) * 2 * Math.PI;
    const [c, s] = [Math.cos(g), Math.sin(g)];
    const p = v(c * r, piso, s * r);
    torno(o, [[0.1, 3.5], [0.11, 3.42], [0.06, 3.2], [0.05, 0.6], [0.1, 0.3], [0.13, 0.1], [0.15, 0]], PAVON, p, 12);
    torno(o, [[0.062, 0.66], [0.075, 0.62], [0.062, 0.58]], ORO, p, 12);
    o.tope(p.x, p.z, 0.13, cae);
    // De cada columna salen dos ramas que hacen el arco con la vecina.
    for (const k of [-1, 1]) {
      const pone = (a: number, b: number) => { const q = g + (k * a) / r; return v(Math.cos(q) * r, piso + b, Math.sin(q) * r); };
      rizo(o, latigo([0, 2.1], 1.45, 1.75, -0.35, -1.3, 10), 0.026, BRONCE, pone, 5, false);
      rizo(o, latigo([0, 2.5], 1.0, 0.8, 1, 7, 9), 0.016, ORO, pone, 4);
    }
    lirio(o, v(c * (r + 0.1), piso + 3.15, s * (r + 0.1)), v(c, 0.2, s), 0.2);
    o.tubo(casco.map(([a, b]) => v(c * a, b, s * a)), 0.035, i % 2 ? PAVON : ORO, { lados: 6, pasos: 14 });
  }
  const vidrio = new THREE.LatheGeometry([...casco].reverse().map(([a, b]) => new THREE.Vector2(a, b)), trozos(32, 16));
  o.poner('cristal', vidrio, { tono: 0xffffff, brillo: 0.12 });
  const rueda = (radio: number): Par[] => Array.from({ length: trozos(40, 20) }, (_, i, g = -(i / trozos(40, 20)) * 2 * Math.PI) => [Math.cos(g) * radio, Math.sin(g) * radio] as const);
  moldura(o, rueda(r), [[-0.1, cae - 0.12], [0.04, cae - 0.12], ...curvo([0.06, cae - 0.1], [r * 0.12, cae - 0.02], 0.04, 3), [r * 0.12, cae + 0.05], [-0.1, cae + 0.05]], PAVON, { cerrado: true });
  moldura(o, rueda(r), curvo([0.0, cae - 0.15], [0.05, cae - 0.15], 0.03, 2), { ...LUZ, brillo: 3 }, { cerrado: true });
  for (const [a, b] of casco.slice(2, 5)) o.poner('macizo', new THREE.TorusGeometry(a, 0.022, 5, trozos(40, 20)).rotateX(Math.PI / 2).translate(0, b, 0), HIERRO);
  torno(o, [[0, 1.5], [0.02, 1.1], [0.09, 0.9], [0.03, 0.75], [0.06, 0.3], [0.17, 0.12], [0.18, 0]], ORO, v(0, sube, 0), 12);
  // La lámpara de en medio, colgada alta: por debajo se pasa.
  o.tubo([v(0, sube, 0), v(0, piso + 4.2, 0)], 0.016, HIERRO, { lados: 4, pasos: 1, recto: true });
  torno(o, [[0.1, 0.5], [0.42, 0.24], [0.5, 0.05], [0.4, -0.1], [0, -0.2]], { tono: 0xffd8a0, brillo: 3.4 }, v(0, piso + 3.75, 0), 20);
  for (let i = 0; i < (BASTO ? 8 : 16); i++) bola(o, v(Math.cos((i / (BASTO ? 8 : 16)) * 6.283) * r * 1.13, cae - 0.1, Math.sin((i / (BASTO ? 8 : 16)) * 6.283) * r * 1.13), 0.05, { ...LUZ, brillo: 4 }, 'macizo', 7);
  o.foco(0, piso + 3.2, 0, CALOR, 16, true);
});

/** La esfera armilar grande que corona el pedestal de la segunda plaza. */
export const monumento = (o: Obra, alto: number) => conFinura(o, () => {
  torno(o, [[0.62, 0.42], [0.66, 0.36], [0.6, 0.3], [0.66, 0.1], [0.74, 0.04], [0.74, 0]], PAVON, v(0, alto, 0), 32);
  torno(o, [[0.605, 0.3], [0.62, 0.27], [0.61, 0.24]], ORO, v(0, alto, 0), 32);
  torno(o, [[0, 0.42], [0.62, 0.42]], LOSA, v(0, alto, 0), 32);
  armilar(o, v(0, alto + 0.42, 0), 0.95);
  o.tope(0, 0, 0.74, alto + 2.4);
  o.foco(0, alto + 2, 0, 0xffd9a0, 12, true);
});
