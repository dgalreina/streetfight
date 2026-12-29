/**
 * Los cinco de la banda: cómo se llaman, cómo pelean y quién puede mandar. Su número es el orden, el mismo que en
 * voces/personalidades.json, donde está cómo hablan. Lo que llevan puesto está en adornos.ts.
 */
export const CARACTERES = ['Risas', 'Bocas', 'Mudo', 'Mecha', 'Primo'] as const;
export const [RISAS, BOCAS, MUDO, MECHA, PRIMO] = [0, 1, 2, 3, 4];
/** El que les paga (patron.ts): no es de la banda. */
export const PATRON = 5;
/** La chica del látigo (latigadora.ts), que tampoco lo es. Cómo habla: voces/claqueta.json. El nombre es provisional. */
export const CLAQUETA = 6;
/** Solo estos dos mandan o llevan el escudo. */
export const JEFES: readonly number[] = [MUDO, MECHA];

/** En la pinza, quién distrae y quién va por la espalda: los primeros que haya. */
export const CEBOS: readonly number[] = [RISAS, BOCAS, MECHA, PRIMO, MUDO];
export const PUNALES: readonly number[] = [PRIMO, MUDO, BOCAS, MECHA, RISAS];

/** Lo que cambia respecto a lo normal de su tipo (tipos.ts). Los números sin unidad multiplican. */
export interface Modo {
  fuerza: number;
  /** Lo que tarda entre un ataque y otro. */
  espera: number;
  /** Metros de más que guarda sin turno para atacar. */
  aparte: number;
  /** Metros que se le perdonan (o se le cargan) al repartir turnos: con menos, le toca más. */
  turno: number;
  /** Con qué probabilidad amaga antes de atacar de verdad. */
  amaga: number;
  /** Segundos que se queda vendido después de atacar. */
  vendido: number;
  /** Se va enfadando según pierde vida. */
  explota?: boolean;
  /** Busca la espalda del jugador. */
  traidor?: boolean;
  /** Aprovecha los fallos del jugador. */
  acecha?: boolean;
}

const NORMAL: Modo = { fuerza: 1, espera: 1, aparte: 0, turno: 0, amaga: 0, vendido: 0 };

export const MODOS: readonly Modo[] = [
  { ...NORMAL, amaga: 0.4 },
  { ...NORMAL, fuerza: 0.85, espera: 0.5, turno: -2, vendido: 0.55 },
  { ...NORMAL, fuerza: 1.1, espera: 1.5, turno: 1, acecha: true },
  { ...NORMAL, explota: true },
  { ...NORMAL, fuerza: 0.9, aparte: 1.6, turno: 5, traidor: true },
  NORMAL,
  NORMAL,
];
/** Lo que se le suma al Mecha cuando está a punto de caer: rapidez al atacar, fuerza, paso; y lo que se le acorta la espera. */
export const FURIA = { ritmo: 0.3, fuerza: 0.35, paso: 0.35, espera: 0.55, encadena: 0.6 };

/** Cómo busca cada uno al jugador cuando lo pierden (sigilo.ts). */
export interface Olfato {
  /** Lo que tarda en reconocerlo, respecto a lo normal. */
  reconoce: number;
  /** Cuánto tira hacia donde está de verdad, sin saber por qué: 0, nada. */
  intuye: number;
  /** Busca sin decir palabra. */
  callado?: boolean;
  /** No para de hablar, y mientras habla oye la mitad. */
  bocazas?: boolean;
  /** La paga a golpes con los muros y las cajas, y con el ruido no oye nada. */
  rabia?: boolean;
  /** Hace como que se va, para que salga. */
  finge?: boolean;
  /** Si lo ve, puede que se haga el loco. */
  miedica?: boolean;
}

export const OLFATOS: readonly Olfato[] = [
  { reconoce: 1, intuye: 0, finge: true },
  { reconoce: 1.15, intuye: 0, bocazas: true },
  { reconoce: 0.8, intuye: 1.2, callado: true },
  { reconoce: 1, intuye: 0, rabia: true },
  { reconoce: 1.9, intuye: 0, miedica: true },
  { reconoce: 0.8, intuye: 1.5, callado: true },
  { reconoce: 0.8, intuye: 1.5, callado: true },
];
