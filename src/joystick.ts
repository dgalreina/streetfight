const RADIO = 60;
/** Hasta dónde se puede apoyar el pulgar, en proporción al radio. */
const ALCANCE = 1.35;
/** Zona central sin efecto, en proporción al radio. */
const ZONA_MUERTA = 0.12;

/** Joystick táctil, fijo en la esquina inferior izquierda. */
export class Joystick {
  /** Desplazamiento de -1 a 1; `frente` positivo es hacia arriba. */
  lado = 0;
  frente = 0;
  /** El pulgar ha llegado al borde. */
  aTope = false;
  private dedo: number | null = null;
  private centroX = 0;
  private centroY = 0;
  private readonly base = document.createElement('div');
  private readonly mando = document.createElement('div');

  constructor() {
    this.base.className = 'joystick';
    this.base.appendChild(this.mando);
    document.body.appendChild(this.base);
  }

  esDedo(id: number) {
    return this.dedo === id;
  }

  /** Si ese punto de la pantalla cae en el joystick. */
  alcanza(x: number, y: number) {
    const caja = this.base.getBoundingClientRect();
    const dx = x - caja.x - caja.width / 2;
    const dy = y - caja.y - caja.height / 2;
    // Hacia la esquina de la pantalla no hay nada más: ahí se admite más lejos.
    return Math.hypot(dx < 0 ? dx / 2 : dx, dy > 0 ? dy / 2 : dy) <= RADIO * ALCANCE;
  }

  empezar(id: number, x: number, y: number) {
    const caja = this.base.getBoundingClientRect();
    this.dedo = id;
    this.centroX = caja.x + caja.width / 2;
    this.centroY = caja.y + caja.height / 2;
    this.base.classList.add('activo');
    this.mover(x, y);
  }

  mover(x: number, y: number) {
    const dx = (x - this.centroX) / RADIO;
    const dy = (y - this.centroY) / RADIO;
    const largo = Math.hypot(dx, dy);
    const escala = largo > 1 ? 1 / largo : 1;
    const activo = largo > ZONA_MUERTA;
    this.lado = activo ? dx * escala : 0;
    this.frente = activo ? -dy * escala : 0;
    this.aTope = largo >= 1;
    this.mando.style.transform = `translate(${dx * escala * RADIO}px, ${dy * escala * RADIO}px)`;
  }

  soltar() {
    this.dedo = null;
    this.lado = this.frente = 0;
    this.aTope = false;
    this.mando.style.transform = '';
    this.base.classList.remove('activo');
  }
}
