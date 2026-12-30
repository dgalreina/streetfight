/**
 * La música, provisional, hecha por el usuario con ElevenLabs (30-12-2026). La tranquila, mientras se pasea y mientras Xemini habla al
 * presentarse; en cuanto se calla, pega el subidón y entra la de pelear. Cuando cae ella, o él, se apaga.
 */
import { ligera } from './ciudad/calidad';
import { altavoz } from './sonido';

export type Tema = 'paseo' | 'pelea' | 'nada';

/** Segundos de cada archivo: dónde se empieza a oír, y el trozo que se repite (a compás, a 88 pulsos por minuto). */
const TEMAS = {
  // Directa a las campanitas, que entran en el 22,1: sin la parte monótona del principio (lo pidió el 30-12-2026).
  paseo: { empieza: 22.117, de: 22.117, a: 76.663, entra: 1.5, fuerza: 1 },
  // Sin entrada suave: es el golpe del principio. Y más fuerte que paseando, que se quedaba corta (lo pidió el 30-12-2026).
  pelea: { empieza: 0.1, de: 0.1, a: 0.1 + (16 * 4 * 60) / 88, entra: 0.01, fuerza: 2.6 },
} as const;
/** Lo que tarda en irse: al entrar la pelea, casi de golpe; si no, poco a poco. */
const SALE = { corte: 0.12, apaga: 1.2 };
/** Por debajo de golpes y voces. Y lo que baja mientras ella habla. */
const VOLUMENES = { Alta: 0.34, Media: 0.2, Baja: 0.1, No: 0 };
const AL_HABLAR = 0.5;
const GUARDADO = 'streetfight-musica';
/** En el móvil, a menos muestras: sin comprimir ocupa en memoria, y ahí va justa. */
const MUESTRAS_LIGERA = 32000;

type Volumen = keyof typeof VOLUMENES;

export class Musica {
  private readonly audios: Partial<Record<keyof typeof TEMAS, AudioBuffer>> = {};
  private sonando?: { tema: Tema; fuente: AudioBufferSourceNode; gana: GainNode };
  private general?: GainNode;
  private nivel: Volumen = 'Media';
  private hablan = false;
  private pedida = false;

  constructor() {
    try {
      const guardado = localStorage.getItem(GUARDADO);
      if (guardado && guardado in VOLUMENES) this.nivel = guardado as Volumen;
    } catch {
      // Navegación privada: a volumen medio.
    }
    // Con la pestaña oculta el juego se para; la música, también.
    document.addEventListener('visibilitychange', () => this.ajustar());
  }

  get volumen() {
    return this.nivel;
  }

  /** El siguiente volumen de la lista. */
  cambiar() {
    const todos = Object.keys(VOLUMENES) as Volumen[];
    this.nivel = todos[(todos.indexOf(this.nivel) + 1) % todos.length];
    try {
      localStorage.setItem(GUARDADO, this.nivel);
    } catch {
      // Sin sitio: vale mientras dure la página.
    }
    this.ajustar();
  }

  /** Se llama con el juego ya abierto, sin hacerle esperar. */
  cargar() {
    if (this.pedida) return;
    this.pedida = true;
    for (const tema of Object.keys(TEMAS) as (keyof typeof TEMAS)[]) {
      void fetch(`${import.meta.env.BASE_URL}musica/${tema}.mp3`)
        .then(async (r) => {
          if (!r.ok) throw new Error(String(r.status));
          const suelto = new OfflineAudioContext(2, 1, ligera ? MUESTRAS_LIGERA : 48000);
          this.audios[tema] = await suelto.decodeAudioData(await r.arrayBuffer());
        })
        .catch((error) => console.warn(`Música (${tema}):`, error));
    }
  }

  /** La calla en seco, para el golpe que acaba la pelea. */
  cortar() {
    const contexto = altavoz()?.contexto;
    if (!contexto || !this.sonando) return;
    const { fuente, gana } = this.sonando;
    gana.gain.cancelScheduledValues(contexto.currentTime);
    gana.gain.setValueAtTime(gana.gain.value, contexto.currentTime);
    gana.gain.linearRampToValueAtTime(0, contexto.currentTime + SALE.corte);
    fuente.stop(contexto.currentTime + SALE.corte + 0.05);
    this.sonando = undefined;
  }

  /** Qué tiene que sonar ahora, y si ella está hablando. Cada fotograma. */
  poner(tema: Tema, hablan: boolean) {
    const contexto = altavoz()?.contexto;
    if (!contexto) return;
    if (!this.general) {
      // Aparte de los golpes, para que no la aplaste su compresor.
      this.general = contexto.createGain();
      this.general.gain.value = 0;
      this.general.connect(contexto.destination);
      this.ajustar();
    }
    if (hablan !== this.hablan) {
      this.hablan = hablan;
      this.ajustar();
    }
    if (tema === (this.sonando?.tema ?? 'nada')) return;
    const audio = tema === 'nada' ? undefined : this.audios[tema];
    // Aún no ha llegado: sigue lo que hubiera.
    if (tema !== 'nada' && !audio) return;
    const hora = contexto.currentTime;
    if (this.sonando) {
      const { fuente, gana } = this.sonando;
      const sale = tema === 'pelea' ? SALE.corte : SALE.apaga;
      gana.gain.cancelScheduledValues(hora);
      gana.gain.setValueAtTime(gana.gain.value, hora);
      gana.gain.linearRampToValueAtTime(0, hora + sale);
      fuente.stop(hora + sale + 0.05);
      this.sonando = undefined;
    }
    if (tema === 'nada') return;
    const { empieza, de, a, entra, fuerza } = TEMAS[tema];
    const fuente = contexto.createBufferSource();
    const gana = contexto.createGain();
    fuente.buffer = audio!;
    fuente.loop = true;
    [fuente.loopStart, fuente.loopEnd] = [de, a];
    gana.gain.setValueAtTime(0, hora);
    gana.gain.linearRampToValueAtTime(fuerza, hora + entra);
    fuente.connect(gana).connect(this.general);
    fuente.start(hora, empieza);
    this.sonando = { tema, fuente, gana };
  }

  private ajustar() {
    const { general } = this;
    if (!general) return;
    const cuanto = document.hidden ? 0 : VOLUMENES[this.nivel] * (this.hablan ? AL_HABLAR : 1);
    general.gain.setTargetAtTime(cuanto, general.context.currentTime, 0.15);
  }
}
