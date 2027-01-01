/**
 * Los movimientos del soldado robot (1-1-2027, por aprobar; aún fuera de la partida). Máquina, no persona: arranca y para en seco, con un temblor de
 * servo al parar; la cabeza gira antes que el cuerpo y luego se queda clavada; al andar, la cadera apenas sube ni baja. Mira a +Z y su derecha es -X.
 * Metros, radianes y segundos. Lo coloca src/soldado.ts.
 */
import type { Pieza } from './robot';

export interface Postura {
  /** La cadera: lo que se aparta de su sitio de pie, y cómo gira (inclina, gira, ladea). */
  pel: number[];
  gp: number[];
  /** Cintura y pecho, desde lo de debajo; y la cabeza, hacia dónde mira de verdad. */
  cin: number[];
  pec: number[];
  cab: number[];
  /** La metralleta: dónde va la empuñadura (desde el pecho), hacia dónde apunta, su lado de arriba y hacia dónde sale el codo. */
  ar: number[];
  dir: number[];
  alza: number[];
  codo: number[];
  /** La otra mano: cuánto agarra el guardamanos (1) o va suelta (0) a su sitio, hacia dónde van los dedos, la palma, lo que se cierran y el codo. */
  coge: number[];
  mi: number[];
  di: number[];
  ni: number[];
  puño: number[];
  codi: number[];
  /** Los pies, por la puntera: x, z, lo que se levanta, giro y lo que sube el talón. */
  pi: number[];
  pd: number[];
  /** A 1, las manos van desde el sitio del robot y no desde el pecho: para apoyarlas en el suelo. */
  suelo: number[];
  /** Hacia dónde sale la rodilla izquierda, y la derecha; a cero, hacia donde mira la cadera. */
  rodi: number[];
  rodd: number[];
  /** Lo que brillan el ojo y las demás luces, y el haz. */
  luz: number[];
}
/** `pasa`: por ahí pasa sin frenar, para los recorridos en curva. */
export type Clave = { t: number; pasa?: true } & Partial<Postura>;

/** Lo que pasa a mitad de un gesto. Los rumbos, en los ejes del robot. */
export type Suceso = { t: number } & (
  | { rompe: Pieza | 'cintura' | 'pelvis'; va?: number[]; gira?: number[]; chispa?: number }
  | { tiro: true }
  | { chispa: number; en: string; va?: number[] }
);

export interface Gesto {
  dura: number;
  bucle?: boolean;
  claves?: Clave[];
  /** Los de andar se calculan: a cada parte del paso (de 0 a 1), su postura. */
  paso?: (fase: number) => Postura;
  /** Lo que avanza por segundo. */
  rapidez?: number;
  sucesos?: Suceso[];
  /** Lo que tiene que faltarle ya al empezar. */
  falta?: Pieza[];
  /** Lo que se ha movido de sitio al acabar (x, z): ahí sigue el siguiente, con los pies donde estaban. */
  avance?: [number, number];
  /** El que viene detrás. */
  sigue?: string;
}

const { cos, exp, max, min, PI, sin } = Math;
const suave = (x: number, a: number, b: number) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** De una postura a otra como un motor: coge velocidad en un tercio, la mantiene y frena de golpe. */
const [ARRANCA, FRENA] = [0.34, 0.16];
function motor(x: number, arranca = ARRANCA, frena = FRENA) {
  const v = 1 / (1 - (arranca + frena) / 2);
  if (x < arranca) return (v * x * x) / (2 * arranca);
  if (x > 1 - frena) return 1 - (v * (1 - x) ** 2) / (2 * frena);
  return v * (x - arranca / 2);
}
/** Al parar, lo que tiembla (parte del recorrido), lo deprisa y lo que tarda en morir. */
const TIEMBLA = { cuanto: 0.07, rapidez: 62, muere: 20 };
/** Los que no tiemblan: lo que toca el suelo y las luces. */
const FIRMES = new Set<keyof Postura>(['pi', 'pd', 'luz', 'coge', 'suelo', 'pel', 'rodi', 'rodd']);

const canales = new WeakMap<Gesto, [keyof Postura, number[], number[][], boolean[]][]>();

/** La postura de ese gesto en ese momento. */
export function muestra(gesto: Gesto, momento: number): Postura {
  const t = gesto.bucle ? ((momento % gesto.dura) + gesto.dura) % gesto.dura : min(max(momento, 0), gesto.dura);
  if (gesto.paso) return gesto.paso(t / gesto.dura);
  let pistas = canales.get(gesto);
  if (!pistas) {
    const claves = gesto.claves!;
    pistas = (Object.keys(claves[0]).filter((k) => k !== 't' && k !== 'pasa') as (keyof Postura)[]).map((k) => {
      const suyas = claves.filter((c) => c[k]);
      return [k, suyas.map((c) => c.t), suyas.map((c) => c[k]!), suyas.map((c) => !!c.pasa)];
    });
    canales.set(gesto, pistas);
  }
  const sale = {} as Postura;
  for (const [k, ts, v, pasan] of pistas) {
    let i = ts.length - 1;
    while (i > 0 && t < ts[i]) i--;
    const sigue = i < ts.length - 1 ? motor((t - ts[i]) / (ts[i + 1] - ts[i]), pasan[i] ? 0 : ARRANCA, pasan[i + 1] ? 0 : FRENA) : 0;
    const desde = t - ts[i];
    const antes = i ? ts[i] - ts[i - 1] : 0;
    const resto = i && !pasan[i] && !FIRMES.has(k) ? TIEMBLA.cuanto * min(1, 0.22 / antes) * exp(-TIEMBLA.muere * desde) * sin(TIEMBLA.rapidez * desde) : 0;
    sale[k] = v[i].map((a, c) => a + (sigue ? (v[i + 1][c] - a) * sigue : 0) + (resto ? (a - v[i - 1][c]) * resto : 0));
  }
  return sale;
}

// --- Posturas de partida --------------------------------------------------------------------------------------------------

const NADA = { suelo: [0], rodi: [0, 0, 0], rodd: [0, 0, 0], luz: [1, 1, 1] };
const SUELTA = { mi: [0.36, -0.34, 0.12], di: [0.1, -0.95, 0.3], ni: [-1, -0.1, 0.1], puño: [0.25], codi: [0.8, -0.3, -0.5] };

/** En guardia: de lado, el arma cruzada y baja, sujeta con las dos manos. */
const EN_GUARDIA: Omit<Clave, 't'> = {
  pel: [0, -0.1, -0.02], gp: [0.05, -0.3, 0], cin: [0.03, -0.06, 0], pec: [0.03, -0.1, 0], cab: [0.06, 0, 0],
  ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8], alza: [0.1, 1, 0.4], codo: [-0.9, -0.5, -0.35], coge: [1], ...SUELTA,
  pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0], ...NADA,
};
/** Apuntando: más de lado, la culata al hombro y el cañón recto. */
const APUNTA: Partial<Postura> = {
  pel: [0, -0.15, 0], gp: [0.08, -0.42, 0], cin: [0.05, -0.1, 0], pec: [0.03, -0.14, 0], cab: [0.1, 0, 0],
  ar: [-0.13, 0.1, 0.35], dir: [0, -0.02, 1], alza: [0, 1, 0], codo: [-0.75, -0.9, -0.1], coge: [1], pi: [0.23, 0.32, 0, 0.06, 0], pd: [-0.25, -0.22, 0, -0.5, 0],
};
const guardia = (t: number, mas: Partial<Postura> = {}): Clave => ({ t, ...EN_GUARDIA, ...mas });

// --- Andar y correr -------------------------------------------------------------------------------------------------------

interface Huella { apoya: number; largo: number; alto: number; ancho: number; centro: number; talon: number }
/** Un pie a lo largo del paso, que empieza al posarlo: apoyado va hacia atrás a lo que avanza él; luego sube, viaja y baja, casi a escuadra. */
function pisada(fase: number, { apoya, largo, alto, ancho, centro, talon }: Huella, lado: number, abre = 0.06) {
  const f = ((fase % 1) + 1) % 1;
  if (f < apoya) {
    const t = f / apoya;
    return [lado * ancho, centro + largo * (0.5 - t), 0, lado * abre, talon * suave(t, 0.72, 1)];
  }
  const t = (f - apoya) / (1 - apoya);
  // Sale y llega ya a la velocidad del suelo: si no, patina al posarse.
  const roce = -(largo * (1 - apoya)) / apoya;
  const viaja = largo * (-0.5 + t * t * (3 - 2 * t)) + roce * (t * (1 - t) ** 2 - t * t * (1 - t));
  const sube = suave(t, 0, 0.36) * (1 - suave(t, 0.62, 1));
  return [lado * (ancho + 0.02 * sin(PI * t)), centro + viaja, alto * sube, lado * abre, talon * (1 - suave(t, 0, 0.45)) - 0.12 * suave(t, 0.5, 0.75) * (1 - suave(t, 0.85, 1))];
}
/** El golpe seco de cada pisada: baja un poco y se recupera temblando. Dos por paso. */
const asienta = (fase: number, dura: number) => {
  const s = (((fase * 2) % 1) * dura) / 2;
  return -exp(-16 * s) * sin(34 * s);
};

const PATRULLA = { dura: 1.3, pasos: 4, rapidez: 1.15 };
/** Lo que mira mientras patrulla: a un lado, al frente, al otro y abajo; va de golpe y se queda clavada. Parte de la ronda, gira e inclina. */
const MIRADAS = [[0, 0, 0.06], [0.06, 0.95, 0.02], [0.3, 0.95, 0.14], [0.36, 0.3, 0.1], [0.47, 0.3, 0.1], [0.53, -0.9, 0.02], [0.78, -0.9, 0.14], [0.85, 0, 0.06], [1, 0, 0.06]];
function mirada(k: number) {
  const i = MIRADAS.findIndex(([t], n) => k < (MIRADAS[n + 1]?.[0] ?? 2) && k >= t);
  const [a, b] = [MIRADAS[i], MIRADAS[i + 1] ?? MIRADAS[i]];
  const x = b[0] > a[0] ? motor((k - a[0]) / (b[0] - a[0])) : 0;
  return [a[1] + (b[1] - a[1]) * x, a[2] + (b[2] - a[2]) * x];
}
function patrullar(ronda: number): Postura {
  const fase = (ronda * PATRULLA.pasos) % 1;
  const a = 2 * PI * fase;
  const huella = { apoya: 0.64, largo: PATRULLA.rapidez * PATRULLA.dura * 0.64, alto: 0.1, ancho: 0.19, centro: 0.07, talon: 0.5 };
  const sobre = cos(a - 2 * PI * 0.32);
  const choca = asienta(fase, PATRULLA.dura);
  const [gira, baja] = mirada(ronda);
  const tarde = mirada((ronda + 0.965) % 1)[0]; // El cuerpo va detrás de la cabeza.
  return {
    pel: [0.035 * sobre, -0.07 + 0.016 * choca, 0], gp: [0.05, -0.1 * cos(a), 0.025 * sobre], cin: [0.02, 0.06 * cos(a) + 0.12 * tarde, -0.02 * sobre], pec: [0.03 - 0.02 * choca, 0.04 * cos(a) + 0.16 * tarde - 0.22, 0],
    cab: [baja - 0.03 * choca, gira, 0], ar: [-0.14, -0.07 + 0.012 * choca, 0.31], dir: [0.42, -0.56, 0.72], alza: [0.1, 1, 0.4], codo: [-0.9, -0.5, -0.35], coge: [1], ...SUELTA,
    pi: pisada(fase, huella, 1), pd: pisada(fase + 0.5, huella, -1), ...NADA,
  };
}

const CORRE = { dura: 0.6, rapidez: 4.3 };
/** Corriendo: muy agachado, el pecho tendido y quieto, la cabeza clavada al frente y el arma cruzada; todo el trabajo lo hacen las patas. */
function correr(fase: number): Postura {
  const a = 2 * PI * fase;
  const huella = { apoya: 0.36, largo: CORRE.rapidez * CORRE.dura * 0.36, alto: 0.24, ancho: 0.15, centro: 0.0, talon: 0.85 };
  const choca = asienta(fase, CORRE.dura);
  return {
    pel: [0.02 * cos(a - 2 * PI * 0.18), -0.17 + 0.03 * cos(2 * (a - 2 * PI * 0.42)), -0.04], gp: [0.26, -0.16 * cos(a), 0.03 * cos(a - 1)], cin: [0.08, 0.1 * cos(a), 0], pec: [0.06 - 0.03 * choca, 0.06 * cos(a) - 0.2, 0],
    cab: [-0.2, 0, 0], ar: [-0.15, -0.18 + 0.018 * choca, 0.35], dir: [0.58, -0.2, 0.72], alza: [0, 1, 0], codo: [-0.9, -0.5, -0.4], coge: [1], ...SUELTA,
    pi: pisada(fase, huella, 1, 0), pd: pisada(fase + 0.5, huella, -1, 0), ...NADA,
  };
}

// --- Roto -----------------------------------------------------------------------------------------------------------------

const COJEA = { dura: 1.15, rapidez: 0.42 };
/** Sin una pierna: a saltos cortos sobre la otra, torcido, con el muñón por delante y el brazo libre haciendo de contrapeso. */
const COJO: Partial<Postura> = { cab: [0.1, 0, 0], dir: [0.1, -0.5, 0.86], alza: [0, 1, 0.3], ar: [-0.24, -0.08, 0.28], codo: [-0.95, -0.3, -0.4], coge: [0], di: [0.75, -0.3, 0.5], ni: [0, -1, 0.1], puño: [0.15], codi: [0.3, -0.6, -0.8] };
function cojear(fase: number): Postura {
  const apoya = 0.66;
  const largo = COJEA.rapidez * COJEA.dura * apoya;
  const vuela = fase > apoya ? sin((PI * (fase - apoya)) / (1 - apoya)) : 0;
  const carga = suave(fase, 0.34, 0.6) * (1 - suave(fase, 0.62, 0.72));
  const s = fase * COJEA.dura;
  const cae = -exp(-9 * s) * sin(17 * s);
  const pie = pisada(fase, { apoya, largo, alto: 0.17, ancho: 0.13, centro: 0.04, talon: 0.5 }, 1, 0);
  return {
    ...(NADA as Postura), ...(COJO as Postura),
    pel: [0.07, -0.17 + 0.12 * cae - 0.1 * carga + 0.13 * vuela, 0.02 - 0.03 * carga], gp: [0.12 + 0.16 * carga, 0.05, -0.2 + 0.1 * cae], cin: [0.05, -0.08, 0.06], pec: [0.06 - 0.22 * cae, -0.12, -0.04],
    cab: [0.1 - 0.05 * cae, 0, -0.04], mi: [0.5, 0.02 + 0.14 * cae + 0.16 * vuela, 0.16 + 0.1 * carga],
    pi: [0.13, pie[1], pie[2], 0, pie[4]], pd: [-0.27, 0.12 + 0.2 * vuela - 0.16 * carga, 0.28 + 0.1 * vuela, 0, 0.4],
  };
}

const ARRASTRA = { dura: 1.1, rapidez: 0.5 };
/** Sin la pierna entera: por el suelo con el pecho levantado, buscándote, tirando con una mano y con el antebrazo del arma, y empujando con la pata que le queda. */
function arrastrarse(fase: number): Postura {
  const recorre = ARRASTRA.rapidez * ARRASTRA.dura;
  const mano = (f0: number, lejos: number) => {
    const f = ((f0 % 1) + 1) % 1;
    const apoya = 0.6;
    if (f < apoya) return [lejos - recorre * f, 0];
    const t = (f - apoya) / (1 - apoya);
    return [lejos - recorre * apoya + recorre * apoya * suave(t, 0.1, 0.9), 0.1 * sin(PI * t)];
  };
  const [zi, yi] = mano(fase, 0.5);
  const [zd, yd] = mano(fase + 0.5, 0.42);
  const [zp, yp] = mano(fase + 0.55, -1.02);
  const tira = sin(2 * PI * fase);
  return {
    ...(NADA as Postura),
    pel: [0.03 * tira, -0.88, -0.33], gp: [1.3, 0.14 * tira, 0.08 * tira], cin: [-0.1, 0, -0.12 * tira], pec: [-0.45, 0, -0.12 * tira], cab: [-0.35, 0.3 * sin(2 * PI * fase + 0.9), 0],
    ar: [-0.33, 0.085 + yd, zd], dir: [0.16, 0.02 + yd, 1], alza: [-1, 0.25, 0], codo: [-1, 0.5, -0.2], coge: [0],
    mi: [0.33, 0.075 + yi, zi], di: [-0.1, -0.06 - yi, 1], ni: [0, -1, -0.1], puño: [0.3 + 0.35 * suave(fase, 0, 0.1) * (1 - suave(fase, 0.5, 0.6))], codi: [1, 0.55, -0.2],
    pi: [0.3, zp, yp * 0.5, 0.5, 1.25], pd: [-0.25, -1, 0.05, 0, 1.2], suelo: [1], rodi: [1, 0.12, 0.15], rodd: [-1, 0.1, 0], luz: [1, 0.8, 1],
  };
}

// --- Los gestos -----------------------------------------------------------------------------------------------------------

/** Ráfagas: cuándo empieza cada una y cuántos tiros. */
const CADENCIA = 0.085;
const rafaga = (t: number, n: number): Suceso[] => Array.from({ length: n }, (_, i) => ({ t: t + i * CADENCIA, tiro: true as const }));
/** Cada tanto, un chispazo en lo cortado. */
const chispazos = (en: string, ts: number[], k = 0.05): Suceso[] => ts.map((t) => ({ t, chispa: k, en, va: [0, 1, 0.3] }));

/** El arma cruzada por delante del pecho, que gira `g` en total y se la lleva con él. `x`, `y` y `z`, la empuñadura vista desde el pecho; `saca`, lo que se adelanta la culata. */
function barrer(t: number, g: number, x: number, y: number, z: number, saca: number, mas: Partial<Clave> = {}): Clave {
  const conEl = (a: number, b: number, c: number) => [a * cos(g) + c * sin(g), b, -a * sin(g) + c * cos(g)];
  return { t, gp: [0.1, g * 0.66, 0], cin: [0.04, g * 0.16, 0], pec: [0.05, g * 0.18, 0], ar: conEl(x, y, z), dir: conEl(1, 0.06, -saca), alza: [0, 1, 0], codo: conEl(-0.75, -0.55, -0.45), coge: [1], ...mas };
}

/** De rodillas, con el tronco vencido. */
const DE_RODILLAS: Partial<Postura> = { pel: [0, -0.68, 0.05], gp: [0.05, -0.12, 0.03], pi: [0.24, -0.56, 0, 0.05, 0.9], pd: [-0.24, -0.6, 0, -0.1, 0.9] };

export const GESTOS_ROBOT = {
  guardia: {
    dura: 6.4, bucle: true,
    claves: [
      guardia(0), { t: 0.9, cab: [0.06, 0, 0], pec: [0.03, -0.1, 0] }, { t: 1.12, cab: [0.04, 1, 0] }, { t: 1.4, pec: [0.03, 0.2, 0] }, { t: 2.5, cab: [0.04, 1, 0], pec: [0.03, 0.2, 0] },
      { t: 2.68, cab: [0.16, 0.5, 0] }, { t: 3.3, cab: [0.16, 0.5, 0], ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8] }, { t: 3.62, cab: [0.04, -1, 0] }, { t: 3.75, pec: [0.03, 0.2, 0] }, { t: 4.1, pec: [0.03, -0.4, 0], ar: [-0.14, -0.02, 0.32], dir: [0.22, -0.42, 0.86] },
      { t: 5.2, cab: [0.04, -1, 0], pec: [0.03, -0.4, 0], ar: [-0.14, -0.02, 0.32], dir: [0.22, -0.42, 0.86] }, guardia(5.5, { }),
    ],
  },
  patrulla: { dura: PATRULLA.dura * PATRULLA.pasos, bucle: true, rapidez: PATRULLA.rapidez, paso: patrullar },
  /** Oye algo: la cabeza se clava hacia allí; luego el cuerpo, un paso, se agacha y barre el suelo con el haz. */
  ruido: {
    dura: 4.6,
    claves: [
      guardia(0), { t: 0.25, cab: [0.06, 0, 0] }, { t: 0.37, cab: [0.0, 1.15, 0] }, { t: 0.8, cab: [0.0, 1.15, 0], pec: [0.03, -0.1, 0], gp: [0.05, -0.3, 0], cin: [0.03, -0.06, 0], pel: [0, -0.1, -0.02], ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0] },
      { t: 0.92, cab: [0.02, 1.15, 0.22] }, // Ladea la cabeza: calcula.
      { t: 1.12, pec: [0.05, 0.3, 0], cin: [0.05, 0.2, 0], gp: [0.05, 0.1, 0], ar: [-0.02, 0.0, 0.34], dir: [0.72, -0.25, 0.66] },
      { t: 1.35, cab: [0.02, 1.15, 0.22] }, { t: 1.47, cab: [0.08, 1.15, 0] },
      { t: 1.3, pi: [0.23, 0.24, 0, 0.06, 0], pel: [0, -0.1, -0.02] }, { t: 1.55, pi: [0.33, 0.33, 0.11, 0.5, 0.1] }, { t: 1.78, pi: [0.42, 0.34, 0, 0.9, 0], pel: [0.08, -0.17, 0.05], gp: [0.12, 0.42, 0] },
      { t: 2.0, pel: [0.08, -0.17, 0.05], gp: [0.12, 0.42, 0], cab: [0.08, 1.15, 0], pec: [0.05, 0.3, 0] }, { t: 2.3, pel: [0.1, -0.33, 0.08], gp: [0.26, 0.5, 0], pec: [0.1, 0.22, 0], cab: [0.3, 0.85, 0] },
      { t: 2.7, cab: [0.3, 0.85, 0] }, { t: 3.05, cab: [0.24, 1.5, 0] }, { t: 3.4, cab: [0.24, 1.5, 0], pel: [0.1, -0.33, 0.08], gp: [0.26, 0.5, 0], pec: [0.1, 0.22, 0], cin: [0.05, 0.2, 0], ar: [-0.02, 0.0, 0.34], dir: [0.72, -0.25, 0.66] },
      { t: 3.55, cab: [0.06, 0.3, 0] }, { t: 3.7, pi: [0.42, 0.34, 0, 0.9, 0] }, { t: 3.95, pi: [0.3, 0.3, 0.1, 0.4, 0.1] }, { ...EN_GUARDIA, t: 4.2 },
    ],
  },
  /** Te ve: se clava, las luces dan dos golpes, señala con el brazo para los demás y encara el arma. */
  alarma: {
    dura: 2.5,
    claves: [
      guardia(0, { cab: [0.06, -0.6, 0] }), { t: 0.3, cab: [0.06, -0.6, 0] }, { t: 0.4, cab: [0.1, 0, 0] }, { t: 0.5, luz: [1, 1, 1], pel: [0, -0.1, -0.02], gp: [0.05, -0.3, 0], pec: [0.03, -0.1, 0], cin: [0.03, -0.06, 0], coge: [1], ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0], mi: [0.2, -0.12, 0.4], puño: [0.5] },
      { t: 0.54, luz: [2.1, 2.6, 1.9] }, { t: 0.66, luz: [0.5, 0.2, 0.6] }, { t: 0.72, luz: [2.1, 2.6, 1.9] }, { t: 0.86, luz: [0.5, 0.2, 0.6] }, { t: 0.92, luz: [1.6, 1.8, 1.7] },
      { t: 0.58, coge: [0], pd: [-0.28, -0.3, 0.08, -0.5, 0] }, { t: 0.72, pd: [-0.3, -0.36, 0, -0.55, 0], pel: [0, -0.16, -0.05], gp: [0.04, -0.3, 0], ar: [-0.24, -0.06, 0.28], dir: [0.05, -0.35, 0.93] },
      { t: 0.84, mi: [0.17, 0.23, 0.74], di: [-0.06, 0.02, 1], ni: [-0.5, -0.85, 0], puño: [0.02], codi: [0.9, -0.5, 0], pec: [0.0, -0.22, 0] },
      { t: 1.45, mi: [0.17, 0.23, 0.74], di: [-0.06, 0.02, 1], ni: [-0.5, -0.85, 0], puño: [0.02], codi: [0.9, -0.5, 0], pec: [0.0, -0.22, 0], gp: [0.04, -0.3, 0], ar: [-0.24, -0.06, 0.28], dir: [0.05, -0.35, 0.93], pel: [0, -0.16, -0.05], coge: [0], luz: [1.6, 1.8, 1.7] },
      { t: 1.66, ...APUNTA, pi: undefined, pd: undefined }, { t: 1.72, coge: [1] }, { t: 2.0, luz: [1.25, 1.1, 1.3] },
    ],
  },
  corre: { dura: CORRE.dura, bucle: true, rapidez: CORRE.rapidez, paso: correr },
  /** Encara, tres ráfagas corrigiendo la puntería entre una y otra, y baja el arma. */
  dispara: {
    dura: 3.7,
    claves: [
      guardia(0), { t: 0.15, pel: [0, -0.1, -0.02], gp: [0.05, -0.3, 0], pec: [0.03, -0.1, 0], cin: [0.03, -0.06, 0], ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8], cab: [0.1, 0, 0], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0] },
      { t: 0.28, pi: [0.23, 0.3, 0.05, 0.06, 0] }, { t: 0.4, ...APUNTA }, { t: 1.2, dir: [0, -0.02, 1], cab: [0.1, 0, 0], pec: [0.03, -0.14, 0] }, { t: 1.32, dir: [-0.14, -0.02, 1], cab: [0.1, -0.14, 0], pec: [0.03, -0.24, 0] },
      { t: 2.0, dir: [-0.14, -0.02, 1], cab: [0.1, -0.14, 0], pec: [0.03, -0.24, 0] }, { t: 2.14, dir: [0.1, -0.03, 1], cab: [0.1, 0.1, 0], pec: [0.03, -0.06, 0] }, { t: 3.1, ...APUNTA, dir: [0.1, -0.03, 1], cab: [0.1, 0.1, 0], pec: [0.03, -0.06, 0], pi: [0.23, 0.32, 0, 0.06, 0] },
      { t: 3.25, pi: [0.23, 0.28, 0.05, 0.06, 0] }, { ...EN_GUARDIA, t: 3.42 },
    ],
    sucesos: [...rafaga(0.62, 4), ...rafaga(1.48, 4), ...rafaga(2.28, 7)],
  },
  /** Se arma girando la cadera, con la culata por detrás del hombro; da un paso y la barre de lado a lado a la altura del pecho, sin pararse donde da (hacia 0,43 s). */
  culatazo: {
    dura: 1.6, avance: [0, 0.34],
    claves: [
      guardia(0), { t: 0.06, cab: [0.06, 0, 0], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0], luz: [1, 1, 1] }, { t: 0.14, luz: [2.6, 2, 1.8] },
      barrer(0.3, -1.35, -0.1, 0.04, 0.37, 0.1, { pel: [0, -0.2, -0.1], luz: [2.6, 2, 1.8] }),
      barrer(0.35, -1.35, -0.1, 0.04, 0.37, 0.1, { pel: [0, -0.2, -0.1], pd: [-0.25, -0.17, 0, -0.5, 0.15], cab: [0.1, 0, 0] }),
      barrer(0.4, -0.5, -0.08, 0.05, 0.42, 0.2, { pasa: true, pel: [-0.01, -0.2, 0.08] }), { t: 0.4, pd: [-0.23, 0.24, 0.1, -0.2, 0.1] },
      barrer(0.44, 0.25, -0.05, 0.05, 0.47, 0.35, { pasa: true, pel: [-0.02, -0.21, 0.2] }), { t: 0.45, pd: [-0.22, 0.56, 0, 0, 0] },
      barrer(0.49, 0.85, -0.02, 0.03, 0.44, 0.4, { pasa: true, pel: [-0.02, -0.21, 0.24] }),
      barrer(0.58, 1.3, 0, 0, 0.4, 0.35, { pel: [-0.02, -0.2, 0.26], luz: [1, 1, 1] }),
      barrer(0.76, 1.3, 0, 0, 0.4, 0.35, { pel: [-0.02, -0.2, 0.26], cab: [0.1, 0, 0], pi: [0.23, 0.24, 0, 0.06, 0.3] }), { t: 0.9, pi: [0.24, 0.44, 0.08, 0.06, 0.1] },
      barrer(0.98, 0.3, -0.06, -0.02, 0.36, 0, { pasa: true }), { t: 1.04, pi: [0.23, 0.58, 0, 0.06, 0] }, { t: 1.12, pd: [-0.22, 0.56, 0, 0, 0] }, { t: 1.27, pd: [-0.24, 0.38, 0.06, -0.3, 0] },
      { ...EN_GUARDIA, t: 1.42, pel: [0, -0.1, 0.32], pi: [0.23, 0.58, 0, 0.06, 0], pd: [-0.25, 0.17, 0, -0.5, 0] },
    ],
  },
  /** Un tajo flojo: se le va el pecho, salta una placa y se corrige al instante. */
  golpe: {
    dura: 0.95,
    claves: [
      guardia(0), { t: 0.05, cab: [0.06, 0, 0], ar: [-0.13, -0.04, 0.32] }, { t: 0.14, pel: [0.03, -0.15, -0.16], gp: [-0.1, -0.1, 0.06], cin: [-0.07, 0.18, 0.07], pec: [-0.14, 0.6, 0.12], cab: [-0.16, 0.62, 0.2], ar: [-0.02, -0.05, 0.26], dir: [0.78, -0.4, 0.3] },
      { t: 0.32, cab: [-0.16, 0.62, 0.2], pel: [0.03, -0.15, -0.16], gp: [-0.1, -0.1, 0.06], cin: [-0.07, 0.18, 0.07], pec: [-0.14, 0.6, 0.12], ar: [-0.02, -0.05, 0.26], dir: [0.78, -0.4, 0.3] }, { t: 0.4, cab: [0.06, 0, 0] }, { ...EN_GUARDIA, t: 0.46 },
    ],
    sucesos: [{ t: 0.05, rompe: 'placa_hombro_i', va: [1.9, 2.1, 0.5], gira: [5, 9, 12], chispa: 0.34 }],
  },
  /** Uno fuerte: se dobla, le vuelan tres placas y da dos pasos atrás para no caerse; las luces le fallan. */
  golpeFuerte: {
    dura: 2.1, avance: [0, -0.5],
    claves: [
      guardia(0), { t: 0.05, cab: [0.06, 0, 0], luz: [1, 1, 1], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0], coge: [1] }, { t: 0.1, luz: [0.1, 0.1, 0] }, { t: 0.16, luz: [1.3, 1.3, 0.5] }, { t: 0.24, luz: [0.15, 0.1, 0] },
      { t: 0.18, pel: [-0.03, -0.14, -0.2], gp: [-0.2, -0.1, -0.06], cin: [-0.12, -0.16, -0.08], pec: [-0.26, -0.3, -0.16], cab: [-0.3, -0.5, -0.2], ar: [-0.22, -0.04, 0.3], dir: [0.3, 0.35, 0.85], coge: [0.0], mi: [0.5, 0.06, 0.2], di: [0.7, 0.2, 0.6], ni: [0, -1, 0], puño: [0.05] },
      { t: 0.2, pd: [-0.27, -0.42, 0.07, -0.5, 0.1] }, { t: 0.32, pd: [-0.28, -0.68, 0, -0.5, 0], pi: [0.23, 0.24, 0, 0.06, 0.1], luz: [1, 0.9, 0.5] }, { t: 0.36, luz: [0.2, 0.2, 0] }, { t: 0.44, luz: [1, 0.8, 1] },
      { t: 0.46, pi: [0.24, 0.0, 0.07, 0.06, 0.1], pel: [0, -0.26, -0.42], gp: [0.24, -0.2, 0], cin: [0.1, -0.1, 0], pec: [0.2, -0.16, 0], cab: [0.34, -0.1, 0] },
      { t: 0.6, pi: [0.24, -0.26, 0, 0.06, 0], mi: [0.44, -0.2, 0.3] }, { t: 0.95, pel: [0, -0.26, -0.42], gp: [0.24, -0.2, 0], cin: [0.1, -0.1, 0], pec: [0.2, -0.16, 0], cab: [0.34, -0.1, 0], mi: [0.44, -0.2, 0.3], ar: [-0.22, -0.04, 0.3], dir: [0.3, -0.3, 0.9], coge: [0] },
      { t: 1.12, cab: [0.1, 0, 0] }, { t: 1.4, ...EN_GUARDIA, pel: [0, -0.1, -0.52], pi: [0.23, -0.26, 0, 0.06, 0], pd: [-0.28, -0.68, 0, -0.5, 0] }, { t: 1.55, pd: [-0.26, -0.66, 0.03, -0.5, 0] }, { t: 1.68, pd: [-0.25, -0.67, 0, -0.5, 0] },
    ],
    sucesos: [
      { t: 0.05, rompe: 'placa_pecho', va: [0.6, 2.6, 2.3], gira: [-9, 4, 3], chispa: 0.75 }, { t: 0.07, rompe: 'placa_costado_d', va: [-1.9, 1.5, 1], gira: [6, 8, 2] }, { t: 0.09, rompe: 'placa_hombro_d', va: [-1.6, 2.4, 0.2], gira: [3, 7, 11] },
      ...chispazos('pecho', [0.5, 0.92, 1.3]),
    ],
  },
  /** Le cortan la pierna por la rodilla: cae hacia ese lado, se sujeta y arranca a saltos. */
  cojea: {
    dura: 1.5, sigue: 'cojeando',
    claves: [
      guardia(0), { t: 0.08, pel: [0, -0.1, -0.02], gp: [0.05, -0.3, 0], pi: [0.23, 0.24, 0, 0.06, 0], coge: [1], cab: [0.06, 0, 0], pd: [-0.25, -0.17, 0, -0.5, 0] },
      { t: 0.3, pel: [-0.05, -0.27, 0], gp: [0.16, -0.25, 0.24], cin: [0.06, -0.06, 0.12], pec: [0.1, -0.1, 0.1], cab: [0.25, -0.5, 0.15], coge: [0], mi: [0.56, 0.12, 0.1], di: [0.85, 0.1, 0.3], ni: [0, -1, 0], puño: [0.05], codi: [0.3, -0.6, -0.8], pd: [-0.27, 0.1, 0.25, 0, 0.3], ar: [-0.26, -0.12, 0.24], dir: [0, -0.7, 0.7] },
      { t: 0.75, cab: [0.5, -0.45, 0.1], pel: [-0.05, -0.27, 0], gp: [0.16, -0.25, 0.24], cin: [0.06, -0.06, 0.12], pec: [0.1, -0.1, 0.1] }, { t: 0.95, cab: [0.5, -0.45, 0.1] },
      { t: 1.1, cab: [0.1, 0, -0.04] }, { t: 1.2, pi: [0.23, 0.24, 0, 0.06, 0.1], pel: [0.03, -0.2, 0.02] }, { t: 1.34, pi: [0.17, 0.2, 0.07, 0, 0.1] }, { t: 1.5, ...cojear(0) },
    ],
    sucesos: [{ t: 0.08, rompe: 'pierna_d', va: [-1.7, 0.8, -0.5], gira: [-1, 1, 3.5], chispa: 0.5 }, ...chispazos('muslo_d', [0.5, 1.0])],
  },
  cojeando: { dura: COJEA.dura, bucle: true, rapidez: COJEA.rapidez, paso: cojear, falta: ['pierna_d'] },
  /** Le cortan la pierna entera: cae de bruces, para el golpe con las manos y sigue a rastras. */
  arrastra: {
    dura: 2.15, sigue: 'arrastrando',
    claves: [
      guardia(0), { t: 0.08, pel: [0, -0.1, -0.02], gp: [0.05, -0.3, 0], cin: [0.03, -0.06, 0], pec: [0.03, -0.1, 0], cab: [0.06, 0, 0], coge: [1], suelo: [0], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0], ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8], alza: [0.1, 1, 0.4], rodi: [0.1, 0, 1], codo: [-0.9, -0.5, -0.35] },
      { t: 0.34, pel: [-0.08, -0.34, 0.0], gp: [0.3, -0.2, 0.26], cin: [0.1, 0, 0.05], pec: [0.1, 0, 0.05], cab: [0.1, 0, 0], coge: [0], mi: [0.38, 0.0, 0.36], di: [0.2, -0.3, 0.9], ni: [0, -0.9, 0.3], puño: [0.05], pi: [0.23, 0.24, 0, 0.06, 0.1], ar: [-0.3, -0.05, 0.3], dir: [-0.1, -0.1, 1] },
      { t: 0.62, pel: [-0.04, -0.72, -0.1], gp: [0.95, 0, 0.1], cin: [0.0, 0, 0], pec: [-0.05, 0, 0], cab: [0.0, 0, 0], pi: [0.27, -0.45, 0.1, 0.2, 0.9], rodi: [0.6, 0, 0.6] },
      { t: 0.78, ...arrastrarse(0), pel: [0, -0.94, -0.33], pec: [-0.14, 0, 0], cab: [0.25, 0, 0], pi: [0.3, -1.0, 0, 0.5, 1.25] }, { t: 1.0, cab: [0.25, 0, 0], pel: [0, -0.94, -0.33], pec: [-0.14, 0, 0] }, { t: 1.12, cab: [-0.35, -0.7, 0] }, { t: 1.3, pel: [0, -0.88, -0.33], pec: [-0.45, 0, 0] }, { t: 1.4, cab: [-0.35, -0.7, 0] }, { t: 1.52, cab: [-0.35, 0.6, 0] }, { t: 1.7, cab: [-0.35, 0.6, 0], pi: [0.3, -1.0, 0, 0.5, 1.25] }, { ...arrastrarse(0), t: 2.15 },
    ],
    sucesos: [{ t: 0.08, rompe: 'muslo_d', va: [-1.5, 0.5, -0.4], gira: [0.5, 1, 3.4], chispa: 0.6 }, { t: 0.78, chispa: 0.25, en: 'pecho', va: [0, 0.6, 1] }, ...chispazos('pelvis', [1.3])],
  },
  arrastrando: { dura: ARRASTRA.dura, bucle: true, rapidez: ARRASTRA.rapidez, paso: arrastrarse, falta: ['muslo_d'] },
  /** Le cortan el brazo del arma: mira el muñón, calcula, y se echa encima con el puño que le queda. */
  sinBrazo: {
    dura: 2.9, avance: [0, 0.42],
    claves: [
      guardia(0), { t: 0.08, pel: [0, -0.1, -0.02], gp: [0.05, -0.3, 0], cin: [0.03, -0.06, 0], pec: [0.03, -0.1, 0], cab: [0.06, 0, 0], coge: [1], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0] }, { t: 0.13, coge: [0], mi: [0.14, -0.14, 0.42] },
      { t: 0.22, pel: [0.04, -0.15, -0.06], gp: [0.02, -0.5, 0.05], cin: [0, -0.16, 0.04], pec: [-0.02, -0.3, 0.1], cab: [0.1, -0.3, 0.1], mi: [0.42, -0.06, 0.24], di: [0.3, -0.2, 0.9], ni: [-0.6, -0.8, 0], puño: [0.05] },
      { t: 0.55, cab: [0.1, -0.3, 0.1], pec: [-0.02, -0.3, 0.1] }, { t: 0.67, cab: [0.34, -1.25, 0] }, { t: 1.15, cab: [0.34, -1.25, 0], pec: [-0.02, -0.3, 0.1], gp: [0.02, -0.5, 0.05], cin: [0, -0.16, 0.04], pel: [0.04, -0.15, -0.06], mi: [0.42, -0.06, 0.24], di: [0.3, -0.2, 0.9], ni: [-0.6, -0.8, 0], puño: [0.05] },
      { t: 1.27, cab: [0.08, 0, 0] }, { t: 1.42, mi: [0.3, 0.06, -0.1], di: [-0.1, 0.25, 0.95], ni: [-1, 0, 0], puño: [1], codi: [0.8, -0.3, -0.7], pel: [0, -0.2, -0.12], gp: [0.1, 0.52, 0], cin: [0.05, 0.22, 0], pec: [0.05, 0.36, -0.08] },
      { t: 1.66, mi: [0.3, 0.06, -0.1], pel: [0, -0.2, -0.12], gp: [0.1, 0.52, 0], cin: [0.05, 0.22, 0], pec: [0.05, 0.36, -0.08], pi: [0.23, 0.24, 0, 0.06, 0.1] }, { t: 1.74, pi: [0.22, 0.52, 0.09, 0.03, 0.05] },
      { t: 1.82, pi: [0.21, 0.74, 0, 0, 0], pel: [0, -0.24, 0.35], gp: [0.22, -0.6, 0], cin: [0.07, -0.25, 0], pec: [0.06, -0.5, 0.08], mi: [0.0, 0.22, 0.72], di: [-0.02, 0, 1], codi: [0.9, -0.2, 0] },
      { t: 2.05, mi: [0.0, 0.22, 0.72], pel: [0, -0.24, 0.35], gp: [0.22, -0.6, 0], cin: [0.07, -0.25, 0], pec: [0.06, -0.5, 0.08], pd: [-0.25, -0.17, 0, -0.5, 0.3] }, { t: 2.2, pd: [-0.25, 0.1, 0.08, -0.5, 0.1] }, { t: 2.36, pd: [-0.25, 0.25, 0, -0.5, 0], pi: [0.21, 0.74, 0, 0, 0] },
      { t: 2.42, ...EN_GUARDIA, pel: [0, -0.14, 0.4], gp: [0.1, -0.35, 0], coge: [0], mi: [0.2, 0.05, 0.42], di: [-0.1, 0.4, 0.9], ni: [-1, 0, 0], puño: [1], codi: [0.8, -0.6, -0.2], pi: [0.21, 0.74, 0, 0, 0], pd: [-0.25, 0.25, 0, -0.5, 0] }, { t: 2.55, pi: [0.22, 0.7, 0.03, 0.03, 0] }, { t: 2.66, pi: [0.23, 0.66, 0, 0.06, 0] },
    ],
    sucesos: [{ t: 0.08, rompe: 'brazo_d', va: [-1.5, 1.3, 0.5], gira: [3, 1, 2], chispa: 0.6 }, ...chispazos('hombro_d', [0.45, 0.8, 1.7, 2.5])],
  },
  /** Sin cabeza no ve: se queda duro, y luego tantea con la mano, gira y suelta una ráfaga a ciegas barriendo. */
  ciego: {
    dura: 5.4, 
    claves: [
      guardia(0), { t: 0.08, pel: [0, -0.1, -0.02], gp: [0.05, -0.3, 0], cin: [0.03, -0.06, 0], pec: [0.03, -0.1, 0], coge: [1], ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8], luz: [1, 1, 1], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0] },
      { t: 0.11, luz: [0, 0.2, 0] }, { t: 0.2, pel: [-0.03, -0.13, -0.05], pec: [0.1, -0.2, -0.08], luz: [0, 1.2, 0] }, { t: 0.3, luz: [0, 0.3, 0] }, { t: 0.36, luz: [0, 1, 0] },
      { t: 0.9, pel: [-0.03, -0.13, -0.05], pec: [0.1, -0.2, -0.08], cin: [0.03, -0.06, 0], gp: [0.05, -0.3, 0], coge: [1], ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8] },
      { t: 1.05, coge: [0], ar: [-0.22, 0.0, 0.3], dir: [-0.1, -0.1, 1], mi: [0.32, 0.12, 0.46], di: [0.2, 0.15, 0.95], ni: [0, -1, 0.2], puño: [0.0], pec: [0.06, 0.1, 0] },
      { t: 1.35, mi: [0.5, 0.1, 0.36], di: [0.6, 0.1, 0.8], pec: [0.06, 0.35, 0], pi: [0.23, 0.24, 0, 0.06, 0] }, { t: 1.45, pi: [0.27, 0.3, 0.08, 0.3, 0] }, { t: 1.58, pi: [0.34, 0.34, 0, 0.4, 0], pel: [0.05, -0.16, 0.03] },
      { t: 1.7, mi: [0.14, 0.04, 0.54], di: [-0.2, 0, 0.95], pec: [0.06, 0.1, 0] }, { t: 1.9, mi: [0.14, 0.04, 0.54], di: [-0.2, 0, 0.95], pec: [0.06, 0.1, 0], cin: [0.03, -0.06, 0], gp: [0.05, -0.3, 0], ar: [-0.22, 0.0, 0.3], dir: [-0.1, -0.1, 1], pel: [0.05, -0.16, 0.03] },
      { t: 2.1, coge: [0] }, { t: 2.22, coge: [1], ar: [-0.13, 0.08, 0.34], dir: [-0.45, 0, 0.9], gp: [0.08, -0.5, 0], pec: [0.05, -0.34, 0] },
      { t: 2.35, dir: [-0.45, 0, 0.9], pec: [0.05, -0.34, 0], cin: [0.03, -0.1, 0], gp: [0.08, -0.5, 0] }, { t: 3.35, dir: [0.5, 0.08, 0.86], pec: [0.05, 0.1, 0], cin: [0.03, 0.1, 0], gp: [0.08, -0.2, 0] },
      { t: 3.4, pd: [-0.25, -0.17, 0, -0.5, 0] }, { t: 3.52, pd: [-0.24, -0.05, 0.08, -0.3, 0] }, { t: 3.66, pd: [-0.22, 0.02, 0, -0.2, 0], pel: [0.05, -0.19, 0.08], pi: [0.34, 0.34, 0, 0.4, 0] },
      { t: 3.9, dir: [0.5, 0.08, 0.86], coge: [1], pec: [0.05, 0.1, 0], cin: [0.03, 0.1, 0], gp: [0.08, -0.2, 0], ar: [-0.13, 0.08, 0.34], alza: [0.1, 1, 0.4], mi: [0.4, -0.1, 0.4] }, { t: 4.05, coge: [0], mi: [0.5, 0.06, 0.3], di: [0.75, 0, 0.6], dir: [0.2, -0.35, 0.9], ar: [-0.22, -0.04, 0.3], pec: [0.06, 0.3, 0] },
      { t: 4.5, mi: [0.5, 0.06, 0.3], di: [0.75, 0, 0.6], pec: [0.06, 0.3, 0] }, { t: 4.68, mi: [0.3, 0.1, 0.5], di: [0.1, 0.1, 0.95], pec: [0.06, -0.05, 0] },
    ],
    sucesos: [{ t: 0.08, rompe: 'cabeza', va: [0.7, 2.2, -0.9], gira: [-6, 3, 4], chispa: 0.45 }, ...chispazos('cuello', [0.5, 1.2, 2.1, 3.8, 4.6], 0.07), ...Array.from({ length: 11 }, (_, i) => ({ t: 2.42 + i * CADENCIA, tiro: true as const }))],
  },
  /** Le fallan las fuerzas: cae de rodillas, las luces parpadean y se apagan, y se desarma por las juntas. */
  muerte: {
    dura: 3.8,
    claves: [
      guardia(0), { t: 0.06, cab: [0.06, 0, 0], coge: [1], luz: [1, 1, 1], pel: [0, -0.1, -0.02], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0] }, { t: 0.1, luz: [0.1, 0, 0] }, { t: 0.15, luz: [1.4, 1.4, 0.6] },
      { t: 0.2, pel: [0, -0.17, -0.12], gp: [-0.1, -0.1, 0], cin: [-0.08, 0.1, 0], pec: [-0.2, 0.15, 0.06], cab: [-0.35, 0.2, 0.1], coge: [0], ar: [-0.3, -0.16, 0.22], dir: [-0.2, -0.6, 0.75], mi: [0.5, -0.1, 0.16], di: [0.5, -0.5, 0.6], ni: [0, -1, 0.2], puño: [0.15] },
      { t: 0.32, luz: [0.2, 0.3, 0] }, { t: 0.4, luz: [1, 1, 0.5], pel: [0, -0.17, -0.12] }, { t: 0.42, pi: [0.23, 0.24, 0, 0.06, 0.1], pd: [-0.25, -0.17, 0, -0.5, 0.3] }, { t: 0.56, pi: [0.24, -0.2, 0.06, 0.06, 0.6], pd: [-0.25, -0.4, 0.04, -0.3, 0.7] },
      { t: 0.74, ...DE_RODILLAS, cin: [0.1, 0, 0], pec: [0.16, 0, 0.04], cab: [0.1, 0, 0], ar: [-0.3, -0.24, 0.2], dir: [-0.2, -0.45, 0.85], mi: [0.4, -0.3, 0.24], di: [0.1, -0.9, 0.3] },
      { t: 0.8, luz: [1, 0.9, 0.5] }, { t: 0.86, luz: [0.1, 0.3, 0] }, { t: 0.94, luz: [0.9, 0.8, 0.4] }, { t: 0.98, luz: [0.9, 0.2, 0.3], cab: [0.1, 0, 0], pec: [0.16, 0, 0.04], cin: [0.1, 0, 0] }, { t: 1.03, luz: [0.3, 0, 0] }, { t: 1.08, luz: [0.7, 0, 0.2] },
      { t: 1.18, cab: [0.7, 0.05, 0.12], pec: [0.3, 0, 0.06], cin: [0.18, 0, 0] }, { t: 1.4, luz: [0.6, 0, 0.1] }, { t: 1.56, luz: [0, 0, 0] },
    ],
    sucesos: [
      { t: 0.06, rompe: 'placa_pecho', va: [0.4, 2.2, 2.4], gira: [-8, 3, 4], chispa: 0.9 }, { t: 0.08, rompe: 'placa_vientre_i', va: [1.4, 1.5, 1.6], gira: [9, 4, 3] }, ...chispazos('pecho', [0.36, 0.82, 1.05], 0.1),
      { t: 1.2, rompe: 'brazo_d', va: [-1.5, 0.5, 0.3], gira: [1, 0.5, 2.4], chispa: 0.14 }, { t: 1.4, rompe: 'brazo_i', va: [1.5, 0.5, 0.1], gira: [0.6, -0.5, -2.6], chispa: 0.1 }, { t: 1.6, rompe: 'cabeza', va: [0.35, 0.7, 1.4], gira: [5, 1, -1], chispa: 0.1 },
      { t: 1.8, rompe: 'cintura', va: [-0.25, 0.3, 1.15], gira: [2.4, 0.3, 0.2], chispa: 0.2 }, { t: 2.0, rompe: 'muslo_i', va: [1.2, 0.25, -0.2], gira: [0, 0.8, -1.6] }, { t: 2.1, rompe: 'muslo_d', va: [-1.2, 0.25, -0.3], gira: [0, -0.8, 1.6] }, { t: 2.12, rompe: 'pelvis', va: [0, 0, -0.3], gira: [-0.9, 0, 0] },
    ],
  },
  /** La cabeza cortada por detrás, sin ruido: se apaga de golpe, se le aflojan las patas y se posa de rodillas; nada suena ni chispea. */
  muerteEspalda: {
    dura: 3.6,
    claves: [
      guardia(0, { cab: [0.06, 0.5, 0] }), { t: 0.3, luz: [1, 1, 1], pel: [0, -0.1, -0.02], gp: [0.05, -0.3, 0], cin: [0.03, -0.06, 0], pec: [0.03, -0.1, 0], coge: [1], ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0] }, { t: 0.33, luz: [0, 0.5, 0] },
      { t: 0.4, pec: [0.07, -0.1, 0], luz: [0, 0.4, 0] }, { t: 0.95, luz: [0, 0, 0], pec: [0.07, -0.1, 0], pel: [0, -0.1, -0.02], gp: [0.05, -0.3, 0], cin: [0.03, -0.06, 0], coge: [1], pi: [0.23, 0.24, 0, 0.06, 0], pd: [-0.25, -0.17, 0, -0.5, 0], ar: [-0.13, -0.04, 0.32], dir: [0.34, -0.5, 0.8], mi: [0.3, -0.2, 0.34] },
      { t: 1.1, coge: [0] }, { t: 1.2, pi: [0.23, 0.24, 0, 0.06, 0.15], pd: [-0.25, -0.17, 0, -0.5, 0.2] }, { t: 1.4, pi: [0.24, -0.2, 0.05, 0.06, 0.6], pd: [-0.25, -0.42, 0.03, -0.3, 0.7] },
      { t: 1.66, ...DE_RODILLAS, cin: [0.12, 0, 0], pec: [0.2, 0, 0.02], ar: [-0.33, -0.4, 0.0], dir: [-0.1, -0.75, 0.6], codo: [-0.6, 0.1, -0.8], mi: [0.33, -0.42, 0], di: [0.05, -1, 0.1], ni: [-1, 0, 0], puño: [0.3], codi: [0.6, 0.1, -0.8] },
      { t: 1.95, pec: [0.3, 0, 0.03], cin: [0.12, 0, 0], gp: [0.14, -0.12, 0.05], pel: [0, -0.68, 0.08], rodi: [0, 0, 0], rodd: [0, 0, 0], pi: [0.24, -0.56, 0, 0.05, 0.9], pd: [-0.24, -0.6, 0, -0.1, 0.9], ar: [-0.33, -0.4, 0], dir: [-0.1, -0.75, 0.6], alza: [0.1, 1, 0.4], mi: [0.33, -0.42, 0], di: [0.05, -1, 0.1], codo: [-0.6, 0.1, -0.8], codi: [0.6, 0.1, -0.8] },
      // Y se vence hacia delante, con los brazos muertos a los lados.
      { t: 2.42, pel: [0.02, -0.945, 0.44], gp: [1.4, 0, 0.06], cin: [0.02, 0, 0.05], pec: [-0.04, 0, 0.06], pi: [0.25, -0.58, 0, 0.1, 1.25], pd: [-0.25, -0.61, 0, -0.15, 1.25], rodi: [0.25, -1, 0], rodd: [-0.3, -1, 0], ar: [-0.4, -0.13, -0.26], dir: [0, -0.05, -1], alza: [0, -1, 0.1], codo: [-0.6, 0.8, 0], mi: [0.4, -0.13, -0.3], di: [0.05, -0.05, -1], codi: [0.6, 0.8, 0] },
    ],
    sucesos: [{ t: 0.3, rompe: 'cabeza', va: [1.1, 0.9, 0.6], gira: [2.5, 0.5, -1.5] }, { t: 1.2, rompe: 'metralleta', va: [-0.7, 0.1, 0.1], gira: [0.5, 0.2, 0.4] }],
  },
} satisfies Record<string, Gesto>;

// Los que aceptan `undefined` en una clave lo usan para no tocar esa parte.
for (const g of Object.values(GESTOS_ROBOT) as Gesto[]) g.claves?.sort((a, b) => a.t - b.t);

export type NombreGesto = keyof typeof GESTOS_ROBOT;
export const NOMBRES: Partial<Record<NombreGesto, string>> = {
  guardia: 'En guardia', patrulla: 'Patrulla', ruido: 'Oye un ruido', alarma: 'Te descubre y avisa', corre: 'Corre', dispara: 'Apunta y dispara', culatazo: 'Golpe con el arma', golpe: 'Recibe un tajo flojo',
  golpeFuerte: 'Recibe un tajo fuerte', cojea: 'Sin media pierna', arrastra: 'Sin la pierna entera', sinBrazo: 'Sin el brazo del arma', ciego: 'Sin cabeza', muerte: 'Muere y se desarma', muerteEspalda: 'Muerte por la espalda',
};
