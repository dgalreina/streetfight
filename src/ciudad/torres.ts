/**
 * Los rascacielos (31-12-2026: eran cajas finas y parecidas, y son lo primero que se ve del juego). Cada uno es una planta con carácter que sube
 * en cuerpos cada vez más estrechos, con pilares que sobresalen, y acaba en una corona: lirio, abanico, cúpula, aguja u hombro redondo.
 * La luz los dibuja desde abajo en cada retranqueo; esa luz la pone el material (`torre`, en materiales.ts) y no cuesta triángulos.
 */
import * as THREE from 'three/webgpu';
import { v, type Acabado, type Obra } from './obra';
import { BASTO, trozos, type Par, type Tramo } from './rico';

export const METAL: Acabado = { tono: 0x6a7079, metal: 0.9, aspero: 0.27 };
/** El azul de las torres, más suave que el neón de la calle. */
export const CELESTE: Acabado = { tono: 0x5cb4e6, brillo: 1.5 };
/** Por dentro de las coronas. */
const FAROL: Acabado = { tono: 0xffc58a, brillo: 1.15 };
const CRISTAL = 0x252b34;
const PILAR = 0x565d69;

/** Cuánta luz le sube desde el pie: hasta 0,5, azulada; de ahí a 1, cálida. Va donde lo macizo lleva el metal. */
const fria = (cuanta: number) => cuanta * 0.49;
const calida = (cuanta: number) => 0.51 + cuanta * 0.49;

// --- Las plantas, vistas desde arriba: de -1 a 1 ---

export type Planta = 'recta' | 'cruz' | 'ocho' | 'proa' | 'redonda';
const circulo = (n: number, a = 0, b = 2 * Math.PI) => Array.from({ length: n }, (_, i): Par => [Math.cos(a + ((b - a) * i) / n), Math.sin(a + ((b - a) * i) / n)]);
const cuadrada = (c: number): Par[] => [[1, -1 + c], [1, 1 - c], [1 - c, 1], [-1 + c, 1], [-1, 1 - c], [-1, -1 + c], [-1 + c, -1], [1 - c, -1]];
function contorno(cual: Planta, cerca: boolean): readonly Par[] {
  if (cual === 'recta') return cuadrada(0.1);
  if (cual === 'ocho') return cuadrada(0.48);
  // Las esquinas, metidas en dos escalones, como los rascacielos de los años treinta.
  if (cual === 'cruz') return [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([x, y]) => {
    const esquina: Par[] = [[1, 0.55], [0.84, 0.55], [0.84, 0.84], [0.55, 0.84], [0.55, 1]];
    return (x * y > 0 ? esquina : [...esquina].reverse()).map(([a, b]): Par => [a * x, b * y]);
  });
  const n = cerca ? trozos(28, 18) : 14;
  if (cual === 'redonda') return circulo(n);
  // Redonda hacia la calle y recta por detrás.
  return [...circulo(n / 2 + 1, 0, (Math.PI * (n / 2 + 1)) / (n / 2)).map(([a, b]): Par => [a, -0.1 + b * 1.1]), [-1, -1], [1, -1]];
}

interface Cuerpo {
  c: Par;
  /** La mitad del ancho y del fondo. */
  r: Par;
  y: Tramo;
  planta: Planta;
  /** Lo que mide arriba respecto a abajo. */
  mengua?: number;
  semilla: number;
  /** Lo encendidas que van las ventanas. */
  luz?: number;
  /** La luz que le sube desde el pie (`fria` o `calida`). */
  bano?: number;
  /** Cada cuántos metros, un pilar; 0, ninguno. */
  pilares?: number;
  /** Lo que los pilares pasan del borde. */
  asoma?: number;
  /** En qué pilares lleva una línea de luz azul: uno de cada tantos. */
  hilo?: number;
  cerca?: boolean;
  /** Lo que sobresalen los pilares: menos en las que se miran casi de canto, que si no tapan el cristal. */
  relieve?: number;
}

/** Un cuerpo de cristal con sus pilares y su borde. No lleva tejado: siempre se mira desde abajo. */
export function cuerpo(o: Obra, { c, r, y: [y0, y1], planta, mengua = 1, semilla, luz = 1.5, bano = 0, pilares = 2.8, asoma = 1.2, hilo = 0, cerca = true, relieve = 1 }: Cuerpo) {
  const puntos = contorno(planta, cerca).map(([a, b]): Par => [a * r[0], b * r[1]]);
  const n = puntos.length;
  const largo = (i: number) => Math.hypot(puntos[(i + 1) % n][0] - puntos[i][0], puntos[(i + 1) % n][1] - puntos[i][1]);
  const fuera = puntos.map(([a, b], i): Par => {
    const [q, l] = [puntos[(i + 1) % n], largo(i)];
    const [x, y] = [(q[1] - b) / l, -(q[0] - a) / l];
    // Hacia fuera, venga como venga el contorno.
    return x * (a + q[0]) + y * (b + q[1]) < 0 ? [-x, -y] : [x, y];
  });
  /** En las plantas redondas la luz corre seguida de un paño a otro. */
  const nudo = (i: number): { n: Par; suave: boolean } => {
    const [a, b] = [fuera[(i - 1 + n) % n], fuera[i % n]];
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
    return { n: [(a[0] + b[0]) / l, (a[1] + b[1]) / l], suave: a[0] * b[0] + a[1] * b[1] > 0.85 };
  };
  const h = y1 - y0;
  const pieza = () => ({ s: [] as number[], nn: [] as number[], uv: [] as number[] });
  type Pieza = ReturnType<typeof pieza>;
  const [vidrio, piedra, neon] = [pieza(), pieza(), pieza()];
  type Punta = { p: Par; alto: number; n: Par; u: number; sube?: number };
  /** Un punto a esa altura, con lo que mengua. */
  const pon = (m: Pieza, { p, alto, n: q, u, sube = 0 }: Punta) => {
    const k = 1 + (mengua - 1) * Math.min(1, alto / h);
    m.s.push(c[0] + p[0] * k, y0 + alto, c[1] + p[1] * k);
    m.nn.push(q[0], sube, q[1]);
    m.uv.push(u, alto);
  };
  const paño = (m: Pieza, a: Punta, b: Punta, d: Punta, e: Punta) => { for (const q of [a, b, d, a, d, e]) pon(m, q); };
  let u = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = [puntos[i], puntos[(i + 1) % n]];
    const [na, nb] = [nudo(i), nudo(i + 1)].map((q) => (q.suave ? q.n : fuera[i]));
    // Ventanas enteras en cada paño.
    const w = Math.max(1, Math.round(largo(i) / 0.5)) * 0.5;
    paño(vidrio, { p: a, alto: 0, n: na, u }, { p: b, alto: 0, n: nb, u: u + w }, { p: b, alto: h, n: nb, u: u + w }, { p: a, alto: h, n: na, u });
    // El borde de arriba, que sobresale.
    const [f, g] = [0.28, 0.65];
    const saca = (p: Par, q: Par): Par => [p[0] + q[0] * f, p[1] + q[1] * f];
    const [a2, b2] = [saca(a, na), saca(b, nb)];
    paño(piedra, { p: a2, alto: h - g, n: na, u: 0.25 }, { p: b2, alto: h - g, n: nb, u: 0.25 }, { p: b2, alto: h + 0.25, n: nb, u: 0.25 }, { p: a2, alto: h + 0.25, n: na, u: 0.25 });
    paño(piedra, { p: a, alto: h - g, n: [0, 0], sube: -1, u: 0.25 }, { p: b, alto: h - g, n: [0, 0], sube: -1, u: 0.25 }, { p: b2, alto: h - g, n: [0, 0], sube: -1, u: 0.25 }, { p: a2, alto: h - g, n: [0, 0], sube: -1, u: 0.25 });
    u += w;
  }
  if (pilares) {
    let [corre, cuenta] = [0, 0];
    for (let i = 0; i < n; i++) {
      const l = largo(i);
      const esquina = nudo(i);
      const tramos = Math.max(1, Math.round(l / pilares));
      const sitios: { t: number; n: Par; talla: number }[] = [];
      if (esquina.suave) {
        // En lo redondo, uno cada tantos metros de vuelta.
        corre += l;
        if (corre >= pilares * 0.9 || i === 0) sitios.push({ t: 0, n: esquina.n, talla: 1 }), (corre = 0);
        else if (cerca) sitios.push({ t: 0, n: esquina.n, talla: 0 });
      } else {
        // En los rincones, ninguno; y donde hay muchas esquinas juntas, finos: si no, el cristal no se ve.
        const [q0, q1] = [fuera[(i - 1 + n) % n], fuera[i]];
        const saliente = q0[0] * (puntos[(i + 1) % n][0] - puntos[i][0]) + q0[1] * (puntos[(i + 1) % n][1] - puntos[i][1]) < 0.01;
        if (saliente) sitios.push({ t: 0, n: esquina.n, talla: Math.min(largo((i - 1 + n) % n), l) > 2.2 ? 2 : 1 });
        // Entre pilar y pilar, de cerca, un junquillo.
        const m = tramos * (cerca ? 2 : 1);
        if (l > pilares * 0.9 && q1) for (let k = 1; k < m; k++) sitios.push({ t: k / m, n: q1, talla: cerca && k % 2 ? 0 : 1 });
      }
      for (const { t, n: q, talla } of sitios) {
        const [x, z] = [puntos[i][0] + (puntos[(i + 1) % n][0] - puntos[i][0]) * t, puntos[i][1] + (puntos[(i + 1) % n][1] - puntos[i][1]) * t];
        const [ancho, sale] = [[0.06, 0.16], [0.17, 0.42 * relieve], [0.34, 0.5 * relieve]][talla];
        const en = (s: number, d: number): Par => [x - q[1] * s * ancho + q[0] * d, z + q[0] * s * ancho + q[1] * d];
        const alto = h + asoma * [0, 1, 1.5][talla] + (talla ? 0 : -0.5);
        const [i0, i1, f0, f1] = [en(-1, -0.2), en(1, -0.2), en(-0.8, sale), en(0.8, sale)];
        const lado = (s: number): Par => [-q[1] * s, q[0] * s];
        paño(piedra, { p: f0, alto: 0, n: q, u: 0.25 }, { p: f1, alto: 0, n: q, u: 0.25 }, { p: f1, alto: alto - 0.8, n: q, u: 0.25 }, { p: f0, alto: alto - 0.8, n: q, u: 0.25 });
        paño(piedra, { p: i0, alto: 0, n: lado(-1), u: 0.25 }, { p: f0, alto: 0, n: lado(-1), u: 0.25 }, { p: f0, alto: alto - 0.8, n: lado(-1), u: 0.25 }, { p: i0, alto, n: lado(-1), u: 0.25 });
        paño(piedra, { p: i1, alto: 0, n: lado(1), u: 0.25 }, { p: f1, alto: 0, n: lado(1), u: 0.25 }, { p: f1, alto: alto - 0.8, n: lado(1), u: 0.25 }, { p: i1, alto, n: lado(1), u: 0.25 });
        paño(piedra, { p: f0, alto: alto - 0.8, n: q, sube: 0.6, u: 0.25 }, { p: f1, alto: alto - 0.8, n: q, sube: 0.6, u: 0.25 }, { p: i1, alto, n: q, sube: 0.6, u: 0.25 }, { p: i0, alto, n: q, sube: 0.6, u: 0.25 });
        if (hilo && talla && cuenta++ % hilo === 0) {
          // La luz va por el canto del pilar: no es un palo suelto.
          const [m0, m1] = [en(-0.3, sale + 0.03), en(0.3, sale + 0.03)];
          paño(neon, { p: m0, alto: h * 0.12, n: q, u: 0 }, { p: m1, alto: h * 0.12, n: q, u: 0 }, { p: m1, alto: alto - 1.1, n: q, u: 0 }, { p: m0, alto: alto - 1.1, n: q, u: 0 });
        }
      }
    }
  }
  const suelta = (m: Pieza, material: string, acabado: Acabado) => {
    if (!m.s.length) return;
    const forma = new THREE.BufferGeometry();
    forma.setAttribute('position', new THREE.Float32BufferAttribute(m.s, 3));
    forma.setAttribute('normal', new THREE.Float32BufferAttribute(m.nn, 3));
    forma.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
    o.poner(material, forma, acabado);
  };
  const aspero = (semilla % 97) / 97;
  suelta(vidrio, 'torre', { tono: CRISTAL, aspero, brillo: luz, metal: bano });
  suelta(piedra, 'torre', { tono: PILAR, aspero, brillo: 0, metal: bano });
  suelta(neon, 'macizo', CELESTE);
}

// --- Las coronas ---

/** Una lámina que se curva, por las dos caras: `en(s, t)` da cada punto, con `s` de -1 a 1 a lo ancho y `t` de 0 a 1 hacia la punta. */
function lamina(o: Obra, en: (s: number, t: number) => THREE.Vector3, [a, b]: readonly [number, number], alto: number, fuera: Acabado, dentro: Acabado) {
  const forma = new THREE.PlaneGeometry(1, 1, a, b);
  const { position } = forma.attributes;
  for (let i = 0; i < position.count; i++) {
    const p = en(position.getX(i) * 2, position.getY(i) + 0.5);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  forma.computeVertexNormals();
  // Como la piedra: la luz le sube desde el pie.
  const { uv } = forma.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.25, uv.getY(i) * alto * 1.7);
  const reves = forma.clone();
  const { normal } = reves.attributes;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  o.poner('torre', forma, fuera);
  o.poner('torre', reves, dentro);
}
const torneado = (o: Obra, [x, z]: Par, y: number, perfil: readonly Par[], acabado: Acabado, n = 16) => o.poner('macizo', new THREE.LatheGeometry([...perfil].reverse().map(([r, h]) => new THREE.Vector2(r, h)), n).translate(x, y, z), acabado);

/** La aguja del remate, con sus nudos y la luz roja de aviso. */
function mastil(o: Obra, c: Par, y: number, alto: number, r = 0.42, cerca = true) {
  torneado(o, c, y, [[0.03, alto], [r * 0.3, alto * 0.55], [r * 0.75, alto * 0.53], [r * 0.75, alto * 0.49], [r * 0.4, alto * 0.47], [r * 0.6, alto * 0.24], [r * 1.5, alto * 0.21], [r * 1.5, alto * 0.18], [r * 0.8, alto * 0.16], [r * 2, 0]], METAL, cerca ? trozos(10, 6) : 5);
  o.poner('macizo', new THREE.OctahedronGeometry(0.2).translate(c[0], y + alto, c[1]), { tono: 0xff4030, brillo: 4 });
}

/** Un lirio: el capullo de luz, los pétalos que lo guardan y una corola que se abre. En la torre principal, con los bordes perfilados. */
function lirio(o: Obra, c: Par, r: number, y: number, alto: number, bano: number, cerca: boolean, principal: boolean) {
  const n = cerca ? 8 : 6;
  const g = Math.PI / n;
  torneado(o, c, y, [[0, 0.98], [0.14, 0.88], [0.34, 0.68], [0.56, 0.4], [0.64, 0.2], [0.6, 0]].map(([a, b]) => [a * r, b * alto * (principal ? 1.32 : 1)]), { ...FAROL, brillo: principal ? 3.4 : 2.1 }, cerca ? trozos(20, 12) : 8);
  hojas(o, c, r, y, alto, { n, giro: 0, perfil: principal ? [[1.02, 0], [1.1, 0.2], [1.02, 0.48], [0.84, 0.74], [0.8, 0.98]] : [[1.02, 0], [1.08, 0.22], [0.94, 0.55], [0.58, 0.86], [0.34, 1.2]], ancho: g * (principal ? 0.36 : 0.46), dentro: 1, bano, cerca, borde: principal });
  if (cerca) hojas(o, c, r, y, alto, { n, giro: g, perfil: [[1.1, -0.2], [1.15, 0.06], [1.2, 0.36], [1.42, 0.62], [1.8, 0.7]], ancho: g * 0.44, dentro: 1, bano, cerca, borde: principal });
  mastil(o, c, y + alto * 0.95, alto * 0.95, r * 0.09, cerca);
}
interface Hojas { n: number; giro: number; perfil: readonly Par[]; ancho: number; dentro: number; bano: number; cerca: boolean; borde: boolean }
/** Una corona de hojas o pétalos alrededor del eje: el perfil es [cuánto se aparta, a qué altura], en partes de `r` y `alto`. */
function hojas(o: Obra, c: Par, r: number, y: number, alto: number, { n, giro, perfil, ancho, dentro, bano, cerca, borde }: Hojas) {
  const curva = new THREE.SplineCurve(perfil.map(([a, b]) => new THREE.Vector2(a, b)));
  for (let i = 0; i < n; i++) {
    const g = giro + (i / n) * 2 * Math.PI;
    const en = (s: number, t: number) => {
      const p = curva.getPoint(t);
      const a = g + s * (Math.max(0, Math.sin(Math.PI * Math.min(1, 0.32 + t * 0.68))) ** 0.8 * ancho + 0.012);
      // El nervio de en medio queda hacia fuera, y los bordes se recogen.
      const k = r * p.x * (1 - Math.abs(s) * 0.07);
      return v(c[0] + Math.cos(a) * k, y + p.y * alto, c[1] - Math.sin(a) * k);
    };
    lamina(o, en, [2, borde ? 10 : cerca ? trozos(10, 6) : 5], alto, { tono: 0x8a8f98, aspero: 0, brillo: 0, metal: bano }, { tono: 0xa88a68, aspero: 0, brillo: 0, metal: calida(dentro) });
    if (borde) for (const s of [-1, 1]) o.tubo(Array.from({ length: 7 }, (_, k) => en(s, k / 6)), 0.08, { tono: 0xffd09a, brillo: 0.9 }, { lados: 3, pasos: 14 });
  }
}

/** Abanicos de lamas en los cuatro frentes, más altas hacia el centro, con la luz por las rendijas. */
function abanico(o: Obra, c: Par, [a, b]: Par, y: number, alto: number, cerca: boolean) {
  const caja = (x: number, z: number, w: number, f: number, h0: number, h1: number, acabado: Acabado) => o.poner('macizo', new THREE.BoxGeometry(w, h1 - h0, f).translate(c[0] + x, y + (h0 + h1) / 2, c[1] + z), acabado);
  const m = cerca ? 4 : 2;
  const sube = (k: number) => alto * (1 - (Math.abs(k) / (m + 0.6)) ** 1.35);
  for (let i = -m; i <= m; i++) for (const s of [-1, 1]) {
    const h = sube(i);
    const [pa, pb] = [a / (m + 0.4), b / (m + 0.4)];
    caja(i * pa, s * b * 0.92, 0.24, 0.55, -0.6, h, METAL);
    caja(s * a * 0.92, i * pb, 0.55, 0.24, -0.6, h, METAL);
    if (i === m) continue;
    const l = Math.min(h, sube(i + 1)) - 0.5;
    if (l < 0.6) continue;
    caja((i + 0.5) * pa, s * b * 0.86, pa * 0.4, 0.1, 0.1, l, { ...FAROL, brillo: 1.35 });
    caja(s * a * 0.86, (i + 0.5) * pb, 0.1, pb * 0.4, 0.1, l, { ...FAROL, brillo: 1.35 });
  }
  // Por dentro sigue subiendo, escalonado.
  for (const [k, h0, h1] of [[0.7, 0, 0.62], [0.42, 0.62, 1.12], [0.2, 1.12, 1.4]]) caja(0, 0, a * 2 * k, b * 2 * k, h0 * alto, h1 * alto, { ...METAL, tono: 0x4a515b });
  mastil(o, c, y + alto * 1.4, alto * 1.25, 0.34, cerca);
}

/** Una cúpula alta de cristal con nervios que se juntan en una linterna. */
function cupula(o: Obra, c: Par, [a, b]: Par, y: number, alto: number, semilla: number, bano: number, cerca: boolean) {
  const perfil: Par[] = [[1, 0], [0.98, 0.16], [0.88, 0.42], [0.66, 0.7], [0.4, 0.88], [0.2, 0.97]];
  const n = cerca ? trozos(24, 16) : 12;
  const casco = new THREE.LatheGeometry(perfil.map(([r, h]) => new THREE.Vector2(r, h * alto)), n);
  const { uv, position } = casco.attributes;
  const vuelta = Math.round((Math.PI * (a + b)) / 3) * 3;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * vuelta, position.getY(i));
  o.poner('torre', casco.scale(a, 1, b).translate(c[0], y, c[1]), { tono: CRISTAL, aspero: (semilla % 97) / 97, brillo: 2, metal: bano });
  const nervios = cerca ? 12 : 6;
  for (let i = 0; i < nervios; i++) {
    const g = (i / nervios) * 2 * Math.PI;
    o.tubo(perfil.map(([r, h]) => v(c[0] + Math.cos(g) * r * a * 1.02, y + h * alto, c[1] + Math.sin(g) * r * b * 1.02)), 0.2, METAL, { lados: 4, pasos: cerca ? 9 : 5 });
  }
  const r = Math.min(a, b) * 0.22;
  torneado(o, c, y + alto * 0.96, [[r * 0.8, 1.9], [r * 0.8, 0]], { ...FAROL, brillo: 1.9 }, 10);
  torneado(o, c, y + alto * 0.96, [[0.1, 4], [r * 0.5, 3], [r * 1.2, 2.2], [r * 1.25, 1.9]], METAL, 10);
  torneado(o, c, y + alto * 0.96, [[r * 1.3, 0.3], [r * 1.3, -0.2]], METAL, 10);
  mastil(o, c, y + alto * 0.96 + 3.6, alto * 0.7, 0.24, cerca);
}

/** Cuerpos cada vez más finos, todos bañados desde abajo, hasta la aguja. */
function aguja(o: Obra, c: Par, [a, b]: Par, y: number, alto: number, semilla: number, bano: number, cerca: boolean) {
  let sube = y;
  for (const [i, [k, h]] of ([[0.8, 0.42], [0.58, 0.32], [0.38, 0.26]] as const).entries()) {
    cuerpo(o, { c, r: [a * k, b * k], y: [sube, sube + h * alto], planta: 'ocho', mengua: 0.9, semilla: semilla + i, luz: 1.9, bano, pilares: cerca ? 1.7 : 4, asoma: 0.7, cerca });
    sube += h * alto;
  }
  torneado(o, c, sube, [[0.1, alto * 0.34], [0.2, alto * 0.22], [0.75, alto * 0.05], [1, 0]].map(([r, h]) => [r * Math.min(a, b) * 0.36, h]), FAROL, 8);
  mastil(o, c, sube + alto * 0.24, alto * 0.75, 0.3, cerca);
}

/** El hombro redondo de la lámina: la fachada acaba en un cuarto de círculo y lo recorre una línea de luz. */
function hombro(o: Obra, [x, z]: Par, [a, b]: Par, y: number, lado: number, semilla: number, bano: number, desde: number) {
  const r = Math.min(a * 1.7, 14);
  const n = trozos(16, 12);
  const arco = Array.from({ length: n + 1 }, (_, i): Par => [lado * (-a + r - r * Math.cos((i / n) * (Math.PI / 2))) * -1, Math.sin((i / n) * (Math.PI / 2)) * r]);
  const perfil = [...arco, [-lado * a, r], [-lado * a, 0]] as Par[];
  const forma = new THREE.ExtrudeGeometry(new THREE.Shape(perfil.map(([p, q]) => new THREE.Vector2(p, q))), { depth: b * 2, bevelEnabled: false, curveSegments: 1 });
  const { uv, normal, position } = forma.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.abs(normal.getZ(i)) > 0.5 ? position.getX(i) : 0.25, position.getY(i));
  o.poner('torre', forma.translate(x, y, z - b), { tono: CRISTAL, aspero: (semilla % 97) / 97, brillo: 1.5, metal: bano });
  for (const s of [-1, 1]) {
    const d = z + s * (b + 0.3);
    const en = (k: number) => arco.map(([p, q]) => v(x + p * k, y + q * k, d));
    o.tubo([v(x + lado * a, y, d), ...en(1).slice(1), v(x - lado * a, y + r, d)], 0.34, METAL, { lados: 4, pasos: n * 2 });
    o.tubo([v(x + lado * (a + 0.02), desde, d + s * 0.32), v(x + lado * (a + 0.02), y - 1, d + s * 0.32), ...en(1).map((q) => q.setZ(d + s * 0.32)), v(x - lado * a * 0.5, y + r, d + s * 0.32)], 0.075, CELESTE, { lados: 4, pasos: n * 8 });
  }
  mastil(o, [x - lado * a * 0.6, z], y + r, 11, 0.3);
}

// --- La torre entera ---

export type Corona = 'lirio' | 'abanico' | 'cupula' | 'aguja' | 'hombro';
interface Torre {
  c: Par;
  r: Par;
  y: Tramo;
  corona: Corona;
  semilla: number;
  luz?: number;
  cerca?: boolean;
  /** Lleva alguna línea azul. */
  azul?: boolean;
  /** La del plano de la entrada: más trabajada. */
  principal?: boolean;
  relieve?: number;
}

/** `y` es de dónde a dónde llega sin contar la corona. Devuelve a qué altura se retranquea por primera vez. */
export function rascacielos(o: Obra, { c, r, y: [y0, y1], corona, semilla, luz = 1.5, cerca = true, azul = false, principal = false, relieve = 1 }: Torre) {
  const h = y1 - y0;
  const bano = semilla % 3 && !principal ? fria : calida;
  const base = { c, semilla, luz, cerca, relieve, pilares: cerca ? 2.7 : 4.6 };
  const menor = Math.min(...r);
  if (corona === 'hombro') {
    cuerpo(o, { ...base, r, y: [y0, y1], planta: 'recta', bano: bano(0.5) });
    hombro(o, c, r, y1, semilla % 2 ? 1 : -1, semilla, bano(0.35), y0 + h * 0.3);
    return y1;
  }
  const planta: Planta = { lirio: 'ocho', abanico: 'cruz', cupula: 'redonda', aguja: 'cruz' }[corona] as Planta;
  // Tres cuerpos: el de abajo aguanta; los de arriba se afinan.
  const partes: [number, number, Planta][] = corona === 'cupula' ? [[0.46, 1, planta], [0.8, 0.86, planta], [1, 0.72, planta]] : [[0.44, 1, planta], [0.76, 0.8, planta], [1, 0.62, corona === 'lirio' ? 'redonda' : planta]];
  let y = y0;
  for (const [i, [hasta, k, forma]] of partes.entries()) {
    const sube = y0 + h * hasta;
    // En lo más bajo no hay retranqueo que lo alumbre: solo un poco.
    cuerpo(o, { ...base, r: [r[0] * k, r[1] * k], y: [y, sube], planta: forma, semilla: semilla + i * 5, bano: bano(i ? 0.95 : 0.15), hilo: azul ? (i === 1 ? 4 : 0) : 0, asoma: i === 2 ? 1.8 : 1.3, mengua: i ? 0.95 : 1 });
    y = sube;
  }
  const arriba: Par = [r[0] * partes[2][1] * 0.95, r[1] * partes[2][1] * 0.95];
  if (corona === 'lirio') lirio(o, c, Math.min(...arriba) * 1.02, y1 + 0.4, menor * (principal ? 2.6 : 1.9), bano(1), cerca, principal);
  else if (corona === 'abanico') abanico(o, c, arriba, y1, menor * 1.15, cerca);
  else if (corona === 'cupula') cupula(o, c, arriba, y1, menor * 1.7, semilla, bano(1), cerca);
  else aguja(o, c, arriba, y1, menor * 2.6, semilla, bano(1), cerca);
  return y0 + h * partes[0][0];
}

/** Una pasarela de cristal entre dos torres, con sus jabalcones curvos y la luz por debajo. */
export function pasarela(o: Obra, a: Par, b: Par, y: number, semilla: number) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dz);
  const m = new THREE.Matrix4().makeRotationY(Math.atan2(-dz, dx)).setPosition((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
  const galeria = new THREE.BoxGeometry(l, 3.4, 2.6);
  const { uv, normal } = galeria.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (Math.abs(normal.getZ(i)) > 0.5 ? Math.round(l) : 2.5), uv.getY(i) * 3.4);
  o.poner('torre', galeria.translate(0, 1.7, 0), { tono: CRISTAL, aspero: (semilla % 97) / 97, brillo: 3.4, metal: fria(0.6) }, m);
  for (const [h0, h1, w] of [[-0.5, 0, 3.4], [3.4, 3.75, 3.3]]) o.poner('macizo', new THREE.BoxGeometry(l, h1 - h0, w).translate(0, (h0 + h1) / 2, 0), METAL, m);
  for (const s of [-1, 1]) {
    o.poner('macizo', new THREE.BoxGeometry(l, 0.14, 0.14).translate(0, -0.3, s * 1.76), CELESTE, m);
    for (const e of [-1, 1]) o.tubo([[0.5, -7], [0.44, -4.2], [0.3, -1.7], [0.1, -0.5]].map(([k, h]) => v(e * k * l, h, s * 1.3).applyMatrix4(m)), 0.24, METAL, { lados: 4, pasos: BASTO ? 6 : 10 });
  }
}
