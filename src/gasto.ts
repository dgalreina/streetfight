/** Lo que se va gastando en Haiku y en voces, contado en este aparato. */
import frases from '../voces/frases.json';

/** Dólares por millón: de tokens que se le mandan a Haiku y que contesta, y de letras que se graban con la voz de Google. */
const PRECIO = { entra: 0.1, sale: 0.5, letra: 30 };
/** Cambio aproximado, como en trainer: esto es solo una estimación. */
const A_EUROS = 0.92;
const GUARDADO = 'streetfight-gasto';

export interface Cuenta {
  ordenes: number;
  entra: number;
  sale: number;
  /** Frases que se han oído. */
  frases: number;
}

const CERO: Cuenta = { ordenes: 0, entra: 0, sale: 0, frases: 0 };

function leer(): Cuenta {
  const cuenta = { ...CERO };
  try {
    const guardado = JSON.parse(localStorage.getItem(GUARDADO) ?? '{}');
    for (const k of Object.keys(CERO) as (keyof Cuenta)[]) cuenta[k] = Number(guardado[k]) || 0;
  } catch {
    // Navegación privada o dato estropeado: se cuenta desde cero.
  }
  return cuenta;
}

/** Desde que se abrió el juego, y desde siempre en este aparato. */
export const ahora: Cuenta = { ...CERO };
export const total: Cuenta = leer();

export function apuntar(mas: Partial<Cuenta>) {
  for (const cuenta of [ahora, total]) {
    for (const k of Object.keys(mas) as (keyof Cuenta)[]) cuenta[k] += Number(mas[k]) || 0;
  }
  try {
    localStorage.setItem(GUARDADO, JSON.stringify(total));
  } catch {
    // Sin sitio donde guardarlo: dura lo que dure la página.
  }
}

export const euros = ({ entra, sale }: Cuenta) => ((entra * PRECIO.entra + sale * PRECIO.sale) / 1e6) * A_EUROS;

/** Las voces se grabaron una vez, y ya no gastan: letras de todas las frases, y lo que costaron como mucho. */
export function grabacion(voces: number) {
  const letras = Object.values(frases).flat().join('').length * voces;
  return { letras, euros: ((letras * PRECIO.letra) / 1e6) * A_EUROS };
}
