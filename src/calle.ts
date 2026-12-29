/**
 * La calle: un circuito cerrado y ancho, con curvas. Aquí está el trazado y todo lo que se pregunta sobre él
 * (paredes, aceras, por dónde seguir); escena.ts solo lo dibuja. Metros; todas las paredes son planos rectos.
 */
import { CatmullRomCurve3, Vector3 } from 'three/webgpu';

interface Punto {
  x: number;
  z: number;
}

/** Por dónde pasa el centro. El jugador empieza en el origen, mirando hacia -Z. */
const TRAZADO = [
  [0, 0], [0, -26], [9, -50], [32, -60], [54, -48], [59, -22], [76, -2], [98, 14],
  [98, 40], [76, 54], [50, 46], [28, 48], [7, 42], [0, 22],
];
/** Mitad del ancho, de pared a centro, y las plazas: en qué parte del recorrido (0 a 1), cuánto ensanchan y su largo. */
const MEDIO = 8;
const PLAZAS = [
  { donde: 0.41, mas: 4, largo: 15 },
  { donde: 0.78, mas: 5, largo: 18 },
];
export const ACERA = { ancho: 2.4, alto: 0.15 };
/** Largo aproximado de cada plano de pared. */
const PLANO = 5;
/** Hasta dónde se mira, por el centro, para seguir la calle. */
const GUIA = 5;

const curva = new CatmullRomCurve3(TRAZADO.map(([x, z]) => new Vector3(x, 0, z)), true, 'centripetal');
curva.arcLengthDivisions = 1200;
export const LARGO = curva.getLength();

/** Diferencia entre dos sitios del recorrido, por el camino más corto; positiva hacia delante. */
export function tramo(de: number, a: number) {
  const d = (((a - de) % LARGO) + LARGO) % LARGO;
  return d > LARGO / 2 ? d - LARGO : d;
}

export function mitad(s: number) {
  let ancho = MEDIO;
  for (const { donde, mas, largo } of PLAZAS) {
    const d = Math.abs(tramo(donde * LARGO, s)) / largo;
    if (d < 1) ancho += (mas * (1 + Math.cos(Math.PI * d))) / 2;
  }
  return ancho;
}

/** Sitio de la calle a `s` metros del inicio y a `lado` metros del centro; positivo, a la derecha según se avanza. */
export function enCalle(s: number, lado = 0): Punto {
  const u = (((s / LARGO) % 1) + 1) % 1;
  const p = curva.getPointAt(u);
  const t = curva.getTangentAt(u);
  return { x: p.x - t.z * lado, z: p.z + t.x * lado };
}

/** Un corte de la calle: pared, bordillo, bordillo y pared, de izquierda a derecha. */
export type Corte = readonly [Punto, Punto, Punto, Punto];
const cuantos = Math.round(LARGO / PLANO);
export const cortes: readonly Corte[] = Array.from({ length: cuantos }, (_, i) => {
  const s = (i * LARGO) / cuantos;
  const m = mitad(s);
  return [enCalle(s, -m), enCalle(s, ACERA.ancho - m), enCalle(s, m - ACERA.ancho), enCalle(s, m)];
});

interface Pared {
  a: Punto;
  b: Punto;
  /** Hacia dentro de la calle, de largo 1. */
  nx: number;
  nz: number;
  largo: number;
}

const paredes: Pared[] = [];
/** Trozos de acera, con las esquinas en orden. */
const aceras: Punto[][] = [];
cortes.forEach((corte, i) => {
  const otro = cortes[(i + 1) % cuantos];
  for (const [pared, bordillo] of [[0, 1], [3, 2]]) {
    const [a, b] = [corte[pared], otro[pared]];
    const largo = Math.hypot(b.x - a.x, b.z - a.z);
    let [nx, nz] = [-(b.z - a.z) / largo, (b.x - a.x) / largo];
    if ((corte[bordillo].x - a.x) * nx + (corte[bordillo].z - a.z) * nz < 0) [nx, nz] = [-nx, -nz];
    paredes.push({ a, b, nx, nz, largo });
    aceras.push([a, b, otro[bordillo], corte[bordillo]]);
  }
});

const lejos = (p: Punto, a: Punto, margen: number) => Math.abs(p.x - a.x) > margen || Math.abs(p.z - a.z) > margen;

/** Distancia de `p` a esa pared, y desde qué punto de ella. */
function hasta(p: Punto, { a, b, largo }: Pared) {
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / largo ** 2));
  const [dx, dz] = [p.x - a.x - (b.x - a.x) * t, p.z - a.z - (b.z - a.z) * t];
  return { dx, dz, d: Math.hypot(dx, dz) };
}

/** Aparta `p` de las paredes. Hay que llamarla a pasos más cortos que `radio`. */
export function apartarDeParedes(p: Punto, radio: number) {
  for (const w of paredes) {
    if (lejos(p, w.a, w.largo + radio)) continue;
    const { dx, dz, d } = hasta(p, w);
    if (d >= radio) continue;
    // Si ya se ha pasado al otro lado, vuelve hacia dentro.
    const dentro = dx * w.nx + dz * w.nz;
    if (dentro > 0 && d > 1e-6) {
      p.x += (dx / d) * (radio - d);
      p.z += (dz / d) * (radio - d);
    } else {
      p.x += w.nx * (radio - dentro);
      p.z += w.nz * (radio - dentro);
    }
  }
}

/** Lleva `p` esos metros sin salirse de la calle; no mira nada más que las paredes. */
export function llevar(p: Punto, dx: number, dz: number, radio: number) {
  const pasos = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
  for (let i = 0; i < pasos; i++) {
    p.x += dx / pasos;
    p.z += dz / pasos;
    apartarDeParedes(p, radio);
  }
}

export const tocaPared = (p: Punto, radio: number) => paredes.some((w) => !lejos(p, w.a, w.largo + radio) && hasta(p, w).d < radio);

/** Metros libres desde `p` en esa dirección, dejando `margen` con la pared, sea cual sea la altura. */
export function libreHastaPared(p: Punto, dx: number, dz: number, maxima: number, margen: number) {
  let libre = maxima;
  for (const { a, b, nx, nz, largo } of paredes) {
    const baja = dx * nx + dz * nz;
    const dentro = (p.x - a.x) * nx + (p.z - a.z) * nz;
    if (baja >= -1e-6 || dentro < 0) continue;
    const t = Math.max(0, (dentro - margen) / -baja);
    if (t >= libre) continue;
    const alo = ((p.x + dx * t - a.x) * (b.x - a.x) + (p.z + dz * t - a.z) * (b.z - a.z)) / largo;
    if (alo >= -margen && alo <= largo + margen) libre = t;
  }
  return libre;
}

/** La primera pared que hay entre los dos, a `margen` de ella: por dónde la corta (0 a 1) y su plano. */
export function paredEntre(de: Punto, a: Punto, margen: number) {
  let elegida: { t: number; nx: number; ny: number; nz: number; d: number } | undefined;
  for (const w of paredes) {
    if (lejos(de, w.a, w.largo + 4)) continue;
    const [sale, llega] = [de, a].map((p) => (p.x - w.a.x) * w.nx + (p.z - w.a.z) * w.nz - margen);
    if (llega >= 0 || sale < -margen) continue;
    const t = Math.max(0, sale / (sale - llega));
    if (elegida && t >= elegida.t) continue;
    const alo = ((de.x + (a.x - de.x) * t - w.a.x) * (w.b.x - w.a.x) + (de.z + (a.z - de.z) * t - w.a.z) * (w.b.z - w.a.z)) / w.largo;
    if (alo >= -margen && alo <= w.largo + margen) elegida = { t, nx: w.nx, ny: 0, nz: w.nz, d: w.a.x * w.nx + w.a.z * w.nz + margen };
  }
  return elegida;
}

/** No hay ninguna pared entre los dos. */
export function seVen(p: Punto, q: Punto) {
  const cruz = (o: Punto, a: Punto, b: Punto) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  return !paredes.some(({ a, b }) => cruz(p, q, a) * cruz(p, q, b) < 0 && cruz(a, b, p) * cruz(a, b, q) < 0);
}

/** Altura del suelo de la calle: la calzada está a cota 0. */
export function alturaCalle(p: Punto) {
  for (const esquinas of aceras) {
    if (lejos(p, esquinas[0], PLANO * 3)) continue;
    let signo = 0;
    const dentro = esquinas.every((a, i) => {
      const b = esquinas[(i + 1) % 4];
      const lado = Math.sign((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x));
      if (lado === 0 || signo === 0) signo ||= lado;
      return lado === 0 || lado === signo;
    });
    if (dentro) return ACERA.alto;
  }
  return 0;
}

const centro = Array.from({ length: Math.round(LARGO) }, (_, i) => enCalle((i * LARGO) / Math.round(LARGO)));

/** En qué metro del recorrido queda ese sitio. */
export function recorrido(p: Punto) {
  let menor = Infinity;
  let cual = 0;
  centro.forEach((c, i) => {
    const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
    if (d < menor) [menor, cual] = [d, i];
  });
  return (cual * LARGO) / centro.length;
}

/** Hacia dónde ir para llegar de `p` a `q` por la calle, y cuánto queda. */
export function camino(p: Punto, q: Punto) {
  const recto = Math.hypot(q.x - p.x, q.z - p.z);
  if (seVen(p, q)) return { x: q.x, z: q.z, queda: recto, seVe: true };
  const s = recorrido(p);
  const falta = tramo(s, recorrido(q));
  return { ...enCalle(s + Math.sign(falta) * Math.min(GUIA, Math.abs(falta))), queda: Math.max(recto, Math.abs(falta)), seVe: false };
}

/** Un sitio al azar de la calle a esos metros de `p`; `sentido` es 1 hacia delante y -1 hacia atrás. */
export function sitioCerca(p: Punto, metros: number, sentido: number) {
  const s = recorrido(p) + metros * sentido;
  return enCalle(s, (Math.random() * 2 - 1) * (mitad(s) - 2));
}
