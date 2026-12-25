import { Joystick } from './joystick';
import { BOTON, Palancas } from './palancas';

// Teclado, ratón, pantalla táctil y mando de consola. El resto del juego solo lee el estado.
const PIXELES_POR_PASO_DE_ZOOM = 30;

const teclas = new Set<string>();
const joystick = new Joystick();
const palancas = new Palancas();
/** Lo que gira la cámara con la palanca a fondo, en píxeles de arrastre por segundo. */
const GIRO_PALANCA = { x: 560, y: 340 };
let palancaX = 0;
let cambio = 0;
/** Punteros que están moviendo la cámara (ratón o dedos), con su última posición. */
const arrastres = new Map<number, { x: number; y: number; recorrido: number; boton: number; desde: number }>();
/** Lo que se puede mover el ratón, en píxeles, para que siga siendo un clic y no un giro de cámara. */
const TEMBLEQUE = 6;
let giroX = 0;
let giroY = 0;
let zoom = 0;
let salto = false;
let ataque = false;
let esquiva = false;
let fijar = false;
let agachar = false;
/** Magia: un toque corto teletransporta; si se mantiene más que UMBRAL (milisegundos), carga el fuego, que sale al soltar. */
let magiaDesde: number | undefined;
let magiaToque = false;
let magiaSuelta = false;
const UMBRAL = 200;
const cargaFuego = () => magiaDesde !== undefined && performance.now() - magiaDesde >= UMBRAL;
const pulsarMagia = () => (magiaDesde = performance.now());
const soltarMagia = () => {
  if (magiaDesde === undefined) return;
  if (cargaFuego()) magiaSuelta = true;
  else magiaToque = true;
  magiaDesde = undefined;
};
/** Toque corto en la pantalla, sin arrastrar: sirve para señalar a un enemigo. */
let toque: { x: number; y: number } | undefined;
const TOQUE = { recorrido: 12, dura: 300 };
/** Cuándo se empezó a mantener pulsado atacar, y cuánto hay que aguantar para lanzar, en milisegundos. */
let mantiene: number | undefined;
const AGUANTE = 230;
let lanzado = false;
const mantener = () => {
  mantiene = performance.now();
  lanzado = false;
};
const dejar = () => (mantiene = undefined);

const pulsada = (...codigos: string[]) => (codigos.some((c) => teclas.has(c)) ? 1 : 0);

function separacionDedos() {
  const [a, b] = [...arrastres.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function moverArrastre(e: PointerEvent) {
  const punto = arrastres.get(e.pointerId);
  if (!punto) return;
  const pellizco = arrastres.size === 2;
  const antes = pellizco ? separacionDedos() : 0;
  const dx = e.clientX - punto.x;
  const dy = e.clientY - punto.y;
  punto.recorrido += Math.abs(dx) + Math.abs(dy);
  if (punto.boton === 0 && punto.recorrido >= TEMBLEQUE) dejar();
  punto.x = e.clientX;
  punto.y = e.clientY;
  if (pellizco) {
    zoom += (antes - separacionDedos()) / PIXELES_POR_PASO_DE_ZOOM;
  } else {
    giroX += dx;
    giroY += dy;
  }
}

const DIBUJOS = {
  saltar: '<path d="M12 20V5M5.5 11.5 12 5l6.5 6.5"/>',
  atacar: '<path d="M20 4 9.5 14.5M20 4l-1 4-8 8M20 4l-4 1-8 8M6 12l6 6M9 15l-5 5"/>',
  esquivar: '<path d="M4 7h9M2.5 12h8M4 17h9M14 6l6 6-6 6"/>',
  fijar: '<circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  agachar: '<path d="M12 3v9M7.5 8 12 12.5 16.5 8M4 20v-3.5h16V20"/>',
  magia: '<path d="M12 2.5 14 10l7.5 2-7.5 2-2 7.5-2-7.5L2.5 12 10 10z"/>',
};

/** Botón redondo para pantallas táctiles; actúa al tocarlo, sin esperar a que se suelte. */
function ponerBoton(clase: keyof typeof DIBUJOS, texto: string, pulsar: () => void, soltar?: () => void) {
  const boton = document.createElement('div');
  boton.className = `boton ${clase}`;
  boton.innerHTML = `<svg viewBox="0 0 24 24">${DIBUJOS[clase]}</svg><span>${texto}</span>`;
  // El aro que se llena al mantener pulsado.
  if (clase === 'magia') boton.insertAdjacentHTML('beforeend', '<svg class="aro" viewBox="0 0 80 80"><circle cx="40" cy="40" r="36"/><circle cx="40" cy="40" r="36" pathLength="1"/></svg>');
  document.body.appendChild(boton);
  boton.addEventListener('contextmenu', (e) => e.preventDefault());
  boton.addEventListener('pointerdown', (e) => {
    boton.setPointerCapture(e.pointerId);
    boton.classList.add('activo');
    pulsar();
  });
  boton.addEventListener('lostpointercapture', () => {
    boton.classList.remove('activo');
    soltar?.();
  });
}

/**
 * El iPhone amplía la página con dos toques seguidos o al pellizcar, aunque se le pida que no en la
 * cabecera y en los estilos. Se anulan esos gestos; los del juego siguen llegando como punteros.
 */
function impedirAmpliar() {
  for (const gesto of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'dblclick']) {
    document.addEventListener(gesto, (e) => e.cancelable && e.preventDefault(), { passive: false });
  }
}

/**
 * El joystick no se fía de los avisos de «dedo levantado», que en el iPhone a veces se pierden y lo dejaban
 * pillado: cada evento táctil trae la lista de dedos que hay de verdad en la pantalla, y manda esa lista.
 */
const enMagia = ({ target }: Touch) => target instanceof Element && target.closest('.magia') !== null;

function seguirDedos(lienzo: HTMLCanvasElement) {
  const revisar = (e: TouchEvent) => {
    const dedos = [...e.touches];
    if (e.type === 'touchstart') {
      const pulgar = [...e.changedTouches].find((d) => d.target === lienzo && joystick.alcanza(d.clientX, d.clientY));
      if (pulgar) joystick.empezar(pulgar.identifier, pulgar.clientX, pulgar.clientY);
    }
    const pulgar = dedos.find((d) => joystick.esDedo(d.identifier));
    if (pulgar) joystick.mover(pulgar.clientX, pulgar.clientY);
    else joystick.soltar();
    // Lo mismo con el botón de magia: si ya no hay ningún dedo en él, se ha soltado.
    if (e.type !== 'touchstart' && [...e.changedTouches].some(enMagia) && !dedos.some(enMagia)) soltarMagia();
    // Sin dedos en la pantalla, tampoco puede quedar ninguno moviendo la cámara ni manteniendo atacar.
    if (dedos.length > 0) return;
    for (const [id, { boton }] of arrastres) if (boton === -1) arrastres.delete(id);
    dejar();
    if (e.type !== 'touchstart') soltarMagia();
  };
  for (const tipo of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) window.addEventListener(tipo, revisar, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => document.hidden && joystick.soltar());
}

export function iniciarEntrada(lienzo: HTMLCanvasElement) {
  impedirAmpliar();
  seguirDedos(lienzo);
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) salto = true;
    }
    if (e.code === 'KeyJ' && !e.repeat) {
      ataque = true;
      mantener();
    }
    if (e.code === 'KeyL' && !e.repeat) pulsarMagia();
    if (e.code === 'KeyQ' && !e.repeat) fijar = true;
    if (e.code === 'KeyC' && !e.repeat) agachar = true;
    if (e.code === 'KeyK' && !e.repeat) esquiva = true;
    teclas.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    teclas.delete(e.code);
    if (e.code === 'KeyJ') dejar();
    if (e.code === 'KeyL') soltarMagia();
  });
  window.addEventListener('blur', () => {
    teclas.clear();
    magiaDesde = undefined;
    dejar();
    arrastres.clear();
    joystick.soltar();
  });

  lienzo.addEventListener('contextmenu', (e) => e.preventDefault());

  ponerBoton('saltar', 'Saltar', () => (salto = true));
  const atacar = () => {
    ataque = true;
    mantener();
  };
  ponerBoton('atacar', 'Atacar', atacar, dejar);
  ponerBoton('magia', 'Magia', pulsarMagia, soltarMagia);
  ponerBoton('fijar', 'Fijar', () => (fijar = true));
  ponerBoton('agachar', 'Agachar', () => (agachar = true));
  ponerBoton('esquivar', 'Esquivar', () => (esquiva = true));

  lienzo.addEventListener('pointerdown', (e) => {
    lienzo.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse' && e.button === 0) mantener();
    // Solo se anda desde el círculo; en el resto de la pantalla, los dedos mueven la cámara.
    if (e.pointerType !== 'touch' || !joystick.alcanza(e.clientX, e.clientY)) {
      arrastres.set(e.pointerId, { x: e.clientX, y: e.clientY, recorrido: 0, boton: e.pointerType === 'mouse' ? e.button : -1, desde: performance.now() });
    }
  });
  lienzo.addEventListener('pointermove', (e) => {
    moverArrastre(e);
  });
  lienzo.addEventListener('pointerup', (e) => {
    const punto = arrastres.get(e.pointerId);
    if (punto?.boton === 0) dejar();
    if (punto?.boton === -1 && arrastres.size === 1 && punto.recorrido < TOQUE.recorrido && performance.now() - punto.desde < TOQUE.dura) {
      toque = { x: e.clientX, y: e.clientY };
    }
    if (!punto || punto.recorrido >= TEMBLEQUE) return;
    if (punto.boton === 0 && !lanzado) ataque = true;
    if (punto.boton === 2) esquiva = true;
  });
  // Se dispara al soltar y también si el sistema cancela el gesto.
  lienzo.addEventListener('lostpointercapture', (e) => {
    arrastres.delete(e.pointerId);
  });
  lienzo.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom += Math.sign(e.deltaY);
    },
    { passive: false },
  );
}

/**
 * Lee el mando de consola; hay que llamarlo en cada fotograma. Si no se está jugando (portada, ajustes, final), sus botones no
 * llegan al juego: devuelve los recién apretados para que decida quien esté en pantalla.
 */
export function leerPalancas(dt: number, jugando: boolean) {
  const { nuevos, sueltos } = palancas.sondear();
  if (!jugando) {
    if (sueltos.includes(BOTON.cuadrado)) dejar();
    if (sueltos.includes(BOTON.triangulo)) magiaDesde = undefined;
    return nuevos;
  }
  palancaX += palancas.miraX * GIRO_PALANCA.x * dt;
  giroY += palancas.miraY * GIRO_PALANCA.y * dt;
  cambio ||= palancas.cambio;
  for (const boton of nuevos) {
    if (boton === BOTON.equis) salto = true;
    if (boton === BOTON.circulo) esquiva = true;
    if (boton === BOTON.r1) fijar = true;
    if (boton === BOTON.l1) agachar = true;
    if (boton === BOTON.triangulo) pulsarMagia();
    if (boton === BOTON.cuadrado) {
      ataque = true;
      mantener();
    }
  }
  if (sueltos.includes(BOTON.cuadrado)) dejar();
  if (sueltos.includes(BOTON.triangulo)) soltarMagia();
  return nuevos;
}

/** Hace vibrar el mando, si se está usando. */
export const vibrarMando = (fuerza: number, dura: number) => palancas.vibrar(Math.min(1, fuerza), dura);

/** Dirección pedida: `lado` positivo es derecha y `frente` positivo es adelante. */
export function leerMovimiento() {
  return {
    lado: pulsada('KeyD', 'ArrowRight') - pulsada('KeyA', 'ArrowLeft') + joystick.lado + palancas.lado,
    frente: pulsada('KeyW', 'ArrowUp') - pulsada('KeyS', 'ArrowDown') + joystick.frente + palancas.frente,
    deprisa: pulsada('ShiftLeft', 'ShiftRight') === 1 || joystick.aTope || palancas.aTope,
  };
}

/** Si se ha pedido saltar desde la última lectura. */
export function leerSalto() {
  const pedido = salto;
  salto = false;
  return pedido;
}

/** Si se ha pedido atacar desde la última lectura. */
export function leerAtaque() {
  const pedido = ataque;
  ataque = false;
  return pedido;
}

/** Si se ha mantenido pulsado atacar lo bastante; solo lo dice una vez. */
export function leerLanzar() {
  if (mantiene === undefined || performance.now() - mantiene < AGUANTE) return false;
  dejar();
  lanzado = true;
  return true;
}

/** Dónde se ha tocado la pantalla desde la última lectura, si se ha tocado. */
export function leerToque() {
  const sitio = toque;
  toque = undefined;
  return sitio;
}

/** Si se ha pedido fijar o soltar a un enemigo. */
export function leerFijar() {
  const pedido = fijar;
  fijar = false;
  return pedido;
}

/** Si se ha pedido agacharse o levantarse. */
export function leerAgachar() {
  const pedido = agachar;
  agachar = false;
  return pedido;
}

/** Botón de magia: si ha sido un toque corto, si se está cargando el fuego y si se acaba de soltar para lanzarlo. */
export function leerMagia() {
  const lectura = { toque: magiaToque, carga: cargaFuego(), suelta: magiaSuelta };
  magiaToque = magiaSuelta = false;
  return lectura;
}

/** Si se ha pedido esquivar desde la última lectura. */
export function leerEsquiva() {
  const pedido = esquiva;
  esquiva = false;
  return pedido;
}

/** Giro y zoom acumulados desde la última lectura. El giro lateral de la palanca va aparte: con un enemigo fijado, lo que vale es `cambio`. */
export function leerCamara() {
  const lectura = { giroX, giroY, zoom, palancaX, cambio };
  giroX = giroY = zoom = palancaX = cambio = 0;
  return lectura;
}
