/** Haiku hace de cabecilla: se le cuenta la pelea y decide la táctica. En desarrollo lo atiende servidor/local.ts; en la web, servidor/lambda.ts. */
import { apuntar } from './gasto';
import type { Tactica } from './mando';
import type { Clase } from './tipos';

/** Cómo va la pelea, contado para decidir. */
export interface Parte {
  oleada: number;
  /** El primero es el cabecilla. */
  enemigos: { id: number; clase: Clase; vida: number; lejos: number }[];
  /** Vida del jugador, en tanto por ciento. */
  vida: number;
  posibles: Tactica[];
  /** Lo que ha hecho el jugador desde la última orden. */
  hechos: Partial<Record<Hecho, number>>;
  /** Cómo salieron las últimas órdenes: tanto por ciento de vida que perdió el jugador y que perdieron ellos. */
  pasadas: { tactica: Tactica; hizo: number; costo: number }[];
}

export const HECHOS = ['esquiva', 'teletransporte', 'fuego', 'sube'] as const;
export type Hecho = (typeof HECHOS)[number];

export interface Consejo {
  tactica: Tactica;
  /** La que manda si esa no se puede. */
  otra?: Tactica;
  /** Cuál de las frases del menú pega más. Ya no se usa: la orden se la inventa (guion.ts). */
  frase: number;
  /** Quién entretiene al jugador en una emboscada. */
  cebo: number;
  /** Si después aprieta enseguida o deja respirar. */
  prisa: boolean;
}

/** Quién atiende. El de la web publicada está en .env.production. */
const servidor = (): string => import.meta.env.VITE_MANDO ?? (import.meta.env.DEV ? '/api/mando' : '');

/** Segundos que se espera a que conteste, y los que se deja en paz tras varios fallos seguidos. */
const ESPERA = 3.5;
const FALLOS = 3;
const PAUSA = 60;

export class Consejero {
  private activo = servidor() !== '';
  private pedido?: { hora: number; consejo?: Consejo; acabado: boolean };
  private fallos = 0;
  private hasta = 0;

  constructor() {
    // Lo despierta ya, para que la primera respuesta no tarde más que las otras.
    if (this.activo) fetch(servidor()).catch(() => {});
  }

  /** Hay que pedirle ya la próxima orden. */
  get libre() {
    return this.activo && !this.pedido && performance.now() > this.hasta;
  }

  pedir(parte: Parte) {
    const pedido: NonNullable<Consejero['pedido']> = (this.pedido = { hora: performance.now(), acabado: false });
    void fetch(servidor(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parte),
      signal: AbortSignal.timeout(ESPERA * 1000),
    })
      .then(async (respuesta) => {
        // Sin clave o sin más peticiones: no se insiste.
        if (respuesta.status === 503) this.activo = false;
        if (!respuesta.ok) throw new Error(String(respuesta.status));
        const { tokens, ...consejo } = (await respuesta.json()) as Consejo & { tokens?: { entra: number; sale: number } };
        pedido.consejo = consejo;
        apuntar({ ordenes: 1, ...tokens });
        this.fallos = 0;
      })
      .catch(() => {
        if (++this.fallos < FALLOS) return;
        this.fallos = 0;
        this.hasta = performance.now() + PAUSA * 1000;
      })
      .finally(() => (pedido.acabado = true));
  }

  /** Lo que ha decidido; `espera` si aún lo está pensando, y nada si hay que apañarse sin él. */
  recoger(): Consejo | 'espera' | undefined {
    const { pedido } = this;
    if (!pedido) return;
    if (!pedido.acabado && performance.now() - pedido.hora < ESPERA * 1000) return 'espera';
    this.pedido = undefined;
    return pedido.consejo;
  }

  olvidar() {
    this.pedido = undefined;
  }
}
