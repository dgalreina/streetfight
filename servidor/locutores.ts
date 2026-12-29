import claqueta from '../voces/claqueta.json' with { type: 'json' };
import personalidades from '../voces/personalidades.json' with { type: 'json' };
import { CLAQUETA } from '../src/caracteres.ts';

/** Con qué voz habla cada uno, por su número en caracteres.ts. */
export const locutor = (personaje: number) => (personaje === CLAQUETA ? claqueta : personalidades[personaje]);
