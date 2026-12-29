/** Sonidos hechos por código, sin archivos. El navegador no deja sonar nada hasta el primer toque. */
let audio: AudioContext | undefined;
let salida: AudioNode;
let ruido: AudioBuffer;
let tope: AudioNode;
let eco: AudioNode;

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
  }
  if (audio.state !== 'running') void audio.resume().catch(() => {});
}
for (const gesto of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(gesto, despertar, { capture: true });

export const despierto = () => audio?.state === 'running';

/** Por dónde sacar las voces, si ya puede sonar algo. */
export function altavoz() {
  return audio?.state === 'running' ? { contexto: audio, tope, eco } : undefined;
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
  soplo('bandpass', fuerte ? 350 : 600, fuerte ? 1900 : 2800, 1.4, fuerte ? 0.6 : 0.4, fuerte ? 0.2 : 0.11, fuerte ? 0.4 : 0.26);
}

export function impacto(fuerte: boolean) {
  const v = 0.94 + Math.random() * 0.12;
  soplo('lowpass', 5200, 300, 0.7, fuerte ? 1 : 0.75, 0.002, fuerte ? 0.24 : 0.15);
  nota('sine', 170 * v, 42, fuerte ? 1 : 0.7, fuerte ? 0.34 : 0.18);
  for (const f of [2150, 3270, 4720]) nota('triangle', f * v, f * v * 0.985, 0.07, fuerte ? 0.5 : 0.28);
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

/** La espada del enemigo brilla: va a cortar. */
export function aviso() {
  nota('sine', 1760, 1720, 0.2, 0.3);
  nota('sine', 2640, 2600, 0.12, 0.22);
}

/** Lo han descubierto. */
export function descubierto() {
  nota('triangle', 520, 880, 0.3, 0.12);
  nota('triangle', 880, 1240, 0.26, 0.28);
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

/** Sube la nota de estilo: más agudo cuanto mejor. */
export function subir(cual: number) {
  const f = 392 * 2 ** (cual / 6);
  nota('triangle', f, f, 0.22, 0.22);
  nota('triangle', f * 1.5, f * 1.5, 0.16, 0.34);
}

export function esquiva() {
  soplo('bandpass', 1500, 420, 0.9, 0.35, 0.05, 0.3);
}

export function caida(fuerza: number) {
  const f = Math.min(1, fuerza / 6);
  soplo('lowpass', 700, 90, 0.7, 0.8 * f, 0.004, 0.22);
  nota('sine', 95, 36, 0.8 * f, 0.24);
}
