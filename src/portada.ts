/**
 * «Toca para empezar»: el iPhone solo deja sonar algo tras un toque limpio, y arrastrar el joystick no se lo parece. Sale al abrir y al
 * volver al juego si el móvil ha cortado el sonido. Mientras está, el juego se para.
 */
import { despierto } from './sonido';

export class Portada {
  private readonly fondo = document.createElement('div');
  private readonly rotulo = document.createElement('strong');

  /** `alEmpezar` se llama al quitarla la primera vez. */
  constructor(private alEmpezar?: () => void) {
    this.fondo.className = 'final portada';
    this.fondo.append(this.rotulo);
    document.body.append(this.fondo);
    this.poner('Toca para empezar');
    // Al levantar el dedo, no al ponerlo: es entonces cuando se enciende el sonido.
    this.fondo.addEventListener('pointerup', () => this.quitar());
    window.addEventListener('keydown', () => this.quitar());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !despierto()) this.poner('Toca para seguir');
    });
  }

  get abierta() {
    return this.fondo.classList.contains('visible');
  }

  private poner(texto: string) {
    this.rotulo.textContent = texto;
    this.fondo.classList.add('visible');
  }

  private quitar() {
    this.fondo.classList.remove('visible');
    this.alEmpezar?.();
    this.alEmpezar = undefined;
  }
}
