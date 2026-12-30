/** Las notas, de peor a mejor, y los puntos de estilo que pide cada una. */
export const NOTAS = [
  { letra: '', desde: 0 },
  { letra: 'D', desde: 60 },
  { letra: 'C', desde: 190 },
  { letra: 'B', desde: 370 },
  { letra: 'A', desde: 590 },
  { letra: 'S', desde: 850 },
] as const;
const TOPE = 1050;
/** Lo que se pierde por segundo sin golpear, con la nota más baja y con la más alta. */
const CAIDA = [16, 95];
/** Segundos tras un golpe en los que no baja. */
const CALMA = 0.9;
/** Cuántos movimientos recuerda: repetirlos vale cada vez menos. */
const MEMORIA = 8;
/** Veces que ha salido ya, de esas, para que canse. */
const CANSA = 4;

/** Puntuación por estilo: premia variar los movimientos y que no te den. La letra ya no se enseña (la quitó el 30-12-2026): solo cuenta para los puntos y para lo que Xemini ve de cómo pelea. */
export class Estilo {
  /** Estilo del momento: sube y baja. */
  estilo = 0;
  /** Puntos de la partida: solo suben. */
  puntos = 0;
  /** La mejor nota de la partida. */
  mejor = 0;
  /** Avisa al subir de nota. */
  alSubir?: (nota: number) => void;
  /** Avisa de que ya cansa: el mismo movimiento una y otra vez. */
  alRepetir?: () => void;
  private readonly ultimos: string[] = [];
  private calma = 0;

  get nota() {
    let n = 0;
    while (n + 1 < NOTAS.length && this.estilo >= NOTAS[n + 1].desde) n++;
    return n;
  }

  /** Cuánto falta para la nota siguiente, de 0 a 1. */
  get avance() {
    const desde = NOTAS[this.nota].desde;
    return Math.min(1, (this.estilo - desde) / ((NOTAS[this.nota + 1]?.desde ?? TOPE) - desde));
  }

  /** Un golpe dado con el movimiento `nombre`. `nuevo` es falso si es otro toque del mismo movimiento. */
  golpe(nombre: string, dano: number, nuevo: boolean) {
    const repetido = this.ultimos.filter((n) => n === nombre).length;
    if (nuevo) {
      if (repetido >= CANSA) this.alRepetir?.();
      this.ultimos.push(nombre);
      if (this.ultimos.length > MEMORIA) this.ultimos.shift();
    }
    this.sumar((16 + dano) * (nuevo ? [1.4, 0.6, 0.25, 0.1][Math.min(repetido, 3)] : 0.2));
  }

  sumar(cuanto: number) {
    const antes = this.nota;
    this.estilo = Math.min(TOPE, this.estilo + cuanto);
    this.puntos += Math.round(cuanto * (1 + this.nota * 0.5));
    this.calma = CALMA;
    this.mejor = Math.max(this.mejor, this.nota);
    if (this.nota > antes) this.alSubir?.(this.nota);
  }

  /** Le han dado: pierde más de la mitad. */
  recibir() {
    this.estilo *= 0.4;
  }

  actualizar(dt: number) {
    this.calma -= dt;
    if (this.calma > 0) return;
    this.estilo = Math.max(0, this.estilo - (CAIDA[0] + ((CAIDA[1] - CAIDA[0]) * this.nota) / (NOTAS.length - 1)) * dt);
  }

  reiniciar() {
    this.estilo = this.puntos = this.mejor = 0;
    this.ultimos.length = 0;
  }
}
