/**
 * Los tajos del combo. Cada clave es un momento de la postura:
 * tiempo; mano (x, y, z) desde el hombro derecho; hoja (cuánto baja, hacia dónde abre);
 * giro del tronco; inclinación; cuánto se agacha; pie adelantado (1 el derecho, -1 el izquierdo).
 * El personaje mira hacia +Z y su derecha es -X. Metros, segundos y radianes.
 */
type Clave = readonly number[];

/** Momentos del giro sobre la espada clavada. */
export interface Pivote {
  /** A qué distancia por delante la clava, y cuándo. */
  lejos: number;
  clava: number;
  /** Entre qué momentos se tiende en el aire, vuelve a ponerse en pie y da las vueltas. */
  sube: readonly [number, number];
  baja: readonly [number, number];
  gira: readonly [number, number];
  vueltas: number;
  /** Cuándo la arranca del suelo. */
  suelta: number;
}

export interface Tajo {
  /** Para la nota de estilo: repetir el mismo nombre puntúa menos. */
  nombre: string;
  /** Momentos en los que la hoja puede volver a dar a los mismos, además de la primera vez. */
  toques?: readonly number[];
  /**
   * Es una patada con la derecha: tiempo; giro del muslo, la rodilla y el tobillo; cuánto abre la pierna. Da con el pie. Y si se dice,
   * cuánto vence el tronco hacia el otro lado, cuánto giran con ella las caderas y cuánto las adelanta.
   */
  pierna?: readonly Clave[];
  /** La patada es con la izquierda. */
  zurda?: boolean;
  /**
   * El resto del cuerpo: tiempo; mano izquierda (x, y, z) desde su hombro; cuánto redondea la espalda
   * (o la arquea, si es negativo) y cuánto baja la cabeza.
   */
  cuerpo?: readonly Clave[];
  /** Hacia dónde apunta el codo derecho: tiempo; x, y, z. Si no se dice, abajo y hacia fuera. */
  codo?: readonly Clave[];
  /** Clava la espada en el suelo y gira agarrado a ella, tendido en el aire. */
  pivote?: Pivote;
  /** Dónde pone la mano izquierda mientras (como `mano`, en muneco.ts). */
  mano?: readonly [number, number, number, number];
  /** Entre qué momentos lleva también la izquierda en la empuñadura. */
  dosManos?: readonly [number, number];
  /** Cuándo la quita de ahí; si no se dice, al poder encadenar. */
  quita?: number;
  /** Raja sin atravesar: la hoja se queda por delante del cuerpo y resbala por él. */
  roza?: boolean;
  /** A qué distancia se planta para darlo. */
  distancia?: number;
  /** Da una vuelta entera sobre sí mismo entre estos dos momentos. */
  gira?: readonly [number, number];
  /** Hasta dónde busca a quién ir, cuánto avanza como mucho y cuánto si no hay nadie; si no se dice, lo normal. */
  busca?: number;
  avanza?: number;
  solo?: number;
  /** Pasos después del primero: desde cuándo, hasta cuándo y cuánto si no hay nadie. Si lo hay, va lo que haga falta para no perderlo. */
  pasos?: readonly (readonly [number, number, number])[];
  /** Con cuánta velocidad patina al llegar. */
  derrapa?: number;
  /** Si da varios golpes, lo vistoso que es el último y desde cuándo. */
  cierre?: { readonly desde: number; readonly gala: number; readonly pausa: number; readonly temblor: number };
  /** La estela sale solo de la punta. */
  fina?: boolean;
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
  /** Aparta el escudo aunque no tumbe. */
  aparta?: boolean;
  /** Velocidad vertical que da a quien ya está en el aire: hacia arriba lo sostiene, hacia abajo lo estampa. */
  vertical?: number;
  /** Levanta también a quien está en pie. */
  lanza?: boolean;
  /** De 0 a 1, lo vistoso que es: el tamaño y el color de la estela, los destellos y las ondas. Desde `REMATE_DE_COMBO`, la cámara se acerca. */
  gala?: number;
  /** Las piernas, si lo da en el aire: tiempo; muslo, rodilla y tobillo de la derecha, y luego los de la izquierda. */
  vuelo?: readonly Clave[];
  /** Pausa al impactar, en segundos, y temblor de cámara, en metros. */
  pausa: number;
  temblor: number;
}

/** Cómo de vistoso es, en este momento del golpe. */
export function lucimiento(tajo: Tajo, tiempo: number) {
  const { cierre } = tajo;
  return cierre && tiempo >= cierre.desde ? cierre : { gala: tajo.gala ?? 0, pausa: tajo.pausa, temblor: tajo.temblor };
}

const TUMBADO = Math.PI / 2;

/** Desde esta `gala`, el golpe es de los que cierran un combo. */
export const REMATE_DE_COMBO = 0.9;

/** El combo: tajo a la derecha, a la izquierda, pincho, patada para desclavarlo, y el giro sobre la espada. */
export const TAJOS: readonly Tajo[] = [
  {
    nombre: 'derecha',
    // De derecha a izquierda y hacia abajo. Se abre, suelta el latigazo y acaba encogido sobre la espada.
    claves: [
      [0, -0.36, 0.06, -0.15, -0.2, -1.9, -0.6, 0.02, 0.06, 0],
      [0.08, -0.33, 0.24, -0.2, -0.25, -2.7, -1.1, -0.12, 0.05, 0.1],
      [0.16, -0.25, 0.1, 0.42, -0.05, -0.75, -0.15, 0.16, 0.14, 1],
      [0.21, 0.15, -0.05, 0.48, 0.15, 0.6, 0.5, 0.36, 0.2, 1],
      [0.27, 0.38, -0.2, 0.28, 0.32, 1.75, 0.95, 0.6, 0.27, 1],
      [0.33, 0.36, -0.28, 0.24, 0.42, 2.15, 1.08, 0.68, 0.29, 1],
      [0.52, 0.36, -0.27, 0.25, 0.4, 2.05, 1, 0.6, 0.26, 1],
    ],
    cuerpo: [
      [0, 0.12, -0.1, 0.36, 0, 0],
      [0.08, 0.02, 0.1, 0.46, -0.16, -0.05],
      [0.16, 0.24, 0, 0.3, 0.05, 0.05],
      [0.22, 0.42, -0.06, -0.12, 0.24, 0.16],
      [0.3, 0.32, 0.05, -0.38, 0.36, 0.28],
      [0.52, 0.32, 0, -0.36, 0.32, 0.22],
    ],
    filo: TUMBADO, activo: [0.1, 0.28], impacto: 0.17, encadena: 0.3, fin: 0.5, distancia: 1.5, roza: true,
    dano: 12, empuje: 3.4, derriba: false, pausa: 0.065, temblor: 0.035, gala: 0.1,
  },
  {
    nombre: 'revés',
    // De izquierda a derecha y hacia arriba. Se desenrosca desde abajo y acaba con el pecho abierto y los brazos en cruz.
    claves: [
      [0, 0.36, -0.27, 0.25, 0.4, 2.05, 1, 0.6, 0.26, 1],
      [0.08, 0.34, -0.33, 0.16, 0.55, 2.4, 1.16, 0.6, 0.31, 0.6],
      [0.15, 0.15, -0.14, 0.46, 0.18, 0.7, 0.35, 0.26, 0.18, -1],
      [0.2, -0.25, 0.04, 0.46, -0.1, -0.5, -0.35, 0.04, 0.12, -1],
      [0.26, -0.47, 0.27, 0.12, -0.5, -1.4, -0.9, -0.22, 0.09, -1],
      [0.32, -0.45, 0.38, -0.04, -0.62, -1.8, -1.06, -0.32, 0.1, -1],
      [0.52, -0.45, 0.35, -0.02, -0.54, -1.75, -1, -0.27, 0.11, -1],
    ],
    cuerpo: [
      [0, 0.32, 0, -0.36, 0.32, 0.22],
      [0.08, 0.2, -0.16, 0.2, 0.36, 0.2],
      [0.16, 0.1, -0.05, 0.42, 0.05, 0],
      [0.24, 0.4, 0.04, 0.3, -0.2, -0.05],
      [0.32, 0.5, 0.05, 0.1, -0.32, -0.08],
      [0.52, 0.49, 0, 0.12, -0.27, -0.05],
    ],
    filo: TUMBADO, activo: [0.09, 0.27], impacto: 0.16, encadena: 0.3, fin: 0.5, distancia: 1.5, roza: true,
    dano: 12, empuje: 3.2, derriba: false, pausa: 0.065, temblor: 0.04, gala: 0.25,
  },
  {
    nombre: 'pincho',
    // Recoge la espada junto a la cadera, apunta con la otra mano y se tira a fondo.
    claves: [
      [0, -0.45, 0.35, -0.02, -0.54, -1.75, -1, -0.27, 0.11, -1],
      [0.07, -0.32, 0, 0.06, -0.05, -0.9, -1.1, -0.02, 0.14, -0.7],
      [0.13, -0.18, -0.2, 0, 0, 0, -1.05, 0.08, 0.18, -0.2],
      [0.19, 0.02, -0.02, 0.54, 0, 0.02, 0.4, 0.38, 0.27, 1],
      [0.24, 0.1, 0.02, 0.6, -0.02, 0.04, 0.85, 0.5, 0.31, 1],
      [0.5, 0.09, 0, 0.58, 0.02, 0.06, 0.78, 0.44, 0.28, 1],
    ],
    codo: [
      [0, -0.7, -0.6, -0.1],
      [0.07, -0.6, -0.3, -0.7],
      [0.13, -0.3, -0.2, -1],
      [0.2, -0.5, -0.8, -0.2],
    ],
    cuerpo: [
      [0, 0.49, 0, 0.12, -0.27, -0.05],
      [0.12, 0, 0.06, 0.5, 0.05, 0],
      [0.19, 0.3, -0.05, 0.05, 0, -0.05],
      [0.25, 0.3, 0.06, -0.42, -0.1, -0.1],
      [0.5, 0.3, 0.02, -0.42, -0.06, -0.06],
    ],
    filo: TUMBADO, activo: [0.14, 0.32], impacto: 0.2, encadena: 0.33, fin: 0.5, distancia: 1.25, busca: 4.5, avanza: 2.8, solo: 1.1,
    dano: 14, empuje: 2, derriba: false, pausa: 0.09, temblor: 0.05, gala: 0.4,
  },
  {
    nombre: 'empujón',
    // Le planta la izquierda en el pecho y lo desclava de la espada. Sacado de una patada de verdad (ACCAD, Ohio State; ver andares.ts).
    claves: [
      [0, 0.09, 0, 0.58, 0.02, 0.06, 0.78, 0.44, 0.28, 1],
      [0.1, -0.12, -0.1, 0.44, 0.05, -0.25, -0.2, 0.06, 0.03, 0.5],
      [0.18, -0.34, -0.16, 0.2, 0.15, -1, -0.7, -0.38, 0, 0.3],
      [0.24, -0.44, -0.12, -0.02, 0.22, -1.7, -0.78, -0.54, 0, 0.3],
      [0.32, -0.46, -0.08, -0.1, 0.25, -1.95, -0.76, -0.54, 0.01, 0.3],
      [0.5, -0.42, -0.14, -0.06, 0.3, -2.1, -0.4, 0.05, 0.12, -0.8],
    ],
    pierna: [
      [0, 0.25, 0.5, 0.5, 0],
      [0.09, -1.55, 1.7, 0.2, 0],
      [0.14, -2.4, 1.62, 0, 0],
      [0.2, -2, 0.3, -0.25, 0],
      [0.25, -1.88, 0.12, -0.3, 0],
      [0.32, -1.78, 0.2, -0.25, 0],
      [0.42, -1.05, 1.2, 0.1, 0],
      [0.5, -0.6, 0.8, 0, 0],
    ],
    zurda: true,
    cuerpo: [
      [0, 0.3, 0.02, -0.42, -0.06, -0.06],
      [0.12, 0.3, 0.02, 0.24, 0.16, 0.05],
      [0.2, 0.4, -0.06, 0.08, 0.1, 0.1],
      [0.32, 0.4, -0.08, 0.02, 0.06, 0.1],
      [0.5, 0.24, -0.12, 0.3, 0.05, 0],
    ],
    filo: 0, activo: [0.18, 0.33], impacto: 0.18, encadena: 0.36, fin: 0.52, distancia: 0.96, avanza: 2.2, solo: 0.35,
    dano: 12, empuje: 4.2, derriba: false, aparta: true, pausa: 0.09, temblor: 0.07, gala: 0.5,
  },
  {
    nombre: 'molinete',
    // Clava la espada, se agarra a ella y barre a todos con las piernas, tendido como una bandera. Como el «Crazy Dance» de Dante.
    claves: [
      [0, -0.42, -0.14, -0.06, 0.3, -2.1, -0.4, 0.05, 0.12, -0.8],
      [0.06, -0.34, 0.22, 0.02, -0.9, -1.5, -0.5, -0.12, 0.05, -0.5],
      [0.12, -0.12, 0.44, 0.12, -1.7, -0.4, -0.25, -0.24, 0, -0.2],
      [0.17, 0.02, 0.2, 0.46, -0.1, 0, 0, 0.12, 0.08, 0.7],
      [0.21, 0.16, -0.22, 0.44, 1.5, 0, -0.35, 0.5, 0.24, 1],
      [0.27, 0.2, -0.28, 0.44, 1.57, 0, -0.75, 0.46, 0.34, 1],
      [0.34, 0.2, -0.2, 0.44, 1.57, 0, 0.5, 0.15, 0.06, 0.6],
      [0.44, 0.2, 0, 0.4, 1.57, 0, 0, 0, 0, 0],
      [0.8, 0.2, 0, 0.4, 1.57, 0, 0, 0, 0, 0],
      [0.94, 0.2, -0.28, 0.42, 1.57, 0, 0.1, 0.45, 0.26, 1],
      [1.03, 0.04, -0.2, 0.46, 1.1, -0.2, -0.1, 0.25, 0.18, 1],
      [1.13, -0.44, -0.08, 0.2, 0.3, -1.3, -0.75, -0.04, 0.1, 1],
      [1.3, -0.44, -0.16, 0.1, 0.42, -1.45, -0.7, -0.02, 0.09, 1],
    ],
    cuerpo: [
      [0, 0.24, -0.12, 0.3, 0.05, 0],
      [0.12, 0.05, 0.2, 0.36, -0.1, 0],
      [0.2, -0.1, -0.3, 0.42, 0.2, 0.05],
      [0.4, -0.1, -0.1, 0.42, -0.12, -0.1],
      [0.8, -0.1, -0.1, 0.42, -0.12, -0.1],
      [0.94, 0, -0.32, 0.4, 0.25, 0],
      [1.12, 0.42, -0.1, -0.05, -0.1, 0],
      [1.3, 0.36, -0.24, -0.08, -0.05, 0.05],
    ],
    codo: [
      [0, -0.7, -0.6, -0.1],
      [0.12, -0.9, 0, 0],
      [0.21, -1, 0.25, -0.25],
      [0.97, -1, 0.25, -0.25],
      [1.13, -0.7, -0.6, -0.1],
    ],
    pivote: { lejos: 0.55, clava: 0.21, sube: [0.28, 0.42], baja: [0.8, 0.94], gira: [0.27, 0.93], vueltas: 2, suelta: 0.97 },
    filo: 0, activo: [0.35, 0.84], impacto: 0.2, encadena: 1.06, fin: 1.3, distancia: 1.6, busca: 4.5, avanza: 1.9, solo: 0.2,
    dano: 26, empuje: 7, derriba: true, pausa: 0.13, temblor: 0.11, gala: 1,
  },
];

/** De arriba abajo, con todo el cuerpo: remata la ráfaga y, en el aire, cae en picado. */
export const MANDOBLE: Tajo = {
  nombre: 'mandoble',
  // Coge la espada con las dos manos, se estira hacia atrás y cae con todo el peso hasta casi tocar el suelo.
  claves: [
    [0, -0.2, -0.1, 0.3, -0.5, -0.5, -0.3, 0.05, 0.1, -0.6],
    [0.1, 0.13, 0.12, 0.34, -1.35, 0, -0.2, 0, 0.12, -1],
    [0.2, 0.17, 0.47, 0.02, -2.3, 0, -0.16, -0.4, -0.02, -1],
    [0.25, 0.17, 0.48, -0.02, -2.45, 0, -0.14, -0.46, -0.02, -0.3],
    [0.31, 0.18, 0.2, 0.44, -0.7, 0, 0.06, 0.2, 0.1, 1],
    [0.36, 0.2, -0.24, 0.46, 0.26, 0, 0.14, 0.66, 0.28, 1],
    [0.42, 0.2, -0.41, 0.38, 0.32, 0, 0.16, 0.84, 0.36, 1],
    [0.52, 0.2, -0.4, 0.38, 0.32, 0, 0.16, 0.78, 0.34, 1],
    [0.72, 0.2, -0.38, 0.39, 0.36, 0, 0.15, 0.7, 0.31, 1],
  ],
  cuerpo: [
    [0, 0.1, -0.1, 0.36, 0, 0],
    [0.1, -0.2, 0.05, 0.34, 0.1, 0.05],
    [0.22, -0.2, 0.4, 0.02, -0.3, -0.1],
    [0.31, -0.2, 0.1, 0.4, 0.1, 0.05],
    [0.42, -0.2, -0.46, 0.32, 0.34, 0],
    [0.72, -0.2, -0.42, 0.33, 0.28, -0.12],
  ],
  dosManos: [0.02, 0.66], fina: true,
  filo: 0, activo: [0.25, 0.42], impacto: 0.31, encadena: 0.6, fin: 0.76,
  dano: 26, empuje: 6, derriba: true, pausa: 0.13, temblor: 0.11, gala: 0.9,
};

/** De abajo arriba: manda al enemigo por los aires. */
export const LANZAR: Tajo = {
  nombre: 'lanzar',
  claves: [
    [0, -0.36, -0.25, 0.05, 0.4, -1.7, -0.5, 0.2, 0.12, 0],
    [0.09, -0.36, -0.36, -0.16, 0.25, -2.5, -0.8, 0.42, 0.24, 0.2],
    [0.14, -0.22, -0.42, 0.16, 0.6, -2.2, -0.45, 0.4, 0.24, 0.7],
    [0.18, -0.02, -0.33, 0.42, 0.6, -0.6, -0.1, 0.32, 0.2, 1],
    [0.23, 0.14, 0.04, 0.5, -0.45, 0.2, 0.25, 0.12, 0.08, 1],
    [0.29, 0.14, 0.38, 0.26, -1.3, 0.2, 0.3, -0.08, 0, 1],
    [0.35, -0.04, 0.48, 0.06, -1.85, 0, 0.2, -0.16, 0, 1],
    [0.52, -0.05, 0.46, 0.04, -1.9, 0, 0.18, -0.12, 0, 1],
  ],
  codo: [
    [0, -0.7, -0.5, -0.4],
    [0.09, -0.6, -0.1, -0.8],
    [0.18, -0.7, -0.5, -0.5],
    [0.3, -0.9, -0.2, 0.2],
  ],
  filo: 0.3, activo: [0.13, 0.33], impacto: 0.2, encadena: 0.42, fin: 0.58,
  dano: 12, empuje: 0.7, derriba: true, distancia: 0.65, pausa: 0.09, temblor: 0.06, gala: 0.6, vertical: 7.6, lanza: true,
};

/** Cae en picado con la espada por delante, como Clive: la alza, se deja caer sobre ella y revienta el suelo. */
export const PICADO: Tajo = {
  nombre: 'picado',
  claves: [
    [0, -0.36, 0.1, 0.1, -0.8, -1, -0.3, 0, 0.02, 0.4],
    [0.09, -0.02, 0.5, 0.1, -1.5, -0.1, -0.25, -0.34, 0, 0.4],
    [0.16, 0.08, 0.42, 0.24, -0.2, 0, -0.1, -0.2, 0, 0.6],
    [0.22, 0.14, -0.1, 0.5, 1.12, 0, 0.12, 0.6, 0, 1],
    [0.3, 0.15, -0.2, 0.48, 1.2, 0, 0.16, 0.62, 0, 1],
    [0.35, 0.15, -0.3, 0.44, 1.25, 0, 0.18, 0.6, 0.36, 1],
    [0.56, 0.15, -0.28, 0.44, 1.22, 0, 0.16, 0.54, 0.33, 1],
    [0.68, -0.2, -0.2, 0.36, 0.7, -0.6, -0.3, 0.2, 0.18, 1],
    [0.82, -0.44, -0.12, 0.12, 0.4, -1.4, -0.6, 0.02, 0.1, 1],
  ],
  cuerpo: [
    [0, 0.2, 0.1, 0.3, 0, 0],
    [0.09, -0.3, 0.5, 0.12, -0.3, -0.2],
    [0.16, -0.26, 0.36, 0.26, -0.2, -0.1],
    [0.22, -0.24, -0.02, 0.46, 0.2, 0.05],
    [0.35, -0.24, -0.22, 0.42, 0.25, 0.1],
    [0.56, -0.24, -0.2, 0.42, 0.2, 0.05],
    [0.82, 0.4, -0.1, -0.1, -0.05, 0],
  ],
  vuelo: [
    [0, -1, 1.4, 0.5, -0.2, 1.2, 0.7],
    [0.1, -1.5, 2.1, 0.6, -0.9, 2.2, 0.8],
    [0.22, -0.55, 1.5, 0.9, 0.35, 1.05, 1],
    [0.3, -0.6, 1.35, 0.8, 0.3, 0.9, 1],
  ],
  filo: 0, activo: [0.21, 0.42], impacto: 0.21, encadena: 0.6, fin: 0.82,
  dano: 22, empuje: 2.5, derriba: true, pausa: 0.13, temblor: 0.13, gala: 1, vertical: -14,
};
/** Hasta que no toca el suelo, se queda en este momento de la caída. */
export const PICADO_CAE = 0.3;
/** Lo que alcanza al reventar el suelo, y lo que hace a los de alrededor. */
export const REVIENTA = { radio: 2.7, dano: 14, empuje: 5 };

/** En el aire: tres tajos que lo sostienen arriba, el último dando una vuelta entera, y la caída en picado. */
export const AEREOS: readonly Tajo[] = [
  {
    ...TAJOS[0], nombre: 'aéreo derecha', empuje: 1, dano: 9, vertical: 2.9, gala: 0.35, distancia: 1.45,
    vuelo: [
      [0, -0.5, 1.2, 0.5, -1.1, 1.6, 0.5],
      [0.09, 0.25, 1.35, 0.8, -1.5, 1.9, 0.5],
      [0.2, -1.35, 1.7, 0.5, 0.35, 1.1, 0.95],
      [0.33, -1.5, 1.95, 0.5, 0.5, 1.2, 1],
      [0.52, -1.2, 1.6, 0.5, 0.3, 1, 0.9],
    ],
  },
  {
    ...TAJOS[1], nombre: 'aéreo revés', empuje: 1, dano: 9, vertical: 2.9, gala: 0.5, distancia: 1.45,
    vuelo: [
      [0, -1.4, 1.8, 0.5, 0.4, 1.1, 0.9],
      [0.09, -1.6, 2.2, 0.6, -0.5, 1.8, 0.8],
      [0.2, 0.1, 0.8, 0.9, -1.5, 1.5, 0.3],
      [0.32, 0.55, 0.75, 1, -1.65, 1.35, 0.2],
      [0.52, 0.4, 0.8, 1, -1.3, 1.3, 0.3],
    ],
  },
  {
    ...TAJOS[0], nombre: 'aéreo vuelta', empuje: 1, dano: 12, vertical: 3.3, gala: 0.75, distancia: 1.45, pausa: 0.09, temblor: 0.06,
    gira: [0.02, 0.36], encadena: 0.36, fin: 0.54,
    vuelo: [
      [0, 0.4, 0.8, 1, -1.3, 1.3, 0.3],
      [0.1, -0.7, 2.1, 0.8, -0.7, 2.1, 0.8],
      [0.24, 0.5, 0.75, 1, -1.35, 1.5, 0.4],
      [0.36, 0.45, 0.6, 1, -1.3, 1.7, 0.4],
      [0.52, 0.3, 0.7, 1, -1, 1.4, 0.4],
    ],
  },
  PICADO,
];

/** Corriendo: se lanza con la espada por delante. */
export const ESTOCADA: Tajo = {
  nombre: 'estocada',
  // Se encoge un instante y sale disparado, con el tronco, el brazo y la hoja en una sola línea; al llegar se planta y derrapa.
  claves: [
    [0, -0.3, -0.18, 0, 0.1, -0.3, -0.7, 0.58, 0.14, 0],
    [0.07, -0.26, -0.14, -0.16, 0.02, 0, -1.1, 0.7, 0.24, -0.4],
    [0.13, 0.08, 0.12, 0.58, -0.02, 0.04, 0.95, 0.98, 0.26, 1],
    [0.28, 0.1, 0.12, 0.58, -0.02, 0.04, 1, 0.98, 0.26, 1],
    [0.34, 0.13, 0.04, 0.6, -0.02, 0.05, 1.02, 0.66, 0.36, 1],
    [0.48, 0.12, 0, 0.58, 0.02, 0.07, 0.9, 0.36, 0.35, 1],
    [0.62, 0.1, -0.04, 0.54, 0.02, 0.06, 0.7, 0.26, 0.24, 1],
  ],
  codo: [
    [0, -0.6, -0.3, -0.7],
    [0.07, -0.3, -0.2, -1],
    [0.14, -0.5, -0.8, -0.2],
  ],
  cuerpo: [
    [0, 0.1, 0, 0.4, 0.1, 0],
    [0.07, 0, 0.04, 0.5, 0.15, 0],
    [0.14, 0.24, 0.06, -0.4, -0.06, -0.2],
    [0.28, 0.2, 0.14, -0.46, -0.08, -0.25],
    [0.38, 0.4, 0.14, -0.28, -0.12, -0.1],
    [0.62, 0.38, 0, -0.26, -0.05, -0.05],
  ],
  derrapa: 5.5, fina: true,
  filo: TUMBADO, activo: [0.14, 0.36], impacto: 0.3, encadena: 0.42, fin: 0.62,
  dano: 18, empuje: 8, derriba: true, pausa: 0.11, temblor: 0.08, gala: 0.6, distancia: 1.35, busca: 6.5, avanza: 5, solo: 3.6,
};

/** Al salir de la voltereta: una vuelta entera que barre todo alrededor. */
export const GIRATORIO: Tajo = {
  nombre: 'giratorio',
  // Sale agachado de la voltereta, se desenrosca hacia arriba mientras gira y acaba con el pecho y los brazos abiertos.
  claves: [
    [0, -0.36, -0.3, 0.04, 0.3, -1.6, -0.6, 0.42, 0.36, 0.2],
    [0.08, -0.4, -0.34, -0.06, 0.32, -1.8, -0.85, 0.44, 0.38, 0.4],
    [0.18, -0.46, -0.22, 0.2, 0.16, -1.15, -0.3, 0.32, 0.32, 1],
    [0.32, -0.5, -0.06, 0.2, 0.02, -1.1, 0.05, 0.12, 0.2, 1],
    [0.45, -0.5, 0.12, 0.18, -0.12, -1.15, 0.3, -0.06, 0.12, 1],
    [0.54, -0.48, 0.24, 0.08, -0.28, -1.4, 0.3, -0.24, 0.1, 1],
    [0.7, -0.48, 0.18, 0.08, -0.2, -1.4, 0.24, -0.18, 0.11, 1],
  ],
  cuerpo: [
    [0, 0, -0.2, 0.34, 0.24, 0.05],
    [0.1, -0.04, -0.16, 0.34, 0.24, 0],
    [0.22, 0.34, -0.12, 0.24, 0.08, 0],
    [0.4, 0.5, 0.02, 0, -0.08, -0.05],
    [0.54, 0.5, 0.12, -0.12, -0.3, -0.1],
    [0.7, 0.49, 0.06, -0.1, -0.24, -0.06],
  ],
  filo: TUMBADO, activo: [0.17, 0.46], impacto: 0.18, encadena: 0.5, fin: 0.7, fina: true,
  dano: 16, empuje: 6, derriba: true, pausa: 0.09, temblor: 0.07, gala: 0.6, gira: [0.06, 0.48], avanza: 1.3,
};

/** Tras ganar un choque de espadas: primero la vuelta entera, con la espada recogida atrás, y al acabarla el latigazo. */
export const CONTRA: Tajo = {
  nombre: 'contragolpe',
  claves: [
    [0, -0.34, 0, 0.1, -0.1, -1.7, -0.6, 0.05, 0.14, 0.3],
    [0.09, -0.34, 0.08, -0.08, -0.15, -2.2, -1, 0, 0.22, 0.3],
    [0.28, -0.34, 0.12, -0.12, -0.15, -2.2, -1, 0.02, 0.2, 0.6],
    [0.36, 0, -0.02, 0.5, 0.05, 0, 0.2, 0.28, 0.2, 1],
    [0.44, 0.37, -0.2, 0.28, 0.3, 1.9, 1, 0.56, 0.28, 1],
    [0.5, 0.36, -0.28, 0.24, 0.4, 2.1, 1.08, 0.64, 0.3, 1],
    [0.72, 0.36, -0.27, 0.25, 0.38, 2, 1, 0.58, 0.26, 1],
  ],
  cuerpo: [
    [0, 0.05, 0, 0.42, -0.05, 0],
    [0.09, 0.12, 0, 0.36, -0.1, -0.05],
    [0.28, 0.04, 0.1, 0.46, -0.14, -0.05],
    [0.36, 0.34, -0.04, 0.05, 0.14, 0.1],
    [0.44, 0.34, 0.03, -0.34, 0.34, 0.26],
    [0.72, 0.32, 0, -0.36, 0.3, 0.22],
  ],
  filo: TUMBADO, activo: [0.3, 0.46], impacto: 0.3, encadena: 0.56, fin: 0.74, derriba: true, gira: [0.04, 0.32],
  dano: 38, empuje: 9, pausa: 0.16, temblor: 0.14, gala: 1, busca: 4.5, avanza: 2.6,
};

/** Espada contra espada. No va con el reloj, sino con quién empuja más: 0, cede; 1, vence. */
export const CHOQUE: Tajo = {
  nombre: 'choque',
  claves: [
    [0, 0.06, 0.02, 0.24, -1.05, 0.42, -0.3, -0.3, 0.2, 1],
    [0.5, 0.08, -0.04, 0.38, -0.95, 0.42, 0.05, 0.16, 0.17, 1],
    [1, 0.08, 0.02, 0.5, -0.72, 0.42, 0.35, 0.5, 0.2, 1],
  ],
  cuerpo: [
    [0, -0.32, -0.08, 0.26, -0.1, 0.1],
    [0.5, -0.32, -0.14, 0.36, 0.1, -0.05],
    [1, -0.32, -0.08, 0.46, 0.15, -0.15],
  ],
  filo: 0, activo: [9, 9], impacto: 0, encadena: 9, fin: 9,
  dano: 0, empuje: 0, derriba: false, pausa: 0, temblor: 0,
};

/** Gana el pulso el enemigo: empalma con `CHOQUE` y lo aparta de un barrido. Es solo el gesto; el daño lo hace el choque. */
export const EMPELLON: Tajo = {
  ...CHOQUE, nombre: 'empellón',
  claves: [
    [0, 0.08, 0.02, 0.5, -0.72, 0.42, 0.35, 0.5, 0.2, 1],
    [0.1, 0.2, -0.02, 0.58, -0.2, 1.2, 0.75, 0.6, 0.24, 1],
    [0.2, 0.37, -0.12, 0.34, 0.2, 1.9, 1, 0.56, 0.26, 1],
    [0.45, 0.36, -0.14, 0.32, 0.24, 1.95, 0.95, 0.5, 0.24, 1],
  ],
  cuerpo: undefined, fin: 0.45,
};

/** Lo pierde: la espada le sale despedida hacia arriba y a un lado, y se queda con el pecho abierto. */
export const VENCIDO: Tajo = {
  ...CHOQUE, nombre: 'vencido',
  claves: [
    [0, 0.06, 0.02, 0.24, -1.05, 0.42, -0.3, -0.3, 0.2, 1],
    [0.07, -0.3, 0.3, 0.2, -1.2, -0.9, -0.7, -0.4, 0.12, 0.4],
    [0.16, -0.5, 0.36, -0.1, -0.8, -1.9, -1, -0.42, 0.1, -0.4],
    [0.5, -0.5, 0.2, -0.12, -0.5, -1.9, -0.8, -0.25, 0.1, -0.4],
    [0.8, -0.38, -0.2, 0, 0.3, -1.6, -0.35, 0, 0.08, 0],
  ],
  cuerpo: undefined, fin: 0.8,
};

/** El teletransporte, como el de Clive: sale disparado hacia delante, tendido sobre el aire, con la espada y los brazos atrás. */
export const VIAJE: Tajo = {
  ...CHOQUE, nombre: 'viaje',
  claves: [
    [0, -0.34, -0.3, -0.1, 0.3, -2.4, -0.2, 0.5, 0.1, 0],
    [0.05, -0.36, -0.2, -0.36, 0.1, -2.8, -0.45, 0.85, 0, 0],
    [0.17, -0.4, -0.16, -0.36, 0.1, -2.7, -0.5, 0.9, 0.02, 0],
  ],
  cuerpo: [
    [0, 0.26, -0.2, 0.2, 0.15, -0.3],
    [0.06, 0.34, -0.24, -0.32, 0, -0.55],
    [0.17, 0.34, -0.26, -0.28, 0.05, -0.55],
  ],
  vuelo: [
    [0, 0.5, 0.4, 0.8, -0.9, 1.2, 0.3],
    [0.06, 0.85, 0.3, 1, -0.5, 1.25, 0.6],
    [0.17, 0.8, 0.35, 0.9, 0.1, 0.75, 0.8],
  ],
  fin: 0.17,
};

/** Y llega agachado, derrapando, con una mano casi en el suelo y la espada abierta; de ahí sube en guardia. */
export const LLEGADA: Tajo = {
  ...CHOQUE, nombre: 'llegada',
  claves: [
    [0, -0.46, -0.1, -0.2, 0, -2.3, -0.5, 0.55, 0.36, -1],
    [0.07, -0.5, -0.02, -0.16, -0.1, -2, -0.6, 0.62, 0.42, -1],
    [0.18, -0.5, -0.04, -0.12, -0.08, -1.9, -0.55, 0.55, 0.38, -1],
    [0.38, -0.2, -0.24, 0.3, -0.3, -0.7, 0, 0.2, 0.16, -1],
    [0.52, 0.05, -0.29, 0.36, -0.5, 0.05, 0.3, 0.1, 0.09, -0.8],
  ],
  cuerpo: [
    [0, 0.2, -0.45, 0.3, 0.2, -0.35],
    [0.07, 0.2, -0.56, 0.24, 0.25, -0.45],
    [0.18, 0.2, -0.53, 0.26, 0.22, -0.4],
    [0.52, 0.26, -0.2, 0.05, 0.05, 0],
  ],
  fin: 0.52,
};

/** Dos tajos, una pausa y otro: cinco estocadas seguidas que lo dejan clavado en el sitio. */
export const RAFAGA: Tajo = {
  nombre: 'ráfaga',
  // Recoge junto al pecho, con el codo alto y atrás, y la hoja sale recta: así el puño no se da la vuelta entre una y otra.
  // Al pecho, a la cara, a la tripa y al pecho, con un pisotón cada una; luego se encoge y se tira a fondo.
  claves: [
    [0, -0.14, -0.14, 0.04, -0.02, -0.19, -0.7, 0.08, 0.1, 0.45],
    [0.12, 0.09, 0.05, 0.54, 0.1, -0.1, 0.55, 0.3, 0.15, 1],
    [0.18, -0.16, -0.08, -0.12, -0.02, -0.19, -0.75, 0.06, 0.06, 0.1],
    [0.23, 0.09, 0.19, 0.54, -0.06, -0.1, 0.6, 0.18, 0.07, 1],
    [0.29, -0.16, -0.18, -0.12, 0.04, -0.19, -0.75, 0.2, 0.2, 0.1],
    [0.34, 0.09, -0.12, 0.55, 0.16, -0.1, 0.62, 0.42, 0.32, 1],
    [0.4, -0.16, -0.14, -0.12, -0.02, -0.19, -0.75, 0.14, 0.14, 0.1],
    [0.45, 0.09, 0.06, 0.55, 0.08, -0.1, 0.62, 0.32, 0.17, 1],
    [0.52, -0.16, -0.16, 0, 0, -0.1, -0.95, 0.06, 0.2, 0.2],
    [0.57, -0.18, -0.2, -0.04, 0, -0.04, -1.12, 0.04, 0.25, -0.1],
    [0.63, 0.03, -0.02, 0.56, 0, 0.02, 0.5, 0.42, 0.3, 1],
    [0.66, 0.1, 0.02, 0.61, -0.02, 0.04, 0.95, 0.56, 0.34, 1],
    [0.99, 0.09, 0, 0.59, 0.02, 0.06, 0.84, 0.48, 0.31, 1],
  ],
  // La izquierda hace de contrapeso: delante al recoger, atrás al clavar.
  cuerpo: [
    [0, 0.16, 0, 0.36, 0.1, 0.05],
    [0.12, 0.36, 0, -0.16, -0.06, 0],
    [0.18, 0.22, 0.02, 0.24, 0.08, 0.05],
    [0.23, 0.38, 0.05, -0.16, -0.12, -0.05],
    [0.29, 0.22, 0, 0.24, 0.14, 0.05],
    [0.34, 0.36, -0.06, -0.16, 0.08, -0.05],
    [0.4, 0.22, 0.02, 0.24, 0.1, 0.05],
    [0.45, 0.38, 0, -0.18, -0.06, 0],
    [0.57, 0, 0.06, 0.5, 0.16, 0.05],
    [0.63, 0.3, -0.03, 0.05, 0, -0.05],
    [0.66, 0.32, 0.08, -0.42, -0.12, -0.1],
    [0.99, 0.32, 0.04, -0.42, -0.08, -0.06],
  ],
  codo: [
    [0, 0.13, 0.41, -0.5],
    [0.12, -1.34, -0.69, -0.25],
    [0.18, 0.13, 0.41, -0.5],
    [0.23, -1.34, -0.69, -0.25],
    [0.29, 0.13, 0.41, -0.5],
    [0.34, -1.34, -0.69, -0.25],
    [0.4, 0.13, 0.41, -0.5],
    [0.45, -1.34, -0.69, -0.25],
    [0.51, -0.6, -0.3, -0.7],
    [0.57, -0.3, -0.2, -1],
    [0.64, -0.5, -0.8, -0.2],
  ],
  pasos: [[0.18, 0.23, 0.12], [0.29, 0.34, 0.12], [0.4, 0.45, 0.12], [0.57, 0.65, 0.7]],
  cierre: { desde: 0.55, gala: 0.7, pausa: 0.1, temblor: 0.06 }, fina: true,
  filo: TUMBADO, activo: [0.07, 0.8], toques: [0.21, 0.32, 0.43, 0.64], impacto: 0.12, encadena: 0.8, fin: 1, distancia: 1.3,
  dano: 6, empuje: 1.5, derriba: false, pausa: 0.035, temblor: 0.03,
};

/** Por la espalda, a quien no sabe que está ahí: le tapa la boca, le clava la espada y lo deja caer. No corta con la hoja: lo lleva jugador.ts. */
export const REMATE: Tajo & { mano: NonNullable<Tajo['mano']> } = {
  nombre: 'remate',
  claves: [
    [0, -0.3, -0.25, 0.05, 0.4, -1.2, -0.2, 0.1, 0.1, 0],
    [0.16, -0.32, -0.3, 0.05, 0.1, -0.6, -0.45, 0.14, 0.08, 1],
    [0.36, -0.33, -0.22, -0.28, -0.04, 0.02, -1, -0.02, 0.08, 1],
    [0.47, -0.03, -0.24, 0.2, -0.05, 0.02, 0.35, 0.2, 0.16, 1],
    [0.6, -0.03, -0.22, 0.21, -0.08, 0.02, 0.42, 0.1, 0.1, 1],
    [0.84, -0.03, -0.26, 0.2, -0.02, 0.02, 0.2, 0.17, 0.13, 1],
    [0.98, -0.36, -0.26, -0.12, 0.1, -0.1, -0.6, 0.05, 0.12, 1],
    [1.08, -0.45, -0.06, 0.18, 0.3, -1.5, -0.8, 0.02, 0.09, 0.6],
    [1.2, -0.4, -0.24, 0.02, 0.55, -1.75, -0.4, 0.05, 0.08, 0.2],
  ],
  mano: [-0.12, 0.3, 0.42, 0], quita: 0.64,
  filo: 0, activo: [9, 9], impacto: 0.16, encadena: 1.02, fin: 1.2, distancia: 0.55, avanza: 2,
  dano: 0, empuje: 0, derriba: false, pausa: 0.09, temblor: 0.05,
};
/** Cuándo clava y cuándo lo suelta. */
export const REMATA = { clava: 0.47, suelta: 0.98 };

/**
 * Un tajo, una pausa y seguir: al pecho, giratoria a la cabeza y de talón, que lo tumba. La primera y la segunda salen de patadas de una
 * persona real (ACCAD, Ohio State; ver andares.ts). La espada va atrás, de contrapeso.
 */
export const PATADAS: readonly Tajo[] = [
  {
    nombre: 'patada',
    // Recoge la rodilla al pecho y empuja con toda la cadera.
    claves: [
      [0, -0.3, -0.34, 0.14, 0.4, -1.5, 0.05, 0.08, 0.06, -0.4],
      [0.1, -0.34, -0.2, 0.16, 0.3, -1.6, -0.35, 0.2, 0.1, -0.3],
      [0.19, -0.46, -0.1, -0.12, 0.3, -2.2, 0.5, -0.46, 0.01, 0],
      [0.28, -0.48, -0.06, -0.16, 0.3, -2.3, 0.55, -0.52, 0.01, 0],
      [0.44, -0.4, -0.22, -0.02, 0.35, -2.1, 0.15, 0.08, 0.1, 0.6],
    ],
    pierna: [
      [0, -0.3, 0.6, 0.1, 0, 0, 0, 0],
      [0.1, -2.05, 2, 0.1, -0.1, 0, -0.3, -0.07],
      [0.14, -2.12, 1.45, -0.1, -0.06, 0.04, 0, 0.04],
      [0.19, -2.03, 0.14, -0.35, -0.34, 0.14, 0.5, 0.18],
      [0.27, -2.03, 0.06, -0.35, -0.4, 0.16, 0.56, 0.2],
      [0.35, -1.45, 1.25, 0, -0.14, 0.05, 0.2, 0.1],
      [0.44, -0.55, 0.8, 0, 0, 0, 0, 0.04],
    ],
    cuerpo: [
      [0, 0.16, -0.2, 0.34, 0.05, 0],
      [0.1, 0.1, -0.04, 0.38, 0.25, 0.1],
      [0.2, 0.44, -0.06, -0.06, 0.02, 0.12],
      [0.28, 0.46, -0.04, -0.12, 0, 0.12],
      [0.44, 0.22, -0.14, 0.32, 0.08, 0],
    ],
    filo: 0, activo: [0.185, 0.27], impacto: 0.18, encadena: 0.31, fin: 0.48, distancia: 1.08, fina: true,
    dano: 11, empuje: 4.5, derriba: false, pausa: 0.08, temblor: 0.05, gala: 0.35,
  },
  {
    nombre: 'patada giratoria',
    // Da la vuelta con la cabeza por delante, y la pierna llega la última, de fuera adentro y a la altura de la cara.
    claves: [
      [0, -0.4, -0.22, -0.02, 0.35, -2.1, -0.2, 0.1, 0.1, 0.4],
      [0.08, -0.2, -0.16, 0.34, 0.2, -1, 0.7, 0.2, 0.15, 0.2],
      [0.2, -0.36, -0.1, 0.16, 0.25, -1.6, 0.35, 0.08, 0.05, 0],
      [0.29, -0.46, -0.16, -0.14, 0.4, -2.3, -0.5, -0.22, -0.01, 0],
      [0.38, -0.46, -0.12, -0.18, 0.4, -2.4, -0.55, -0.22, -0.01, 0],
      [0.54, -0.4, -0.22, -0.02, 0.35, -2.1, 0.1, 0.14, 0.12, 0.5],
    ],
    pierna: [
      [0, -0.4, 0.7, 0.1, 0, 0, 0, 0],
      [0.09, -0.25, 0.9, 0.3, -0.15, 0, 0.1, 0],
      [0.2, -1.3, 1.85, 0.4, -0.78, 0.38, 0.55, 0.02],
      [0.25, -2.2, 1.75, 0.5, -0.82, 0.62, 0.7, 0.05],
      [0.31, -2.3, 0.12, 0.55, -0.7, 0.74, 0.92, 0.1],
      [0.37, -2.28, 0.14, 0.55, -0.58, 0.76, 1.22, 0.1],
      [0.45, -1.6, 1.5, 0.3, -0.5, 0.45, 0.7, 0.05],
      [0.54, -0.55, 0.9, 0.1, -0.1, 0.05, 0.1, 0],
    ],
    cuerpo: [
      [0, 0.22, -0.14, 0.32, 0.08, 0],
      [0.09, 0.06, -0.12, 0.3, 0.2, 0.05],
      [0.2, 0.12, -0.08, 0.34, 0.12, 0],
      [0.3, 0.3, -0.12, 0.24, 0, 0],
      [0.38, 0.36, -0.16, 0.16, 0, 0],
      [0.54, 0.2, -0.16, 0.32, 0.08, 0],
    ],
    filo: 0, activo: [0.33, 0.4], impacto: 0.31, encadena: 0.44, fin: 0.58, distancia: 1.06, fina: true, gira: [0.03, 0.32],
    dano: 13, empuje: 4.5, derriba: false, pausa: 0.09, temblor: 0.06, gala: 0.6,
  },
  {
    nombre: 'talonazo',
    // Sube la pierna estirada por encima de la cabeza, aguanta un instante arriba y la deja caer con todo el peso detrás.
    claves: [
      [0, -0.4, -0.22, -0.02, 0.35, -2.1, 0.1, 0.12, 0.1, 0.5],
      [0.09, -0.34, -0.3, 0.1, 0.4, -1.8, -0.3, 0.16, 0.12, 0],
      [0.2, -0.46, -0.16, -0.16, 0.3, -2.2, 0.25, -0.4, 0, 0],
      [0.26, -0.48, -0.12, -0.18, 0.3, -2.2, 0.3, -0.46, 0, 0],
      [0.33, -0.44, 0.02, -0.2, 0.1, -2.4, 0.35, 0.1, 0.05, 0.4],
      [0.38, -0.42, 0.1, -0.24, 0, -2.5, 0.45, 0.55, 0.2, 1],
      [0.5, -0.42, 0.06, -0.24, 0.05, -2.5, 0.45, 0.6, 0.24, 1],
      [0.64, -0.4, -0.2, -0.06, 0.35, -2.1, 0.25, 0.3, 0.14, 0.8],
    ],
    pierna: [
      [0, -0.4, 0.8, 0.1, 0, 0, 0, 0],
      [0.09, -1.5, 1.35, 0.2, -0.3, 0.05, -0.2, 0],
      [0.18, -2.7, 0.12, 0, -0.3, 0.12, 0.1, 0.06],
      [0.26, -2.84, 0.04, -0.1, -0.12, 0.08, 0.2, 0.08],
      [0.33, -1.85, 0.03, -0.3, 0, 0, 0.3, 0.14],
      [0.38, -1.12, 0.1, -0.25, 0, 0, 0.25, 0.2],
      [0.5, -1.2, 0.5, -0.02, 0, 0, 0.2, 0.2],
      [0.64, -0.75, 0.75, 0, 0, 0, 0, 0.06],
    ],
    cuerpo: [
      [0, 0.2, -0.16, 0.32, 0.08, 0],
      [0.1, 0.2, -0.1, 0.3, 0.15, 0.05],
      [0.2, 0.42, 0.1, 0.04, -0.12, 0.1],
      [0.26, 0.44, 0.14, 0, -0.16, 0.12],
      [0.38, 0.4, -0.2, -0.2, 0.25, 0],
      [0.5, 0.38, -0.22, -0.18, 0.25, 0],
      [0.64, 0.24, -0.2, 0.2, 0.1, 0],
    ],
    filo: 0, activo: [0.27, 0.39], impacto: 0.25, encadena: 0.5, fin: 0.68, distancia: 1.18, fina: true,
    dano: 22, empuje: 5, derriba: true, pausa: 0.14, temblor: 0.1, gala: 0.95,
  },
];

/** Los del enemigo: iguales de rápidos al cortar, pero con mucha preparación para verlos venir. */
export const ATAQUES_ENEMIGO: readonly Tajo[] = [
  {
    nombre: 'enemigo',
    claves: [
      [0, -0.2, -0.42, 0.12, 0.6, -0.35, 0, 0.05, 0.03, 0],
      [0.3, -0.4, 0.14, -0.2, -0.35, -2.1, -0.75, 0, 0.1, -0.3],
      [0.62, -0.41, 0.18, -0.24, -0.42, -2.4, -0.95, -0.03, 0.13, -0.3],
      [0.69, -0.25, 0.04, 0.42, 0, -0.75, -0.2, 0.14, 0.12, 1],
      [0.74, 0.13, -0.07, 0.48, 0.1, 0.5, 0.35, 0.22, 0.13, 1],
      [0.8, 0.37, -0.14, 0.26, 0.2, 1.6, 0.75, 0.22, 0.13, 1],
      [1.15, 0.36, -0.2, 0.2, 0.32, 1.9, 0.8, 0.18, 0.1, 1],
    ],
    filo: TUMBADO, activo: [0.63, 0.81], impacto: 0.7, encadena: 9, fin: 1.25,
    dano: 14, empuje: 4, derriba: false, pausa: 0.08, temblor: 0.07, distancia: 1.4, roza: true,
  },
  {
    nombre: 'enemigo',
    claves: [
      [0, -0.2, -0.42, 0.12, 0.6, -0.35, 0, 0.05, 0.03, 0],
      [0.35, -0.2, 0.38, 0, -1.7, -0.4, -0.35, -0.1, 0.03, -0.5],
      [0.85, -0.12, 0.47, -0.08, -2.35, 0, -0.32, -0.26, 0, -0.5],
      [0.92, -0.06, 0.24, 0.45, -0.75, 0, -0.05, 0.16, 0.08, 1],
      [0.97, 0.03, -0.12, 0.5, 0.2, 0.03, 0.15, 0.42, 0.18, 1],
      [1.03, 0.08, -0.3, 0.44, 0.5, 0.08, 0.25, 0.5, 0.22, 1],
      [1.5, 0.08, -0.3, 0.42, 0.52, 0.1, 0.25, 0.46, 0.2, 1],
    ],
    filo: 0, activo: [0.86, 1.03], impacto: 0.93, encadena: 9, fin: 1.7,
    dano: 26, empuje: 5.5, derriba: true, pausa: 0.13, temblor: 0.13,
  },
];

/** El mismo tajo con otra preparación: `antes` alarga lo que tarda en empezar a cortar, y `despues`, el resto. */
function alargar(tajo: Tajo, antes: number, despues: number, cambios: Partial<Tajo>): Tajo {
  const corta = tajo.activo[0];
  const t = (v: number) => (v < corta ? v * antes : corta * antes + (v - corta) * despues);
  return { ...tajo, claves: tajo.claves.map(([cuando, ...resto]) => [t(cuando), ...resto]), cuerpo: tajo.cuerpo?.map(([cuando, ...resto]) => [t(cuando), ...resto]), codo: tajo.codo?.map(([cuando, ...resto]) => [t(cuando), ...resto]), activo: [t(tajo.activo[0]), t(tajo.activo[1])], impacto: t(tajo.impacto), encadena: 9, fin: t(tajo.fin), nombre: 'patrón', ...cambios };
}

/** Los del Patrón: lentos, largos y muy fuertes. */
export const DEL_PATRON = {
  barrido: alargar(ATAQUES_ENEMIGO[0], 1.45, 1.35, { roza: false, dano: 20, empuje: 7, derriba: true, temblor: 0.12, distancia: 1.5 }),
  reves: alargar(TAJOS[1], 7, 1.5, { roza: false, dano: 18, empuje: 7, derriba: true, temblor: 0.12, distancia: 1.5, fin: 1.4 }),
  hachazo: alargar(ATAQUES_ENEMIGO[1], 1.3, 1.25, { dano: 32, empuje: 8, temblor: 0.18, distancia: 1.5 }),
  estocada: alargar(ESTOCADA, 9, 1.2, { dano: 26, empuje: 9, temblor: 0.14, distancia: 1.4, avanza: 5.5, fin: 1.9 }),
} as const;

/** El tirador: echa la mano atrás, con el disparo en ella, y lo suelta al llegar a `activo`. */
export const DISPARO: Tajo = {
  nombre: 'disparo',
  claves: [
    [0, -0.2, -0.3, 0.12, 0.6, -0.35, 0, 0.05, 0.03, 0],
    [0.4, -0.38, 0.2, -0.22, -0.35, -0.6, -0.7, -0.05, 0.08, -0.4],
    [0.85, -0.36, 0.28, -0.26, -0.42, -0.6, -0.9, -0.08, 0.12, -0.4],
    [0.95, 0.02, 0.1, 0.52, 0, 0, 0.35, 0.2, 0.12, 1],
    [1.3, 0.05, -0.05, 0.46, 0.1, 0.1, 0.45, 0.18, 0.1, 1],
  ],
  filo: 0, activo: [0.92, 0.94], impacto: 0.95, encadena: 9, fin: 1.4,
  dano: 12, empuje: 3, derriba: false, pausa: 0.07, temblor: 0.05,
};

/** Postura en el momento `t`: curva suave que pasa por todas las claves. */
export function posturaEn(claves: readonly Clave[], t: number): number[] {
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
