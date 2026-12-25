/** Lo que el cabecilla nota de cómo pelea el jugador: si abusa de un golpe, avisa a los suyos y empiezan a esquivarlo. */

/** Los golpes que pueden aprenderse, por su nombre en tajos.ts, y cómo se le cuentan a quien inventa las frases. */
export const GOLPES = {
  molinete: 'el combo de siempre: dos tajos, un pincho, una patada y el giro agarrado a la espada clavada',
  lanzar: 'el tajo de abajo arriba que los lanza por los aires',
  estocada: 'la estocada a la carrera, con la espada por delante',
  giratorio: 'el tajo dando una vuelta entera al salir de la voltereta',
  ráfaga: 'la ráfaga de estocadas seguidas',
  talonazo: 'las patadas',
  fuego: 'las bolas de fuego',
} as const;
export type Aprendido = keyof typeof GOLPES;

/** Los últimos movimientos que recuerda, y cuántas veces tiene que salir uno para que se huela algo y para darlo por aprendido. */
const MEMORIA = 15;
const SOSPECHA = 2;
const APRENDE = 4;
/** El molinete sale solo con darle al botón: tienen que ser tres combos y nada más. */
const COMBO = ['derecha', 'revés', 'pincho', 'empujón', 'molinete'];
const COMBOS = 3;
/** Movimientos seguidos sin usarlo para que se les olvide. */
const OLVIDA = 5;

const seAprende = (nombre: string): nombre is Aprendido => Object.hasOwn(GOLPES, nombre);

export class Costumbres {
  /** El que ya se saben, y el que se huelen. */
  sabido?: Aprendido;
  sospecha?: Aprendido;
  /** Ya lo ha repetido bastante. */
  claro = false;
  private ultimos: string[] = [];

  /** El jugador empieza un movimiento. */
  anotar(nombre: string) {
    this.ultimos = [...this.ultimos, nombre].slice(-MEMORIA);
    if (this.sabido && !this.ultimos.slice(-OLVIDA).includes(this.sabido)) this.olvidar();
    const veces = (n: Aprendido) => this.ultimos.filter((u) => u === n).length;
    const [mas] = [...new Set(this.ultimos.filter(seAprende))].sort((a, b) => veces(b) - veces(a));
    const soloCombo = this.ultimos.every((u) => COMBO.includes(u));
    const vale = mas && mas !== this.sabido && veces(mas) >= SOSPECHA && (mas !== 'molinete' || soloCombo);
    this.sospecha = vale ? mas : undefined;
    this.claro = vale === true && veces(mas) >= (mas === 'molinete' ? COMBOS : APRENDE);
  }

  aprender() {
    this.sabido = this.sospecha;
    this.sospecha = undefined;
    this.claro = false;
  }

  olvidar() {
    this.sabido = this.sospecha = undefined;
    this.claro = false;
    this.ultimos = [];
  }
}
