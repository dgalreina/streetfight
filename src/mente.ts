/**
 * Lo que piensa Xemini mientras pelea (servidor/mente.ts): se le cuenta lo que acaba de pasar y contesta con lo que hace y, si quiere, con
 * lo que dice, ya con voz. Aquí se lleva el hilo de la conversación; cuándo piensa y qué se le cuenta, en solista.ts.
 */
import { apuntar } from './gasto';

export const HACE = ['atacar', 'esperar', 'lejos', 'atrapar', 'rodear'] as const;
export type Hace = (typeof HACE)[number];
export const TONOS = ['baja', 'firme', 'gritos', 'muere'] as const;

export interface Decision {
  /** Vacío si se calla. */
  dice: string;
  tono: (typeof TONOS)[number];
  hace: Hace;
}
export interface Turno extends Decision {
  ve: string;
}
export interface Encargo {
  hilo: Turno[];
  ve: string;
}
/** Por líneas: lo que decide, su voz (en base64) y lo que ha costado. */
export type Entrega = { decide: Decision } | { audio: string } | { gasto: { dolares: number; eleven: number }; fallo?: string };

const servidor = (): string => import.meta.env.VITE_FRASES ?? (import.meta.env.DEV ? '/api/frases' : '');
const ESPERA = 11_000;
/** Lo que recuerda de esta pelea. */
const TURNOS = 14;

const binario = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer;

export class Mente {
  private activa = servidor() !== '';
  private hilo: Turno[] = [];
  private corte?: AbortController;
  /** Lo que tardó la última vez en decidir y en tener voz, en segundos: para el letrero de medidas. */
  ultima?: { decide: number; voz?: number };

  get pensando() {
    return this.corte !== undefined;
  }

  /** Sigue la conversación por donde la lleva otra, sin tocársela. */
  heredar(otra: Mente) {
    this.hilo = [...otra.hilo];
  }

  /** Pelea nueva: lo que estuviera pensando ya no vale. */
  olvidar() {
    this.cortar();
    this.hilo = [];
  }

  /** Deja a medias lo que estuviera pensando. */
  cortar() {
    this.corte?.abort();
    this.corte = undefined;
  }

  /** `alDecidir`, en cuanto sabe qué hacer; `alHablar`, cuando ya tiene voz; `alAcabar`, siempre, salvo que se corte antes. */
  async pensar(ve: string, alDecidir: (que: Decision) => void, alHablar: (audio: ArrayBuffer) => void, alAcabar: () => void) {
    if (this.corte) return;
    // Sin saldo: que no se quede plantada esperando.
    if (!this.activa) return alAcabar();
    const corte = (this.corte = new AbortController());
    const desde = performance.now();
    const tarda = () => (performance.now() - desde) / 1000;
    try {
      const respuesta = await fetch(servidor(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hilo: this.hilo, ve } satisfies Encargo),
        signal: AbortSignal.any([corte.signal, AbortSignal.timeout(ESPERA)]),
      });
      // Sin clave o sin dinero para hoy: pelea callada.
      if (respuesta.status === 503) this.activa = false;
      if (!respuesta.ok || !respuesta.body) throw new Error(String(respuesta.status));
      const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader();
      let resto = '';
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        const lineas = (resto + value).split('\n');
        resto = lineas.pop()!;
        for (const linea of lineas) {
          if (!linea || corte.signal.aborted) continue;
          const entrega = JSON.parse(linea) as Entrega;
          if ('decide' in entrega) {
            this.ultima = { decide: tarda() };
            this.hilo = [...this.hilo, { ve, ...entrega.decide }].slice(-TURNOS);
            alDecidir(entrega.decide);
          } else if ('audio' in entrega) {
            if (this.ultima) this.ultima.voz = tarda();
            alHablar(binario(entrega.audio));
          } else apuntar({ pensadas: 1, mente: entrega.gasto.dolares, eleven: entrega.gasto.eleven });
        }
      }
    } catch (error) {
      if (!corte.signal.aborted) console.warn('Xemini se ha quedado en blanco:', error);
    }
    if (this.corte !== corte) return;
    this.corte = undefined;
    alAcabar();
  }
}
