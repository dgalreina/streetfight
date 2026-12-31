/**
 * Los letreros de las tiendas, sin letras (30-12-2026: colgaban todos del mismo óvalo y de lejos solo se veía una ristra de círculos). El dibujo
 * lo pone cada tienda; aquí, de qué va colgado: banderola, placa sobre la puerta, dibujo suelto, escudo de bronce o reloj.
 */
import * as THREE from 'three/webgpu';
import { v, type Acabado, type Obra } from './obra';
import { BASTO, bola, BRONCE, curvo, HIERRO, hojear, latigo, lirio, LUZ, moldura, NACAR, ORO, PAVON, rizo, rotulo, trozos, type Neon, type Par } from './rico';

export type Letrero = 'ovalo' | 'banderola' | 'placa' | 'suelto' | 'escudo' | 'reloj' | 'nada';

const FONDO: Acabado = { tono: 0x1f2a34, metal: 0.45, aspero: 0.22 };
/** Pone de canto a la calle lo que se dibuja de frente: x pasa a ser lo que sale de la pared. */
const DE_CANTO = new THREE.Matrix4().makeBasis(v(0, 0, 1), v(0, 1, 0), v(1, 0, 0));

/** Traza el dibujo de la tienda: con su neón o, si se da `como`, del mismo metal. */
function dibujar(o: Obra, neon: Neon, pone: (a: number, b: number) => THREE.Vector3, talla: number, como?: Acabado, grueso = 1) {
  neon((puntos, tono, g = 0.012) => o.tubo(puntos.map(([a, b]) => pone(a * talla, b * talla)), g * grueso, como ?? { tono, brillo: 2.7 }, { lados: 4, pasos: puntos.length * (BASTO ? 5 : 4) }));
}

/** El brazo de hierro que lo sujeta a la pared, con su látigo por debajo. */
function brazo(o: Obra, u: number, y: number, d: number, largo = 0.9) {
  o.tubo([v(u, y - 0.04, 0), v(u, y + 0.05, d * 0.5), v(u, y, d), v(u, y + 0.09, d + 0.13)], (t) => 0.03 - t * 0.012, HIERRO, { lados: 6, pasos: 14 });
  rizo(o, latigo([0.02, y - 0.62], 1.25, largo, -0.5, 6.5, 14), 0.018, BRONCE, (a, b) => v(u, b, a));
  bola(o, v(u, y + 0.1, d + 0.14), 0.035, ORO, 'macizo', 8);
}

const formaBanderola: Par[] = [[0, -1.2], [0.1, -1.02], [0.27, -0.9], [0.3, -0.7], [0.27, 0], [0.31, 0.62], [0.25, 0.84], [0.1, 0.9], [0, 1.04], [-0.1, 0.9], [-0.25, 0.84], [-0.31, 0.62], [-0.27, 0], [-0.3, -0.7], [-0.27, -0.9], [-0.1, -1.02]];
/** Alta y estrecha, de esmalte: el dibujo arriba y un tallo de luz que baja. */
function banderola(o: Obra, u: number, y: number, d: number, neon: Neon, luz: number) {
  const pone = (a: number, b: number, s = 0) => v(u + s, y + b, d + a);
  const curva = new THREE.CatmullRomCurve3(formaBanderola.map(([a, b]) => v(a, b, 0)), true, 'centripetal').getPoints(trozos(48, 28));
  const hoja = new THREE.ExtrudeGeometry(new THREE.Shape(curva.map((q) => new THREE.Vector2(q.x, q.y))), { depth: 0.05, bevelEnabled: false });
  o.poner('macizo', hoja, FONDO, DE_CANTO.clone().setPosition(u - 0.025, y, d));
  o.tubo(curva.slice(0, -1).map((q) => pone(q.x, q.y)), 0.036, BRONCE, { lados: 6, pasos: 48, cerrado: true });
  for (const s of [-1, 1]) {
    dibujar(o, neon, (a, b) => pone(s * a, 0.36 + b, s * 0.045), 0.62);
    const tallo = latigo([0, -1.02], 1.75, 0.95, -1.6, 2.6, 10);
    o.tubo(tallo.map(([a, b]) => pone(s * a, b, s * 0.045)), 0.013, { tono: luz, brillo: 2.2 }, { lados: 4, pasos: 20 });
    for (const [i, k] of [3, 6].entries()) {
      const [a, b] = tallo[k];
      const l = i ? -1 : 1;
      o.tubo([[a, b], [a + l * 0.09, b + 0.09], [a + l * 0.13, b + 0.21], [a + l * 0.05, b + 0.14], [a, b]].map(([p, q]) => pone(s * p, q, s * 0.045)), 0.009, { tono: luz, brillo: 1.8 }, { lados: 4, pasos: 14 });
    }
  }
  for (const k of [-1, 1]) o.tubo([pone(k * 0.16, 1.14), pone(k * 0.17, 0.86)], 0.011, HIERRO, { lados: 4, pasos: 1, recto: true });
  brazo(o, u, y + 1.14, d + 0.2);
  o.foco(u, y, d + 0.5, luz, 1.6);
}

/** Una cartela de bronce encima de la puerta, de cara a la calle: de lejos casi no se ve. */
function placa(o: Obra, u: number, y: number, d: number, neon: Neon) {
  const medio: Par[] = [[0, -0.36], [0.5, -0.34], [0.74, -0.24], [0.98, -0.1], [1.12, 0.06], [0.96, 0.14], [0.78, 0.2], [0.52, 0.33], [0.24, 0.36], [0, 0.44]];
  const linea = [...medio, ...medio.slice(1, -1).reverse().map(([a, b]) => [-a, b] as const)];
  const curva = new THREE.CatmullRomCurve3(linea.map(([a, b]) => v(a, b, 0)), true, 'centripetal').getPoints(trozos(56, 30));
  o.poner('macizo', new THREE.ExtrudeGeometry(new THREE.Shape(curva.map((q) => new THREE.Vector2(q.x, q.y))), { depth: 0.07, bevelEnabled: false }).translate(u, y, d - 0.07), FONDO);
  o.tubo(curva.slice(0, -1).map((q) => v(u + q.x, y + q.y, d)), 0.03, BRONCE, { lados: 6, pasos: 60, cerrado: true });
  dibujar(o, neon, (a, b) => v(u + a, y + b, d + 0.035), 0.5);
  for (const s of [-1, 1]) {
    const c = latigo([0.34, -0.16], 0.25, 0.8, 0.8, 9, 12).map(([a, b]) => [u + s * a, y + b] as const);
    rizo(o, c, 0.013, ORO, (a, b) => v(a, b, d + 0.02), 5);
    hojear(o, c, (a, b) => v(a, b, d + 0.03), 3, 0.15, [NACAR, BRONCE]);
  }
  lirio(o, v(u, y + 0.44, d + 0.02), v(0, 0.5, 1), 0.13);
  // La alumbran desde arriba dos tulipas pequeñas.
  for (const s of [-1, 1]) {
    o.tubo([v(u + s * 0.5, y + 0.42, d - 0.06), v(u + s * 0.52, y + 0.66, d + 0.08), v(u + s * 0.52, y + 0.6, d + 0.2)], 0.012, HIERRO, { lados: 5, pasos: 10 });
    bola(o, v(u + s * 0.52, y + 0.55, d + 0.21), 0.045, { ...LUZ, brillo: 2.6 }, 'macizo', 8);
  }
  o.foco(u, y + 0.5, d + 0.35, 0xffcd98, 1.2);
}

/** Solo el dibujo, grande y sin marco, colgado de dos hilos. */
function suelto(o: Obra, u: number, y: number, d: number, neon: Neon, luz: number) {
  const talla = 1.3;
  dibujar(o, neon, (a, b) => v(u, y + b, d + a), talla, undefined, 1.9);
  // Por detrás, el mismo trazo en hierro: es lo que se ve de lado.
  dibujar(o, neon, (a, b) => v(u + 0.05, y + b, d + a), talla, HIERRO, 1.5);
  dibujar(o, neon, (a, b) => v(u - 0.05, y + b, d + a), talla, HIERRO, 1.5);
  for (const k of [-0.2, 0.2]) o.tubo([v(u, y + 1.02, d + k), v(u, y + 0.42, d + k * 0.6)], 0.008, HIERRO, { lados: 4, pasos: 1, recto: true });
  brazo(o, u, y + 1.02, d + 0.18);
  o.foco(u, y, d + 0.5, luz, 2, true);
}

/** Una hoja de bronce calada, con el dibujo en oro y sin neón: solo la alumbra su farolillo. */
function escudo(o: Obra, u: number, y: number, d: number, neon: Neon) {
  const medio: Par[] = [[0, -0.72], [0.16, -0.5], [0.42, -0.28], [0.52, 0.08], [0.4, 0.4], [0.2, 0.46], [0, 0.36]];
  const linea = [...medio, ...medio.slice(1, -1).reverse().map(([a, b]) => [-a, b] as const)];
  const curva = new THREE.CatmullRomCurve3(linea.map(([a, b]) => v(a, b, 0)), true, 'centripetal').getPoints(trozos(40, 24));
  const hoja = new THREE.ExtrudeGeometry(new THREE.Shape(curva.map((q) => new THREE.Vector2(q.x, q.y))), { depth: 0.036, bevelEnabled: false });
  o.poner('macizo', hoja, { tono: 0x2c2a28, metal: 0.8, aspero: 0.32 }, DE_CANTO.clone().setPosition(u - 0.018, y, d));
  o.tubo(curva.slice(0, -1).map((q) => v(u, y + q.y, d + q.x)), 0.03, BRONCE, { lados: 6, pasos: 44, cerrado: true });
  for (const s of [-1, 1]) dibujar(o, neon, (a, b) => v(u + s * 0.035, y + b - 0.04, d + s * a), 0.72, { tono: 0xe0b878, metal: 0.55, aspero: 0.25, brillo: 0.45 }, 1.3);
  for (const k of [-0.2, 0.2]) o.tubo([v(u, y + 0.82, d + k), v(u, y + 0.45, d + k)], 0.01, HIERRO, { lados: 4, pasos: 1, recto: true });
  brazo(o, u, y + 0.82, d + 0.2, 0.75);
  bola(o, v(u, y + 0.66, d), 0.06, { ...LUZ, brillo: 3 }, 'macizo', 8);
  o.foco(u, y + 0.5, d + 0.3, 0xffcd98, 1.4);
}

/** El reloj de la relojería, de verdad y de dos caras. Marca las once menos diez. */
function reloj(o: Obra, u: number, y: number, d: number) {
  const r = 0.46;
  o.poner('macizo', new THREE.CylinderGeometry(r + 0.05, r + 0.05, 0.2, trozos(36, 18)).rotateZ(Math.PI / 2).translate(u, y, d), PAVON);
  for (const s of [-1, 1]) {
    const x = u + s * 0.105;
    o.poner('macizo', new THREE.CircleGeometry(r, trozos(36, 18)).rotateY((s * Math.PI) / 2).translate(x, y, d), { tono: 0xffdcae, brillo: 1.5 });
    o.poner('macizo', new THREE.TorusGeometry(r + 0.03, 0.035, trozos(8, 4), trozos(40, 18)).rotateY(Math.PI / 2).translate(x, y, d), ORO);
    const en = (g: number, l: number) => v(x + s * 0.015, y + Math.cos(g) * l, d + s * -Math.sin(g) * l);
    for (let i = 0; i < 12; i++) o.tubo([en((i / 6) * Math.PI, r * 0.8), en((i / 6) * Math.PI, r * (i % 3 ? 0.9 : 0.95))], i % 3 ? 0.009 : 0.016, HIERRO, { lados: 4, pasos: 1, recto: true });
    for (const [g, l, w] of [[(10.83 / 6) * Math.PI, r * 0.52, 0.018], [(50 / 30) * Math.PI, r * 0.76, 0.012]]) o.tubo([en(g + Math.PI, l * 0.2), en(g, l)], (t) => w * (1.2 - t * 0.7), HIERRO, { lados: 4, pasos: 3, recto: true });
    bola(o, en(0, 0), 0.028, ORO, 'macizo', 8);
  }
  // La corona y el colgante.
  moldura(o, [[u - 0.09, d - 0.3], [u - 0.09, d + 0.3], [u + 0.09, d + 0.3], [u + 0.09, d - 0.3]], [[0, y + r - 0.02], ...curvo([0.04, y + r + 0.02], [-0.05, y + r + 0.16], -0.03, 3), [-0.09, y + r + 0.18]], BRONCE, { cerrado: true });
  for (const s of [-1, 1]) rizo(o, latigo([0, y - r - 0.08], Math.PI / 2 - s * 1.75, 0.55, s * 2, s * 11, 10), 0.015, BRONCE, (a, b) => v(u, b, d + a), 5);
  o.tubo([v(u, y + r + 0.36, d), v(u, y + r + 0.12, d)], 0.02, HIERRO, { lados: 5, pasos: 1, recto: true });
  brazo(o, u, y + r + 0.36, d);
  o.foco(u, y, d + 0.4, 0xffcd98, 2);
}

/** `u` es la pared de la que cuelga; `centro`, el medio de la tienda, y `cornisa`, a qué altura acaba, para las placas. */
export function letrero(o: Obra, cual: Letrero, u: number, y: number, neon: Neon, luz: number, centro = u, cornisa = y) {
  if (cual === 'ovalo') rotulo(o, u, y, 0.95, neon, luz);
  else if (cual === 'banderola') banderola(o, u, y, 0.62, neon, luz);
  else if (cual === 'placa') placa(o, centro, cornisa, 0.46, neon);
  else if (cual === 'suelto') suelto(o, u, y, 0.85, neon, luz);
  else if (cual === 'escudo') escudo(o, u, y, 0.8, neon);
  else if (cual === 'reloj') reloj(o, u, y, 0.8);
}
