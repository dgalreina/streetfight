import { AEREOS, ESTOCADA, GIRATORIO, LANZAR, MANDOBLE, PATADAS, PICADO, RAFAGA, TAJOS, type Tajo } from './tajos';

/**
 * Lo que Xemini aprende de cómo pelea él (lo pidió el 31-12-2026: era demasiado fácil ganarla repitiendo): si repite lo mismo, a la tercera
 * se lo para; para que vuelva a picar hay que cambiar. De una pelea a otra se acuerda de su golpe favorito: ese, a la segunda.
 */
export type Mana = 'tajos' | 'combo' | 'patadas' | 'rafaga' | 'estocada' | 'giratorio' | 'aereo' | 'picado' | 'lanzar' | 'fuego' | 'magia';

/** Cómo lo cuenta ella. */
export const MANAS: Record<Mana, string> = {
  tajos: 'los tajos sueltos', combo: 'el combo largo', patadas: 'las patadas', rafaga: 'la ráfaga de estocadas', estocada: 'la estocada a la carrera',
  giratorio: 'el tajo girando', aereo: 'los tajos en el aire', picado: 'el golpe desde el aire', lanzar: 'el golpe que te lanza', fuego: 'el fuego', magia: 'el aparecerse con magia',
};

/** Cuántos de sus últimos movimientos tiene presentes, y cuántas veces ha de estar uno entre ellos para sabérselo; los tajos sueltos,
 * más, que también son los combos que ella le corta. */
const MEMORIA = { ultimos: 4, sabe: 2, favorito: 1, tajos: 3 };
const GUARDADO = 'streetfight-mana';

/** El golpe con el que se reconoce cada cosa; los demás son la continuación de lo que ya venía. */
const EMPIEZA = new Map<Tajo, Mana>([
  [TAJOS[2], 'combo'], [PATADAS[0], 'patadas'], [RAFAGA, 'rafaga'], [ESTOCADA, 'estocada'], [GIRATORIO, 'giratorio'], [AEREOS[0], 'aereo'], [PICADO, 'picado'], [LANZAR, 'lanzar'],
]);
const SIGUE = new Set<Tajo>([TAJOS[1], TAJOS[3], TAJOS[4], PATADAS[1], PATADAS[2], MANDOBLE, AEREOS[1], AEREOS[2]]);

export class Estudio {
  private ultimos: Mana[] = [];
  private cuenta = new Map<Mana, number>();
  private favorito?: Mana;
  /** Ha dado tajos sueltos sin llegar a nada más; y se sabe la serie que él está dando. */
  private sueltos = false;
  private sabida = false;
  private serie?: Mana;

  /** Pelea nueva: lo visto se olvida, menos su favorito de la anterior. */
  empezar() {
    this.ultimos = [];
    this.cuenta.clear();
    this.sueltos = this.sabida = false;
    try {
      this.favorito = (localStorage.getItem(GUARDADO) as Mana | null) ?? undefined;
    } catch {
      this.favorito = undefined; // Navegación privada.
    }
  }

  /** Él hace algo. Dice si se lo sabe. */
  usa(cual: Mana) {
    const sabe = this.ultimos.filter((m) => m === cual).length >= (cual === 'tajos' ? MEMORIA.tajos : cual === this.favorito ? MEMORIA.favorito : MEMORIA.sabe);
    this.ultimos = [...this.ultimos, cual].slice(-MEMORIA.ultimos);
    const veces = (this.cuenta.get(cual) ?? 0) + 1;
    this.cuenta.set(cual, veces);
    if (veces >= 3 && cual !== 'tajos' && [...this.cuenta.values()].every((n) => n <= veces)) {
      try {
        localStorage.setItem(GUARDADO, cual);
      } catch {
        // Sin sitio: se le olvida al cerrar.
      }
    }
    return sabe;
  }

  /** Le han cortado lo que estaba haciendo. */
  cortar() {
    this.sueltos = this.sabida = false;
  }

  /** Él empieza un golpe. Si es de algo que se sabe, dice de qué. */
  ve(tajo: Tajo): Mana | undefined {
    let cual = EMPIEZA.get(tajo);
    if (tajo === TAJOS[0]) {
      if (this.sueltos) cual = 'tajos';
      this.sueltos = true;
    } else if (cual) this.sueltos = false;
    if (cual) {
      this.sabida = this.usa(cual);
      this.serie = cual;
    } else if (!SIGUE.has(tajo)) this.sabida = false;
    return this.sabida ? this.serie : undefined;
  }
}
