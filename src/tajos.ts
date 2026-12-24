/**
 * Los tajos del combo. Cada clave es un momento de la postura:
 * tiempo; mano (x, y, z) desde el hombro derecho; hoja (cuánto baja, hacia dónde abre);
 * giro del tronco; inclinación; cuánto se agacha; pie adelantado (1 el derecho, -1 el izquierdo).
 * El personaje mira hacia +Z y su derecha es -X. Metros, segundos y radianes.
 */
type Clave = readonly number[];

export interface Tajo {
  claves: readonly Clave[];
  /** Giro de la hoja sobre sí misma, para que corte con el filo. */
  filo: number;
  /** Entre estos dos momentos la hoja hace daño. */
  activo: readonly [number, number];
  /** Hasta aquí da el paso hacia delante. */
  impacto: number;
  /** Desde aquí se puede encadenar el siguiente, y un poco después, moverse. */
  encadena: number;
  fin: number;
  dano: number;
  empuje: number;
  derriba: boolean;
  /** Pausa al impactar, en segundos, y temblor de cámara, en metros. */
  pausa: number;
  temblor: number;
}

const TUMBADO = Math.PI / 2;

export const TAJOS: readonly Tajo[] = [
  {
    // De derecha a izquierda.
    claves: [
      [0, -0.36, 0.06, -0.15, -0.2, -1.9, -0.55, 0.06, 0.05, 0],
      [0.09, -0.38, 0.14, -0.22, -0.35, -2.3, -0.8, 0.02, 0.08, 0.2],
      [0.16, -0.25, 0.04, 0.42, 0, -0.75, -0.2, 0.14, 0.11, 1],
      [0.21, 0.13, -0.07, 0.48, 0.1, 0.5, 0.35, 0.2, 0.12, 1],
      [0.27, 0.37, -0.14, 0.26, 0.2, 1.6, 0.72, 0.2, 0.12, 1],
      [0.42, 0.37, -0.16, 0.2, 0.28, 1.9, 0.8, 0.16, 0.1, 1],
    ],
    filo: TUMBADO, activo: [0.1, 0.28], impacto: 0.17, encadena: 0.29, fin: 0.44,
    dano: 12, empuje: 3.4, derriba: false, pausa: 0.065, temblor: 0.035,
  },
  {
    // De revés, de izquierda a derecha y algo hacia arriba.
    claves: [
      [0, 0.37, -0.16, 0.2, 0.3, 1.95, 0.8, 0.16, 0.1, 1],
      [0.08, 0.35, -0.2, 0.18, 0.38, 2.25, 0.9, 0.18, 0.12, 0.6],
      [0.15, 0.15, -0.1, 0.46, 0.12, 0.7, 0.3, 0.18, 0.12, -1],
      [0.2, -0.25, 0.02, 0.46, -0.05, -0.5, -0.25, 0.14, 0.11, -1],
      [0.26, -0.45, 0.1, 0.16, -0.2, -1.6, -0.65, 0.08, 0.1, -1],
      [0.41, -0.45, 0.12, 0.05, -0.28, -1.9, -0.72, 0.06, 0.08, -1],
    ],
    filo: TUMBADO, activo: [0.09, 0.27], impacto: 0.16, encadena: 0.28, fin: 0.44,
    dano: 12, empuje: 3.8, derriba: false, pausa: 0.065, temblor: 0.04,
  },
  {
    // De arriba abajo, con todo el cuerpo.
    claves: [
      [0, -0.45, 0.12, 0.05, -0.3, -1.9, -0.65, 0.05, 0.08, -1],
      [0.12, -0.2, 0.4, 0, -1.7, -0.5, -0.4, -0.12, 0.03, -0.8],
      [0.2, -0.12, 0.47, -0.05, -2.2, 0, -0.3, -0.2, 0, -0.4],
      [0.27, -0.06, 0.24, 0.45, -0.75, 0, -0.05, 0.16, 0.08, 1],
      [0.32, 0.03, -0.12, 0.5, 0.2, 0.03, 0.15, 0.42, 0.18, 1],
      [0.38, 0.08, -0.3, 0.44, 0.5, 0.08, 0.25, 0.5, 0.22, 1],
      [0.6, 0.08, -0.3, 0.42, 0.52, 0.1, 0.25, 0.46, 0.2, 1],
    ],
    filo: 0, activo: [0.21, 0.38], impacto: 0.28, encadena: 0.56, fin: 0.68,
    dano: 26, empuje: 6, derriba: true, pausa: 0.13, temblor: 0.11,
  },
];

/** Postura de un tajo en el momento `t`: curva suave que pasa por todas las claves. */
export function posturaTajo({ claves }: Tajo, t: number): number[] {
  const n = claves.length;
  if (t <= 0) return claves[0].slice(1);
  if (t >= claves[n - 1][0]) return claves[n - 1].slice(1);
  let i = 0;
  while (claves[i + 1][0] < t) i++;
  const [a, b] = [claves[i], claves[i + 1]];
  const tramo = b[0] - a[0];
  const s = (t - a[0]) / tramo;
  const pendiente = (k: number, j: number) => (k === 0 || k === n - 1 ? 0 : (claves[k + 1][j] - claves[k - 1][j]) / (claves[k + 1][0] - claves[k - 1][0]));
  const [s2, s3] = [s * s, s * s * s];
  return a.slice(1).map((v, k) => {
    const j = k + 1;
    return (2 * s3 - 3 * s2 + 1) * v + (s3 - 2 * s2 + s) * tramo * pendiente(i, j) + (3 * s2 - 2 * s3) * b[j] + (s3 - s2) * tramo * pendiente(i + 1, j);
  });
}
