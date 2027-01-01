/** Lo que se cruzan el juego (escuadra.ts) y la cabeza de los soldados (servidor/escuadra.ts). */

/** Las estrategias: cada una cambia de verdad cómo se mueven (patrulla.ts). */
export const PLANES = ['rondar', 'buscar', 'pinza', 'emboscada', 'cubrir', 'presionar', 'reagrupar'] as const;
export type Plan = (typeof PLANES)[number];
/** Lo que se grita en el momento: se piensa por adelantado, que pensar tarda. */
export const AVISOS = ['contacto', 'perdido', 'placa', 'brazo', 'pierna', 'cabeza', 'baja'] as const;
export type Aviso = (typeof AVISOS)[number];

export interface Linea {
  /** Quién habla y a quién: 1, 2 o 3; `a` vale 0 si es para todos. */
  quien: number;
  a: number;
  dice: string;
}
export interface Decision {
  plan: Plan;
  /** El que lleva la parte activa del plan: el que entra, o el que lo entretiene. */
  avanza: number;
  charla: Linea[];
  avisos: Record<Aviso, string>;
}
export interface Turno {
  ve: string;
  plan: Plan;
  charla: Linea[];
}
export interface Encargo {
  escuadra: true;
  hilo: Turno[];
  ve: string;
}
/** Por líneas: lo que decide, el sonido (WAV en base64) de cada frase según lo tiene, y lo que ha costado. */
export type Entrega = { decide: Decision } | { audio: string; linea: number } | { audio: string; aviso: Aviso } | { gasto: { dolares: number; chirp: number }; fallo?: string };
