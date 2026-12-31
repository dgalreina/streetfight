/**
 * El taller de lámparas y vidrieras: la casa que se ve detrás de Sofi en la entrada (31-12-2026; antes salía ahí una relojería, sacada al azar).
 * Las vidrieras de verdad, con sus plomos, las dibuja blender/vitrales.mjs; aquí, el hierro, el bronce y el taller por dentro. A la izquierda queda lo
 * que ve esa cámara: la vidriera del lago, el banco de trabajo y la lámpara del escaparate. Por abajo, que es donde está ella, todo va oscuro y en calma.
 */
import * as THREE from 'three/webgpu';
import { repartir as medir } from './enfrente';
import { giro, laca, lamina, mas, palo, sitio, taza, trazos, type Oficio } from './escaparates';
import { FONDO, sala, type Local } from './interiores';
import { VITRALES } from './materiales';
import { v, type Acabado, type Obra } from './obra';
import { BASTO, bola, BRONCE, curvo, HIERRO, hojaViva, hojear, latigo, LATON, moldura, ORO, rizo, torno, trozos, VIDRIO, volado, type Par, type Tramo } from './rico';

type Trozo = readonly number[];
const VERDIN: Acabado = { tono: 0x5a5236, metal: 0.8, aspero: 0.34 };
const CREMA = 0xffdfae;
/** Puntos de los látigos de fuera: en el móvil, que luego los simplifica, más, para que no se quiebren. */
const SUAVE = BASTO ? 26 : 16;
/** Las maderas y el bronce del taller, oscuros: con la luz cálida encima, los de siempre se ponían naranjas. */
const MADERA: Acabado = { tono: 0x33221a, aspero: 0.34 };
export const BRONCE_OSCURO: Acabado = { tono: 0x4c3c2c, metal: 0.9, aspero: 0.28 };
const AZULEJO: Acabado = { tono: 0x16283a, metal: 0.35, aspero: 0.14 };

/** Una pantalla de vidrio emplomado: `perfil` va de la corona al borde (radio y altura, de 0 a 1) y el dibujo le da la vuelta `veces`. */
function pantalla(o: Obra, p: THREE.Vector3, r: number, h: number, trozo: Trozo, brillo: number, perfil: readonly Par[], { veces = 2, ondas = 0, hasta = 1 } = {}) {
  const paso = trozos(14, 7);
  const n = Math.round(paso * veces * hasta);
  const curva = new THREE.CatmullRomCurve3(perfil.map(([a, b]) => v(a * r, b * h)), false, 'centripetal').getPoints(trozos(9, 5));
  const largo = curva.map((_, i) => curva.slice(0, i).reduce((s, q, k) => s + q.distanceTo(curva[k + 1]), 0));
  const [x, y, w, a] = trozo;
  for (const dentro of [false, true]) {
    const [s, normales, uvs]: number[][] = [[], [], []];
    const punto = (i: number, k: number, j: number) => {
      const g = ((i + k) / (paso * veces)) * 2 * Math.PI + 0.4;
      const [q, t] = [curva[j], largo[j] / largo.at(-1)!];
      const [antes, luego] = [curva[Math.max(0, j - 1)], curva[Math.min(curva.length - 1, j + 1)]];
      const l = Math.hypot(luego.x - antes.x, luego.y - antes.y) || 1;
      const [nr, ny] = [-(luego.y - antes.y) / l, (luego.x - antes.x) / l].map((c) => (dentro ? -c : c));
      const radio = Math.max(0.01, q.x - (dentro ? 0.012 : 0));
      const cae = t * t * t * ondas * h * Math.abs(Math.sin(g * veces * 2));
      s.push(p.x + Math.cos(g) * radio, p.y + q.y - cae, p.z + Math.sin(g) * radio);
      normales.push(Math.cos(g) * nr, ny, Math.sin(g) * nr);
      uvs.push(x + (((i % paso) + k) / paso) * w, 1 - y - t * a);
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < curva.length - 1; j++) for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) punto(i, di, j + dj);
    const forma = new THREE.BufferGeometry();
    forma.setAttribute('position', new THREE.Float32BufferAttribute(s, 3));
    forma.setAttribute('normal', new THREE.Float32BufferAttribute(normales, 3));
    forma.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    // Por dentro, el mismo vidrio, con la bombilla más cerca.
    o.poner('vitral', forma, { tono: dentro ? 0xffecd0 : 0xffffff, brillo: brillo * (dentro ? 1.55 : 1) });
  }
  const [arriba, abajo] = [curva[0], curva.at(-1)!];
  torno(o, [[0, 0.075], [0.012, 0.06], [arriba.x * 0.6, 0.04], [arriba.x + 0.012, 0.008], [arriba.x + 0.012, -0.012]], BRONCE, v(p.x, p.y + arriba.y, p.z), 14);
  if (!ondas && hasta === 1) o.poner('macizo', new THREE.TorusGeometry(abajo.x, 0.009, 4, trozos(32, 16)).rotateX(Math.PI / 2).translate(p.x, p.y + abajo.y, p.z), BRONCE);
}
const CUPULA: Par[] = [[0.12, 1], [0.42, 0.93], [0.76, 0.66], [0.95, 0.3], [1, 0]];
const CONO: Par[] = [[0.13, 1], [0.4, 0.78], [0.72, 0.46], [0.98, 0.14], [1, 0]];
const SETA: Par[] = [[0.14, 1], [0.6, 0.94], [0.94, 0.62], [1.02, 0.28], [0.94, 0]];
const { glicina, libelula, amapola } = VITRALES;
const CLASES = [{ trozo: glicina, perfil: SETA, ondas: 0.28 }, { trozo: libelula, perfil: CONO, ondas: 0 }, { trozo: amapola, perfil: CUPULA, ondas: 0 }] as const;

/** Colgada del techo, de tres cadenas que se juntan arriba. `y` es el borde. */
function colgada({ o, alto, f }: Local, u: number, y: number, d: number, r: number, cual: number) {
  const { trozo, perfil, ondas } = CLASES[cual];
  const h = r * 0.95;
  pantalla(o, v(u, y, d), r, h, trozo, 1.25 * f, perfil, { ondas });
  palo(o, v(u, alto - 0.04, d), v(u, y + h + 0.06, d), 0.009, BRONCE);
  torno(o, [[0.012, 0.09], [0.05, 0.06], [0.03, 0.02], [0.055, 0]], BRONCE, v(u, alto - 0.13, d), 12);
  for (const s of [-1, 1]) rizo(o, latigo([0, 0.02], Math.PI / 2 - s * 1.1, r * 1.1, s * 4, -s * 14, 10).map(([a, b]) => [u + a, y + h + 0.08 + b] as const), 0.009, BRONCE, (a, b) => v(a, b, d), 4);
}

/** De mesa: el pie es un tronco de bronce que se abre en raíces y, arriba, en ramas que sujetan la pantalla. */
function deMesa(o: Obra, p: THREE.Vector3, r: number, alto: number, cual: number, f: number) {
  const { trozo, perfil, ondas } = CLASES[cual];
  const [h, n] = [r * 0.85, 6];
  const cuello = alto - h * 0.75;
  for (let i = 0; i < n; i++) {
    const g = (i / n) * 2 * Math.PI + 0.3;
    const en = (radio: number, y: number, tuerce: number) => mas(p, Math.cos(g + tuerce) * radio, y, Math.sin(g + tuerce) * radio);
    o.tubo([en(r * 0.62, 0.012, 0), en(r * 0.36, 0.035, 0.15), en(r * 0.13, alto * 0.16, 0.5), en(r * 0.075, cuello * 0.6, 1.2), en(r * 0.1, cuello * 0.88, 1.7), en(r * 0.46, cuello + h * 0.12, 2)], (t) => r * (0.085 - 0.05 * t), VERDIN, { lados: 5, pasos: 18 });
  }
  torno(o, [[0, 0.03], [r * 0.5, 0.022], [r * 0.66, 0.008], [r * 0.66, 0]], VERDIN, p, 20);
  pantalla(o, mas(p, 0, alto - h), r, h, trozo, 1.2 * f, perfil, { ondas });
}

/** Una vidriera con su marco de bronce, de esquinas redondas por arriba. */
function vidrieraGrande(o: Obra, [a, b]: Tramo, [y0, y1]: Tramo, d: number, brillo: number) {
  const [r, n] = [(b - a) * 0.34, trozos(12, 7)];
  const arco = (cx: number, desde: number, hasta: number): Par[] => Array.from({ length: n + 1 }, (_, i, g = desde + ((hasta - desde) * i) / n) => [cx + Math.cos(g) * r, y1 - r * 0.8 + Math.sin(g) * r * 0.8]);
  const contorno: Par[] = [[a, y0], ...arco(a + r, Math.PI, Math.PI / 2), ...arco(b - r, Math.PI / 2, 0), [b, y0]];
  const forma = new THREE.ShapeGeometry(new THREE.Shape(contorno.map(([x, y]) => new THREE.Vector2(x, y))));
  const { position, uv } = forma.attributes;
  const [tx, ty, tw, th] = VITRALES.lago;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, tx + ((position.getX(i) - a) / (b - a)) * tw, 1 - ty - ((y1 - position.getY(i)) / (y1 - y0)) * th);
  o.poner('vitral', forma.translate(0, 0, d), { tono: 0xffffff, brillo });
  const marco = { alzado: true, cerrado: true };
  moldura(o, contorno, [[-0.02, d], [-0.02, d + 0.05], ...curvo([0, d + 0.07], [0.07, d + 0.08], 0.025, 4), [0.1, d + 0.05], [0.1, d]], BRONCE_OSCURO, marco);
  moldura(o, contorno, curvo([-0.015, d + 0.055], [0.015, d + 0.06], 0.014, 2), ORO, marco);
  // En los hombros, hierro que se enrosca hacia fuera.
  for (const s of [-1, 1]) {
    const de = (g: number, l: number, k0: number, k1: number, y: number) => latigo([0, 0], g, l, k0, k1, 14).map(([p, q]) => [(s < 0 ? a : b) + s * (p + 0.1), y + q] as const);
    const largo = de(1.45, 1.5, 0.5, -9, y0 + 0.9);
    rizo(o, largo, 0.018, BRONCE, (p, q) => v(p, q, d + 0.05), 5);
    hojear(o, largo, (p, q) => v(p, q, d + 0.06), 4, 0.17, [BRONCE, ORO]);
    rizo(o, de(1.7, 0.95, -0.6, 11, y0 + 0.3), 0.014, BRONCE, (p, q) => v(p, q, d + 0.05), 4);
  }
}

/** Hojas de vidrio sin cortar, de canto en su mueble: cada una asoma lo que quiere. */
function hojasDeVidrio({ o, f, azar }: Local, [a, b]: Tramo, y: number, alto: number, d: number) {
  const n = Math.round((b - a) / (BASTO ? 0.13 : 0.085));
  const [x, ty, w, h] = VITRALES.muestras;
  for (let i = 0; i < n; i++) {
    const [ancho, sube, k] = [((b - a) / n) * 0.8, alto * (0.55 + azar() * 0.45), Math.floor(azar() * 8)];
    lamina(o, ancho, sube, [x + (k + 0.1) * (w / 8), ty, (w / 8) * 0.5, h * 0.9], 0.42 * f, sitio(a + ((i + 0.5) * (b - a)) / n, y + sube / 2, d, (azar() - 0.5) * 0.5, -0.05), 'vitral');
  }
}

const interior: Oficio['interior'] = (o, tramo, alto, semilla, luz) => sala(o, tramo, alto, semilla, luz, {
  sinTira: true, zocalo: MADERA, pared: 0x15222f, suelo: laca(0x3a2a22, 0.14), techo: 0x1c1a1c, luz: 0xffc27c, fuerza: 0.5,
  mas: [[tramo[0] + 0.35, 2.1, -1, 0xffb868, 2.6], [tramo[0] + 1.8, 1.55, -1.1, 0xffc888, 3.4], [tramo[0] + 3.2, 2, -0.9, 0xffb868, 3.4], [tramo[0] + 1.7, 2.2, -2.1, 0x88a8e8, 2]],
}, (l) => {
  const { u0, u1, f, azar } = l;
  const arriba = Math.min(alto - 0.32, 3.62);
  // Al fondo, la vidriera acabada, en su bastidor.
  const [va, vb]: Tramo = [u0 + 0.66, u0 + 0.66 + (arriba - 0.98) * 0.842];
  vidrieraGrande(o, [va, vb], [0.98, arriba], -FONDO + 0.04, 1.2 * f);
  // Debajo, el mueble de los vidrios.
  o.caja('macizo', [u0 + 0.05, vb + 0.35], [0.04, 0.16], [-FONDO, -FONDO + 0.42], MADERA);
  o.caja('macizo', [u0 + 0.05, vb + 0.35], [0.8, 0.86], [-FONDO, -FONDO + 0.46], MADERA);
  for (let i = 0; i <= 5; i++) { const u = u0 + 0.08 + (i * (vb + 0.29 - u0)) / 5; o.caja('macizo', [u - 0.02, u + 0.02], [0.1, 0.82], [-FONDO, -FONDO + 0.42], MADERA); }
  hojasDeVidrio(l, [u0 + 0.12, vb + 0.3], 0.16, 0.6, -FONDO + 0.3);
  // En el rincón, apoyados, dos paños estrechos ya emplomados, uno más alto que otro.
  for (const [x, ancho, h, [tx, ty, tw, th], corta] of [[0.15, 0.19, 1.2, VITRALES.puerta, 0.26], [0.36, 0.17, 0.72, VITRALES.orilla, 0.34]] as const) {
    lamina(o, ancho, h, [tx, ty, tw * corta, th], 0.42 * f, sitio(u0 + x, 0.88 + h / 2, -FONDO + 0.2, 0.12, -0.08), 'vitral');
    for (const s of [-1, 1]) palo(o, v(u0 + x + s * ancho * 0.52, 0.87, -FONDO + 0.25), v(u0 + x + s * ancho * 0.52, 0.89 + h, -FONDO + 0.16), 0.01, BRONCE_OSCURO);
  }

  // El banco: tablero grueso, patas torneadas y, encima, la última lámpara, ya en su pie.
  const [bu, bd, by] = [u0 + 1.95, -1.3, 0.92];
  o.caja('macizo', [bu - 1.05, bu + 1.05], [by - 0.07, by], [bd - 0.38, bd + 0.38], { ...MADERA, tono: 0x4c3422 });
  o.caja('macizo', [bu - 0.98, bu + 0.98], [by - 0.2, by - 0.07], [bd - 0.32, bd + 0.32], MADERA);
  for (const x of [-0.92, 0.92]) for (const z of [-0.28, 0.28]) torno(o, [[0.05, by - 0.2], [0.035, 0.6], [0.055, 0.45], [0.03, 0.2], [0.045, 0.04], [0.04, 0]], MADERA, v(bu + x, 0.04, bd + z), 10);
  deMesa(o, v(bu - 0.72, by, bd), 0.25, 0.62, 2, 0.8 * f);
  // El cartón con el dibujo, los trozos ya cortados y los botes.
  o.caja('macizo', [bu - 0.1, bu + 0.5], [by, by + 0.005], [bd - 0.28, bd + 0.24], { tono: 0xd8c8a4, aspero: 0.9, brillo: 0.1 * f });
  const [mx, my, mw, mh] = VITRALES.muestras;
  for (let i = 0; i < (BASTO ? 10 : 22); i++) lamina(o, 0.05 + azar() * 0.05, 0.05 + azar() * 0.05, [mx + ((i % 8) + 0.15) * (mw / 8), my + mh * 0.2, mw / 14, mh * 0.3], 0.7 * f, sitio(bu - 0.05 + azar() * 0.6, by + 0.012, bd - 0.2 + azar() * 0.42, azar() * 3, -Math.PI / 2), 'vitral');
  for (const [x, z, r] of [[0.66, -0.2, 0.05], [0.8, -0.12, 0.04]]) {
    torno(o, [[r * 0.9, 0.13], [r, 0.12], [r, 0]], laca(0x3a5a68, 0.2), v(bu + x, by, bd + z), 12);
    for (let i = 0; i < 5; i++) palo(o, v(bu + x, by + 0.08, bd + z), v(bu + x + (azar() - 0.5) * 0.1, by + 0.24 + azar() * 0.1, bd + z + (azar() - 0.5) * 0.08), 0.006, i % 2 ? MADERA : LATON);
  }
  taza(o, v(bu + 0.92, by, bd + 0.16), 0.36, 0, azar);
  // Un flexo de latón que alumbra el cartón.
  o.tubo([v(bu + 0.3, by, bd - 0.33), v(bu + 0.34, by + 0.3, bd - 0.36), v(bu + 0.28, by + 0.5, bd - 0.2), v(bu + 0.2, by + 0.44, bd - 0.05)], 0.011, LATON, { lados: 5, pasos: 14 });
  torno(o, [[0.02, 0.09], [0.05, 0.07], [0.1, 0]], { ...LATON, tono: 0x2c4a44 }, v(bu + 0.19, by + 0.36, bd - 0.03), 14);
  bola(o, v(bu + 0.19, by + 0.37, bd - 0.03), 0.045, { tono: CREMA, brillo: 4 * f }, 'macizo', 8);
  torno(o, [[0, 0.62], [0.17, 0.61], [0.18, 0.57], [0.03, 0.54], [0.025, 0.06], [0.17, 0.02], [0.18, 0]], MADERA, v(bu + 0.35, 0.04, bd + 0.62), 14);

  // Del techo: un látigo de hierro de lado a lado y las lámparas acabadas, cada una de una clase. Delante de la vidriera, ninguna.
  o.tubo([v(u0 + 0.1, alto - 0.3, -1), v(u0 + 1, alto - 0.2, -1), v(u0 + 2.2, alto - 0.34, -1), v((u0 + u1) / 2 + 0.6, alto - 0.18, -1), v(u1 - 0.1, alto - 0.32, -1)], 0.018, HIERRO, { lados: 5, pasos: 30 });
  for (const [x, y, d, r, c] of [[0.3, 2.3, -1.05, 0.25, 1], [vb - u0 + 0.36, 2.06, -0.95, 0.33, 0], [vb - u0 + 1.15, 2.5, -1.5, 0.29, 2], [vb - u0 + 1.8, 2.15, -0.9, 0.3, 1], [vb - u0 + 2.6, 2.45, -1.3, 0.32, 2]] as const) if (u0 + x < u1 - 0.3) colgada(l, u0 + x, y, d, r, c);

  // A la derecha, la pared de los dibujos y el horno, con su lumbre.
  const pa = vb + 0.62;
  for (const [x, y, w, h, t, b] of [[0.32, 1.95, 0.5, 0.8, VITRALES.otraOrilla, 0.2], [0.98, 2.1, 0.62, 0.62, VITRALES.ginkgo, 0.17]] as const) if (pa + x + w < u1 - 0.9) {
    o.caja('macizo', [pa + x - w / 2 - 0.03, pa + x + w / 2 + 0.03], [y - h / 2 - 0.03, y + h / 2 + 0.03], [-FONDO, -FONDO + 0.02], MADERA);
    lamina(o, w, h, t, b * 2 * f, sitio(pa + x, y, -FONDO + 0.026), 'vitral');
  }
  const [hu, hd] = [u1 - 0.75, -2.2];
  o.caja('macizo', [hu - 0.5, hu + 0.5], [0.04, 1.35], [-FONDO, hd + 0.25], laca(0x5a3426, 0.75));
  for (let k = 0; k < 6; k++) o.caja('macizo', [hu - 0.505, hu + 0.505], [0.2 + k * 0.21, 0.21 + k * 0.21], [-FONDO, hd + 0.255], laca(0x2a1c18, 0.9));
  o.caja('macizo', [hu - 0.56, hu + 0.56], [1.35, 1.43], [-FONDO, hd + 0.3], HIERRO);
  o.poner('macizo', new THREE.CircleGeometry(0.24, trozos(20, 12)).translate(hu, 0.85, hd + 0.262), { tono: 0xff8a34, brillo: 1.9 * f });
  o.poner('macizo', new THREE.TorusGeometry(0.26, 0.035, 5, trozos(24, 14)).translate(hu, 0.85, hd + 0.262), HIERRO);
  palo(o, v(hu, 1.4, hd), v(hu, alto - 0.05, hd), 0.09, HIERRO);
  hojasDeVidrio(l, [pa, u1 - 1.4], 0.1, 0.95, -FONDO + 0.22);

  // El escaparate: tarima baja y oscura; la lámpara grande a la derecha, donde no está Sofi, y a su izquierda solo un paño pequeño en su caballete.
  o.caja('macizo', [u0 + 0.05, u1 - 0.05], [0.04, 0.5], [-0.5, 0.3], laca(0x1c2630, 0.3));
  deMesa(o, v(u0 + 2.3, 0.5, 0.02), 0.36, 1.02, 1, f);
  deMesa(o, v(u0 + 3.75, 0.5, -0.05), 0.27, 0.74, 0, f);
  const [cx, cy] = [u0 + 0.62, 0.5];
  lamina(o, 0.4, 0.56, VITRALES.orilla, 0.5 * f, sitio(cx, cy + 0.36, 0, 0.25, -0.12), 'vitral');
  for (const s of [-1, 1]) palo(o, v(cx + s * 0.2, cy, 0.08), v(cx + s * 0.02, cy + 0.82, -0.09), 0.012, MADERA);
  palo(o, v(cx - 0.2, cy + 0.07, 0.07), v(cx + 0.2, cy + 0.07, 0.07), 0.014, MADERA);
});

/** El escaparate: una luna curva que sale a la calle, con zócalo de azulejo oscuro, tallos de hierro que se abren arriba y una cenefa de vidriera. */
export function lunaDelTaller(o: Obra, [a, b]: Tramo, alto: number, marco: Acabado) {
  const camino = volado([a, b], 0.5, 0.45, trozos(9, 6));
  const [y0, yc, y1] = [0.52, alto - 1.02, alto - 0.14];
  const largo = camino.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - camino[i][0], y - camino[i][1]), 0);
  const cenefas = Math.max(2, 2 * Math.round(largo / 2.9));
  const { n, w, en } = medir(camino, largo / (cenefas * (BASTO ? 6 : 10)));
  const porCenefa = n / cenefas;
  const [tx, ty, tw, th] = VITRALES.cenefa;
  const paño = (material: string, abajo: number, arriba: number, uv: (i: number, k: number, y: number) => readonly [number, number], acabado: Acabado, sale: number) => {
    const [s, normales, uvs]: number[][] = [[], [], []];
    for (let i = 0; i < n; i++) for (const [k, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const p = en((i + k) * w);
      s.push(p.u - Math.sin(p.g) * sale, y ? arriba : abajo, p.d + Math.cos(p.g) * sale);
      normales.push(-Math.sin(p.g), 0, Math.cos(p.g));
      uvs.push(...uv(i, k, y));
    }
    const forma = new THREE.BufferGeometry();
    forma.setAttribute('position', new THREE.Float32BufferAttribute(s, 3));
    forma.setAttribute('normal', new THREE.Float32BufferAttribute(normales, 3));
    forma.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    o.poner(material, forma, acabado);
  };
  // Sin gotas: aquí lo que hay que ver es lo de dentro.
  paño('cristal', y0, yc, () => [0, 0], VIDRIO, -0.05);
  paño('vitral', yc, y1, (i, k, y) => [tx + (((i % porCenefa) + k) / porCenefa) * tw, 1 - ty - (1 - y) * th], { tono: 0xffffff, brillo: 0.4 }, -0.03);
  // Zócalo, travesaño y remate, siguiendo la curva.
  moldura(o, camino, [[0.1, 0], [0.1, 0.1], [0.05, 0.13], [0.05, 0.4], ...curvo([0.06, 0.42], [0.09, 0.5], 0.02, 4), [0.07, 0.53], [-0.4, 0.54]], AZULEJO);
  for (const y of [0.115, 0.405]) moldura(o, camino, curvo([0.055, y], [0.055, y + 0.022], 0.012, 2), BRONCE);
  moldura(o, camino, [[-0.06, yc - 0.035], ...curvo([0, yc - 0.035], [0, yc + 0.035], -0.045, 4), [-0.06, yc + 0.035]], BRONCE);
  moldura(o, camino, [[-0.5, y1 - 0.02], [0.02, y1 - 0.02], ...curvo([0.03, y1], [0.1, y1 + 0.1], -0.02, 4), [0.1, alto], [-0.5, alto]], marco);
  moldura(o, camino, curvo([0.022, y1 - 0.012], [0.022, y1 + 0.012], 0.014, 2), ORO);
  // Los tallos: uno en cada junta. Suben finos y, bajo la cenefa, se abren en dos látigos que se cruzan con los del vecino.
  // Solo una cada dos cenefas: en medio queda libre la vidriera del fondo.
  for (let i = 0; i <= cenefas; i += 2) {
    const s = i * porCenefa * w;
    const pone = (x: number, y: number) => { const p = en(Math.min(largo, Math.max(0, s + x))); return v(p.u - Math.sin(p.g) * 0.012, y, p.d + Math.cos(p.g) * 0.012); };
    // Los de los cantos bajan hasta el zócalo; el de en medio cuelga del travesaño, para no cruzar por delante de la vidriera ni de la lámpara.
    const canto = i === 0 || i === cenefas;
    const pie = canto ? 0.52 : yc - 0.6;
    o.tubo([pone(0, pie), pone(0, (pie + yc) / 2), pone(0, yc)], canto ? 0.028 : (t) => 0.014 + 0.01 * t, HIERRO, { lados: 6, pasos: 8 });
    torno(o, canto ? [[0.02, 0.07], [0.045, 0.035], [0.02, 0]] : [[0.016, 0.05], [0.04, 0.02], [0.03, -0.02], [0.012, -0.05], [0, -0.11]], BRONCE, pone(0, canto ? 0.6 : pie), 10);
    for (const k of [-1, 1]) {
      if ((i === 0 && k < 0) || (i === cenefas && k > 0)) continue;
      const rama = latigo([0, yc - 0.57], 1.35, 1.05, -0.5, -6.5, SUAVE).map(([x, y]) => [k * x, Math.min(yc - 0.05, y)] as const);
      rizo(o, rama, 0.016, HIERRO, pone, 5);
      hojear(o, rama, pone, 4, 0.15, [BRONCE, ORO], 0.75);
    }
  }
}

/** El rótulo, sin letras: una lámpara de vidriera encendida en un marco de bronce, colgado delante de la cenefa. */
export function rotuloDelTaller(o: Obra, u: number, y: number, d: number, talla = 0.86) {
  const n = trozos(56, 32);
  const linea: Par[] = Array.from({ length: n }, (_, i, g = Math.PI / 2 - (i / n) * 2 * Math.PI) => {
    const r = (talla / 2) * (1 + 0.045 * Math.cos(4 * g));
    return [u + Math.cos(g) * r, y + Math.sin(g) * r * 1.02];
  });
  const dibujo = new THREE.Shape(linea.map(([a, b]) => new THREE.Vector2(a, b)));
  const forma = new THREE.ShapeGeometry(dibujo);
  const { position, uv } = forma.attributes;
  const [x, ty, w, h] = VITRALES.rotulo;
  const lado = talla * 1.05;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x + w * (0.5 + (position.getX(i) - u) / lado), 1 - ty - h * (0.5 - (position.getY(i) - y) / lado));
  o.poner('vitral', forma.translate(0, 0, d), { tono: 0xffffff, brillo: 1.3 });
  o.alzado('macizo', dibujo, [d - 0.1, d - 0.01], BRONCE_OSCURO, 1);
  o.tubo(linea.map(([a, b]) => v(a, b, d + 0.005)), 0.032, BRONCE_OSCURO, { lados: 7, pasos: BASTO ? n * 4 : n, cerrado: true });
  o.tubo(linea.map(([a, b]) => v(u + (a - u) * 0.945, y + (b - y) * 0.945, d + 0.012)), 0.009, ORO, { lados: 5, pasos: BASTO ? n * 4 : n, cerrado: true });
  const pone = (a: number, b: number) => v(a, b, d);
  for (const s of [-1, 1]) {
    const rama = latigo([0, -talla * 0.53], -0.25, talla * 1.05, 1.6 / talla, 7 / talla, SUAVE).map(([a, b]) => [u + s * a, y + b] as const);
    rizo(o, rama, 0.017, BRONCE, pone, 5);
    hojear(o, rama, pone, 4, 0.16, [BRONCE, ORO], 0.85);
    rizo(o, latigo([talla * 0.12, talla * 0.53], 0.5, talla * 0.62, -1.5 / talla, -9 / talla, SUAVE).map(([a, b]) => [u + s * a, y + b] as const), 0.014, BRONCE, pone, 5);
    palo(o, v(u + s * talla * 0.2, y + talla * 0.5, d - 0.05), v(u + s * talla * 0.2, y + talla * 0.66, d - 0.1), 0.011, HIERRO);
  }
  torno(o, [[0, 0.02], [0.045, 0], [0.05, -0.03], [0.02, -0.07], [0.028, -0.1], [0, -0.17]], BRONCE_OSCURO, v(u, y - talla * 0.52, d), 12);
  hojaViva(o, v(u, y + talla * 0.5, d + 0.02), v(0, 1, 0.2), v(0, 0, 1), 0.22, 0.1, BRONCE, 0.6);
  o.foco(u, y, d + 0.5, 0xffc27c, 1.8);
}

/** El paño de la puerta: una libélula de vidrio. */
export const libelulaDePuerta = (o: Obra, [a, b]: Tramo, [y0, y1]: Tramo, d: number) => {
  o.cartel('vitral', [a, b], [y0, y1], d, VITRALES.puerta, { tono: 0xffffff, brillo: 0.85 });
  moldura(o, [[a, y0], [a, y1], [b, y1], [b, y0]], [[-0.012, d], [-0.012, d + 0.03], [0.03, d + 0.03], [0.03, d]], BRONCE, { alzado: true, cerrado: true });
};

const [AMBAR, AZUL] = [0xffb75e, 0x6cc4f0];
export const TALLER: Oficio = {
  nombre: 'vidrieras', tono: AMBAR, pared: 0x1b2836, genero: [], interior,
  neon: trazos([[[-0.32, 0], [-0.24, 0.2], [-0.08, 0.34], [0.08, 0.34], [0.24, 0.2], [0.32, 0], [0.16, -0.05], [0, 0], [-0.16, -0.05], [-0.32, 0]], AMBAR, 0.015], [[[-0.1, 0.33], [-0.13, 0.14], [-0.16, -0.04]], AMBAR, 0.009], [[[0.1, 0.33], [0.13, 0.14], [0.16, -0.04]], AMBAR, 0.009],
    [[[0, 0], [0.02, -0.2], [0, -0.38]], AZUL, 0.013], [[[-0.17, -0.46], [-0.06, -0.38], [0, -0.38], [0.06, -0.38], [0.17, -0.46]], AZUL, 0.013], [giro(0.03, [0, 0.4], 0, 6.28, 6), AZUL]),
};
