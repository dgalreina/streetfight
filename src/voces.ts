/** Lo que dicen los enemigos, de viva voz y cada uno con su carácter: lo que se inventan (guion.ts) o los gritos ya grabados en public/voces. */
import type * as THREE from 'three/webgpu';
import { apuntar } from './gasto';
import { Guion, type Lista, type Momento } from './guion';
import { altavoz } from './sonido';

/** Los gritos que no pueden esperar: están siempre grabados. */
type Grito = 'ahora' | 'fuego' | 'orden' | 'voy' | 'duele';
export type Frase = Momento | Grito;
/** Lo que se dice si no hay nada inventado para ese momento. */
const REPUESTO: Partial<Record<Frase, Grito>> = { rodear: 'orden', emboscada: 'orden', altura: 'orden', muro: 'orden' };

export interface Hablante {
  readonly grupo: THREE.Object3D;
  readonly vida: number;
  /** Cuál de las voces tiene, y con ella el carácter: por orden, los de voces/personalidades.json. */
  voz: number;
  /** Segundos que le quedan hablando. */
  habla: number;
}

/** Los caracteres, por el orden de voces/personalidades.json. */
export const CARACTERES = ['burlón', 'malhablado', 'serio', 'cabreado', 'cobarde'] as const;
export const VOCES = CARACTERES.length;
const VOLUMEN = 0.8;
/** A partir de estos metros se oye a la mitad; de lejos nunca se pierde del todo. */
const MITAD = 12;
const MINIMO = 0.3;
/** Cuánto se oye el eco de la calle respecto a la voz. */
const ECO = 0.5;
/** Lo que dura una frase si no puede sonar, y lo que se pisa con la siguiente, en segundos. */
const CALLADA = 1.2;
const PISA = 0.12;
/** Una frase que lleva esperando más de esto ya no viene a cuento. */
const CADUCA = 3.5;
/** Por debajo de esto es silencio: las grabaciones traen medio segundo al principio y algo al final. */
const SILENCIO = 0.03;

/** Fuerza media a la que se dejan todas, para que no haya unos que griten mucho más que otros, y lo que se suben como mucho. */
const [MEDIA, SUBE] = [0.11, 4];

/** Dónde empieza y cuánto dura lo que de verdad se oye, en segundos, y por cuánto hay que multiplicarlo. */
function recortar(audio: AudioBuffer) {
  const datos = audio.getChannelData(0);
  const suena = (v: number) => Math.abs(v) > SILENCIO;
  const de = Math.max(0, datos.findIndex(suena) / audio.sampleRate - 0.03);
  let fin = datos.length - 1;
  while (fin > 0 && !suena(datos[fin])) fin--;
  let [suma, cuantas] = [0, 0];
  for (const v of datos) {
    if (!suena(v)) continue;
    suma += v * v;
    cuantas++;
  }
  const fuerza = Math.min(SUBE, MEDIA / Math.sqrt(suma / (cuantas || 1) || 1));
  return { de, fuerza, dura: Math.max(0.1, fin / audio.sampleRate + 0.08 - de) };
}

/** Le da fuerza a la voz sin subirla de volumen: aplasta lo alto y levanta lo bajo. */
const GARRA = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 3.6) / Math.tanh(3.6));

interface Voz {
  /** Por cuánto se cambia el tono: más de 1, más agudo. */
  tono: number;
  /** Dónde está cada frase en su MP3, en bytes. */
  frases: Partial<Record<Frase, [number, number][]>>;
}

interface Dicho {
  quien: Hablante;
  frase: Frase;
  /** Segundos hasta decirla; en negativo, los que lleva esperando su turno. */
  espera: number;
  /** Una respuesta, que ya viene con su sonido. */
  lista?: Lista;
}

export class Voces {
  readonly guion = new Guion();
  /** Quién contesta con ese carácter, si está para contestar. */
  buscar?: (voz: number) => Hablante | undefined;
  private indice: Voz[] = [];
  private grabado: ArrayBuffer[] = [];
  private cola: Dicho[] = [];
  private suena?: { quien: Hablante; volumen?: GainNode; lado?: StereoPannerNode; fuente?: AudioBufferSourceNode };
  private queda = 0;
  private readonly ultima = new Map<string, number>();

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

  /** Nadie habla ni espera para hablar. */
  get libre() {
    return !this.suena && !this.cola.length;
  }

  /** Tiene algo que decir en ese momento. */
  tiene({ voz }: Hablante, frase: Frase) {
    return this.guion.tiene(voz, frase) || this.grabadas(voz, frase) !== undefined;
  }

  /** De entre varios, uno al azar que tenga algo que decir; si no hay ninguno, cualquiera. */
  alguno<T extends Hablante>(entre: readonly T[], frase: Frase) {
    const pueden = entre.filter((e) => this.tiene(e, frase));
    const elegibles = pueden.length ? pueden : entre;
    return elegibles[Math.floor(Math.random() * elegibles.length)];
  }

  private grabadas(voz: number, frase: Frase) {
    const { frases } = this.indice[voz] ?? {};
    return frases?.[frase] ?? frases?.[REPUESTO[frase] ?? frase];
  }

  /** Dice algo que venga a cuento. Las órdenes (`corta`) callan a los demás. */
  decir(quien: Hablante, frase: Frase, espera = 0, corta = false) {
    if (corta) this.callar();
    this.cola.push({ quien, frase, espera });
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

  private empezar({ quien, frase, lista = this.guion.sacar(quien.voz, frase) }: Dicho, oido: THREE.Camera) {
    const audio = lista ? lista.audio : this.elegir(quien.voz, frase);
    const salida = altavoz();
    if (salida && !audio) return; // Se queda sin decir.
    const suena: NonNullable<Voces['suena']> = (this.suena = { quien });
    quien.habla = this.queda = CALLADA;
    const contesta = lista?.replica && this.buscar?.(lista.replica.quien);
    if (contesta) this.cola.unshift({ quien: contesta, frase, lista: lista.replica, espera: 0 });
    if (!salida || !audio) return;
    const { contexto, tope, eco } = salida;
    const { tono } = this.indice[quien.voz] ?? { tono: 1 };
    void contexto
      .decodeAudioData(audio)
      .then((audio) => {
        if (this.suena !== suena) return;
        const { de, dura, fuerza } = recortar(audio);
        suena.fuente = contexto.createBufferSource();
        suena.fuente.buffer = audio;
        suena.fuente.playbackRate.value = tono;
        const empuje = contexto.createGain();
        empuje.gain.value = fuerza;
        const garra = contexto.createWaveShaper();
        garra.curve = GARRA;
        const presencia = contexto.createBiquadFilter();
        presencia.type = 'peaking';
        presencia.frequency.value = 2400;
        presencia.gain.value = 4;
        const rebote = contexto.createGain();
        rebote.gain.value = ECO;
        suena.volumen = contexto.createGain();
        suena.lado = contexto.createStereoPanner();
        suena.fuente.connect(empuje).connect(garra).connect(presencia).connect(suena.volumen).connect(suena.lado).connect(tope);
        suena.lado.connect(rebote).connect(eco);
        this.situar(oido);
        suena.fuente.start(0, de, dura);
        apuntar({ frases: 1 });
        quien.habla = this.queda = dura / tono;
      })
      .catch(() => {});
  }

  /** Una de las grabadas, que no sea la misma que la última vez. */
  private elegir(voz: number, frase: Frase) {
    const sitios = this.grabadas(voz, frase);
    if (!sitios) return;
    const clave = `${voz} ${frase}`;
    let cual = Math.floor(Math.random() * sitios.length);
    if (cual === this.ultima.get(clave)) cual = (cual + 1) % sitios.length;
    this.ultima.set(clave, cual);
    return this.grabado[voz].slice(...sitios[cual]);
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
