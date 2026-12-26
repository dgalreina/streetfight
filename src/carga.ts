/**
 * La pantalla de carga: baja el protagonista diciendo por qué tanto por ciento va y, si algo falla, lo enseña en vez de quedarse parada.
 * Está puesta en index.html, para que se vea antes de que llegue el juego.
 */

/** Lo que pesa el protagonista: lo apunta vite.config.ts, porque el servidor no siempre lo dice. */
declare const __PESO__: number;
/** Parte de la barra que se lleva la descarga. */
const DESCARGA = 0.85;
/** Sin recibir nada durante estos milisegundos, se vuelve a pedir. */
const SILENCIO = 20_000;
const INTENTOS = 3;

const $ = (id: string) => document.getElementById(id)!;
const barra = $('barra') as HTMLProgressElement;
let abierta = false;
let seguir: () => void = () => {};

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
  $('mensaje').textContent = sinEl ? 'No se ha podido descargar el protagonista. Comprueba la conexión.' : 'Algo ha fallado al abrir el juego.';
  $('tecnico').textContent = String(error);
  $('sin-el').hidden = !sinEl;
  $('fallo').hidden = false;
  return new Promise<void>((sigue) => (seguir = sigue));
}

/** Quita la pantalla: ya se puede jugar. */
export function abrir() {
  abierta = true;
  avanzar(1, '');
  $('carga').classList.add('abierta');
  setTimeout(() => $('carga').remove(), 600);
}

const megas = (bytes: number) => (bytes / 1e6).toFixed(1).replace('.', ',');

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
  for (let intento = 1; ; intento++) {
    try {
      return await intentar(url);
    } catch (error) {
      if (intento === INTENTOS) throw error;
      await new Promise((sigue) => setTimeout(sigue, 1000 * intento));
    }
  }
}

window.addEventListener('error', (e) => e.message && fallar(e.message));
window.addEventListener('unhandledrejection', (e) => fallar(e.reason));
$('reintentar').onclick = () => location.reload();
$('sin-el').onclick = () => {
  $('fallo').hidden = true;
  seguir();
};
