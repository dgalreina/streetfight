/**
 * «Toca para empezar»: el iPhone solo deja sonar algo tras un toque limpio, y arrastrar el joystick no se lo parece. Sale al abrir y al
 * volver al juego si el móvil ha cortado el sonido. Mientras está, el juego se para.
 */
import { despierto, encender } from './sonido';

/** Lo que se espera a que se encienda el sonido con el mando, en milisegundos. */
const ESPERA = 350;
const COMO = matchMedia('(any-pointer: coarse)').matches ? 'Toca' : 'Pulsa cualquier botón';

export class Portada {
  private readonly fondo = document.createElement('div');
  private readonly rotulo = document.createElement('strong');
  private esperando = false;
  private mudo = false;
  /** Hasta que acaba la pantalla de carga no se puede quitar. */
  lista = false;

  /** `alEmpezar` se llama al quitarla la primera vez. */
  constructor(private alEmpezar?: () => void) {
    // La primera vez, sobre el fondo de la carga: lo primero que se ve del juego es la entrada (lo pidió el 30-12-2026).
    this.fondo.className = 'final portada inicio';
    this.fondo.append(this.rotulo);
    document.body.append(this.fondo);
    this.poner(`${COMO} para empezar`);
    // Al levantar el dedo, no al ponerlo: es entonces cuando se enciende el sonido.
    this.fondo.addEventListener('pointerup', () => this.quitar());
    window.addEventListener('keydown', () => this.quitar());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || despierto()) return;
      // Ya empezado, se ve el juego detrás.
      if (!this.alEmpezar) this.fondo.classList.remove('inicio');
      this.poner(`${COMO} para ${this.alEmpezar ? 'empezar' : 'seguir'}`);
    });
  }

  get abierta() {
    return this.fondo.classList.contains('visible');
  }

  /** Con el mando de consola: no todos los navegadores lo dan por toque. Si sigue mudo, se avisa una vez y luego se deja jugar. */
  pulsar() {
    if (!this.lista) return;
    encender();
    if (despierto() || this.mudo) return this.quitar();
    if (this.esperando) return;
    this.esperando = true;
    setTimeout(() => {
      this.esperando = false;
      if (!this.abierta) return;
      if (despierto()) return this.quitar();
      this.mudo = true;
      this.poner('Para que suene, toca la pantalla o haz clic');
    }, ESPERA);
  }

  private poner(texto: string) {
    this.rotulo.textContent = texto;
    this.fondo.classList.add('visible');
  }

  private quitar() {
    if (!this.lista) return;
    this.fondo.classList.remove('visible');
    this.mudo = false;
    this.alEmpezar?.();
    this.alEmpezar = undefined;
  }
}
