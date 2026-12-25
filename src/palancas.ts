/** Mando de consola (PS5, Xbox…). El navegador no avisa de sus botones: hay que preguntarle en cada fotograma. */

/** Número de cada botón, con los nombres de PlayStation. */
export const BOTON = { equis: 0, circulo: 1, cuadrado: 2, triangulo: 3, l1: 4, r1: 5, options: 9 };
/** Lo que baila una palanca sin tocarla, y desde dónde cuenta como a tope. */
const ZONA_MUERTA = 0.16;
const A_TOPE = 0.92;
/** Golpe de palanca para cambiar de enemigo, y cuánto hay que devolverla para poder repetir. */
const CAMBIO = { salta: 0.65, vuelve: 0.35 };

/** Quita la zona muerta sin dar un salto al salir de ella. */
function limpiar(x = 0, y = 0) {
  const largo = Math.hypot(x, y);
  if (largo < ZONA_MUERTA) return { x: 0, y: 0, largo: 0 };
  const util = Math.min(1, (largo - ZONA_MUERTA) / (1 - ZONA_MUERTA));
  return { x: (x / largo) * util, y: (y / largo) * util, largo };
}

export class Palancas {
  /** Andar, de -1 a 1; `frente` positivo es hacia arriba. */
  lado = 0;
  frente = 0;
  aTope = false;
  /** Cámara, de -1 a 1; `miraY` positivo es hacia abajo. */
  miraX = 0;
  miraY = 0;
  /** -1 o 1 en el fotograma en que se da un golpe de palanca a ese lado. */
  cambio = 0;
  /** Si lo último que se ha tocado es el mando. */
  enUso = false;
  private cual = -1;
  private apretados = new Set<number>();
  private armado = true;

  constructor() {
    // Al volver a la pantalla táctil, reaparecen sus botones.
    window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && this.usar(false), { capture: true });
    window.addEventListener('keydown', () => this.usar(false), { capture: true });
  }

  /** Lee el mando y dice qué botones se acaban de apretar y de soltar. */
  sondear() {
    const mandos = navigator.getGamepads?.().filter((m) => m?.connected && m.mapping === 'standard') ?? [];
    // Puede haber varios (Windows a veces inventa alguno): manda el último en el que se apriete algo.
    const tocado = mandos.find((m) => m!.index !== this.cual && m!.buttons.some((b) => b.pressed));
    if (tocado && this.apretados.size === 0) this.cual = tocado.index;
    const mando = mandos.find((m) => m!.index === this.cual) ?? mandos[0];
    if (mando) this.cual = mando.index;

    const [ax, ay, bx, by] = mando?.axes ?? [];
    const pie = limpiar(ax, ay);
    const ojo = limpiar(bx, by);
    this.lado = pie.x;
    this.frente = -pie.y;
    this.aTope = pie.largo >= A_TOPE;
    // Al cuadrado: apuntar fino cerca del centro y girar deprisa a fondo.
    this.miraX = ojo.x * Math.hypot(ojo.x, ojo.y);
    this.miraY = ojo.y * Math.hypot(ojo.x, ojo.y);
    this.cambio = 0;
    if (Math.abs(ojo.x) < CAMBIO.vuelve) this.armado = true;
    else if (this.armado && Math.abs(ojo.x) > CAMBIO.salta) {
      this.cambio = Math.sign(ojo.x);
      this.armado = false;
    }

    const ahora = new Set<number>();
    mando?.buttons.forEach((b, i) => b.pressed && ahora.add(i));
    const nuevos = [...ahora].filter((i) => !this.apretados.has(i));
    const sueltos = [...this.apretados].filter((i) => !ahora.has(i));
    this.apretados = ahora;
    if (nuevos.length > 0 || pie.largo > 0 || ojo.largo > 0) this.usar(true);
    return { nuevos, sueltos };
  }

  /** `fuerza`, de 0 a 1. No todos los navegadores saben hacerlo. */
  vibrar(fuerza: number, dura: number) {
    if (!this.enUso) return;
    const motor = navigator.getGamepads()[this.cual]?.vibrationActuator;
    void motor?.playEffect?.('dual-rumble', { duration: dura, strongMagnitude: fuerza, weakMagnitude: fuerza * 0.6 }).catch(() => {});
  }

  private usar(si: boolean) {
    if (si === this.enUso) return;
    this.enUso = si;
    document.body.classList.toggle('con-mando', si);
  }
}
