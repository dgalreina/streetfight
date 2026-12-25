/** Lo que se dicen los enemigos, de viva voz. Las frases están ya grabadas en public/voces (ver voces/grabar.mjs). */
import type * as THREE from 'three/webgpu';
import { apuntar } from './gasto';
import { altavoz } from './sonido';

export type Frase = 'empieza' | 'rodear' | 'emboscada' | 'altura' | 'muro' | 'ahora' | 'fuego' | 'voy' | 'listo' | 'caido' | 'relevo' | 'solo' | 'magia' | 'victoria';

export interface Hablante {
  readonly grupo: THREE.Object3D;
  readonly vida: number;
  /** Cuál de las voces tiene. */
  voz: number;
  /** Segundos que le quedan hablando. */
  habla: number;
}

/** Cuántas voces hay grabadas. */
export const VOCES = 5;
const VOLUMEN = 1.5;
/** A partir de estos metros se oye a la mitad; de lejos nunca se pierde del todo. */
const MITAD = 12;
const MINIMO = 0.3;
/** Lo que dura una frase si no puede sonar, y lo que se pisa con la siguiente, en segundos. */
const CALLADA = 1.2;
const PISA = 0.12;
/** Una frase que lleva esperando más de esto ya no viene a cuento. */
const CADUCA = 3.5;
/** Por debajo de esto es silencio: las grabaciones traen medio segundo al principio y algo al final. */
const SILENCIO = 0.03;

/** Dónde empieza y cuánto dura lo que de verdad se oye, en segundos. */
function recortar(audio: AudioBuffer) {
  const datos = audio.getChannelData(0);
  const suena = (v: number) => Math.abs(v) > SILENCIO;
  const de = Math.max(0, datos.findIndex(suena) / audio.sampleRate - 0.03);
  let fin = datos.length - 1;
  while (fin > 0 && !suena(datos[fin])) fin--;
  return { de, dura: Math.max(0.1, fin / audio.sampleRate + 0.08 - de) };
}

interface Dicho {
  quien: Hablante;
  frase: Frase;
  /** Segundos hasta decirla; en negativo, los que lleva esperando su turno. */
  espera: number;
  /** Cuál de las frases, si no da igual. */
  cual?: number;
}

export class Voces {
  private indice: Record<Frase, [number, number][]>[] = [];
  private grabado: ArrayBuffer[] = [];
  private cola: Dicho[] = [];
  private suena?: { quien: Hablante; volumen?: GainNode; lado?: StereoPannerNode; fuente?: AudioBufferSourceNode };
  private queda = 0;
  private readonly ultima = new Map<Frase, number>();

  constructor() {
    void this.cargar().catch((error) => console.warn('Sin voces:', error));
  }

  private async cargar() {
    const pedir = async (archivo: string) => {
      const respuesta = await fetch(`${import.meta.env.BASE_URL}voces/${archivo}`);
      if (!respuesta.ok) throw new Error(`${archivo}: ${respuesta.status}`);
      return respuesta;
    };
    const [indice, ...grabado] = await Promise.all([
      pedir('voces.json').then((r) => r.json()),
      ...Array.from({ length: VOCES }, (_, i) => pedir(`${i}.mp3`).then((r) => r.arrayBuffer())),
    ]);
    [this.grabado, this.indice] = [grabado, indice];
  }

  /** Dice una de las frases de ese tipo. Las órdenes (`corta`) callan a los demás. */
  decir(quien: Hablante, frase: Frase, espera = 0, corta = false, cual?: number) {
    if (corta) this.callar();
    this.cola.push({ quien, frase, espera, cual });
  }

  callar() {
    this.cola = [];
    this.parar();
  }

  private parar() {
    const { suena } = this;
    if (!suena) return;
    suena.quien.habla = 0;
    const ctx = altavoz()?.contexto;
    if (ctx && suena.fuente) {
      suena.volumen!.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      suena.fuente.stop(ctx.currentTime + 0.1);
    }
    this.suena = undefined;
    this.queda = 0;
  }

  /** Con el tiempo real; `oido` es la cámara. */
  actualizar(oido: THREE.Camera, dt: number) {
    if (this.suena) {
      this.queda -= dt;
      this.suena.quien.habla = Math.max(0, this.queda);
      if (this.suena.quien.vida === 0) this.parar(); // Se calla de golpe.
      else this.situar(oido);
      if (this.queda <= PISA) this.suena = undefined;
    }
    for (const d of this.cola) d.espera -= dt;
    this.cola = this.cola.filter((d) => d.espera > -CADUCA && d.quien.vida > 0);
    if (this.suena) return;
    const toca = this.cola.findIndex((d) => d.espera <= 0);
    if (toca >= 0) this.empezar(this.cola.splice(toca, 1)[0], oido);
  }

  private empezar({ quien, frase, cual: pedida }: Dicho, oido: THREE.Camera) {
    const suena: NonNullable<Voces['suena']> = (this.suena = { quien });
    quien.habla = this.queda = CALLADA;
    const sitios = this.indice[quien.voz]?.[frase];
    const salida = altavoz();
    if (!sitios || !salida) return;
    // Que no repita la misma que la última vez.
    let cual = Math.floor(Math.random() * sitios.length);
    if (cual === this.ultima.get(frase)) cual = (cual + 1) % sitios.length;
    if (pedida !== undefined && sitios[pedida]) cual = pedida;
    this.ultima.set(frase, cual);
    const { contexto, tope } = salida;
    void contexto
      .decodeAudioData(this.grabado[quien.voz].slice(...sitios[cual]))
      .then((audio) => {
        if (this.suena !== suena) return;
        suena.fuente = contexto.createBufferSource();
        suena.fuente.buffer = audio;
        suena.volumen = contexto.createGain();
        suena.lado = contexto.createStereoPanner();
        suena.fuente.connect(suena.volumen).connect(suena.lado).connect(tope);
        this.situar(oido);
        const { de, dura } = recortar(audio);
        suena.fuente.start(0, de, dura);
        apuntar({ frases: 1 });
        quien.habla = this.queda = dura;
      })
      .catch(() => {});
  }

  /** Suena desde donde está quien habla. */
  private situar(oido: THREE.Camera) {
    const { quien, volumen, lado } = this.suena!;
    if (!volumen) return;
    const { x, z } = quien.grupo.position;
    const [dx, dz] = [x - oido.position.x, z - oido.position.z];
    const lejos = Math.hypot(dx, dz) || 1;
    volumen.gain.value = VOLUMEN * Math.max(MINIMO, 1 / (1 + (lejos / MITAD) ** 2));
    // La primera columna de la matriz de la cámara es su derecha.
    const [ex, , ez] = oido.matrixWorld.elements;
    lado!.pan.value = (0.75 * (dx * ex + dz * ez)) / lejos;
  }
}
