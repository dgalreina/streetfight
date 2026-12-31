import textos from '../voces/grabadas.json';

/**
 * Frases de Xemini ya grabadas con su voz (servidor/grabar.ts), para cuando la que se inventa no llega: sin saldo, sin créditos o sin red
 * (lo pidió el 31-12-2026). Van por turno, también de un día para otro, para que no se repitan.
 */
export type Cuando = keyof typeof textos;

const archivos = import.meta.glob<string>('../voces/grabadas/*.mp3', { eager: true, query: '?url', import: 'default' });
const TURNO = 'streetfight-grabadas';

export class Grabadas {
  private readonly audios = new Map<string, ArrayBuffer>();

  constructor() {
    for (const [ruta, url] of Object.entries(archivos)) void this.traer(ruta.match(/([^/]+)\.mp3$/)![1], url);
  }

  private async traer(cual: string, url: string, otra = true): Promise<void> {
    try {
      const respuesta = await fetch(url);
      if (!respuesta.ok) throw new Error(String(respuesta.status));
      this.audios.set(cual, await respuesta.arrayBuffer());
    } catch (error) {
      if (otra) return this.traer(cual, url, false);
      console.warn(`Falta la frase grabada ${cual}:`, error);
    }
  }

  tiene(cuando: Cuando) {
    return textos[cuando].some((_, i) => this.audios.has(`${cuando}-${i}`));
  }

  /** La siguiente que haya llegado. */
  otra(cuando: Cuando): { dice: string; audio: ArrayBuffer } | undefined {
    const frases = textos[cuando];
    const turno = this.turno(cuando) ?? Math.floor(Math.random() * frases.length);
    for (let k = 0; k < frases.length; k++) {
      const i = (turno + k) % frases.length;
      const audio = this.audios.get(`${cuando}-${i}`);
      if (!audio) continue;
      try {
        localStorage.setItem(`${TURNO}-${cuando}`, String((i + 1) % frases.length));
      } catch {
        // Navegación privada: empieza por una al azar.
      }
      // Una copia: al abrir el sonido, el original se vacía.
      return { dice: frases[i][0], audio: audio.slice(0) };
    }
    return undefined;
  }

  private turno(cuando: Cuando) {
    try {
      const guardado = localStorage.getItem(`${TURNO}-${cuando}`);
      return guardado === null ? undefined : Number(guardado) || 0;
    } catch {
      return undefined;
    }
  }
}
