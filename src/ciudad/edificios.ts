/**
 * El resto de la calle, edificio a edificio: cada uno se arma con un bajo, unas plantas, un remate y unos colores, sacados de barajas para
 * que ninguno sea igual a otro. Comparten el aire del primer trozo: metal oscuro, oro, curvas Art Nouveau y luz por dentro.
 */
import * as THREE from 'three/webgpu';
import { cristalera, enredadera, faja } from './enfrente';
import { local, OFICIOS, type Oficio } from './escaparates';
import { MAS_OFICIOS } from './generos';
import { recorte } from './mobiliario';
import { PLANTAS, VISTAS } from './materiales';
import { dado, recortar, v, type Acabado, type Obra } from './obra';
import { INTERIORES } from './interiores';
import { letrero, type Letrero } from './letreros';
import {
  bajante, BASTO, bola, BRONCE, colgante, conFinura, cresteria, curvo, hojaViva, hojear, HIERRO, latigo, LATON, lirio, LUZ, mensula, moldura, NACAR, NOGAL, ORO, PAVON, pilastra, rizo, torno,
  trozos, ventanal, VIDRIO, volado, type Par, type Tramo,
} from './rico';
import { toldo } from './vida';
import { VIDEOJUEGOS } from './videojuegos';
import { BRONCE_OSCURO, libelulaDePuerta, lunaDelTaller, rotuloDelTaller, TALLER } from './vidrieras';

const CALOR = 0xffcd98;
type Contorno = Par[];

/** Colores de una casa: la pared, lo que la adorna y sus luces de neón. */
interface Colores {
  muro: Acabado;
  piedra?: boolean;
  marco: Acabado;
  filo: Acabado;
  neon: number;
}
const esmaltado = (tono: number): Acabado => ({ tono, metal: 0.55, aspero: 0.26 });
const enlucido = (tono: number): Acabado => ({ tono, aspero: 0.55 });
const COBRE: Acabado = { tono: 0x4f8a78, metal: 0.7, aspero: 0.4 };
/** Una sola gama, de noche: grafito, azul petróleo, piedra y madera, y luces cálidas con algún azul o lila. Lo que cambia de una casa a otra es la forma. */
const [CALIDO, FRIO, LILA] = [0xffbe78, 0x68c4f0, 0xac98f0];
const COLORES: readonly Colores[] = [
  { muro: esmaltado(0x1f323c), marco: PAVON, filo: ORO, neon: FRIO },
  { muro: enlucido(0x6c6258), piedra: true, marco: PAVON, filo: ORO, neon: CALIDO },
  { muro: enlucido(0x33363e), marco: BRONCE, filo: LATON, neon: LILA },
  { muro: esmaltado(0x3c3026), marco: BRONCE, filo: ORO, neon: CALIDO },
  { muro: esmaltado(0x24303c), marco: PAVON, filo: ORO, neon: FRIO },
  { muro: enlucido(0x625a52), marco: HIERRO, filo: BRONCE, neon: CALIDO },
  { muro: esmaltado(0x2c2f3c), marco: PAVON, filo: ORO, neon: LILA },
  { muro: enlucido(0x4c4640), marco: PAVON, filo: BRONCE, neon: CALIDO },
  { muro: enlucido(0x64646a), piedra: true, marco: HIERRO, filo: BRONCE, neon: FRIO },
  { muro: esmaltado(0x263634), marco: BRONCE, filo: ORO, neon: CALIDO },
  { muro: enlucido(0x40404a), marco: PAVON, filo: ORO, neon: FRIO },
  { muro: esmaltado(0x463428), marco: PAVON, filo: LATON, neon: CALIDO },
];

// --- Los vanos: el hueco de una puerta o una ventana ---

type Vano = 'arco' | 'ojiva' | 'herradura' | 'seta' | 'ovalo' | 'chaflan' | 'escalon' | 'gota' | 'recto';
/** El contorno, desde abajo a la izquierda y por arriba hasta abajo a la derecha. */
function contorno(cual: Vano, [a, b]: Tramo, [y0, y1]: Tramo): Contorno {
  const [m, w, h] = [(a + b) / 2, (b - a) / 2, y1 - y0];
  const n = trozos(20, 10);
  const lado = (puntos: readonly Par[]): Contorno => [...puntos.map(([x, y]) => [m - x * w, y0 + y * h] as const), ...[...puntos].reverse().filter(([x]) => x > 0.001).map(([x, y]) => [m + x * w, y0 + y * h] as const)];
  const suave = (claves: readonly Par[]) => {
    const curva = new THREE.CatmullRomCurve3(claves.map(([x, y]) => v(x, y)), false, 'centripetal').getPoints(n);
    return lado(curva.map((q, i) => [i === n ? 0 : Math.max(0, q.x), Math.max(0, Math.min(1, q.y))] as const));
  };
  const k = Math.min(0.9, w / h);
  if (cual === 'arco') return lado([[1, 0], ...Array.from({ length: n + 1 }, (_, i, g = (i / n) * (Math.PI / 2)) => [i === n ? 0 : Math.cos(g), 1 - k + Math.sin(g) * k] as const)]);
  if (cual === 'ojiva') return suave([[1, 0], [1, 0.45], [0.97, 0.62], [0.72, 0.8], [0.32, 0.9], [0.1, 0.96], [0, 1]]);
  if (cual === 'herradura') return suave([[0.74, 0], [0.74, 0.3], [0.86, 0.42], [1, 0.62], [0.9, 0.82], [0.55, 0.96], [0, 1]]);
  if (cual === 'seta') return suave([[0.8, 0], [0.8, 0.5], [0.84, 0.58], [0.98, 0.66], [0.96, 0.8], [0.62, 0.93], [0, 1]]);
  if (cual === 'ovalo') return suave([[0.34, 0], [0.7, 0.1], [0.96, 0.32], [1, 0.52], [0.9, 0.76], [0.55, 0.95], [0, 1]]);
  if (cual === 'gota') return suave([[0.92, 0], [1, 0.16], [0.94, 0.4], [0.66, 0.66], [0.3, 0.86], [0, 1]]);
  if (cual === 'chaflan') return lado([[1, 0], [1, 1 - k * 0.62], [0.55, 1], [0, 1]]);
  if (cual === 'escalon') return lado([[1, 0], [1, 0.74], [0.8, 0.74], [0.8, 0.87], [0.5, 0.87], [0.5, 1], [0, 1]]);
  return lado([[1, 0], [1, 1], [0, 1]]);
}

/** De qué altura a qué altura está abierto el hueco en ese sitio. */
function abre(c: Contorno, u: number): Tramo | undefined {
  const cortes: number[] = [];
  for (let i = 0; i < c.length; i++) {
    const [a, b] = [c[i], c[(i + 1) % c.length]];
    if (a[0] <= u !== b[0] <= u) cortes.push(a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]));
  }
  return cortes.length < 2 ? undefined : [Math.min(...cortes), Math.max(...cortes)];
}

type Barras = 'rectas' | 'cuadros' | 'tallos' | 'abanico' | 'rombos';
/** Un paño de pared con su hueco, el marco, el cristal y sus barras. */
function hueco(o: Obra, [u0, u1]: Tramo, [y0, y1]: Tramo, c: Contorno, { muro, piedra, marco, filo }: Colores, barras: Barras, { luz = 0, grueso = 0.13, cristal = true } = {}) {
  // La pared, en dos paños que rodean el hueco: así sigue la curva de la calle.
  // Si el hueco llega al suelo, el paño es lo que queda alrededor.
  const pisa = c[0][1] <= y0 + 0.01;
  const dibujo = new THREE.Shape([[u0, y0], ...(pisa ? c : []), [u1, y0], [u1, y1], [u0, y1]].map(([a, b]) => new THREE.Vector2(a, b)));
  if (!pisa) dibujo.holes.push(new THREE.Path(c.map(([a, b]) => new THREE.Vector2(a, b))));
  o.alzado(piedra ? 'piedra' : 'macizo', dibujo, [-0.3, 0], piedra ? { tono: 0xffffff } : muro, 1);
  const deDentro = { alzado: true, cerrado: !pisa };
  moldura(o, c, [[-0.06, -0.24], [-0.06, 0.05], ...curvo([-0.05, 0.07], [grueso * 0.5, 0.11], 0.025, 3), [grueso, 0.08], [grueso, 0]], marco, deDentro);
  moldura(o, c, curvo([grueso * 0.45, 0.105], [grueso * 0.45 + 0.035, 0.105], 0.014, 2), filo, deDentro);
  if (luz) moldura(o, c, curvo([grueso + 0.05, 0.005], [grueso + 0.11, 0.005], 0.035, 2), { tono: luz, brillo: 3.4 }, deDentro);
  const [a, b] = [Math.min(...c.map((q) => q[0])), Math.max(...c.map((q) => q[0]))];
  const [abajo, arriba] = [Math.min(...c.map((q) => q[1])), Math.max(...c.map((q) => q[1]))];
  if (cristal) {
    const vidrio = new THREE.PlaneGeometry(b - a, arriba - abajo, Math.max(1, Math.round((b - a) / 1.5)), 1);
    const { uv } = vidrio.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (b - a), uv.getY(i) * (arriba - abajo));
    o.poner('cristal', vidrio.translate((a + b) / 2, (abajo + arriba) / 2, -0.1), VIDRIO);
  }
  const pone = (x: number, y: number) => v(x, y, -0.06);
  const n = Math.max(2, Math.round((b - a) / 0.55));
  const palo = (u: number, g: number, hasta = 1) => {
    const t = abre(c, u);
    if (t) o.caja('macizo', [u - g, u + g], [t[0], t[0] + (t[1] - t[0]) * hasta], [-0.1, -0.03], HIERRO);
  };
  const travesano = (y: number) => {
    // Por dentro del hueco a esa altura.
    const xs = Array.from({ length: 41 }, (_, i) => a + ((b - a) * i) / 40).filter((u) => { const t = abre(c, u); return t && t[0] <= y && t[1] >= y; });
    if (xs.length > 1) o.caja('macizo', [xs[0], xs.at(-1)!], [y - 0.017, y + 0.017], [-0.1, -0.025], HIERRO);
  };
  const h = arriba - abajo;
  if (barras === 'abanico') {
    // Desde un sol a media altura, rayos hasta el borde.
    const [m, y] = [(a + b) / 2, abajo + h * 0.62];
    travesano(y);
    for (let i = 1; i < n; i++) palo(a + ((b - a) * i) / n, 0.014, 0.62);
    for (let i = 1; i < 8; i++) {
      const g = (i / 8) * Math.PI;
      let l = 0;
      while (l < h) { const t = abre(c, m + Math.cos(g) * l); if (!t || y + Math.sin(g) * l > t[1]) break; l += 0.04; }
      o.tubo([pone(m + Math.cos(g) * 0.16, y + Math.sin(g) * 0.16), pone(m + Math.cos(g) * l, y + Math.sin(g) * l)], 0.013, i % 2 ? HIERRO : filo, { lados: 4, pasos: 1, recto: true });
    }
    o.poner('macizo', new THREE.TorusGeometry(0.16, 0.018, 5, trozos(14, 8), Math.PI).translate(m, y, -0.05), filo);
    return;
  }
  if (barras === 'tallos') {
    for (const s of [-1, 1]) {
      const tallo = latigo([0.02, 0], 1.5, h * 0.98, -0.5 / h, 5.4 / h, 14).map(([x, y]) => [(a + b) / 2 + s * x, abajo + y] as const).filter(([x, y]) => { const t = abre(c, x); return t && y < t[1] - 0.03; });
      if (tallo.length > 3) {
        rizo(o, tallo, 0.018, HIERRO, pone, 5, false);
        hojear(o, tallo, pone, BASTO ? 3 : 5, 0.2, [filo, BRONCE], 0.95);
      }
      for (const f of [0.38, 0.72]) palo((a + b) / 2 + s * f * ((b - a) / 2), 0.013);
    }
    travesano(abajo + h * 0.2);
    return;
  }
  if (barras === 'rombos') {
    const paso = 0.42;
    for (let k = -Math.ceil(h / paso); k * paso < b - a; k++) for (const s of [-1, 1]) {
      let de: Par | undefined;
      let fin: Par | undefined;
      for (let y = abajo; y <= arriba; y += 0.05) {
        const x = s > 0 ? a + k * paso + (y - abajo) : b - k * paso - (y - abajo);
        const t = x > a && x < b ? abre(c, x) : undefined;
        if (!t || y < t[0] || y > t[1]) continue;
        de ??= [x, y];
        fin = [x, y];
      }
      if (de && fin && fin[1] - de[1] > 0.1) o.tubo([pone(...de), pone(...fin)], 0.011, k % 2 ? HIERRO : filo, { lados: 3, pasos: 1, recto: true });
    }
    return;
  }
  for (let i = 1; i < n; i++) palo(a + ((b - a) * i) / n, i === n / 2 ? 0.026 : 0.014);
  if (barras === 'cuadros') for (let y = abajo + 0.55; y < arriba - 0.15; y += 0.55) travesano(y);
  else travesano(abajo + h * 0.7);
}

/** Lo que se ve por una ventana de arriba, con cuatro cosas: pared con luz, cortinas, una lámpara y quizá una planta o un gato. */
function cuarto(o: Obra, [u0, u1]: Tramo, [y0, y1]: Tramo, semilla: number, luz: number) {
  const azar = dado(semilla);
  const [w, m] = [u1 - u0, (u0 + u1) / 2];
  const pared = [0x6e5844, 0x5c5c56, 0x5e4e48, 0x4a5058, 0x74664c][Math.floor(azar() * 5)];
  o.dentro([[m, y1 - 0.7, -0.6, [0xffcf96, 0xffba78, 0xffe0bc][Math.floor(azar() * 3)], 4 * luz + 0.15]], () => {
    o.caja('macizo', [u0, u1], [y0, y1], [-1.5, -1.42], { tono: pared, aspero: 0.8 });
    o.caja('macizo', [u0, u1], [y0, y0 + 0.03], [-1.5, -0.1], NOGAL);
    o.caja('macizo', [u0, u1], [y1 - 0.03, y1], [-1.5, -0.1], { tono: 0x6a5a48, aspero: 0.8 });
    for (const u of [u0, u1 - 0.03]) o.caja('macizo', [u, u + 0.03], [y0, y1], [-1.5, -0.1], { tono: pared, aspero: 0.8 });
    const tela: Acabado = { tono: [0x5a3430, 0x38464e, 0xb8a888, 0x46424e, 0x7a6a54][Math.floor(azar() * 5)], aspero: 0.9, brillo: 0.06 * luz };
    const cae = azar() < 0.5 ? 0.24 : 0.14;
    for (const s of [-1, 1]) for (let i = 0; i < (BASTO ? 2 : 4); i++) {
      const u = m + s * (w / 2 - 0.05 - ((i + 0.5) * w * cae) / (BASTO ? 2 : 4));
      o.poner('macizo', new THREE.CylinderGeometry(0.05, 0.085, y1 - y0 - 0.1, 6, 1, true).scale(1.2, 1, 0.7).translate(u, (y0 + y1) / 2, -0.28), tela);
    }
    const suerte = azar();
    if (suerte < 0.45) {
      o.tubo([v(m, y1, -0.8), v(m, y1 - 0.5, -0.8)], 0.01, HIERRO, { lados: 3, pasos: 1, recto: true });
      torno(o, [[0.03, 0.2], [0.14, 0.12], [0.24, 0]], { tono: 0xffcf8c, brillo: 0.15 + 2.6 * luz }, v(m, y1 - 0.72, -0.8), 14);
    } else if (suerte < 0.75) {
      const u = m + (azar() - 0.5) * w * 0.4;
      torno(o, [[0.05, 1.5], [0.2, 1.24], [0.21, 1.2]], { tono: 0xffc07c, brillo: 0.15 + 2.4 * luz }, v(u, y0, -0.9), 12);
      o.tubo([v(u, y0, -0.9), v(u, y0 + 1.3, -0.9)], 0.014, LATON, { lados: 4, pasos: 1, recto: true });
    } else {
      o.caja('macizo', [m - w * 0.28, m + w * 0.28], [y0, y0 + 1.7], [-1.42, -1.15], NOGAL);
      for (let k = 0; k < 3; k++) o.caja('macizo', [m - w * 0.25, m + w * (0.05 + azar() * 0.2)], [y0 + 0.2 + k * 0.5, y0 + 0.45 + k * 0.5], [-1.2, -1.12], { tono: [0x6b2f2a, 0x2f4a52, 0x7a5a2c][k], aspero: 0.6 });
    }
  });
}

// --- Barandillas y antepechos ---

type Baranda = 'panza' | 'aros' | 'ondas' | 'rayos';
function barandilla(o: Obra, camino: readonly Par[], y: number, cual: Baranda, filo: Acabado) {
  const largo = [0];
  for (let i = 1; i < camino.length; i++) largo.push(largo[i - 1] + Math.hypot(camino[i][0] - camino[i - 1][0], camino[i][1] - camino[i - 1][1]));
  const total = largo.at(-1)!;
  const en = (l: number) => {
    let i = 1;
    while (i < camino.length - 1 && largo[i] < l) i++;
    const t = (l - largo[i - 1]) / (largo[i] - largo[i - 1] || 1);
    return [camino[i - 1][0] + (camino[i][0] - camino[i - 1][0]) * t, camino[i - 1][1] + (camino[i][1] - camino[i - 1][1]) * t] as const;
  };
  moldura(o, camino, [[-0.03, y + 0.94], [0.03, y + 0.94], [0.04, y + 0.97], [0.03, y + 1], [-0.03, y + 1]], PAVON);
  moldura(o, camino, [[-0.012, y + 0.08], [0.012, y + 0.08], [0.012, y + 0.105], [-0.012, y + 0.105]], HIERRO);
  const paso = (cual === 'aros' ? 0.42 : cual === 'ondas' ? 0.66 : 0.2) * (BASTO && cual !== 'aros' && cual !== 'ondas' ? 1.6 : 1);
  const n = Math.max(2, Math.round(total / paso));
  const w = total / n;
  const punto = (l: number, h: number, sale = 0) => { const [a, b] = en(Math.min(total, Math.max(0, l))); return v(a, y + h, b + sale); };
  for (let i = 0; i <= n; i++) {
    if (cual === 'panza') o.tubo([punto(i * w, 0.1), punto(i * w, 0.3, 0.11), punto(i * w, 0.55, 0.05), punto(i * w, 0.94)], 0.011, i % 4 ? HIERRO : filo, { lados: trozos(5, 4), pasos: trozos(14, 7) });
    else o.tubo([punto(i * w, 0.1), punto(i * w, 0.94)], cual === 'rayos' ? 0.009 : 0.013, HIERRO, { lados: 4, pasos: 1, recto: true });
    if (i === n) break;
    if (cual === 'aros') {
      const [a, b] = [punto((i + 0.5) * w, 0.52), w * 0.44];
      o.poner('macizo', new THREE.TorusGeometry(b, 0.012, 4, trozos(20, 10)).scale(1, 1.6, 1).translate(a.x, a.y, a.z), i % 2 ? filo : HIERRO);
    }
    if (cual === 'ondas') for (const s of [0, 1]) o.tubo(Array.from({ length: 13 }, (_, k) => punto((i + k / 12) * w, 0.52 + Math.sin((k / 12 + s / 2) * 2 * Math.PI) * 0.27)), 0.012, s ? filo : HIERRO, { lados: BASTO ? 8 : 6, pasos: BASTO ? 32 : 24 });
  }
  if (cual === 'rayos') moldura(o, camino, curvo([0.014, y + 0.5], [0.014, y + 0.6], 0.02, 2), filo);
}

/** Losa de balcón con su molde, para poner encima una barandilla. */
function losaBalcon(o: Obra, [a, b]: Tramo, y: number, vuelo: number, { filo, marco }: Colores, cual: Baranda, r = 0.3) {
  const borde = volado([a, b], vuelo, Math.min(r, vuelo * 0.9));
  moldura(o, borde, [[-vuelo, y - 0.3], [-0.2, y - 0.3], ...curvo([-0.18, y - 0.28], [-0.02, y - 0.12], -0.04, 3), [0, y - 0.1], [0, y], [-vuelo, y]], marco);
  moldura(o, borde, curvo([0.004, y - 0.07], [0.004, y - 0.035], 0.012, 2), filo);
  barandilla(o, volado([a + 0.05, b - 0.05], vuelo - 0.05, Math.min(r, vuelo * 0.8)), y, cual, filo);
}

// --- Las plantas ---

type Piso = 'huecos' | 'corrido' | 'mirador' | 'galeria' | 'pantalla' | 'roseton';
interface Gusto {
  vano: Vano;
  barras: Barras;
  baranda: Baranda;
}

function planta(o: Obra, cual: Piso, [u0, u1]: Tramo, [y0, y1]: Tramo, c: Colores, g: Gusto, semilla: number) {
  const azar = dado(semilla);
  const w = u1 - u0;
  const luz = () => { const s = azar(); return s < 0.42 ? 0.03 : 0.35 + s * 0.55; };
  const alumbra = (u: number, l: number) => l > 0.1 && o.foco(u, (y0 + y1) / 2, 0.9, CALOR, 1.6 * l);
  if (cual === 'corrido') {
    const n = Math.max(1, Math.round(w / 3.4));
    for (let i = 0; i < n; i++) {
      const [a, b] = [u0 + (i * w) / n + 0.16, u0 + ((i + 1) * w) / n - 0.16];
      const l = luz();
      cuarto(o, [a, b], [y0 + 0.02, y1 - 0.02], semilla + i, l);
      ventanal(o, [a, b], [y0 + 0.02, y1 - 0.02], Math.round((b - a) / 0.55), 0.02, BASTO ? 0.1 : 0.5);
      alumbra((a + b) / 2, l);
    }
    for (let i = 0; i <= n; i++) o.caja('macizo', [u0 + (i * w) / n - 0.17, u0 + (i * w) / n + 0.17], [y0, y1], [-0.4, 0.14], c.muro);
    barandilla(o, [[u0 + 0.2, 0.16], [(u0 + u1) / 2, 0.16], [u1 - 0.2, 0.16]], y0, g.baranda, c.filo);
    return;
  }
  if (cual === 'pantalla') {
    // Una imagen de luz que se mueve en la lluvia, con otro color y otro recorte.
    const alto = y1 - y0 - 0.7;
    const ancho = Math.min(w - 1.2, alto * 1.5);
    const m = (u0 + u1) / 2;
    const marco = contorno(g.vano === 'gota' || g.vano === 'herradura' ? 'chaflan' : g.vano, [m - ancho / 2, m + ancho / 2], [y0 + 0.35, y1 - 0.35]);
    // A los lados, ventanas: la pared lisa parecía sin acabar.
    const vecino = m - ancho / 2 - 0.4 - u0;
    const conVentanas = vecino > 0.9;
    const suyo: Tramo = conVentanas ? [u0 + vecino, u1 - vecino] : [u0, u1];
    if (conVentanas) for (const [a, b] of [[u0, suyo[0]], [suyo[1], u1]] as const) {
      const [centro, medio] = [(a + b) / 2, Math.min(0.75, (b - a) / 2 - 0.25)];
      cuarto(o, [centro - medio, centro + medio], [y0 + 0.2, y1 - 0.1], semilla + Math.round(a), luz());
      hueco(o, [a, b], [y0, y1], contorno(g.vano, [centro - medio, centro + medio], [y0 + 0.5, y1 - 0.4]), c, g.barras);
    }
    hueco(o, suyo, [y0, y1], marco, c, 'rectas', { cristal: false, luz: c.neon, grueso: 0.18 });
    const cartel = new THREE.PlaneGeometry(ancho + 0.1, alto, Math.ceil(ancho / 1.5), 1);
    const [x, y, tw, th] = [VISTAS.pantalla, VISTAS.flor, VISTAS.hoja][semilla % 3];
    recortar(cartel, semilla % 2 ? [x, y + th * 0.1, tw, th * 0.6] : [x + tw, y + th * 0.3, -tw, th * 0.6]);
    const tono = [0xffd8b0, 0xc8d8ff, 0xffe0c0, 0xc8ccf0][semilla % 4];
    o.poner('vista', cartel.translate(m, (y0 + y1) / 2, -0.13), { tono, brillo: 1.3 });
    for (const s of [-0.3, 0.3]) o.foco(m + ancho * s, (y0 + y1) / 2, 1.3, tono, 4);
    return;
  }
  if (cual === 'roseton') {
    const [m, r] = [(u0 + u1) / 2, Math.min(w * 0.3, (y1 - y0) / 2 - 0.25)];
    const y = (y0 + y1) / 2;
    const rueda = Array.from({ length: trozos(36, 18) }, (_, i, g2 = Math.PI * 1.5 - (i / trozos(36, 18)) * 2 * Math.PI) => [m + Math.cos(g2) * r, y + Math.sin(g2) * r] as const);
    hueco(o, [m - r - 0.5, m + r + 0.5], [y0, y1], rueda, c, 'abanico', { cristal: false, luz: semilla % 2 ? c.neon : 0 });
    const luzVidriera = new THREE.CircleGeometry(r + 0.03, trozos(36, 18));
    const { uv } = luzVidriera.attributes;
    const [x, vy, vw, vh] = VISTAS.vidriera;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, x + vw * uv.getX(i), 1 - vy - vh * (0.05 + 0.45 * (1 - uv.getY(i))));
    const tono = [0xffd0a0, 0xc0dcf0, 0xffdcb8][semilla % 3];
    o.poner('vista', luzVidriera.translate(m, y, -0.12), { tono, brillo: 1.1 });
    o.foco(m, y, 1.1, tono, 3.4);
    const vecino = (m - r - 0.5 - u0);
    if (vecino > 0.9) for (const [a, b] of [[u0, m - r - 0.5], [m + r + 0.5, u1]] as const) {
      const l = luz();
      cuarto(o, [a + 0.12, b - 0.12], [y0 + 0.2, y1 - 0.1], semilla + Math.round(a), l);
      hueco(o, [a, b], [y0, y1], contorno(g.vano, [a + 0.3, b - 0.3], [y0 + 0.5, y1 - 0.4]), c, g.barras);
    } else for (const [a, b] of [[u0, m - r - 0.5], [m + r + 0.5, u1]] as const) o.caja(c.piedra ? 'piedra' : 'macizo', [a, b], [y0, y1], [-0.3, 0], c.piedra ? { tono: 0xffffff } : c.muro);
    return;
  }
  if (cual === 'galeria') {
    // Metida hacia dentro: columnas, un techo con luz y, al fondo, las puertas.
    const n = Math.max(3, Math.round(w / 1.7));
    const l = 0.4 + azar() * 0.4;
    o.caja('macizo', [u0, u1], [y0, y0 + 0.04], [-1.3, 0], NOGAL);
    for (const u of [u0, u1 - 0.12]) o.caja('macizo', [u, u + 0.12], [y0, y1], [-1.3, 0], c.muro);
    for (let i = 0; i < n; i++) {
      const [a, b] = [u0 + (i * w) / n, u0 + ((i + 1) * w) / n];
      o.caja('macizo', [a, b], [y0, y1], [-1.35, -1.3], { ...c.muro, brillo: 0.03 });
      // La puerta del balcón: dos hojas con sus vidrios; unas con la luz dada, otras con la cortina echada y otras a oscuras.
      const [p, q, tope] = [a + (w / n) * 0.24, b - (w / n) * 0.24, y1 - 0.6];
      const suerte = (i * 5 + semilla) % 7;
      o.caja('macizo', [p, q], [y0 + 0.08, tope], [-1.3, -1.27], suerte < 2 ? { tono: 0xffbe7c, brillo: 0.55 } : suerte < 4 ? { tono: 0x6a5240, aspero: 0.9, brillo: 0.12 } : { tono: 0x141a22, metal: 0.4, aspero: 0.12 });
      if (suerte < 4) for (const [x0, x1] of [[p, p + (q - p) * 0.2], [q - (q - p) * 0.2, q]] as const) o.caja('macizo', [x0, x1], [y0 + 0.08, tope], [-1.27, -1.255], { tono: 0x4a3830, aspero: 0.9 });
      for (const x of [p, (p + q) / 2, q]) o.caja('macizo', [x - 0.03, x + 0.03], [y0, tope + 0.05], [-1.29, -1.22], c.marco);
      for (const y of [y0 + 0.5, y0 + (tope - y0) * 0.62, tope]) o.caja('macizo', [p - 0.05, q + 0.05], [y - 0.022, y + 0.022], [-1.29, -1.23], c.marco);
      torno(o, [[0.14, y1 - y0], [0.15, y1 - y0 - 0.12], [0.08, y1 - y0 - 0.34], [0.075, 0.4], [0.12, 0.14], [0.13, 0]], c.marco, v(a + (i ? 0 : 0.16), y0, -0.12), 12);
      torno(o, [[0.085, y1 - y0 - 0.36], [0.1, y1 - y0 - 0.4], [0.085, y1 - y0 - 0.44]], c.filo, v(a + (i ? 0 : 0.16), y0, -0.12), 12);
    }
    o.caja('macizo', [u0, u1], [y1 - 0.06, y1], [-1.3, 0], { tono: 0x8a6a48, aspero: 0.7, brillo: 0.12 });
    for (let i = 0; i < n; i += 2) bola(o, v(u0 + ((i + 0.5) * w) / n, y1 - 0.35, -0.6), 0.12, { tono: 0xffd8a0, brillo: 3 * l }, 'macizo', 10);
    for (const f of [0.25, 0.75]) o.foco(u0 + w * f, y1 - 0.6, -0.4, CALOR, 3 * l);
    barandilla(o, [[u0 + 0.1, 0.02], [(u0 + u1) / 2, 0.02], [u1 - 0.1, 0.02]], y0, g.baranda, c.filo);
    return;
  }
  // Los huecos sueltos; en el mirador, el de en medio sale como un farol.
  const n = Math.max(2, Math.round(w / 2.2));
  const paso = w / n;
  const farol: Tramo | undefined = cual === 'mirador' ? [(u0 + u1) / 2 - Math.min(1.6, w * 0.24), (u0 + u1) / 2 + Math.min(1.6, w * 0.24)] : undefined;
  if (farol) {
    const l = Math.max(0.5, luz());
    const camino = volado(farol, 0.72, 0.6, trozos(9, 4));
    cuarto(o, farol, [y0, y1], semilla + 9, l);
    cristalera(o, camino, [y0 + 0.5, y1 - 0.25], 0.34);
    moldura(o, camino, [[-0.7, y0 - 0.34], [-0.4, y0 - 0.3], ...curvo([-0.36, y0 - 0.28], [-0.02, y0 + 0.02], -0.06, 4), [0.02, y0 + 0.06], [0.02, y0 + 0.42], [0.05, y0 + 0.46], [0.05, y0 + 0.5], [-0.5, y0 + 0.5]], c.muro);
    moldura(o, camino, curvo([0.022, y0 + 0.24], [0.022, y0 + 0.29], 0.015, 2), c.filo);
    // El sombrero del farol.
    moldura(o, camino, [[0.02, y1 - 0.26], [0.09, y1 - 0.24], [0.09, y1 - 0.16], ...curvo([0.06, y1 - 0.14], [-0.55, y1 + 0.24], 0.1, 5), [-0.7, y1 + 0.26]], c.marco);
    alumbra((farol[0] + farol[1]) / 2, l * 1.6);
    for (const [a, b] of [[u0, farol[0]], [farol[1], u1]] as const) paños(a, b);
    return;
  }
  paños(u0, u1);
  function paños(a: number, b: number) {
    const k = Math.max(1, Math.round((b - a) / paso));
    for (let i = 0; i < k; i++) {
      const [p, q] = [a + (i * (b - a)) / k, a + ((i + 1) * (b - a)) / k];
      const l = luz();
      const mide = Math.min((q - p) / 2 - 0.22, 0.95);
      const m = (p + q) / 2;
      const puerta = semilla % 3 === 0;
      cuarto(o, [p + 0.05, q - 0.05], [y0 + 0.05, y1 - 0.05], semilla * 3 + i, l);
      hueco(o, [p, q], [y0, y1], contorno(g.vano, [m - mide, m + mide], [y0 + (puerta ? 0.02 : 0.62), y1 - 0.32]), c, g.barras);
      alumbra(m, l);
      if (puerta) losaBalcon(o, [p + 0.08, q - 0.08], y0 + 0.02, 0.55, c, g.baranda);
      else {
        moldura(o, [[m - mide - 0.18, 0], [m - mide - 0.18, 0.1], [m + mide + 0.18, 0.1], [m + mide + 0.18, 0]], [[-0.05, y0 + 0.5], [0, y0 + 0.5], ...curvo([0.02, y0 + 0.52], [0.06, y0 + 0.58], 0.015, 2), [0.06, y0 + 0.62], [-0.1, y0 + 0.62]], c.marco);
        if ((i + semilla) % 4 === 1) colgante(o, m, mide * 1.7, y0 + 0.62, 0.12, semilla + i);
      }
    }
  }
}

// --- Los bajos ---

type Bajo = 'taller' | 'persiana' | 'lunas' | 'mirador' | 'portada' | 'arcos' | 'rincon';
/** La planta de la tienda. Devuelve por dónde se entra, para no poner nada delante. */
function tienda(o: Obra, cual: Bajo, [u0, u1]: Tramo, alto: number, c: Colores, g: Gusto, oficio: Oficio, semilla: number, luz: number, perfilado = true) {
  const [w, m] = [u1 - u0, (u0 + u1) / 2];
  const deLuz = Math.max(0.1, luz);
  if (cual !== 'persiana') local(o, [u0 + 0.05, u1 - 0.05], alto, oficio, semilla, luz);
  if (cual !== 'persiana') for (const f of [0.25, 0.75]) o.foco(u0 + w * f, 1.8, 0.9, CALOR, 3.8 * deLuz);
  const zocalo = (a: number, b: number, d = 0) => moldura(o, [[a, d], [a, d + 0.1], [(a + b) / 2, d + 0.1], [b, d + 0.1], [b, d]], [[-0.02, 0], [-0.02, 0.28], ...curvo([0, 0.3], [0.05, 0.38], -0.015, 3), [0.05, 0.41], [-0.1, 0.43]], c.marco);
  if (cual === 'persiana') {
    // Ya cerró: la persiana echada, de lamas, con un dibujo de latón de lado a lado.
    const paños = Math.max(2, Math.round(w / 2.6));
    for (let i = 0; i < paños; i++) {
      const [a, b] = [u0 + (i * w) / paños + 0.13, u0 + ((i + 1) * w) / paños - 0.13];
      const lamas = Array.from({ length: BASTO ? 10 : 20 }, (_, k): Par => [k % 2 ? -0.16 : -0.2, 0.1 + (k * (alto - 0.75)) / (BASTO ? 9 : 19)]);
      moldura(o, [[a, 0], [(a + b) / 2, 0], [b, 0]], lamas, { tono: 0x3c3e42, metal: 0.7, aspero: 0.42 });
      o.caja('macizo', [a, b], [0, 0.1], [-0.24, -0.1], c.marco);
      o.caja('macizo', [a - 0.05, b + 0.05], [alto - 0.65, alto], [-0.3, 0.04], c.muro);
      const [x, y, r] = [(a + b) / 2, alto * 0.42, Math.min(b - a, alto) * 0.36];
      for (const s of [-1, 1]) {
        rizo(o, latigo([0, -r], 1.2, r * 2.2, 0.9 / r, -3.2 / r, 14).map(([p, q]) => [x + s * p, y + q] as const), 0.02, c.filo, (p, q) => v(p, q, -0.12), 5);
        rizo(o, latigo([0, -r * 0.2], 0.9, r * 1.2, -0.8 / r, 5 / r, 10).map(([p, q]) => [x + s * p, y + q] as const), 0.013, BRONCE, (p, q) => v(p, q, -0.12), 4);
      }
      lirio(o, v(x, y + r * 0.2, -0.1), v(0, 0.4, 1), r * 0.3);
      bola(o, v(x, alto - 0.33, 0.12), 0.1, { tono: 0xffdca8, brillo: 1.8 }, 'macizo', 10);
      o.foco(x, alto - 0.5, 0.7, CALOR, 1.5);
    }
    for (let i = 0; i <= paños; i++) poste(o, Math.min(u1 - 0.08, Math.max(u0 + 0.08, u0 + (i * w) / paños)), alto, c);
    return;
  }
  if (cual === 'lunas' || cual === 'rincon') {
    const n = w > 6.5 ? 3 : 2;
    // La puerta, en un lado distinto cada vez.
    const suya = semilla % n;
    const ancho = (w - 1.5) / (n - 1);
    let u = u0;
    for (let i = 0; i < n; i++) {
      const [a, b] = [u, u + (i === suya ? 1.5 : ancho)];
      u = b;
      if (i === suya) puertaCristal(o, [a + 0.16, b - 0.16], alto - 0.05, c, g);
      else {
        ventanal(o, [a + 0.16, b - 0.16], [0.42, alto - 0.03], Math.max(2, Math.round((b - a) / 0.6)), 0.02, semilla % 2 ? 0.7 : 0.1);
        zocalo(a + 0.12, b - 0.12);
      }
      if (i) cual === 'lunas' && !BASTO ? pilastra(o, a, 0.3, [0, alto], 0.16, semilla + i) : poste(o, a, alto, c);
    }
    for (const x of [u0 + 0.08, u1 - 0.08]) poste(o, x, alto, c);
    return;
  }
  if (cual === 'mirador') {
    const puerta: Tramo = semilla % 2 ? [u0, u0 + 1.6] : [u1 - 1.6, u1];
    const luna: Tramo = semilla % 2 ? [u0 + 1.6, u1] : [u0, u1 - 1.6];
    const camino = volado([luna[0] + 0.1, luna[1] - 0.1], 0.5, 0.45);
    cristalera(o, camino, [0.5, alto - 0.1], semilla % 3 ? 0.55 : 0.3);
    moldura(o, camino, [[0.1, 0], [0.1, 0.24], ...curvo([0.08, 0.26], [0.02, 0.44], -0.03, 3), [0.03, 0.5], [-0.5, 0.52]], c.muro);
    moldura(o, camino, curvo([0.09, 0.2], [0.09, 0.235], 0.012, 2), c.filo);
    moldura(o, camino, [[-0.5, alto - 0.12], [0.03, alto - 0.12], [0.08, alto - 0.04], [0.08, alto], [-0.5, alto]], c.marco);
    o.topeCaja([luna[0] + 0.1, luna[1] - 0.1], [0, 0.6], alto);
    puertaCristal(o, [puerta[0] + 0.16, puerta[1] - 0.16], alto - 0.05, c, g);
    for (const x of [u0 + 0.08, u1 - 0.08]) poste(o, x, alto, c);
    return;
  }
  if (cual === 'taller') {
    const [luna, puerta]: Tramo[] = [[u0, u1 - 1.75], [u1 - 1.75, u1]];
    lunaDelTaller(o, [luna[0] + 0.1, luna[1] - 0.1], alto, c.marco);
    rotuloDelTaller(o, u0 + 1.42, alto - 0.56, 0.72);
    o.topeCaja([luna[0] + 0.1, luna[1] - 0.1], [0, 0.6], alto);
    puertaCristal(o, [puerta[0] + 0.16, puerta[1] - 0.16], alto - 0.05, c, g);
    libelulaDePuerta(o, [puerta[0] + 0.5, puerta[1] - 0.5], [1.15, 2.35], -0.085);
    for (const x of [u0 + 0.08, u1 - 0.08]) poste(o, x, alto, c);
    return;
  }
  if (cual === 'arcos') {
    const n = Math.max(2, Math.round(w / 2.4));
    const suya = semilla % n;
    for (let i = 0; i < n; i++) {
      const [a, b] = [u0 + (i * w) / n, u0 + ((i + 1) * w) / n];
      const mide = (b - a) / 2 - 0.26;
      const medio = (a + b) / 2;
      hueco(o, [a, b], [0, alto], contorno(g.vano, [medio - mide, medio + mide], [i === suya ? 0 : 0.5, alto - 0.35]), c, i === suya ? 'rectas' : g.barras, { luz: semilla % 3 || !perfilado ? 0 : c.neon });
      if (i === suya) tirador(o, medio, -0.02, c.filo);
      if (i) { hojaViva(o, v(a, alto - 1.15, 0.03), v(0, 1, 0.2), v(0, 0, 1), 0.62, 0.2, BRONCE, 0.7); lirio(o, v(a, alto - 0.5, 0.07), v(0, 0.3, 1), 0.15); }
    }
    return;
  }
  // La portada: un hueco grande, de lado a lado, con las puertas en medio.
  const c1 = contorno(g.vano, [u0 + 0.45, u1 - 0.45], [0, alto - 0.28]);
  hueco(o, [u0, u1], [0, alto], c1, c, g.barras === 'rombos' ? 'rectas' : g.barras, { luz: !perfilado ? 0 : semilla % 2 ? 0xffc684 : c.neon, grueso: 0.2 });
  for (const s of [-1, 1]) {
    // Al lado de las puertas, medio muro por dentro del cristal.
    const [a, b] = s < 0 ? [u0 + 0.75, m - 1.05] : [m + 1.05, u1 - 0.75];
    if (b - a > 0.3) o.caja('macizo', [a, b], [0, 0.44], [-0.14, 0.02], c.marco);
    o.caja('macizo', [m + s * 1.0 - 0.04, m + s * 1.0 + 0.04], [0, Math.min(2.5, alto - 0.9)], [-0.14, 0.02], c.marco);
    tirador(o, m + s * 0.12, -0.03, c.filo);
  }
  o.caja('macizo', [m - 1.0, m + 1.0], [Math.min(2.5, alto - 0.9), Math.min(2.5, alto - 0.9) + 0.09], [-0.14, 0.03], c.filo);
}
const poste = (o: Obra, u: number, alto: number, { marco, filo }: Colores) => {
  o.caja('macizo', [u - 0.13, u + 0.13], [0, alto], [-0.4, 0.14], marco);
  o.caja('macizo', [u - 0.18, u + 0.18], [0, 0.4], [-0.4, 0.2], marco);
  for (const k of [-0.07, 0.07]) o.tubo([v(u + k, 0.45, 0.145), v(u + k, alto - 0.15, 0.145)], 0.012, filo, { lados: 4, pasos: 2, recto: true });
};
const tirador = (o: Obra, u: number, d: number, filo: Acabado) => o.tubo([v(u, 0.85, d), v(u + 0.03, 1.02, d + 0.07), v(u, 1.24, d + 0.07), v(u, 1.42, d)], 0.017, filo, { lados: 5, pasos: 8 });
function puertaCristal(o: Obra, [a, b]: Tramo, alto: number, c: Colores, g: Gusto) {
  const m = (a + b) / 2;
  hueco(o, [a - 0.05, b + 0.05], [0, alto], contorno(g.vano === 'ovalo' || g.vano === 'gota' ? 'arco' : g.vano, [a + 0.1, b - 0.1], [0, alto - 0.3]), c, g.barras === 'tallos' ? 'tallos' : 'rectas', { grueso: 0.09 });
  o.caja('macizo', [a + 0.12, b - 0.12], [0, 0.26], [-0.12, -0.03], c.marco);
  tirador(o, m + 0.12, -0.04, c.filo);
  o.caja('macizo', [a, b], [0, 0.03], [0, 0.4], { tono: 0x3a3a3e, aspero: 0.4 });
}

/** El portal de los vecinos: puerta de madera, tarjetero y un farol. */
function portalVecinos(o: Obra, [u0, u1]: Tramo, alto: number, c: Colores, g: Gusto, semilla: number) {
  const m = (u0 + u1) / 2;
  const mide = (u1 - u0) / 2 - 0.28;
  hueco(o, [u0, u1], [0, alto], contorno(g.vano, [m - mide, m + mide], [0, Math.min(3.1, alto - 0.35)]), c, 'rectas', { cristal: false });
  const madera: Acabado = { tono: [0x4a2c1e, 0x243234, 0x3e2622, 0x282e38][semilla % 4], aspero: 0.25 };
  o.caja('macizo', [m - mide - 0.05, m + mide + 0.05], [0, 2.25], [-0.26, -0.14], madera);
  o.caja('macizo', [m - mide - 0.05, m + mide + 0.05], [2.25, alto - 0.2], [-0.24, -0.2], { tono: 0xffc27a, brillo: 0.7 });
  for (const s of [-1, 1]) for (const [a, b] of [[0.18, 0.85], [1.0, 2.05]]) o.caja('macizo', [m + s * mide * 0.48 - mide * 0.32, m + s * mide * 0.48 + mide * 0.32], [a, b], [-0.14, -0.115], { ...madera, aspero: 0.4 });
  tirador(o, m + 0.09, -0.12, c.filo);
  o.caja('macizo', [u1 - 0.2, u1 - 0.06], [1.2, 1.6], [0, 0.04], c.filo);
  o.tubo([v(m, alto - 0.12, 0), v(m, alto - 0.04, 0.24), v(m, alto - 0.2, 0.36)], 0.016, BRONCE, { lados: 5, pasos: 8 });
  bola(o, v(m, alto - 0.34, 0.36), 0.11, { tono: 0xffdca8, brillo: 3.6 }, 'macizo', 12);
  o.foco(m, alto - 0.5, 0.6, CALOR, 2.6, true);
}

// --- Los remates ---

type Remate = 'cresteria' | 'fronton' | 'cupula' | 'aletas' | 'jardin' | 'invernadero' | 'ola' | 'liso';
function rematar(o: Obra, cual: Remate, [u0, u1]: Tramo, y: number, c: Colores, g: Gusto, semilla: number) {
  const [m, w] = [(u0 + u1) / 2, u1 - u0];
  if (cual === 'cresteria') return cresteria(o, [u0 + 0.2, u1 - 0.2], y, 0.1);
  if (cual === 'fronton' || cual === 'ola') {
    const [r, h] = [Math.min(w * 0.42, 3.4), cual === 'ola' ? 1.5 : 2.3];
    const perfil: Contorno = (cual === 'ola' ? [[-1, 0], [-0.9, 0.35], [-0.66, 0.5], [-0.42, 0.32], [-0.2, 0.6], [0, 1], [0.2, 0.6], [0.42, 0.32], [0.66, 0.5], [0.9, 0.35], [1, 0]] : contorno(g.vano === 'recto' || g.vano === 'ovalo' ? 'arco' : g.vano, [-1, 1], [0, 1])).map(([a, b]) => [m + a * r, y + b * h] as const);
    const linea = cual === 'ola' ? new THREE.CatmullRomCurve3(perfil.map(([a, b]) => v(a, b)), false, 'centripetal').getPoints(trozos(36, 18)).map((q) => [q.x, Math.max(y, q.y)] as const) : perfil;
    o.alzado('macizo', new THREE.Shape(linea.map(([a, b]) => new THREE.Vector2(a, b))), [-0.35, 0.02], c.muro, 1);
    moldura(o, linea, [[-0.05, -0.35], [-0.05, 0.05], ...curvo([-0.04, 0.07], [0.09, 0.12], 0.03, 3), [0.12, 0.08], [0.12, -0.35]], c.marco, { alzado: true });
    moldura(o, linea, curvo([0.02, 0.12], [0.06, 0.12], 0.015, 2), c.filo, { alzado: true });
    lirio(o, v(m, y + h * 0.42, 0.08), v(0, 0.2, 1), h * 0.17, NACAR);
    for (const s of [-1, 1]) rizo(o, latigo([0, 0], Math.PI / 2, h * 0.9, -1.4 / h, -5 / h, 12).map(([a, b]) => [m + s * a, y + h * 0.1 + b * 0.5] as const), 0.022, BRONCE, (a, b) => v(a, b, 0.05));
    torno(o, [[0, 0.9], [0.02, 0.6], [0.07, 0.5], [0.03, 0.4], [0.06, 0.1], [0.1, 0]], c.filo, v(m, y + h + 0.08, -0.1), 10);
    return;
  }
  if (cual === 'cupula') {
    const u = [m, u0 + 1.6, u1 - 1.6][semilla % 3];
    const r = Math.min(1.5, w * 0.2);
    torno(o, [[r, 1], [r, 0]], c.muro, v(u, y, -r + 0.1), 24);
    for (let i = 0; i < 7; i++) {
      const a = ((i + 0.5) / 7) * Math.PI;
      o.caja('macizo', [u + Math.cos(a) * r - 0.13, u + Math.cos(a) * r + 0.13], [y + 0.2, y + 0.82], [-r + 0.1 + Math.sin(a) * r - 0.05, -r + 0.13 + Math.sin(a) * r], { tono: 0xffc684, brillo: 1.6 });
    }
    const [piel, nervio] = semilla % 2 ? [COBRE, ORO] : [PAVON, c.filo];
    const casco: Par[] = semilla % 3 === 1 ? [[0.02, 2.6], [0.14, 2.2], [0.5, 1.7], [1, 1.1], [1.12, 0.6], [1.02, 0.1], [1.08, 0]] : [[0.02, 1.9], [0.36, 1.72], [0.72, 1.3], [0.96, 0.7], [1.04, 0.1], [1.12, 0]];
    torno(o, casco.map(([a, b]) => [a * r, b * r] as const), piel, v(u, y + 1, -r + 0.1), 24);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI;
      o.tubo(casco.map(([k, b]) => v(u + Math.cos(a) * k * r * 1.01, y + 1 + b * r, -r + 0.1 + Math.sin(a) * k * r * 1.01)), 0.022, nervio, { lados: 4, pasos: 10 });
    }
    torno(o, [[0, 1.4], [0.02, 1], [0.09, 0.8], [0.03, 0.66], [0.05, 0.2], [0.12, 0]], ORO, v(u, y + 1 + casco[0][1] * r - 0.05, -r + 0.1), 10);
    o.foco(u, y + 0.6, 0.6, CALOR, 1.6);
    return;
  }
  if (cual === 'aletas') {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const k = Math.abs(i - (n - 1) / 2);
      const [x, h] = [m + (i - (n - 1) / 2) * Math.min(0.75, w / 9), 2.7 - k * 0.55];
      o.caja('macizo', [x - 0.13, x + 0.13], [y - 0.4, y + h], [-0.3, 0.26 - k * 0.04], k % 1 === 0 && k === 0 ? c.filo : c.marco);
      if (i < n - 1) o.caja('macizo', [x + 0.2, x + 0.5], [y, y + h * 0.6], [-0.2, -0.1], { tono: c.neon, brillo: 1.5 });
    }
    o.foco(m, y + 0.8, 0.9, c.neon, 2.4);
    return;
  }
  if (cual === 'invernadero') {
    const [a, b, h] = [u0 + w * 0.16, u1 - w * 0.16, 2.1];
    const perfil = (d: number) => h * Math.sqrt(Math.max(0, 1 - (d / 1.7) ** 2));
    const n = Math.max(3, Math.round((b - a) / 1.1));
    for (let i = 0; i <= n; i++) o.tubo([0, 0.6, 1.15, 1.5, 1.7].map((d) => v(a + ((b - a) * i) / n, y + perfil(d), -1.7 + d)), 0.026, i % 2 ? HIERRO : c.filo, { lados: 5, pasos: 9 });
    for (const d of [0, 1.15]) o.tubo([v(a, y + perfil(d), -1.7 + d), v((a + b) / 2, y + perfil(d), -1.7 + d), v(b, y + perfil(d), -1.7 + d)], 0.024, HIERRO, { lados: 5, pasos: 8 });
    const azar = dado(semilla);
    for (let i = 0; i < n * 2; i++) {
      const [x, r] = [a + ((b - a) * (i + 0.5)) / (n * 2), 0.3 + azar() * 0.35];
      o.poner('macizo', new THREE.IcosahedronGeometry(r, BASTO ? 0 : 1).scale(1, 1.3, 0.8).translate(x, y + r, -0.95 + azar() * 0.3), { tono: [0x2a4030, 0x38503a, 0x24382e, 0x46563a][i % 4], aspero: 0.9, brillo: 0.12 });
    }
    o.foco(m, y + 1.1, -0.6, 0xffe0b0, 3);
    return;
  }
  if (cual === 'jardin') {
    barandilla(o, [[u0 + 0.1, 0], [m, 0], [u1 - 0.1, 0]], y, g.baranda, c.filo);
    const azar = dado(semilla);
    for (let x = u0 + 0.5; x < u1 - 0.4; x += 0.6 + azar() * 0.7) {
      const r = 0.35 + azar() * 0.3;
      bola(o, v(x, y + r * 0.5, -0.65), r * 0.8, { tono: 0x101a14, aspero: 1 }, 'macizo', 8);
      for (const g of [0.3, 1.8]) recorte(o, PLANTAS.mata, r * 3, r * 2, v(x, y - 0.05, -0.6), g + azar() * 0.5, 0, 0x8a988c);
    }
    for (let i = 0; i < 9; i++) bola(o, v(u0 + 0.4 + ((w - 0.8) * i) / 8, y + 1.75 + ((i - 4) / 4) ** 2 * 0.35, -0.3), 0.055, { ...LUZ, brillo: 4 }, 'macizo', 6);
    for (const x of [u0 + 0.3, u1 - 0.3]) o.tubo([v(x, y, -0.3), v(x, y + 2.15, -0.3)], 0.02, HIERRO, { lados: 4, pasos: 1, recto: true });
    o.foco(m, y + 1.6, 0.2, CALOR, 2.4);
  }
}

// --- El neón ---

type Trazo = 'cornisa' | 'esquina' | 'arco' | 'dintel' | 'gemelas' | 'nada';
function neones(o: Obra, cual: Trazo, [u0, u1]: Tramo, [y0, y1]: Tramo, tono: number) {
  const luz: Acabado = { tono, brillo: 4.5 };
  const linea = (puntos: readonly Par[], d: number) => {
    // Un trozo cada pocos centímetros: con menos, en las curvas y donde se dobla la calle se veían tramos rectos.
    const largo = puntos.slice(1).reduce((suma, [a, b], i) => suma + Math.hypot(a - puntos[i][0], b - puntos[i][1]), 0);
    o.tubo(puntos.map(([a, b]) => v(a, b, d)), 0.045, luz, { lados: 8, pasos: Math.ceil(largo / (BASTO ? 0.08 : 0.12)) });
    for (const [a, b] of [puntos[1], puntos.at(-2)!]) o.caja('macizo', [a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [d - 0.3, d], BRONCE);
  };
  const [m, h] = [(u0 + u1) / 2, y1 - y0];
  if (cual === 'esquina') linea([[u0 + 0.2, y0 + 0.5], [u0 + 0.2, y0 + h * 0.5], [u0 + 0.2, y1 - 1.1], [u0 + 0.5, y1 - 0.4], [u0 + 1.2, y1 - 0.18], [m, y1 - 0.18], [u1 - 0.5, y1 - 0.18]], 0.4);
  if (cual === 'arco') linea([[u0 + 0.2, y0 + 0.6], [u0 + 0.24, y0 + h * 0.6], [u0 + (m - u0) * 0.4, y1 - 0.5], [m, y1 - 0.15], [u1 - (m - u0) * 0.4, y1 - 0.5], [u1 - 0.24, y0 + h * 0.6], [u1 - 0.2, y0 + 0.6]], 0.42);
  if (cual === 'dintel') linea([[u0 + 0.3, y0 + 0.16], [m, y0 + 0.16], [u1 - 0.3, y0 + 0.16]], 0.62);
  if (cual === 'gemelas') for (const u of [u0 + 0.16, u1 - 0.16]) linea([[u, y0 + 0.6], [u, y0 + h * 0.5], [u, y1 - 0.5]], 0.36);
  if (cual === 'cornisa') {
    // La luz va escondida bajo la cornisa: baña la pared y no se ve el tubo.
    o.caja('macizo', [u0 + 0.25, u1 - 0.25], [y1 - 0.47, y1 - 0.43], [0.02, 0.07], { tono: CALIDO, brillo: 1.7 });
    for (const f of [0.2, 0.5, 0.8]) o.foco(u0 + (u1 - u0) * f, y1 - 0.75, 0.4, CALIDO, 1.5);
    return;
  }
  if (cual !== 'nada') for (const f of [0.2, 0.8]) o.foco(u0 + (u1 - u0) * f, cual === 'dintel' ? y0 : y0 + h * 0.6, 1, tono, 2, true);
}

// --- El edificio entero ---

/** Una baraja: no repite carta hasta acabarlas, y al empezar otra vez no sale la misma que acaba de salir. */
function baraja<T>(cartas: readonly T[], azar: () => number) {
  let quedan: T[] = [];
  let ultima: T | undefined;
  return (vale: (carta: T) => boolean = () => true) => {
    if (!quedan.some((q) => q !== ultima && vale(q))) quedan = [...quedan, ...cartas];
    const buenas = quedan.filter((q) => q !== ultima && vale(q));
    ultima = buenas[Math.floor(azar() * buenas.length)] ?? quedan[0];
    quedan.splice(quedan.indexOf(ultima), 1);
    return ultima;
  };
}

export interface Edificio {
  ancho: number;
  alto: number;
  /** Saca mesas a la acera, y dónde (de 0 a lo que mide). */
  terraza?: number;
  /** La luna sale a la acera: delante no cabe casi nada. */
  sale: boolean;
  hacer(o: Obra): void;
}

/** Hasta dónde llega el primer tramo, en metros: antes del quiosco. */
export const PRIMER_TRAMO = 136;
/** Lo que lleva por fuera una casa puesta a mano: el letrero, sus líneas de luz y si se perfila el escaparate. */
export interface Fachada {
  /** El `nombre` de su oficio. */
  vende: string;
  /** Ya cerró: se adivina lo que hay dentro. */
  apagada?: boolean;
  bajo?: Bajo;
  letrero: Letrero;
  trazo: Trazo;
  tono?: number;
  perfilado?: boolean;
  colores?: Colores;
  gusto?: Partial<Gusto>;
}
/**
 * Las del primer tramo, en orden, a la izquierda y a la derecha (30-12-2026: menos arcos y letreros que no se repitan). Solo tres llevan línea de
 * neón; las demás, luz escondida o nada. Las tiendas también van a mano (31-12-2026): aquí, las más trabajadas, y la de videojuegos.
 */
const f = (vende: string, letrero: Letrero, trazo: Trazo = 'nada', mas: Omit<Fachada, 'vende' | 'letrero' | 'trazo'> = {}): Fachada => ({ vende, letrero, trazo, ...mas });
const CERRADA = '';
export const PRIMERAS: Record<'-1' | '1', readonly Fachada[]> = {
  '-1': [
    f('juguetes', 'nada', 'cornisa'), f('videojuegos', 'banderola', 'nada', { bajo: 'lunas' }), f('barcos', 'placa', 'cornisa', { apagada: true }), f('bar', 'nada', 'arco', { tono: LILA }), f('pájaros', 'suelto'),
    f('café', 'placa'), f(CERRADA, 'nada', 'cornisa'), f('discos', 'escudo', 'nada', { perfilado: true }), f('globos', 'banderola', 'cornisa', { apagada: true }),
  ],
  '1': [
    f('barbería', 'placa'), f('muebles', 'escudo', 'cornisa'), f('acuario', 'nada'), f('arte', 'suelto', 'nada', { perfilado: true }), f('vinos', 'placa', 'cornisa'),
    f('telescopios', 'banderola', 'nada', { apagada: true }), f(CERRADA, 'nada', 'esquina', { tono: FRIO }), f('botica', 'escudo'), f('lámparas', 'nada', 'cornisa'), f('caramelos', 'placa'),
  ],
};
/** La última de la derecha: la que se ve detrás de Sofi en la entrada (31-12-2026). */
export const TRAS_SOFI = f('vidrieras', 'escudo', 'cornisa', { bajo: 'taller', colores: { muro: esmaltado(0x1c2c38), marco: BRONCE_OSCURO, filo: ORO, neon: CALIDO }, gusto: { vano: 'arco', barras: 'tallos' } });
const TODOS = [...OFICIOS, ...MAS_OFICIOS, VIDEOJUEGOS];
const A_MANO = new Map([...PRIMERAS[-1], ...PRIMERAS[1], TRAS_SOFI].filter((q) => q.vende).map((q) => [q.vende, { ...[...TODOS, TALLER].find((t) => t.nombre === q.vende)!, ...(INTERIORES[q.vende] && { interior: INTERIORES[q.vende] }) }]));

/** Reparte por orden los edificios de la calle. Pide uno del ancho que haga falta. */
export function urbanista() {
  const azar = dado(2027);
  const [oficio, color, vano, bajo, remate] = [
    baraja(TODOS.filter((t) => !t.nombre || !A_MANO.has(t.nombre)), azar), baraja(COLORES, azar), baraja<Vano>(['arco', 'ojiva', 'herradura', 'seta', 'chaflan', 'escalon', 'gota', 'ovalo', 'recto'], azar),
    baraja<Bajo>(['lunas', 'mirador', 'portada', 'arcos', 'rincon', 'portada', 'mirador'], azar), baraja<Remate>(['cresteria', 'fronton', 'cupula', 'aletas', 'jardin', 'invernadero', 'ola', 'liso'], azar),
  ];
  const [barras, baranda, trazo, piso] = [
    baraja<Barras>(['rectas', 'cuadros', 'tallos', 'abanico', 'rombos'], azar), baraja<Baranda>(['panza', 'aros', 'ondas', 'rayos'], azar),
    baraja<Trazo>(['esquina', 'nada', 'arco', 'dintel', 'nada', 'gemelas'], azar), baraja<Piso>(['huecos', 'corrido', 'mirador', 'galeria', 'huecos', 'roseton', 'mirador', 'pantalla'], azar),
  ];
  let cuenta = 0;
  return (ancho: number, aqui?: Fachada): Edificio => {
    const n = cuenta++;
    const suColor = color();
    const c = aqui?.colores ?? suColor;
    // Una de cada diez ya echó la persiana. Las demás, cada una con su oficio, que no se repite en toda la vuelta.
    const cerrada = n % 10 === 6;
    const puesta = aqui && A_MANO.get(aqui.vende);
    // A las puestas a mano se les gasta igual su suerte, para que las casas no cambien de forma.
    if (puesta && !cerrada) azar();
    const suOficio = puesta ?? (cerrada ? OFICIOS[0] : oficio());
    const g: Gusto = { vano: vano(), barras: barras(), baranda: baranda(), ...aqui?.gusto };
    const conPortal = ancho > 8.2 && n % 3 !== 1;
    const deBajo = cerrada ? 'persiana' : bajo((b) => b !== 'portada' || ancho < 11);
    const suBajo = aqui?.bajo ?? deBajo;
    const altoBajo = 3.7 + azar() * 0.9;
    const pisos = Array.from({ length: 1 + Math.floor(azar() * 2.4) }, () => ({ cual: piso((p) => ancho > 7 || p !== 'mirador'), alto: 2.75 + azar() * 0.7 }));
    const [suRemate, suTrazo] = [remate(), trazo()];
    // Una de cada tres, cerrada: solo luce el rótulo o ni eso (lo pidió el 30-12-2026, no todas encendidas).
    const deLuz = azar() < 0.33 ? 0 : 0.6 + azar() * 0.4;
    const luz = !aqui ? deLuz : aqui.apagada ? 0 : Math.max(0.8, deLuz);
    const semilla = 300 + n * 7;
    const alto = altoBajo + 0.5 + pisos.reduce((s, p) => s + p.alto + 0.4, 0);
    const portal: Tramo = n % 2 ? [ancho - 2.1, ancho - 0.25] : [0.25, 2.1];
    const suya: Tramo = conPortal ? (n % 2 ? [0.25, ancho - 2.1] : [2.1, ancho - 0.25]) : [0.25, ancho - 0.25];
    const toldos = !cerrada && suBajo !== 'mirador' && suBajo !== 'taller' && n % 3 === 0;
    return {
      ancho,
      alto,
      sale: suBajo === 'mirador' || suBajo === 'taller',
      terraza: !cerrada && suOficio.terraza && luz && suBajo !== 'mirador' ? (suya[0] + suya[1]) / 2 : undefined,
      hacer: (o) => conFinura(o, () => {
        // Los pilares de los lados, de arriba abajo.
        for (const [k, u] of [0.125, ancho - 0.125].entries()) {
          o.caja(c.piedra ? 'piedra' : 'macizo', [u - 0.13, u + 0.13], [0, alto], [-0.6, 0.16], c.piedra ? { tono: 0xffffff } : c.muro);
          o.caja('macizo', [u - 0.17, u + 0.17], [0, 0.6], [-0.6, 0.22], c.marco);
          o.tubo([v(u, 0.7, 0.17), v(u, alto - 0.2, 0.17)], 0.018, c.filo, { lados: 5, pasos: 4, recto: true });
          if (k === n % 2 && n % 4 === 2) bajante(o, u + (k ? -0.3 : 0.3), alto, 0.22);
        }
        tienda(o, suBajo, suya, altoBajo, c, g, suOficio, semilla, luz, !aqui || aqui.perfilado);
        if (conPortal) portalVecinos(o, portal, altoBajo, c, g, semilla);
        const frente = (y: number, d = 0.02): Par[] => Array.from({ length: Math.ceil(ancho / 1.2) + 1 }, (_, i) => [(ancho * i) / Math.ceil(ancho / 1.2), d + 0 * y] as const);
        faja(o, frente(0), [altoBajo, altoBajo + 0.5], 0.3, n % 2 === 0);
        if (toldos) toldo(o, [suya[0] + 0.15, suya[1] - 0.15], altoBajo - 0.02, 1.0, 0.5, ([[0x283c40, 0xc8bca4], [0x2a3040, 0xc0b090], [0x2c2c30, 0xb89c74], [0x4a3626, 0xc8b89c], [0x34343a, 0xb0aca4]] as const)[Math.floor(n / 3) % 5]);
        else if (n % 3 === 1) for (let i = 0; i < 4; i++) mensula(o, 0.8 + (i * (ancho - 1.6)) / 3, altoBajo + 0.04, 0.34, 0.45);
        // El rótulo, al lado de la tienda, a otra altura cada vez.
        if (!cerrada) letrero(o, aqui?.letrero ?? 'ovalo', 0.4, altoBajo + 1.35 + (n % 3) * 0.35, suOficio.neon, suOficio.tono, (suya[0] + suya[1]) / 2, altoBajo + 0.28);
        let y = altoBajo + 0.5;
        for (const [i, p] of pisos.entries()) {
          planta(o, p.cual, [0.25, ancho - 0.25], [y, y + p.alto], c, i % 2 ? { ...g, vano: g.vano === 'recto' ? 'arco' : g.vano, barras: g.barras === 'rectas' ? 'cuadros' : 'rectas' } : g, semilla + i * 3);
          y += p.alto;
          faja(o, frente(1), [y, y + 0.4], i === pisos.length - 1 ? 0.28 : 0.16);
          y += 0.4;
        }
        if (n % 5 === 3) enredadera(o, Array.from({ length: 9 }, (_, i) => v((n % 2 ? 0.5 : ancho - 0.5) + Math.sin(i * 0.9) * 0.4, 0.3 + (i * (alto - 1.2)) / 8, 0.34)), 170, semilla);
        rematar(o, suRemate, [0.1, ancho - 0.1], alto, c, g, semilla);
        neones(o, aqui?.trazo ?? suTrazo, [0.25, ancho - 0.25], [altoBajo + 0.5, alto], aqui?.tono ?? c.neon);
      }),
    };
  };
}
