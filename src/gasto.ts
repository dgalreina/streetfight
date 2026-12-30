/** Lo que se va gastando en pensar y en voces, contado en este aparato. */

/** Dólares por millón de letras la voz de reserva (`chirp`), sin descontar el primer millón del mes, que es gratis; y por millón de tokens lo demás: los que se le mandan a Haiku, los que contesta y los de sonido de la voz de Google, que dobla el precio en 2027. */
const PRECIO = { entra: 0.1, sale: 0.5, voz: Date.now() < Date.UTC(2027, 0, 1) ? 6 : 12, buena: Date.now() < Date.UTC(2027, 0, 1) ? 9 : 18, chirp: 30 };
/** Cambio aproximado, como en trainer: esto es solo una estimación. */
const A_EUROS = 0.92;
const GUARDADO = 'streetfight-gasto';

export interface Cuenta {
  ordenes: number;
  /** Veces que ha pensado Xemini, y lo que ha costado, en dólares: lo dice el servidor. */
  pensadas: number;
  mente: number;
  entra: number;
  sale: number;
  /** Frases que se han oído. */
  frases: number;
  /** Tokens de sonido de las que se inventan, con la voz barata y con la buena. */
  voz: number;
  buena: number;
  /** Letras dichas con la voz de reserva. */
  chirp: number;
  /** Créditos de ElevenLabs, que van con la cuota del mes: no se pasan a dinero. */
  eleven: number;
}

const CERO: Cuenta = { ordenes: 0, pensadas: 0, mente: 0, entra: 0, sale: 0, frases: 0, voz: 0, buena: 0, chirp: 0, eleven: 0 };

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

export const eurosVoz = ({ voz, buena, chirp }: Cuenta) => ((voz * PRECIO.voz + buena * PRECIO.buena + chirp * PRECIO.chirp) / 1e6) * A_EUROS;
export const euros = ({ entra, sale, mente }: Cuenta) => (mente + (entra * PRECIO.entra + sale * PRECIO.sale) / 1e6) * A_EUROS;

