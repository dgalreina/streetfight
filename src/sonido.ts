/**
 * Sonidos hechos por código, menos los de la espada y el de Xemini al deshacerse, que son de ElevenLabs (public/sonidos; los pidió y los eligió el usuario el
 * 30-12-2026): tres de cada, que se van alternando. El navegador no deja sonar nada hasta el primer toque.
 */
let audio: AudioContext | undefined;
let salida: AudioNode;
let ruido: AudioBuffer;
let tope: AudioNode;
let eco: AudioNode;
let lluvia: GainNode | undefined;
let parado = false;

/** Con el juego parado, en los ajustes, no suena nada: música, lluvia y voces se quedan donde iban (lo pidió el 02-01-2027). */
export function pausar(si: boolean) {
  parado = si;
  if (si) void audio?.suspend().catch(() => {});
  else encender();
}

function despertar(gesto: Event) {
  // Poner el dedo no cuenta como toque hasta que se levanta: encenderlo ahí lo deja mudo en el iPhone.
  if (gesto instanceof PointerEvent && gesto.type === 'pointerdown' && gesto.pointerType !== 'mouse') return;
  encender();
}

/** Solo suena si el navegador lo da por bueno: ha tenido que haber antes un toque, una tecla o un botón. */
export function encender() {
  if (!audio) {
    audio = new AudioContext();
    tope = audio.createDynamicsCompressor();
    // Que en el iPhone se oiga aunque esté en silencio: aquí las voces cuentan.
    const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
    if (audioSession) audioSession.type = 'playback';
    const volumen = audio.createGain();
    volumen.gain.value = 0.55;
    volumen.connect(tope).connect(audio.destination);
    salida = volumen;
    ruido = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const datos = ruido.getChannelData(0);
    for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
    eco = calle(audio);
    eco.connect(tope);
    llover(audio);
    cargar(audio);
  }
  if (audio.state !== 'running' && !parado) void audio.resume().catch(() => {});
}
for (const gesto of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(gesto, despertar, { capture: true });

export const despierto = () => audio?.state === 'running';

/** Por dónde sacar las voces, si ya puede sonar algo. */
export function altavoz() {
  return audio?.state === 'running' ? { contexto: audio, tope, eco } : undefined;
}

type Muestra = 'tajo' | 'golpe' | 'choque' | 'deshace';
const muestras: Record<Muestra, AudioBuffer[]> = { tajo: [], golpe: [], choque: [], deshace: [] };
const ultima: Partial<Record<Muestra, AudioBuffer>> = {};

function cargar(ctx: AudioContext) {
  for (const cual of Object.keys(muestras) as Muestra[]) {
    for (const n of [1, 2, 3]) {
      void fetch(`${import.meta.env.BASE_URL}sonidos/${cual}-${n}.mp3`)
        .then((r) => r.arrayBuffer())
        .then((datos) => ctx.decodeAudioData(datos))
        .then((audio) => muestras[cual].push(audio))
        .catch(() => {}); // Sin ese, suena el de código.
    }
  }
}

/** Una de las grabaciones, nunca la misma dos veces seguidas; si aún no han llegado, no suena y dice que no. */
function grabado(cual: Muestra, fuerza: number, tono = 1) {
  if (audio?.state !== 'running') return false;
  const suyas = muestras[cual];
  const otras = suyas.length > 1 ? suyas.filter((a) => a !== ultima[cual]) : suyas;
  if (!otras.length) return false;
  const fuente = audio.createBufferSource();
  fuente.buffer = ultima[cual] = otras[Math.floor(Math.random() * otras.length)];
  fuente.playbackRate.value = tono * (0.95 + Math.random() * 0.1);
  const volumen = audio.createGain();
  volumen.gain.value = fuerza;
  fuente.connect(volumen).connect(salida);
  fuente.start();
  return true;
}

/**
 * La lluvia, que no para (30-12-2026): un siseo con sus gotas, hecho una vez y repetido. Va aparte de la música y de los golpes, muy por
 * debajo de todo.
 */
const LLUVIA = { volumen: 0.011, dura: 9, gotas: 260, gordas: 7 };

function llover(ctx: AudioContext) {
  const hz = ctx.sampleRate;
  const largo = hz * LLUVIA.dura;
  const cinta = ctx.createBuffer(2, largo, hz);
  for (let lado = 0; lado < 2; lado++) {
    const datos = cinta.getChannelData(lado);
    const blanco = Float32Array.from({ length: largo }, () => Math.random() * 2 - 1);
    // El siseo: ruido sin lo grave ni lo muy agudo. Se da una vuelta de más para que el final empalme con el principio.
    const [bajo, alto] = [1 - Math.exp((-2 * Math.PI * 500) / hz), 1 - Math.exp((-2 * Math.PI * 5500) / hz)];
    let [grave, suave] = [0, 0];
    for (let i = -hz; i < largo; i++) {
      const v = blanco[(i + largo) % largo];
      grave += bajo * (v - grave);
      suave += alto * (v - grave - suave);
      // Arrecia y afloja un poco, sin que se note dónde se repite.
      if (i >= 0) datos[i] = suave * (0.55 + 0.07 * Math.sin((2 * Math.PI * 2 * i) / largo + lado));
    }
    // Las gotas: muchas diminutas y, de vez en cuando, una que cae cerca.
    const gota = (fuerza: number, dura: number, tono: number) => {
      const desde = Math.floor(Math.random() * largo);
      const giro = (2 * Math.PI * tono) / hz;
      for (let k = 0; k < dura * hz; k++) datos[(desde + k) % largo] += fuerza * Math.exp((-5 * k) / (dura * hz)) * Math.sin(giro * k);
    };
    for (let i = 0; i < LLUVIA.gotas * LLUVIA.dura; i++) gota(0.5 * Math.random() ** 3, 0.002 + 0.004 * Math.random(), 2000 + 5000 * Math.random());
    for (let i = 0; i < LLUVIA.gordas * LLUVIA.dura; i++) gota(0.25 + 0.45 * Math.random() ** 2, 0.008 + 0.012 * Math.random(), 900 + 1700 * Math.random());
  }
  const fuente = ctx.createBufferSource();
  fuente.buffer = cinta;
  fuente.loop = true;
  const volumen = (lluvia = ctx.createGain());
  volumen.gain.value = 0;
  volumen.gain.setTargetAtTime(LLUVIA.volumen / 0.28, ctx.currentTime, 0.8);
  fuente.connect(volumen).connect(ctx.destination);
  fuente.start();
  // Con la pestaña oculta el juego se para; la lluvia, también.
  document.addEventListener('visibilitychange', () => volumen.gain.setTargetAtTime(document.hidden ? 0 : LLUVIA.volumen / 0.28, ctx.currentTime, 0.1));
}

/** Eco de calle: rebota en unas cuantas fachadas y se pierde. */
function calle(ctx: AudioContext) {
  const cola = ctx.createBuffer(2, ctx.sampleRate * 0.9, ctx.sampleRate);
  for (let lado = 0; lado < 2; lado++) {
    const datos = cola.getChannelData(lado);
    for (let i = 0; i < datos.length; i++) datos[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / ctx.sampleRate) * 0.35;
    for (const [cuando, fuerza] of [[0.07, 7.2], [0.13, 4.8], [0.21, 2.8]]) datos[Math.round((cuando + lado * 0.009) * ctx.sampleRate)] += fuerza;
  }
  const rebote = ctx.createConvolver();
  rebote.buffer = cola;
  return rebote;
}

/** Volumen que sube en `sube` segundos y se apaga en `dura`. */
function golpe(ctx: AudioContext, fuerza: number, sube: number, dura: number) {
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(fuerza, t + sube);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  g.connect(salida);
  return g;
}

function soplo(tipo: BiquadFilterType, de: number, a: number, q: number, fuerza: number, sube: number, dura: number) {
  if (audio?.state !== 'running') return;
  const t = audio.currentTime;
  const fuente = audio.createBufferSource();
  const filtro = audio.createBiquadFilter();
  fuente.buffer = ruido;
  filtro.type = tipo;
  filtro.Q.value = q;
  filtro.frequency.setValueAtTime(de, t);
  filtro.frequency.exponentialRampToValueAtTime(a, t + dura);
  fuente.connect(filtro).connect(golpe(audio, fuerza, sube, dura));
  fuente.start(t, Math.random() * 0.5, dura + 0.05);
}

function nota(forma: OscillatorType, de: number, a: number, fuerza: number, dura: number) {
  if (audio?.state !== 'running') return;
  const t = audio.currentTime;
  const tono = audio.createOscillator();
  tono.type = forma;
  tono.frequency.setValueAtTime(de, t);
  tono.frequency.exponentialRampToValueAtTime(a, t + dura);
  tono.connect(golpe(audio, fuerza, 0.002, dura));
  tono.start(t);
  tono.stop(t + dura + 0.05);
}

export function tajo(fuerte: boolean) {
  if (grabado('tajo', fuerte ? 0.75 : 0.5, fuerte ? 0.9 : 1.05)) return;
  soplo('bandpass', fuerte ? 350 : 600, fuerte ? 1900 : 2800, 1.4, fuerte ? 0.6 : 0.4, fuerte ? 0.2 : 0.11, fuerte ? 0.4 : 0.26);
}

export function impacto(fuerte: boolean) {
  if (grabado('golpe', fuerte ? 1.1 : 0.8, fuerte ? 0.92 : 1.05)) return;
  const v = 0.94 + Math.random() * 0.12;
  soplo('lowpass', 5200, 300, 0.7, fuerte ? 1 : 0.75, 0.002, fuerte ? 0.24 : 0.15);
  nota('sine', 170 * v, 42, fuerte ? 1 : 0.7, fuerte ? 0.34 : 0.18);
  for (const f of [2150, 3270, 4720]) nota('triangle', f * v, f * v * 0.985, 0.07, fuerte ? 0.5 : 0.28);
}

/** El golpe que acaba la pelea: la lluvia se aleja, y queda un trueno sordo con el acero sonando muy despacio. */
export function ultimoGolpe(dura: number) {
  if (audio?.state !== 'running') return;
  const t = audio.currentTime;
  lluvia?.gain.setTargetAtTime(LLUVIA.volumen / 0.28 / 5, t, 0.05);
  lluvia?.gain.setTargetAtTime(LLUVIA.volumen / 0.28, t + dura, 0.4);
  grabado('choque', 0.6, 0.45);
  nota('sine', 90, 28, 1.1, dura + 0.4);
  soplo('lowpass', 900, 60, 0.8, 0.8, 0.004, dura);
}

/** Una bota en el suelo mojado; `cerca`, de 0 a 1. */
export function pisada(cerca: number) {
  nota('sine', 95, 40, 0.9 * cerca, 0.22);
  soplo('lowpass', 1100, 160, 0.8, 0.5 * cerca, 0.003, 0.14);
  soplo('highpass', 2600, 4200, 0.7, 0.1 * cerca, 0.01, 0.2);
}

/** Sofi cierra los dientes. */
export function mordisco() {
  soplo('bandpass', 2600, 700, 1.6, 0.42, 0.002, 0.07);
  nota('triangle', 420, 130, 0.22, 0.07);
}

/** El remate por la espalda: sordo, que no se entere nadie. */
export function remate() {
  soplo('bandpass', 1500, 500, 1.4, 0.5, 0.004, 0.12);
  nota('sine', 120, 48, 0.7, 0.2);
}

/** Un golpe contra un muro o una caja; `cerca`, de 0 a 1. */
export function porrazo(cerca: number) {
  const v = 0.9 + Math.random() * 0.2;
  const volumen = 0.25 + 0.75 * cerca;
  soplo('lowpass', 1900, 220, 0.8, volumen, 0.002, 0.16);
  nota('triangle', 210 * v, 85, 0.8 * volumen, 0.16);
}

/** El látigo revienta: un chasquido seco y el golpe en el suelo. */
export function restalla() {
  soplo('highpass', 5200, 1500, 0.8, 0.95, 0.001, 0.09);
  soplo('bandpass', 1500, 320, 0.9, 0.5, 0.004, 0.3);
  nota('triangle', 260, 70, 0.4, 0.12);
}

/** El látigo se enrosca y se tensa. */
export function enrosca() {
  for (const f of [900, 1350, 2100]) nota('triangle', f, f * 1.25, 0.13, 0.3);
  soplo('bandpass', 700, 3600, 2, 0.5, 0.02, 0.32);
}

/** El Patrón cae del salto; `cerca`, de 0 a 1. */
export function estampida(cerca: number) {
  const f = 0.4 + 0.6 * cerca;
  soplo('lowpass', 1400, 60, 0.7, f, 0.003, 0.7);
  nota('sine', 95, 26, f, 0.6);
}

/** El Patrón cambia de fase, y cuando cae. */
export function trueno() {
  nota('sawtooth', 74, 52, 0.4, 1.1);
  nota('sine', 110, 40, 0.8, 1.2);
  soplo('lowpass', 500, 70, 0.8, 0.8, 0.05, 1.3);
}

/** Se le rompe la guardia. */
export function quiebra() {
  for (const f of [310, 520, 830, 1240]) nota('triangle', f * 1.3, f * 0.6, 0.2, 0.7);
  soplo('highpass', 3200, 900, 0.8, 0.6, 0.002, 0.4);
}

/** Xemini se deshace en luz: un soplo que sube y un tintineo que se aleja. */
export function deshace(cerca: number) {
  if (grabado('deshace', 0.9 * cerca)) return;
  soplo('bandpass', 700, 5200, 1.4, 0.5 * cerca, 0.9, 2);
  nota('sine', 110, 330, 0.22 * cerca, 1.6);
  [1320, 1760, 1980, 2640, 2960, 3520].forEach((f, i) => setTimeout(() => nota('sine', f, f * 1.03, 0.07 * cerca, 0.7), 420 + i * 210 + Math.random() * 90));
}

/** El jugador recibe: más sordo que cuando da. */
export function herida(fuerte: boolean) {
  soplo('lowpass', 1500, 160, 0.8, fuerte ? 1 : 0.8, 0.002, fuerte ? 0.3 : 0.2);
  nota('sine', 120, 34, 1, fuerte ? 0.42 : 0.26);
  nota('sawtooth', 210, 70, 0.16, 0.16);
}

/** Teletransporte: una llamarada que se aleja, y llega con un golpe de fuego y aire. */
export function magiaSale() {
  soplo('bandpass', 500, 4200, 1.6, 0.6, 0.06, 0.24);
  soplo('lowpass', 300, 1500, 0.8, 0.7, 0.03, 0.3);
}

export function magiaLlega() {
  soplo('lowpass', 2600, 160, 0.8, 0.7, 0.004, 0.26);
  nota('sine', 150, 55, 0.6, 0.22);
  soplo('bandpass', 1400, 300, 0.7, 0.5, 0.01, 0.4);
}

/** Fuego: prende en la mano, y avisa cuando está cargado del todo. */
export function fuegoCarga(lleno: boolean) {
  soplo('bandpass', lleno ? 900 : 300, lleno ? 2400 : 900, 0.8, lleno ? 0.45 : 0.3, 0.05, lleno ? 0.3 : 0.7);
  if (lleno) for (const f of [784, 1175]) nota('triangle', f, f, 0.14, 0.35);
}

export function fuegoSale(carga: number) {
  soplo('bandpass', 1600, 260, 0.7, 0.55 + 0.35 * carga, 0.03, 0.45);
  nota('sine', 260, 90, 0.35, 0.25);
}

export function fuegoEstalla(carga: number) {
  soplo('lowpass', 2800, 90, 0.7, 0.8 + 0.2 * carga, 0.004, 0.4 + 0.5 * carga);
  nota('sine', 120, 30, 0.8 + 0.2 * carga, 0.35 + 0.35 * carga);
}

/** Dos espadas que se encuentran. */
export function choque(largo: boolean) {
  if (grabado('choque', largo ? 1 : 0.75, largo ? 0.95 : 1.05)) return;
  const v = 0.96 + Math.random() * 0.08;
  for (const [f, fuerza] of [[1240, 0.2], [1870, 0.17], [2790, 0.13], [4180, 0.1], [5630, 0.06]]) nota('triangle', f * v, f * v * 0.992, fuerza, largo ? 1.1 : 0.7);
  soplo('highpass', 6500, 2200, 0.8, 0.9, 0.001, 0.14);
  nota('sine', 190, 60, 0.9, 0.22);
}

/** Las hojas rozan mientras empujan. */
export function roce() {
  const f = 2600 + Math.random() * 1600;
  soplo('bandpass', f, f * 1.25, 5, 0.3, 0.01, 0.09);
}

/** La espada llega al fondo de la funda. */
export function encaja() {
  soplo('bandpass', 3400, 1500, 2, 0.16, 0.002, 0.07);
  nota('triangle', 1480, 1390, 0.05, 0.12);
  nota('sine', 210, 95, 0.16, 0.07);
}

/** Un escudo para el golpe, o se aparta. */
export function escudo(abierto: boolean) {
  for (const f of abierto ? [520, 830, 1310] : [980, 1570, 2480]) nota('triangle', f, f * 0.97, 0.16, abierto ? 0.6 : 0.3);
  soplo('bandpass', 2600, 700, 1.2, abierto ? 0.6 : 0.35, 0.002, abierto ? 0.3 : 0.12);
}

/** La hoja raspa una pared. */
export function muro() {
  for (const f of [1850, 2930]) nota('triangle', f, f * 0.94, 0.09, 0.13);
  soplo('bandpass', 3100, 1500, 2.2, 0.3, 0.002, 0.13);
}

/** Algo de la calle se hace pedazos: madera, barro esmaltado o hierro y cristal. */
export function romper(cual: 'cajas' | 'jarron' | 'farol') {
  const v = 0.92 + Math.random() * 0.16;
  const luego = (n: number, cada: number, hacer: () => void) => { for (let i = 1; i <= n; i++) setTimeout(hacer, i * cada * (0.6 + Math.random() * 0.8)); };
  if (cual === 'cajas') {
    soplo('bandpass', 1500 * v, 420, 0.9, 0.9, 0.001, 0.1);
    nota('triangle', 240 * v, 95, 0.55, 0.09);
    luego(6, 65, () => soplo('bandpass', 700 + Math.random() * 1100, 380, 2.5, 0.28, 0.001, 0.05));
    return;
  }
  const agudo = cual === 'farol';
  soplo('highpass', agudo ? 4200 : 2300, agudo ? 2600 : 1200, 0.7, 0.7, 0.001, agudo ? 0.16 : 0.12);
  nota('sine', 190 * v, 70, 0.4, 0.09);
  luego(agudo ? 9 : 7, 48, () => {
    const f = (agudo ? 3400 : 1500) + Math.random() * (agudo ? 3200 : 1500);
    nota('sine', f, f * 0.985, 0.05, agudo ? 0.16 : 0.07);
    soplo('highpass', f, f * 0.7, 1, 0.12, 0.001, 0.035);
  });
  if (agudo) for (const f of [410, 655]) nota('triangle', f * v, f * v * 0.97, 0.12, 0.4);
}

/** El tiro de un soldado: un golpe de gas seco y el cuerpo del arma. */
export function tiro(cerca: number) {
  if (cerca <= 0) return;
  soplo('highpass', 2600, 700, 0.8, 0.45 * cerca, 0.001, 0.07);
  soplo('lowpass', 900, 160, 0.9, 0.55 * cerca, 0.002, 0.11);
  nota('triangle', 150, 55, 0.35 * cerca, 0.08);
}

/** La espada contra el blindaje. */
export function metal(fuerte: boolean) {
  soplo('bandpass', 3400, 1900, 2.5, fuerte ? 0.6 : 0.35, 0.001, 0.12);
  nota('square', 620 * (0.9 + Math.random() * 0.2), 380, 0.08, fuerte ? 0.16 : 0.08);
}

/** Algo se le rompe por dentro. */
export function averia() {
  soplo('bandpass', 2200, 300, 3, 0.5, 0.005, 0.45);
  nota('sawtooth', 240, 60, 0.12, 0.4);
}

/** Se queda sin corriente. */
export function apagado() {
  soplo('lowpass', 1400, 90, 1.5, 0.5, 0.02, 0.9);
  nota('sawtooth', 130, 30, 0.12, 0.8);
}

/** Los motores, al clavarse. */
export function servo() {
  soplo('bandpass', 700, 1500, 6, 0.35, 0.03, 0.3);
}

export function disparo() {
  nota('sawtooth', 700, 180, 0.14, 0.25);
  soplo('bandpass', 1800, 500, 1.5, 0.35, 0.01, 0.25);
}

export function devuelve() {
  nota('triangle', 900, 2400, 0.3, 0.2);
  for (const f of [1320, 1980]) nota('triangle', f, f, 0.12, 0.4);
}

/** El tiempo se frena. */
export function perfecta() {
  nota('sine', 880, 220, 0.4, 0.7);
  nota('triangle', 1320, 330, 0.2, 0.6);
  soplo('lowpass', 3000, 120, 1.2, 0.5, 0.02, 0.8);
}

export function esquiva() {
  soplo('bandpass', 1500, 420, 0.9, 0.35, 0.05, 0.3);
}

export function caida(fuerza: number) {
  const f = Math.min(1, fuerza / 6);
  soplo('lowpass', 700, 90, 0.7, 0.8 * f, 0.004, 0.22);
  nota('sine', 95, 36, 0.8 * f, 0.24);
}
