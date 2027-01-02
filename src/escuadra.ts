/**
 * Los soldados hablan (lo pidió el 1-1-2027): su cabeza compartida (servidor/escuadra.ts) decide la estrategia y lo que se dicen por radio; aquí
 * se le cuenta lo que pasa, se les pone la voz de robot y no hablan dos a la vez. Lo que hay que gritar en el momento lo traen pensado de antes.
 */
import * as THREE from 'three/webgpu';
import { AVISOS, type Aviso, type Decision, type Encargo, type Entrega, type Turno } from './escuadra-tipos';
import { apuntar } from './gasto';
import type { Jugador } from './jugador';
import type { Patrulla, Patrullero } from './patrulla';
import { altavoz } from './sonido';
import type { Subtitulos } from './subtitulos';
import { colocar } from './voces';

const NOMBRES = ['Alfa', 'Beta', 'Gamma'];
/** La misma voz en los tres, cada uno con su tono. */
const TONOS = [0.95, 1.01, 1.08];
/** A cuántos metros se les oye, y más lejos ni piensan, que cuesta dinero. */
const OIDO = 45;
/** Callados antes de volver a pensar: peleando o buscando, y de ronda. */
const PAUSA = { pelea: 1.2, ronda: 4 };
/** Entre frase y frase; y lo que se espera la voz antes de enseñar la frase sin ella. */
const [ENTRE, SIN_VOZ] = [0.25, 3];
const HILO = 8;
const SILABAS = 30;

const servidor = (): string => import.meta.env.VITE_FRASES ?? (import.meta.env.DEV ? `/api/frases${location.search.includes('muda') ? '?muda' : ''}` : '');

interface Frase {
  quien: number;
  a: number;
  texto: string;
  audio?: AudioBuffer;
  edad: number;
}

/** La voz de robot, la que eligió: zumbido, eco de lata y algo de saturación. */
function enlatar(ctx: BaseAudioContext, voz: AudioBuffer) {
  const sr = voz.sampleRate;
  const x = Float32Array.from(voz.getChannelData(0));
  const salto = Math.round(sr * 0.0075);
  for (let i = 0; i < x.length; i++) {
    x[i] *= 0.55 + 0.45 * Math.sin((2 * Math.PI * 58 * i) / sr);
    if (i >= salto) x[i] += 0.6 * x[i - salto];
  }
  // Fuera lo grave, que emborrona.
  const w = (2 * Math.PI * 140) / sr;
  const [c, a] = [Math.cos(w), Math.sin(w) / 1.414];
  let [x1, x2, y1, y2, tope] = [0, 0, 0, 0, 1e-4];
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const y = (((1 + c) / 2) * (v - 2 * x1 + x2) + 2 * c * y1 - (1 - a) * y2) / (1 + a);
    [x2, x1, y2, y1] = [x1, v, y1, y];
    x[i] = y;
    tope = Math.max(tope, Math.abs(y));
  }
  for (let i = 0; i < x.length; i++) x[i] = (0.8 * Math.tanh((1.8 * x[i]) / tope)) / Math.tanh(1.8);
  const sale = ctx.createBuffer(1, x.length, sr);
  sale.copyToChannel(x, 0);
  return sale;
}

export class Escuadra {
  private activa = servidor() !== '';
  private hilo: Turno[] = [];
  private cola: Frase[] = [];
  private avisos = new Map<Aviso, { texto: string; audio?: AudioBuffer }>();
  private corte?: AbortController;
  private novedades: string[] = [];
  private silencio = PAUSA.ronda;
  private suena?: { quien: number; queda: number; lleva: number; fuerza: number[]; volumen?: GainNode; lado?: StereoPannerNode; fuente?: AudioBufferSourceNode };
  /** Cómo estaba cada uno en la imagen anterior, para notar lo que cambia. */
  private antes: { vida: number; tullido?: string }[] = [];
  private modo = 'ronda';
  private cayo = false;

  constructor(
    private readonly patrulla: Patrulla,
    private readonly jugador: Jugador,
    private readonly subtitulos: Subtitulos,
  ) {}

  olvidar() {
    this.corte?.abort();
    this.corte = undefined;
    this.callar();
    this.hilo = [];
    this.novedades = [];
    this.avisos.clear();
    this.antes = [];
    this.modo = 'ronda';
    this.cayo = false;
    this.silencio = PAUSA.ronda;
  }

  actualizar(oido: THREE.Camera, dt: number) {
    const { todos } = this.patrulla;
    const vivos = todos.filter((p) => p.vida > 0 && p.estado !== 'fuera');
    const cerca = vivos.some((p) => p.grupo.position.distanceTo(this.jugador.grupo.position) < OIDO);
    this.notar(todos);
    this.sonar(oido, dt);
    if (!cerca || !vivos.length) return;
    this.silencio = this.suena || this.cola.length ? 0 : this.silencio + dt;
    if (this.jugador.vida <= 0) {
      if (this.cayo) return;
      this.cayo = true;
      this.novedades.push('lo habéis derribado: está en el suelo');
      this.corte?.abort();
      this.corte = undefined;
    } else if (this.corte || this.silencio < (this.modo === 'ronda' ? PAUSA.ronda : PAUSA.pelea)) return;
    void this.pensar(vivos);
  }

  /** Lo que acaba de pasar: se apunta para contárselo y, si es para gritarlo, se grita. */
  private notar(todos: readonly Patrullero[]) {
    const vivos = todos.filter((p) => p.vida > 0);
    const modo = !this.patrulla.alerta ? 'ronda' : vivos.some((p) => p.sabe) ? 'pelea' : 'busca';
    if (modo !== this.modo) {
      if (modo === 'pelea') {
        const quien = vivos.find((p) => p.ve) ?? vivos.find((p) => p.sabe)!;
        this.novedades.push(this.modo === 'ronda' ? `${this.nombre(quien)} acaba de descubrirlo` : `${this.nombre(quien)} lo ha vuelto a encontrar`);
        this.gritar('contacto', todos.indexOf(quien));
      } else if (modo === 'busca') {
        this.novedades.push('lo habéis perdido de vista');
        this.gritar('perdido', todos.indexOf(vivos[0]));
      }
      this.modo = modo;
    }
    todos.forEach((p, i) => {
      const antes = this.antes[i];
      this.antes[i] = { vida: p.vida, tullido: p.tullido };
      if (!antes || p.vida >= antes.vida) return;
      if (p.vida === 0) {
        this.novedades.push(`${NOMBRES[i]} ha caído`);
        const otro = todos.findIndex((o) => o !== p && o.vida > 0 && o.sabe);
        if (otro >= 0) this.gritar('baja', otro);
        else if (this.suena?.quien === i) this.callar();
      } else if (p.tullido !== antes.tullido) {
        const [aviso, que] = p.tullido === 'manco' ? (['brazo', 'el brazo del arma'] as const) : p.tullido === 'ciego' ? (['cabeza', 'la cabeza'] as const) : (['pierna', 'una pierna'] as const);
        this.novedades.push(`a ${NOMBRES[i]} le ha cortado ${que}`);
        this.gritar(aviso, i);
      } else if (!this.suena && Math.random() < 0.35) this.gritar('placa', i);
    });
  }

  private nombre(p: Patrullero) {
    return NOMBRES[this.patrulla.todos.indexOf(p)];
  }

  /** Lo que traía pensado para este momento, por encima de lo que se estuviera diciendo. */
  private gritar(cual: Aviso, quien: number) {
    const aviso = this.avisos.get(cual);
    if (!aviso || quien < 0) return;
    this.avisos.delete(cual);
    this.callar();
    this.cola.push({ quien, a: 0, texto: aviso.texto, audio: aviso.audio, edad: SIN_VOZ });
  }

  private callar() {
    const { suena } = this;
    this.cola = [];
    if (!suena) return;
    suena.fuente?.stop();
    this.hablando(suena.quien);
    this.suena = undefined;
    this.subtitulos.quitar(this);
  }

  private hablando(i: number, fuerza = 0, hacia = 0) {
    const soldado = this.patrulla.todos[i].soldado;
    if (!soldado) return;
    soldado.voz = fuerza;
    soldado.vuelve = hacia;
  }

  private sonar(oido: THREE.Camera, dt: number) {
    for (const f of this.cola) f.edad += dt;
    const { suena } = this;
    if (suena) {
      suena.lleva += dt;
      suena.queda -= dt;
      const p = this.patrulla.todos[suena.quien];
      if (suena.volumen) colocar(oido, p.grupo.position, suena.volumen, suena.lado!, 20);
      if (p.soldado) p.soldado.voz = suena.fuerza[Math.floor(suena.lleva * SILABAS)] ?? 0.2;
      if (suena.queda <= -ENTRE) {
        this.hablando(suena.quien);
        this.suena = undefined;
      }
      return;
    }
    const f = this.cola[0];
    if (!f || (!f.audio && f.edad < SIN_VOZ)) return;
    this.cola.shift();
    const quien = this.patrulla.todos[f.quien];
    if (!quien || quien.vida === 0 || quien.estado === 'fuera') return;
    const tono = TONOS[f.quien];
    const salida = altavoz();
    let dura = 0.6 + f.texto.length * 0.055;
    const nuevo: NonNullable<Escuadra['suena']> = { quien: f.quien, queda: dura, lleva: 0, fuerza: [] };
    if (f.audio && salida) {
      const { contexto, tope, eco } = salida;
      const fuente = contexto.createBufferSource();
      fuente.buffer = f.audio;
      fuente.playbackRate.value = tono;
      const volumen = contexto.createGain();
      const lado = contexto.createStereoPanner();
      const rebote = contexto.createGain();
      rebote.gain.value = 0.2;
      fuente.connect(volumen).connect(lado).connect(tope);
      lado.connect(rebote).connect(eco);
      colocar(oido, quien.grupo.position, volumen, lado, 20);
      fuente.start();
      dura = f.audio.duration / tono;
      const datos = f.audio.getChannelData(0);
      const cada = Math.round((f.audio.sampleRate * tono) / SILABAS);
      nuevo.fuerza = Array.from({ length: Math.ceil(datos.length / cada) }, (_, k) => Math.min(1, Math.sqrt(datos.subarray(k * cada, (k + 1) * cada).reduce((s, v) => s + v * v, 0) / cada) * 3));
      Object.assign(nuevo, { fuente, volumen, lado, queda: dura });
      apuntar({ frases: 1 });
    }
    this.suena = nuevo;
    // Gira la cabeza hacia el que le habla.
    const otro = this.patrulla.todos[f.a - 1];
    let hacia = 0;
    if (otro && otro !== quien && otro.vida > 0) {
      const d = otro.grupo.position.clone().sub(quien.grupo.position);
      const a = Math.atan2(d.x, d.z) - quien.grupo.rotation.y;
      hacia = THREE.MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.1, 1.1);
      // Y el que manda, a veces, lo señala con el brazo.
      if (this.modo === 'pelea' && f.quien === 0 && Math.random() < 0.35) quien.senalar();
    }
    this.hablando(f.quien, 0.3, hacia);
    this.subtitulos.poner(this, NOMBRES[f.quien], f.texto, dura, () => quien.grupo.position.clone().setY(quien.grupo.position.y + 2.25));
  }

  /** Lo que saben ahora mismo, contado. */
  private estado(vivos: readonly Patrullero[]) {
    const p = this.jugador.grupo.position;
    const como = (e: Patrullero) => ({ manco: 'sin el brazo del arma', cojo: 'cojo', rastrero: 'sin una pierna, a rastras', ciego: 'sin cabeza' })[e.tullido!] ?? (e.vida < e.vidaMaxima * 0.6 ? 'muy tocado' : 'entero');
    const suyos = vivos.map((e) => {
      const lejos = e.grupo.position.distanceTo(p);
      const de = this.modo !== 'pelea' ? '' : `, ${lejos < 3 ? 'encima de él' : lejos < 9 ? 'cerca de él' : 'lejos de él'}${e.ve ? ', viéndolo' : ', sin verlo'}`;
      return `${this.nombre(e)} ${como(e)}${de}`;
    });
    const quienes = `Quedáis: ${suyos.join('; ')}.`;
    if (this.modo === 'ronda') return `De ronda alrededor del quiosco. ${quienes}`;
    if (this.modo === 'busca') return `Lo habéis perdido: se ha escondido o se ha ido, y lo estáis buscando. ${quienes}`;
    const { vida, vidaMaxima, agachado } = this.jugador;
    return `Estáis peleando con él. Lleva una espada larga, lanza fuego y se teletransporta; lo acompaña un perro pequeño. ${vida < vidaMaxima * 0.4 ? 'Se le ve muy tocado.' : ''}${agachado ? ' Está agachado, cubriéndose.' : ''} ${quienes} Vuestro plan era «${this.patrulla.plan}».`;
  }

  private async pensar(vivos: readonly Patrullero[]) {
    if (!this.activa) return;
    const corte = (this.corte = new AbortController());
    const modo = this.modo;
    const ve = `${this.novedades.length ? `Desde la última vez: ${this.novedades.join('; ')}. ` : ''}${this.estado(vivos)}`;
    this.novedades = [];
    this.silencio = 0;
    const charla: Frase[] = [];
    const avisos = new Map<Aviso, { texto: string; audio?: AudioBuffer }>();
    const oir = async (base64: string) => {
      const ctx = altavoz()?.contexto;
      if (!ctx) return undefined;
      return enlatar(ctx, await ctx.decodeAudioData(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer));
    };
    const llega = async (entrega: Entrega) => {
      if ('decide' in entrega) {
        const que: Decision = entrega.decide;
        this.hilo = [...this.hilo, { ve, plan: que.plan, charla: que.charla }].slice(-HILO);
        for (const a of AVISOS) if (que.avisos[a]) avisos.set(a, { texto: que.avisos[a] });
        this.avisos = avisos;
        // Si mientras lo pensaban ha cambiado la cosa, lo que iban a decir ya no viene a cuento.
        if (this.modo !== modo) return;
        this.patrulla.ordenar(que.plan, que.avanza - 1);
        for (const l of que.charla) charla.push({ quien: l.quien - 1, a: l.a, texto: l.dice, edad: 0 });
        this.cola.push(...charla);
      } else if ('linea' in entrega) {
        const audio = await oir(entrega.audio);
        if (charla[entrega.linea]) charla[entrega.linea].audio = audio;
      } else if ('aviso' in entrega) {
        const suyo = avisos.get(entrega.aviso);
        if (suyo) suyo.audio = await oir(entrega.audio);
      } else apuntar({ pensadas: 1, mente: entrega.gasto.dolares, chirp: entrega.gasto.chirp });
    };
    try {
      const respuesta = await fetch(servidor(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ escuadra: true, hilo: this.hilo, ve } satisfies Encargo),
        signal: AbortSignal.any([corte.signal, AbortSignal.timeout(12_000)]),
      });
      if (respuesta.status === 503) this.activa = false;
      if (!respuesta.ok || !respuesta.body) throw new Error(String(respuesta.status));
      const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader();
      let resto = '';
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        const lineas = (resto + value).split('\n');
        resto = lineas.pop()!;
        for (const l of lineas) if (l && !corte.signal.aborted) await llega(JSON.parse(l) as Entrega);
      }
    } catch (error) {
      if (!corte.signal.aborted) console.warn('Los soldados se han quedado en blanco:', error);
    }
    if (this.corte === corte) this.corte = undefined;
  }
}
