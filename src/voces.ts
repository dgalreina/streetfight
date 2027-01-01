/** Lo que dicen los enemigos, de viva voz y cada uno con su carácter: todo se lo inventan mientras se juega (guion.ts). */
import type * as THREE from 'three/webgpu';
import { apuntar } from './gasto';
import { CON_REPLICA, Guion, type Lista, type Momento } from './guion';
import { cargarQuejidos, quejido } from './quejidos';
import { altavoz } from './sonido';

export interface Hablante {
  readonly grupo: THREE.Object3D;
  readonly vida: number;
  readonly vidaMaxima: number;
  /** Cuál de las voces tiene, y con ella el carácter: por orden, los de voces/personalidades.json. */
  voz: number;
  /** Segundos que le quedan hablando. */
  habla: number;
  /** De 0 a 1, el miedo que tiene. */
  readonly miedo?: number;
  /** De 0 a 1, lo que abre la boca con lo que está sonando. Solo si tiene cara. */
  abreBoca?: number;
  /** Su voz ya viene actuada: suena tal cual, igual de cerca y de fuerte que sus gritos, para que se note que es la misma persona. */
  readonly actuada?: boolean;
  /** Al morir no grita aparte: sus últimas palabras ya empiezan con el grito. */
  readonly muereHablando?: boolean;
}

/** Trozos por segundo en que se mide la voz para mover la boca. */
const SILABAS = 40;
/** Lo fuerte que suena en cada momento, de 0 a 1. */
function silabear(audio: AudioBuffer) {
  const datos = audio.getChannelData(0);
  const cada = Math.round(audio.sampleRate / SILABAS);
  const fuerza = Array.from({ length: Math.ceil(datos.length / cada) }, (_, i) => {
    let suma = 0;
    for (let k = i * cada; k < Math.min(datos.length, (i + 1) * cada); k++) suma += datos[k] * datos[k];
    return Math.sqrt(suma / cada);
  });
  const tope = Math.max(...fuerza, 1e-4);
  return fuerza.map((f) => Math.min(1, (f / tope) ** 0.8 * 1.15));
}
/** Una boca que se mueve con un sonido: sus sílabas, cuándo empezó, por dónde va recortado y a qué velocidad suena. */
interface Labios {
  silabas: number[];
  desde: number;
  de: number;
  tono: number;
}

/** Por cuánto se cambia el tono de cada uno: más de 1, más agudo. */
const TONOS = [1.05, 0.92, 0.88, 0.96, 1.1, 0.9, 0.98];
const VOLUMEN = 0.8;
/** A partir de estos metros se oye a la mitad; de lejos nunca se pierde del todo. */
const MITAD = 12;
const MINIMO = 0.3;
/** Cuánto se oye el eco de la calle respecto a la voz. */
export const ECO = 0.5;
/** Lo mismo, para las voces actuadas: que hable ella, y no una voz de fondo. */
const ACTUADA = { mitad: 30, eco: 0.14 };
/** Lo que dura una frase si no puede sonar, y lo que se pisa con la siguiente, en segundos. */
const CALLADA = 1.2;
const PISA = 0.12;
/** Una frase que lleva esperando más de esto ya no viene a cuento. */
const CADUCA = 3.5;
/** Lo que se dice por algo que acaba de pasar: o sale al momento, o no sale. */
const CADUCA_YA = 0.6;
const AL_MOMENTO: readonly Momento[] = ['visto', 'falla', 'fallafuego', 'acierta', 'duele', 'compi', 'magia', 'combo', 'repite', 'esquiva', 'salta', 'socorro', 'mordido'];
/** Charla: se deja a medias si pasa algo. */
const CHARLA: readonly Momento[] = ['charla', 'busca', 'pulla', 'consigna', 'pierden', 'animado'];
/**
 * No se quejan a cada golpe, que cansa (lo pidió el 30-12-2026): solo cuando ya les ha dolido de verdad, con esa parte de su vida perdida
 * desde la última queja, y nunca dos seguidas, sea de quien sea: milisegundos entre una y otra. Al morir gritan siempre.
 */
const QUEJA = { duele: 0.12, entre: 3500 };
/** De cada cuántos ataques se le oye hacer fuerza. */
const RESOPLA = 0.2;
/** Más fuerte que hablando, que si no lo tapan los golpes. */
const FUERZA = 1.5;
/** El grito al morir: se le va la voz, de aguda a grave, y suena más fuerte. */
const AHOGADO = 0.35;
const ESFUERZO = 1;
const GRITO = { empieza: 1.04, acaba: 0.74, fuerza: 1.8 };
/** Por debajo de esto es silencio: las grabaciones traen medio segundo al principio y algo al final. */
const SILENCIO = 0.03;

/** Fuerza media a la que se dejan todas, para que no haya unos que griten mucho más que otros, y lo que se suben como mucho. */
const [MEDIA, SUBE] = [0.11, 4];

/** El mismo sonido sin pausas largas: de cada silencio deja `HUECO` segundos. */
const HUECO = 0.18;

function sinHuecos(ctx: BaseAudioContext, audio: AudioBuffer) {
  const datos = audio.getChannelData(0);
  const paso = Math.round(audio.sampleRate * 0.02);
  const fuerzas = Array.from({ length: Math.ceil(datos.length / paso) }, (_, i) => {
    const trozo = datos.subarray(i * paso, (i + 1) * paso);
    return Math.sqrt(trozo.reduce((s, v) => s + v * v, 0) / trozo.length);
  });
  const calla = Math.max(...fuerzas) * 0.07;
  const medio = Math.round(HUECO / 0.04);
  const quedan: number[] = [];
  for (let i = 0; i < fuerzas.length; ) {
    let j = i;
    while (j < fuerzas.length && fuerzas[j] < calla) j++;
    if (j === i) quedan.push(i++);
    // De la pausa, solo el principio, donde se apaga, y el final, donde toma aire.
    for (const desde = i; i < j; i++) if (i - desde < medio || j - i <= medio) quedan.push(i);
  }
  const sale = ctx.createBuffer(audio.numberOfChannels, quedan.length * paso, audio.sampleRate);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const [de, a] = [audio.getChannelData(c), sale.getChannelData(c)];
    quedan.forEach((q, i) => a.set(de.subarray(q * paso, (q + 1) * paso), i * paso));
  }
  return sale;
}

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

/** La voz de quien tiene miedo: lo que sube, y cuántas veces por segundo y cuánto tiembla. */
const TIEMBLA = { sube: 0.07, veces: 7.5, hondo: 0.4 };

/** Le da fuerza a la voz sin subirla de volumen: aplasta lo alto y levanta lo bajo. */
const GARRA = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 3.6) / Math.tanh(3.6));

interface Dicho {
  quien: Hablante;
  momento: Momento;
  /** Segundos hasta decirla; en negativo, los que lleva esperando su turno. */
  espera: number;
  /** Una respuesta, que ya viene con su sonido. */
  lista?: Lista;
  /** Sus últimas palabras: suenan aunque ya no tenga vida. */
  ultima?: boolean;
  /** Lo que dice, para escribirlo. */
  texto?: string;
}

/** Que suene desde donde está: más flojo de lejos, y por su lado. */
export function colocar(oido: THREE.Camera, { x, z }: { x: number; z: number }, volumen: GainNode, lado: StereoPannerNode, mitad = MITAD) {
  const [dx, dz] = [x - oido.position.x, z - oido.position.z];
  const lejos = Math.hypot(dx, dz) || 1;
  volumen.gain.value = VOLUMEN * Math.max(MINIMO, 1 / (1 + (lejos / mitad) ** 2));
  // La primera columna de la matriz de la cámara es su derecha.
  const [ex, , ez] = oido.matrixWorld.elements;
  lado.pan.value = (0.75 * (dx * ex + dz * ez)) / lejos;
}

export class Voces {
  readonly guion = new Guion();
  /** Quién contesta con ese carácter, si está para contestar. */
  buscar?: (voz: number) => Hablante | undefined;
  /** Empieza a sonar una frase de la que se sabe lo que dice; y se calla. */
  alDecir?: (quien: Hablante, texto: string, segundos: number) => void;
  alCallarse?: (quien: Hablante) => void;
  private cola: Dicho[] = [];
  private suena?: { quien: Hablante; momento: Momento; ultima?: boolean; volumen?: GainNode; lado?: StereoPannerNode; fuente?: AudioBufferSourceNode; labios?: Labios };
  private queda = 0;
  private quejado = -Infinity;
  /** Con cuánta vida estaba cada uno la última vez que se quejó. */
  private readonly dolidos = new WeakMap<Hablante, number>();
  /** Los quejidos que están sonando. */
  private ayes: { quien: Hablante; fuente: AudioBufferSourceNode; volumen: GainNode; lado: StereoPannerNode; hasta: number; labios?: Labios }[] = [];
  private readonly bocas = new Set<Hablante>();

  /** Está hablando o tiene algo en la cola. */
  pendiente(quien: Hablante) {
    return this.suena?.quien === quien || this.cola.some((d) => d.quien === quien);
  }

  /** Segundos que le quedan de lo que está diciendo; sin fin si aún no ha empezado a sonar, y 0 si no tiene nada. */
  resta(quien: Hablante) {
    if (this.suena?.quien === quien) return this.suena.fuente ? Math.max(0, this.queda) : Infinity;
    return this.cola.some((d) => d.quien === quien) ? Infinity : 0;
  }

  /** Nadie habla ni espera para hablar. */
  get libre() {
    return !this.suena && !this.cola.length;
  }

  /** Nadie dice ni va a decir nada importante: como mucho, están de charla. */
  get interrumpible() {
    return (!this.suena || CHARLA.includes(this.suena.momento)) && this.cola.every((d) => CHARLA.includes(d.momento));
  }

  /** Tiene algo que decir en ese momento. */
  tiene({ voz }: Hablante, momento: Momento) {
    return this.guion.tiene(voz, momento);
  }

  /** De entre varios, uno al azar que tenga algo que decir; si no hay ninguno, cualquiera. */
  alguno<T extends Hablante>(entre: readonly T[], momento: Momento) {
    const pueden = entre.filter((e) => this.tiene(e, momento));
    const elegibles = pueden.length ? pueden : entre;
    return elegibles[Math.floor(Math.random() * elegibles.length)];
  }

  /** Dice algo que venga a cuento, si lo tiene pensado. Las órdenes (`corta`) callan a los demás. */
  decir(quien: Hablante, momento: Momento, espera = 0, corta = false) {
    if (corta) this.callar();
    this.cola.push({ quien, momento, espera });
  }

  /** Abre una charla; lo que le contestan viene dentro. */
  charlar(quien: Hablante, lista: Lista) {
    this.cola.push({ quien, momento: 'charla', espera: 0, lista });
  }

  /** Dice algo que ya trae su sonido. */
  soltar(quien: Hablante, audio: ArrayBuffer, espera = 0, ultima = false, texto?: string) {
    this.cola.push({ quien, momento: 'suya', espera, ultima, texto, lista: { quien: quien.voz, audio } });
  }

  /** Se callan de golpe si estaban charlando de camino. */
  dejarCharla() {
    this.cola = this.cola.filter((d) => d.momento !== 'charla');
    if (this.suena?.momento === 'charla') this.parar();
  }

  /** Le han dado: si estaba hablando se corta a media palabra, y se queja. Si lo han matado, grita siempre. */
  golpear(quien: Hablante, ahogado = false) {
    if (quien.vida === 0 && quien.muereHablando) {
      if (this.suena?.quien === quien && !this.suena.ultima) this.parar();
      this.cola = this.cola.filter((d) => d.quien !== quien || d.ultima);
      return;
    }
    const hablaba = this.suena?.quien === quien;
    if (hablaba) {
      // Lo que le iban a contestar ya no viene a cuento.
      this.cola = this.cola.filter((d) => !d.lista);
      this.parar();
    }
    this.cola = this.cola.filter((d) => d.quien !== quien);
    const salida = altavoz();
    const hora = performance.now();
    const muere = quien.vida === 0;
    const antes = this.dolidos.get(quien) ?? quien.vidaMaxima;
    // Con más vida que la última vez es que ha vuelto a empezar.
    const perdida = (antes < quien.vida ? quien.vidaMaxima : antes) - quien.vida;
    if (!salida || (!muere && (hora - this.quejado < QUEJA.entre || perdida < QUEJA.duele * quien.vidaMaxima))) return;
    this.quejado = hora;
    this.dolidos.set(quien, quien.vida);
    this.gritar(quien, muere ? 'm' : '', ahogado);
  }

  /** El resoplido de hacer fuerza al atacar, si lo tiene y no está hablando. */
  esforzarse(quien: Hablante) {
    if (this.suena?.quien !== quien && Math.random() < RESOPLA) this.gritar(quien, 'a', false);
  }

  private gritar(quien: Hablante, cual: '' | 'm' | 'a', ahogado: boolean) {
    const salida = altavoz();
    const audio = quejido(quien.voz, cual);
    if (!audio || !salida) return;
    const [muere, hora] = [cual === 'm', performance.now()];
    const { contexto, tope, eco } = salida;
    const { de, dura, fuerza } = recortar(audio);
    const tono = TONOS[quien.voz] * (0.97 + Math.random() * 0.06);
    const fuente = contexto.createBufferSource();
    fuente.buffer = audio;
    let segundos = dura / tono;
    if (muere) {
      // Lo que dura con la voz cayendo es lo mismo que a la velocidad de en medio.
      const [alta, baja] = [tono * GRITO.empieza, tono * GRITO.acaba];
      segundos = dura / ((alta + baja) / 2);
      fuente.playbackRate.setValueAtTime(alta, contexto.currentTime);
      fuente.playbackRate.linearRampToValueAtTime(baja, contexto.currentTime + segundos);
    } else fuente.playbackRate.value = tono;
    // Su quejido anterior no se le monta encima.
    for (const a of this.ayes) if (a.quien === quien) a.fuente.stop();
    const empuje = contexto.createGain();
    empuje.gain.value = fuerza * (ahogado ? AHOGADO : muere ? GRITO.fuerza : cual === 'a' ? ESFUERZO : FUERZA);
    const volumen = contexto.createGain();
    const lado = contexto.createStereoPanner();
    const rebote = contexto.createGain();
    rebote.gain.value = quien.actuada ? ACTUADA.eco : ECO;
    volumen.gain.value = 0;
    fuente.connect(empuje).connect(volumen).connect(lado).connect(tope);
    lado.connect(rebote).connect(eco);
    fuente.start(0, de, dura);
    this.ayes.push({ quien, fuente, volumen, lado, hasta: hora + segundos * 1000, labios: this.leerLabios(quien, audio, de, tono, contexto) });
  }

  callar() {
    this.cola = [];
    this.parar();
  }

  /** Se calla ese, esté hablando o a punto. */
  acallar(quien: Hablante) {
    this.cola = this.cola.filter((d) => d.quien !== quien);
    if (this.suena?.quien === quien) this.parar();
  }

  private parar() {
    const { suena } = this;
    if (!suena) return;
    suena.quien.habla = 0;
    this.alCallarse?.(suena.quien);
    const ctx = altavoz()?.contexto;
    if (ctx && suena.fuente) {
      suena.volumen!.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      suena.fuente.stop(ctx.currentTime + 0.15);
    }
    this.suena = undefined;
    this.queda = 0;
  }

  /** Con el tiempo real; `oido` es la cámara. */
  actualizar(oido: THREE.Camera, dt: number) {
    const salida = altavoz();
    if (salida) cargarQuejidos(salida.contexto);
    this.ayes = this.ayes.filter((a) => a.hasta > performance.now());
    for (const a of this.ayes) this.situar(oido, a);
    this.moverBocas(salida?.contexto.currentTime);
    if (this.suena) {
      this.queda -= dt;
      this.suena.quien.habla = Math.max(0, this.queda);
      if (this.suena.quien.vida === 0 && !this.suena.ultima) this.parar(); // Se calla de golpe.
      else this.situar(oido);
      // Acabada la frase, ya no está hablando: si no, se quedaba apuntándote callada y la música de pelea no entraba.
      // Si ya tiene sonido, manda él (arriba); la cuenta es para las que no lo tienen, y por si no avisara.
      if (this.suena && this.queda <= (this.suena.fuente ? -1 : PISA)) {
        this.suena.quien.habla = 0;
        this.suena = undefined;
      }
    }
    for (const d of this.cola) d.espera -= dt;
    this.cola = this.cola.filter((d) => d.espera > -(AL_MOMENTO.includes(d.momento) ? CADUCA_YA : CADUCA) && (d.quien.vida > 0 || d.ultima));
    if (this.suena) return;
    const toca = this.cola.findIndex((d) => d.espera <= 0);
    if (toca >= 0) this.empezar(this.cola.splice(toca, 1)[0], oido);
  }

  private empezar({ quien, momento, ultima, texto, lista = this.guion.sacar(quien.voz, momento) }: Dicho, oido: THREE.Camera) {
    if (!lista) return; // Se queda sin decir.
    const salida = altavoz();
    const suena: NonNullable<Voces['suena']> = (this.suena = { quien, momento, ultima });
    quien.habla = this.queda = CALLADA;
    const contesta = CON_REPLICA.includes(momento) && lista.replica && this.buscar?.(lista.replica.quien);
    if (contesta) this.cola.unshift({ quien: contesta, momento, lista: lista.replica, espera: 0 });
    const escrito = texto?.replace(/<[^>]*>|\[[^\]]*\]/g, '').trim();
    // Sin sonido, al menos se lee.
    if (!salida) return void (escrito && this.alDecir?.(quien, escrito, CALLADA + escrito.length * 0.05));
    const { contexto, tope, eco } = salida;
    // Con miedo, la voz sube y tiembla.
    const miedo = quien.miedo ?? 0;
    const tono = TONOS[quien.voz] * (1 + TIEMBLA.sube * miedo);
    void contexto
      .decodeAudioData(lista.audio)
      .then((entera) => {
        if (this.suena !== suena) return;
        // Las últimas palabras, seguidas: quien las actúa deja casi un segundo entre una y otra (lo señaló el 30-12-2026).
        const audio = suena.ultima ? sinHuecos(contexto, entera) : entera;
        const { de, dura, fuerza } = recortar(audio);
        suena.fuente = contexto.createBufferSource();
        suena.fuente.buffer = audio;
        suena.fuente.playbackRate.value = tono;
        const empuje = contexto.createGain();
        empuje.gain.value = fuerza * (quien.actuada ? FUERZA : 1);
        const garra = contexto.createWaveShaper();
        if (!quien.actuada) garra.curve = GARRA;
        const presencia = contexto.createBiquadFilter();
        presencia.type = 'peaking';
        presencia.frequency.value = 2400;
        presencia.gain.value = quien.actuada ? 0 : 4;
        const rebote = contexto.createGain();
        rebote.gain.value = quien.actuada ? ACTUADA.eco : ECO;
        const tiembla = contexto.createGain();
        if (miedo > 0) {
          const onda = contexto.createOscillator();
          const cuanto = contexto.createGain();
          onda.frequency.value = TIEMBLA.veces;
          cuanto.gain.value = TIEMBLA.hondo * miedo;
          onda.connect(cuanto).connect(tiembla.gain);
          onda.start();
          onda.stop(contexto.currentTime + dura / tono + 0.3);
        }
        suena.volumen = contexto.createGain();
        suena.lado = contexto.createStereoPanner();
        suena.fuente.connect(empuje).connect(garra).connect(presencia).connect(tiembla).connect(suena.volumen).connect(suena.lado).connect(tope);
        suena.lado.connect(rebote).connect(eco);
        this.situar(oido);
        // La frase se acaba cuando deja de sonar, no cuando lo diga la cuenta.
        suena.fuente.onended = () => this.suena === suena && this.parar();
        suena.fuente.start(0, de, dura);
        suena.labios = this.leerLabios(quien, audio, de, tono, contexto);
        apuntar({ frases: 1 });
        quien.habla = this.queda = dura / tono;
        if (escrito) this.alDecir?.(quien, escrito, dura / tono);
      })
      .catch(() => {});
  }

  private leerLabios(quien: Hablante, audio: AudioBuffer, de: number, tono: number, contexto: BaseAudioContext): Labios | undefined {
    return quien.abreBoca === undefined ? undefined : { silabas: silabear(audio), desde: contexto.currentTime, de, tono };
  }

  /** Cada boca, como suene ahora lo que dice. */
  private moverBocas(hora = 0) {
    for (const quien of this.bocas) quien.abreBoca = 0;
    this.bocas.clear();
    for (const { quien, labios } of [...this.ayes, ...(this.suena ? [this.suena] : [])]) {
      if (!labios) continue;
      quien.abreBoca = Math.max(quien.abreBoca ?? 0, labios.silabas[Math.floor(((hora - labios.desde) * labios.tono + labios.de) * SILABAS)] ?? 0);
      this.bocas.add(quien);
    }
  }

  /** Suena desde donde está quien habla. */
  private situar(oido: THREE.Camera, { quien, volumen, lado }: { quien: Hablante; volumen?: GainNode; lado?: StereoPannerNode } = this.suena!) {
    if (volumen) colocar(oido, quien.grupo.position, volumen, lado!, quien.actuada ? ACTUADA.mitad : MITAD);
  }
}
