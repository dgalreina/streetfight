import { alturaCalle, apartarDeParedes, libreHastaPared } from './calle';

/** Bloque macizo, en metros. Va alineado con los ejes, salvo que tenga `giro`: entonces está girado sobre su centro. */
export interface Bloque {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  giro?: number;
  /** La cámara lo ignora (columnas: taparían la vista a cada paso). */
  dejaVer?: boolean;
  /** Mobiliario de la calle (farolas, bancos, árboles): se choca con él, pero ni tapa la vista ni vale de escondite. */
  mueble?: boolean;
  /** Lo que sobresale por arriba (hojas, copas): la cámara no se mete ahí. Radio desde el centro, y entre qué alturas. */
  bulto?: { r: number; y0: number; y1: number };
  /** De planta redonda, inscrito en el bloque: se resbala por él sin quedarse enganchado en las esquinas. */
  redondo?: boolean;
  /** Se rompe de un golpe (ciudad/rompibles.ts): se choca con él, pero la espada no se aparta. */
  rompible?: boolean;
}

interface Punto {
  x: number;
  y: number;
  z: number;
}

/** El punto, visto desde el bloque sin girar. */
function enBloque(b: Bloque, { x, z }: { x: number; z: number }) {
  if (!b.giro) return { x, z };
  const [cx, cz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  const d = girar(x - cx, z - cz, -b.giro);
  return { x: cx + d.x, z: cz + d.z };
}

function girar(x: number, z: number, giro: number) {
  const [cos, sen] = [Math.cos(giro), Math.sin(giro)];
  return { x: x * cos + z * sen, z: z * cos - x * sen };
}

/** Ni girado llega a ese punto: se descarta sin más cuentas. Sofi pregunta por miles de sitios al buscar camino, y paraba el juego un segundo. */
function lejos(b: Bloque, x: number, z: number, margen: number) {
  const r = (b.x1 - b.x0 + b.z1 - b.z0) / 2 + margen;
  return Math.abs(x - (b.x0 + b.x1) / 2) > r || Math.abs(z - (b.z0 + b.z1) / 2) > r;
}

/** El punto está dentro de algún bloque (los cuerpos no cuentan), o a menos de `margen` de sus lados. */
export function dentroDeBloque(bloques: readonly Bloque[], p: Punto, margen = 0) {
  return bloques.some((b) => {
    if (b.dejaVer || p.y < b.y0 || p.y > b.y1 || lejos(b, p.x, p.z, margen)) return false;
    const { x, z } = enBloque(b, p);
    return x > b.x0 - margen && x < b.x1 + margen && z > b.z0 - margen && z < b.z1 + margen;
  });
}

/** Desnivel que se sube o baja andando, sin saltar. */
export const ESCALON = 0.35;
const ALTURA_CUERPO = 1.73;
const TRAMO_MAXIMO = 0.1;

/** Altura del suelo bajo un punto: la calle o lo que haya encima. */
export function alturaSuelo(bloques: readonly Bloque[], p: Punto) {
  let altura = alturaCalle(p);
  for (const b of bloques) {
    if (b.y1 > p.y + ESCALON || b.y1 <= altura || lejos(b, p.x, p.z, 0)) continue;
    const { x, z } = enBloque(b, p);
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) altura = b.y1;
  }
  return altura;
}

function separar(bloques: readonly Bloque[], p: Punto, radio: number) {
  apartarDeParedes(p, radio);
  for (const b of bloques) {
    // Lo que se puede pisar y lo que queda por encima de la cabeza no estorba.
    if (b.y1 <= p.y + ESCALON || b.y0 >= p.y + ALTURA_CUERPO || lejos(b, p.x, p.z, radio)) continue;
    const q = enBloque(b, p);
    const { x, z } = q;
    if (b.redondo) {
      const [ex, ez] = [x - (b.x0 + b.x1) / 2, z - (b.z0 + b.z1) / 2];
      const [d, minima] = [Math.hypot(ex, ez), (b.x1 - b.x0) / 2 + radio];
      if (d >= minima) continue;
      const k = d > 1e-6 ? (minima - d) / d : 0;
      const sale = girar(d > 1e-6 ? ex * k : minima, ez * k, b.giro ?? 0);
      p.x += sale.x;
      p.z += sale.z;
      continue;
    }
    const dx = x - Math.min(Math.max(x, b.x0), b.x1);
    const dz = z - Math.min(Math.max(z, b.z0), b.z1);
    const d2 = dx * dx + dz * dz;
    if (d2 >= radio * radio) continue;
    if (d2 > 0) {
      const d = Math.sqrt(d2);
      q.x += (dx / d) * (radio - d);
      q.z += (dz / d) * (radio - d);
    } else {
      // El centro está dentro: sale por la cara más cercana.
      const salidas = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z];
      const menor = salidas.indexOf(Math.min(...salidas));
      if (menor === 0) q.x = b.x0 - radio;
      else if (menor === 1) q.x = b.x1 + radio;
      else if (menor === 2) q.z = b.z0 - radio;
      else q.z = b.z1 + radio;
    }
    const mueve = girar(q.x - x, q.z - z, b.giro ?? 0);
    p.x += mueve.x;
    p.z += mueve.z;
  }
}

/** Mueve `p` en planta deslizándolo por los muros y lo sube a los escalones. */
export function desplazar(
  bloques: readonly Bloque[],
  p: Punto,
  dx: number,
  dz: number,
  radio: number,
) {
  const tramos = Math.max(1, Math.ceil(Math.hypot(dx, dz) / TRAMO_MAXIMO));
  for (let i = 0; i < tramos; i++) {
    p.x += dx / tramos;
    p.z += dz / tramos;
    // Dos pasadas: en una esquina, salir de un muro puede meterla en el otro.
    separar(bloques, p, radio);
    separar(bloques, p, radio);
    p.y = Math.max(p.y, alturaSuelo(bloques, p));
  }
}

/** La primera cara de un bloque que corta la línea entre los dos, a `margen` de ella: por dónde (0 a 1) y su plano. */
export function caraEntre(bloques: readonly Bloque[], de: Punto, a: Punto, margen: number) {
  let elegida: { t: number; nx: number; ny: number; nz: number; d: number } | undefined;
  for (const b of bloques) {
    if (b.rompible) continue;
    const [o, f] = [enBloque(b, de), enBloque(b, a)];
    let entra = -Infinity;
    let sale = Infinity;
    let cara = [0, 0, 0];
    for (const [i, [desde, hasta, min, max]] of [[o.x, f.x, b.x0, b.x1], [de.y, a.y, b.y0, b.y1], [o.z, f.z, b.z0, b.z1]].entries()) {
      const va = hasta - desde;
      if (Math.abs(va) < 1e-9) {
        if (desde <= min - margen || desde >= max + margen) entra = Infinity;
        continue;
      }
      const [cerca, lejos] = va > 0 ? [min - margen, max + margen] : [max + margen, min - margen];
      const t = (cerca - desde) / va;
      if (t > entra) [entra, cara] = [t, [0, 0, 0].map((_, k) => (k === i ? -Math.sign(va) : 0))];
      sale = Math.min(sale, (lejos - desde) / va);
    }
    if (entra < 0 || entra > 1 || entra >= sale || (elegida && entra >= elegida.t)) continue;
    const n = girar(cara[0], cara[2], b.giro ?? 0);
    const [x, y, z] = [de.x + (a.x - de.x) * entra, de.y + (a.y - de.y) * entra, de.z + (a.z - de.z) * entra];
    elegida = { t: entra, nx: n.x, ny: cara[1], nz: n.z, d: x * n.x + y * cara[1] + z * n.z };
  }
  return elegida;
}

function corteRayo(b: Bloque, desde: Punto, hacia: Punto, margen: number) {
  const o = { ...enBloque(b, desde), y: desde.y };
  const d = { ...girar(hacia.x, hacia.z, -(b.giro ?? 0)), y: hacia.y };
  let entra = -Infinity;
  let sale = Infinity;
  for (const [origen, dir, min, max] of [
    [o.x, d.x, b.x0, b.x1],
    [o.y, d.y, b.y0, b.y1],
    [o.z, d.z, b.z0, b.z1],
  ]) {
    if (Math.abs(dir) < 1e-9) {
      if (origen < min - margen || origen > max + margen) return null;
      continue;
    }
    const a = (min - margen - origen) / dir;
    const c = (max + margen - origen) / dir;
    entra = Math.max(entra, Math.min(a, c));
    sale = Math.min(sale, Math.max(a, c));
  }
  return entra <= sale && sale >= 0 ? entra : null;
}

/** Distancia libre desde `o` en la dirección unitaria `d`, hasta `maxima`. */
export function distanciaLibre(
  bloques: readonly Bloque[],
  o: Punto,
  d: Punto,
  maxima: number,
  margen: number,
) {
  // El terreno, a cota 0, también frena.
  let libre = d.y < 0 ? Math.min(maxima, Math.max(0, (margen - o.y) / d.y)) : maxima;
  // Las paredes cuentan como si no acabaran por arriba: la cámara no se asoma por encima.
  libre = libreHastaPared(o, d.x, d.z, libre, margen);
  for (const b of bloques) {
    if (b.dejaVer || b.mueble) continue;
    let corte = corteRayo(b, o, d, margen);
    // El origen ya está dentro del margen: se mide contra el bloque real.
    if (corte !== null && corte < 0) corte = corteRayo(b, o, d, 0);
    if (corte !== null) libre = Math.min(libre, Math.max(corte, 0));
  }
  return libre;
}
