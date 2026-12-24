import type { Jugador } from './jugador';

/** Por debajo de esta parte de la vida, la barra se pone roja. */
const POCA = 0.3;
/** Milisegundos antes de aceptar toques: quien cae suele estar pulsando sin parar. */
const CALMA = 700;

/** La barra de vida del jugador y el aviso de que ha caído. */
export class Marcador {
  private readonly barra = document.createElement('div');
  private readonly final = document.createElement('div');
  private vida = -1;
  private terminado = false;
  private desde = 0;

  constructor(
    private readonly jugador: Jugador,
    alSeguir: () => void,
  ) {
    this.barra.className = 'vida jugador';
    this.barra.innerHTML = '<i></i><b></b>';
    this.final.className = 'final';
    this.final.innerHTML = '<strong>Has caído</strong><span>Toca o pulsa una tecla para volver a empezar</span>';
    document.body.append(this.barra, this.final);
    const seguir = () => {
      if (this.terminado && performance.now() - this.desde > CALMA) alSeguir();
    };
    this.final.addEventListener('pointerdown', seguir);
    window.addEventListener('keydown', (e) => !e.repeat && seguir());
  }

  actualizar() {
    const { vida, vidaMaxima, vencido } = this.jugador;
    if (vida !== this.vida) {
      this.vida = vida;
      this.barra.style.setProperty('--vida', String(vida / vidaMaxima));
      this.barra.classList.toggle('poca', vida / vidaMaxima < POCA);
    }
    if (vencido !== this.terminado) {
      this.terminado = vencido;
      this.desde = performance.now();
      this.final.classList.toggle('visible', vencido);
    }
  }
}
