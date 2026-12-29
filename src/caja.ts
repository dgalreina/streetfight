/**
 * La caja negra, como la de palacio-zhou: manda al servidor, sobre la marcha, por dónde va el juego. Si el móvil lo cierra de golpe,
 * lo último que mandó dice dónde fue; y si se queda congelado, lo cuenta un vigilante que va aparte. Solo datos técnicos.
 */
declare const __VERSION__: string;

const SERVIDOR: string = import.meta.env.VITE_MANDO ?? (new URLSearchParams(location.search).has('registros') ? new URL('/api/mando', location.href).href : '');
/** Cada cuánto manda, en segundos: cargando, en los primeros minutos de juego y después. */
const CADA = { cargando: 3, estreno: 4, jugando: 30 };
const ESTRENO = 240;
/** Lo más que manda en una visita. */
const TOPE = 500;
/** Un fotograma más largo que esto, en segundos, es un parón. */
const PARON = 0.25;
/** Sin noticias del juego durante estos milisegundos, el vigilante lo da por congelado. */
const CONGELADO = 4000;

const visita = Math.random().toString(36).slice(2, 10);
const memoria = { texturas: 0, mallas: 0, pico: 0 };
let programas = 0;
let jugando = false;
let grafica = '';
let contar: () => string = () => '';
let apuntes: string[] = [];
let n = 0;
let ultimo = 0;
let abiertoA = 0;
let fotogramas = 0;
let tiempo = 0;
let peor = 0;
let vigilante: Worker | undefined;

const ahora = () => performance.now() / 1000;
const redondo = (x: number, cifras = 10) => Math.round(x * cifras) / cifras;
const megas = (bytes: number) => Math.round(bytes / 1e6);

/** Un renglón para el próximo envío. */
export function apuntar(texto: string) {
  apuntes.push(`${redondo(ahora())} ${texto}`);
  if (apuntes.length > 60) apuntes.shift();
}

const registro = (motivo: string) => ({
  visita,
  n: n++,
  motivo,
  version: __VERSION__,
  momento: jugando ? 'jugando' : 'cargando',
  s: redondo(ahora()),
  donde: contar(),
  grafica,
  programas,
  texturas: megas(memoria.texturas),
  mallas: megas(memoria.mallas),
  pico: megas(memoria.pico),
  fps: tiempo > 0 ? Math.round(fotogramas / tiempo) : 0,
  parada: redondo(peor, 100),
});

export function mandar(motivo: string) {
  if (!SERVIDOR || n > TOPE) return;
  ultimo = ahora();
  const cuerpo = {
    ...registro(motivo),
    renglones: apuntes,
    // No cambian: con una vez basta.
    ...(n === 1 && { aparato: navigator.userAgent, pantalla: `${innerWidth}x${innerHeight}@${devicePixelRatio}` }),
  };
  apuntes = [];
  fotogramas = tiempo = peor = 0;
  fetch(SERVIDOR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ registro: cuerpo }), keepalive: true }).catch(() => {});
}

/** En cada fotograma, con lo que ha tardado de verdad. */
export function fotograma(dt: number) {
  fotogramas++;
  tiempo += dt;
  peor = Math.max(peor, dt);
  if (jugando && dt > PARON) apuntar(`parón de ${redondo(dt, 100)} s: ${contar()}`);
}

/** Ya se juega. */
export function abrirCaja() {
  jugando = true;
  abiertoA = ahora();
  mandar('ya se juega');
}

/** Quién dice por dónde va: la carga y, después, la pelea. */
export const contarPor = (como: () => string) => void (contar = como);

/** Lo que ocupa un punto de cada clase, en bytes; las demás, 4. */
const PUNTO: Record<string, number> = { r8unorm: 1, rg8unorm: 2, rgba16float: 8, rg32float: 8, rgba32float: 16 };
for (const f of ['astc-4x4', 'bc7-rgba', 'etc2-rgba8']) PUNTO[`${f}-unorm`] = PUNTO[`${f}-unorm-srgb`] = PUNTO[`${f}unorm`] = PUNTO[`${f}unorm-srgb`] = 1;

/** Cuenta lo que se le pide a la gráfica: memoria y programas. No cambia cómo se pide. */
export function vigilarGrafica(aparato: GPUDevice | undefined) {
  grafica = aparato ? 'WebGPU' : 'WebGL';
  if (!aparato) return;
  const meter = <T extends { destroy(): void }>(cosa: T, clase: 'texturas' | 'mallas', bytes: number) => {
    memoria[clase] += bytes;
    memoria.pico = Math.max(memoria.pico, memoria.texturas + memoria.mallas);
    const soltar = cosa.destroy;
    let suelta = false;
    cosa.destroy = () => {
      if (!suelta) memoria[clase] -= bytes;
      suelta = true;
      soltar.call(cosa);
    };
    return cosa;
  };
  const textura = aparato.createTexture;
  aparato.createTexture = (receta) => {
    const cosa = textura.call(aparato, receta);
    let puntos = 0;
    for (let i = 0; i < cosa.mipLevelCount; i++) puntos += Math.max(1, cosa.width >> i) * Math.max(1, cosa.height >> i);
    return meter(cosa, 'texturas', puntos * cosa.depthOrArrayLayers * cosa.sampleCount * (PUNTO[cosa.format] ?? 4));
  };
  const deposito = aparato.createBuffer;
  aparato.createBuffer = (receta) => meter(deposito.call(aparato, receta), 'mallas', receta.size);
  const nombre = (receta: { label?: string }) => receta.label?.replace(/^(render|compute)Pipeline_/, '').replace(/_\d+$/, '') || 'sin nombre';
  const nuevo = (receta: { label?: string }) => {
    programas++;
    if (jugando) apuntar(`programa nuevo jugando: ${nombre(receta)}`);
  };
  const { createRenderPipeline, createRenderPipelineAsync } = aparato;
  aparato.createRenderPipeline = (receta) => (nuevo(receta), createRenderPipeline.call(aparato, receta));
  aparato.createRenderPipelineAsync = (receta) => (nuevo(receta), createRenderPipelineAsync.call(aparato, receta));
  void aparato.lost.then(({ message, reason }) => mandar(`la gráfica se ha caído: ${message || reason}`));
}

/** Va en otro hilo: si el juego deja de dar señales, manda lo último que supo de él. */
const VIGILA = `let ultimo, cuando = 0, dicho = false, oculto = false;
onmessage = ({ data }) => {
  if (data.oculto !== undefined) { oculto = data.oculto; cuando = Date.now(); return; }
  if (dicho) enviar({ ...data, motivo: 'vuelve de estar congelado ' + Math.round((Date.now() - cuando) / 100) / 10 + ' s' });
  ultimo = data; cuando = Date.now(); dicho = false;
};
const enviar = (registro) => fetch(SERVIDOR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ registro }) }).catch(() => {});
setInterval(() => {
  if (!ultimo || oculto || dicho || Date.now() - cuando < ${CONGELADO}) return;
  dicho = true;
  enviar({ ...ultimo, motivo: 'CONGELADO' });
}, 500);`;

export function encenderCaja() {
  if (!SERVIDOR) return;
  mandar('abre');
  try {
    vigilante = new Worker(URL.createObjectURL(new Blob([VIGILA.replace('SERVIDOR', JSON.stringify(SERVIDOR))], { type: 'text/javascript' })));
  } catch {
    // Sin vigilante, queda lo último que se mandó.
  }
  setInterval(() => {
    if (document.hidden) return;
    const antes = n;
    vigilante?.postMessage({ ...registro(''), renglones: apuntes });
    n = antes;
    const cada = !jugando ? CADA.cargando : ahora() - abiertoA < ESTRENO ? CADA.estreno : CADA.jugando;
    if (ahora() - ultimo >= cada) mandar('sigue');
  }, 500);
  document.addEventListener('visibilitychange', () => {
    vigilante?.postMessage({ oculto: document.hidden });
    mandar(document.hidden ? 'se esconde' : 'vuelve');
  });
  // Si se cierra bien, se sabe: lo que acabe sin esto es que lo ha matado el aparato.
  window.addEventListener('pagehide', () => mandar('se cierra bien'));
  let fallos = 0;
  const fallo = (error: unknown) => ++fallos <= 5 && mandar(`fallo: ${error instanceof Error ? `${error.name}: ${error.message} ${error.stack?.split('\n').slice(0, 3).join(' < ') ?? ''}` : String(error)}`.slice(0, 390));
  window.addEventListener('error', (e) => fallo(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => fallo(e.reason));
}
