/**
 * Lo que se le oye a Sofi: ladridos, gruñidos, chillidos y gemidos de perros de verdad, en voces/perro. Todo de dominio público (CC0):
 * los ladridos y un gruñido, de un mudi, casi de su tamaño («Small dog barking», de Joseph Sardin, bigsoundbank.com); un chillido, de
 * «Dogs barking and crying #3», del mismo; los demás gruñidos, de «Dog Snarl Grunt Grumble», de qubodup, y los gemidos, de «dog sounds»,
 * los dos en opengameart.org.
 */
import type * as THREE from 'three/webgpu';
import { altavoz } from './sonido';
import { colocar, ECO } from './voces';

export type Ladrido = 'ladra' | 'grune' | 'chilla' | 'gime';

/** Volumen de cada cosa, y por cuánto se acelera: es más pequeña que los de las grabaciones. */
const SUENA: Record<Ladrido, { fuerza: number; tono: number }> = {
  ladra: { fuerza: 0.85, tono: 1.08 },
  grune: { fuerza: 0.55, tono: 1.2 },
  chilla: { fuerza: 0.6, tono: 1.3 },
  gime: { fuerza: 0.36, tono: 1.12 },
};

const archivos = import.meta.glob<string>('../voces/perro/*.wav', { eager: true, query: '?url', import: 'default' });

export class Ladridos {
  private readonly todos = new Map<string, AudioBuffer[]>();
  private readonly ultimos = new Map<string, AudioBuffer>();
  private pedidos = false;
  /** Solo tiene una boca: lo que suena ahora. */
  private suena?: { cual: Ladrido; fuente: AudioBufferSourceNode; volumen: GainNode; lado: StereoPannerNode };

  constructor(private readonly perro: THREE.Object3D) {}

  /** Los descarga, la primera vez que ya puede sonar algo. */
  private cargar(contexto: BaseAudioContext) {
    if (this.pedidos) return;
    this.pedidos = true;
    for (const [ruta, url] of Object.entries(archivos)) {
      const cual = /([a-z]+)-\d+[^/]*$/.exec(ruta)![1];
      void fetch(url)
        .then((r) => r.arrayBuffer())
        .then((datos) => contexto.decodeAudioData(datos))
        .then((audio) => this.todos.set(cual, [...(this.todos.get(cual) ?? []), audio]))
        .catch(() => {}); // Sin ese sonido.
    }
  }

  /** Suena una de esas, y corta lo que estuviera sonando. */
  soltar(cual: Ladrido) {
    const salida = altavoz();
    const suyos = this.todos.get(cual) ?? [];
    const nuevos = suyos.length > 1 ? suyos.filter((a) => a !== this.ultimos.get(cual)) : suyos;
    const audio = nuevos[Math.floor(Math.random() * nuevos.length)];
    if (!salida || !audio) return;
    this.callar();
    this.ultimos.set(cual, audio);
    const { contexto, tope, eco } = salida;
    const fuente = contexto.createBufferSource();
    fuente.buffer = audio;
    fuente.playbackRate.value = SUENA[cual].tono * (0.95 + Math.random() * 0.1);
    const empuje = contexto.createGain();
    empuje.gain.value = SUENA[cual].fuerza;
    const volumen = contexto.createGain();
    volumen.gain.value = 0;
    const lado = contexto.createStereoPanner();
    const rebote = contexto.createGain();
    rebote.gain.value = ECO;
    fuente.connect(empuje).connect(volumen).connect(lado).connect(tope);
    lado.connect(rebote).connect(eco);
    fuente.start();
    const suena = (this.suena = { cual, fuente, volumen, lado });
    fuente.onended = () => {
      if (this.suena === suena) this.suena = undefined;
    };
  }

  callar() {
    const ctx = altavoz()?.contexto;
    if (this.suena && ctx) {
      this.suena.volumen.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      this.suena.fuente.stop(ctx.currentTime + 0.08);
    }
    this.suena = undefined;
  }

  /** `oido` es la cámara. */
  actualizar(oido: THREE.Camera) {
    const salida = altavoz();
    if (salida) this.cargar(salida.contexto);
    if (this.suena) colocar(oido, this.perro.position, this.suena.volumen, this.suena.lado);
  }
}
