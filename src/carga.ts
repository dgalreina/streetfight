/**
 * La pantalla de carga: baja el protagonista diciendo por qué tanto por ciento va y, si algo falla, lo enseña en vez de quedarse parada.
 * Está puesta en index.html, para que se vea antes de que llegue el juego.
 */

import { abrirCaja, apuntar as aLaCaja, contarPor, encenderCaja } from './caja';

/** Lo que pesa el protagonista: lo apunta vite.config.ts, porque el servidor no siempre lo dice. */
declare const __PESO__: number;
/** Parte de la barra que se lleva la descarga. */
const DESCARGA = 0.4;
/** Sin recibir nada durante estos milisegundos, se vuelve a pedir. */
const SILENCIO = 20_000;
const INTENTOS = 3;
/** Con el mismo paso durante estos segundos, ofrece volver a empezar: lo ya preparado suele quedarse guardado. */
const MUCHO = 60;
/** Renglones del registro que se ven. */
const RENGLONES = 16;
/** Dónde queda apuntado por dónde iba, por si hay que matar la aplicación. */
const GUARDADO = 'streetfight-carga';

const $ = (id: string) => document.getElementById(id)!;
const barra = $('barra') as HTMLProgressElement;
let abierta = false;
/** Lo que ha tardado en cargar, en segundos desde que se pidió la página, y cuánto de eso fue bajar los personajes. Lo enseña medidas.ts. */
export const tardanza = { total: 0, descarga: 0, megas: 0, guardado: false, pasos: [] as [string, number][], programas: [] as [string, number][], fallos: [] as string[] };
let ultimo = 0;

/** Apunta un paso de la carga, con lo que ha pasado desde el anterior: lo que en un ordenador es un momento, en un móvil puede ser un minuto. */
export function paso(nombre: string) {
  const ahora = performance.now() / 1000;
  tardanza.pasos.push([nombre, ahora - ultimo]);
  anotar(`— ${nombre}`, ahora - ultimo);
  ultimo = ahora;
}
let seguir: () => void = () => {};

// Provisional, mientras se busca por qué en el iPhone tarda minutos la primera vez: reloj, registro y dónde se quedó la vez anterior.
const conComa = (s: number) => `${s.toFixed(1).replace('.', ',')} s`;
const renglones: string[] = [];
/** Lo que no debe perderse al correr la lista: los fallos y dónde se quedó la vez anterior. */
const fijos: string[] = [];
let actual = 'Abriendo';
let desdeActual = 0;

/** Añade un renglón al registro, con lo que ha tardado si se sabe. */
export function anotar(texto: string, s?: number) {
  if (abierta) return;
  aLaCaja(`${texto}${s === undefined ? '' : ` · ${conComa(s)}`}`);
  renglones.push(`${conComa(performance.now() / 1000).padStart(7)}  ${texto}${s === undefined ? '' : ` · ${conComa(s)}`}`);
  $('registro').textContent = renglones.slice(-RENGLONES).join('\n');
}

function fijar(texto: string) {
  if (abierta || fijos.includes(texto)) return;
  fijos.push(texto);
  $('avisos').textContent = fijos.slice(0, 4).join('\n');
}

function apuntarFallo(cosas: unknown[]) {
  const texto = cosas.map(String).join(' ').slice(0, 220);
  aLaCaja(`ERROR: ${texto}`);
  if (!abierta) tardanza.fallos.push(texto);
  fijar(`ERROR: ${texto}`);
}

/** Dice qué está haciendo ahora, con su propio reloj. */
export function empezarA(que: string) {
  actual = que;
  desdeActual = performance.now();
  apuntarSitio();
}

function apuntarSitio() {
  try {
    localStorage.setItem(GUARDADO, `${actual}, a los ${conComa(performance.now() / 1000)}`);
  } catch {
    // Sin almacén, no se recuerda.
  }
}

try {
  const quedo = localStorage.getItem(GUARDADO);
  if (quedo) fijar(`La vez anterior no acabó: ${quedo}`);
} catch {
  // Sin almacén, no se sabe.
}

contarPor(() => `${actual}, desde hace ${conComa((performance.now() - desdeActual) / 1000)}`);
encenderCaja();

let latido = performance.now();
let segundo = 0;
const reloj = setInterval(() => {
  const ahora = performance.now();
  if (ahora - latido > 1500) anotar('El juego ha estado parado', (ahora - latido) / 1000);
  latido = ahora;
  const lleva = (ahora - desdeActual) / 1000;
  $('reloj').textContent = conComa(ahora / 1000);
  $('ahora').textContent = `${actual} · ${conComa(lleva)}`;
  $('otra-vez').hidden = lleva < MUCHO;
  if (ahora - segundo < 1000) return;
  segundo = ahora;
  apuntarSitio();
}, 100);
document.addEventListener('visibilitychange', () => anotar(document.hidden ? 'Has salido del juego' : 'Has vuelto al juego'));

// Three.js cuenta sus fallos por la consola, que en un móvil no se ve.
const consola = console.error;
console.error = (...cosas: unknown[]) => {
  consola(...cosas);
  apuntarFallo(cosas);
};

/** Avanza la barra, que nunca va hacia atrás. */
export function avanzar(hasta: number, detalle: string) {
  barra.value = Math.max(barra.value, hasta);
  $('tanto').textContent = `${Math.floor(barra.value * 100)} %`;
  $('detalle').textContent = detalle;
}

/** Enseña el fallo. Con `sinEl` se puede jugar aun así, con el muñeco: acaba cuando lo elige. */
export function fallar(error: unknown, sinEl = false) {
  console.warn('Al cargar:', error);
  if (abierta) return Promise.resolve();
  apuntarFallo([error]);
  $('mensaje').textContent = sinEl ? 'No se ha podido descargar el protagonista. Comprueba la conexión.' : 'Algo ha fallado al abrir el juego.';
  $('tecnico').textContent = String(error);
  $('sin-el').hidden = !sinEl;
  $('fallo').hidden = false;
  return new Promise<void>((sigue) => (seguir = sigue));
}

/** Quita la pantalla: ya se puede jugar. */
export function abrir() {
  abierta = true;
  tardanza.total = performance.now() / 1000;
  abrirCaja();
  clearInterval(reloj);
  console.error = consola;
  try {
    localStorage.removeItem(GUARDADO);
  } catch {
    // Sin almacén, no había nada.
  }
  avanzar(1, '');
  $('carga').classList.add('abierta');
  setTimeout(() => $('carga').remove(), 600);
}

const megas = (bytes: number) => (bytes / 1e6).toFixed(1).replace('.', ',');

/** Apunta lo bajado. Si no ha venido nada por la red, es que el aparato ya lo tenía guardado de otra vez. */
function apuntar(url: string, desde: number, bytes: number) {
  tardanza.descarga = Math.max(tardanza.descarga, (performance.now() - desde) / 1000);
  tardanza.megas += bytes / 1e6;
  const red = performance.getEntriesByName(new URL(url, location.href).href).at(-1) as PerformanceResourceTiming | undefined;
  if (bytes / 1e6 > 5) tardanza.guardado = !!red && red.transferSize < bytes / 10 && red.encodedBodySize > 0;
}

async function intentar(url: string) {
  const corte = new AbortController();
  let silencio = 0;
  const escuchar = () => {
    clearTimeout(silencio);
    silencio = window.setTimeout(() => corte.abort(), SILENCIO);
  };
  try {
    escuchar();
    const respuesta = await fetch(url, { signal: corte.signal });
    if (!respuesta.ok || !respuesta.body) throw new Error(`el servidor responde ${respuesta.status}`);
    const lector = respuesta.body.getReader();
    const trozos: Uint8Array<ArrayBuffer>[] = [];
    let llevo = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      escuchar();
      trozos.push(value);
      llevo += value.length;
      avanzar(DESCARGA * Math.min(llevo / __PESO__, 1), `${megas(llevo)} de ${megas(Math.max(llevo, __PESO__))} MB`);
    }
    return await new Blob(trozos).arrayBuffer();
  } finally {
    clearTimeout(silencio);
  }
}

/** Lo descarga, volviendo a pedirlo si se corta. */
export async function bajar(url: string): Promise<ArrayBuffer> {
  const desde = performance.now();
  const nombre = url.split('/').at(-1)!;
  empezarA(`Bajando ${nombre}`);
  for (let intento = 1; ; intento++) {
    try {
      const datos = await intentar(url);
      apuntar(url, desde, datos.byteLength);
      anotar(`Bajado ${nombre}, ${megas(datos.byteLength)} MB`, (performance.now() - desde) / 1000);
      return datos;
    } catch (error) {
      anotar(`Se ha cortado ${nombre} (intento ${intento}): ${String(error)}`);
      if (intento === INTENTOS) throw error;
      await new Promise((sigue) => setTimeout(sigue, 1000 * intento));
    }
  }
}

window.addEventListener('error', (e) => e.message && fallar(e.message));
window.addEventListener('unhandledrejection', (e) => fallar(e.reason));
$('reintentar').onclick = $('otra-vez').onclick = () => location.reload();
$('sin-el').onclick = () => {
  $('fallo').hidden = true;
  seguir();
};
