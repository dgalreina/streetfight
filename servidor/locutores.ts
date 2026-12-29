import latigadora from '../voces/latigadora.json' with { type: 'json' };
import personalidades from '../voces/personalidades.json' with { type: 'json' };
import { LATIGADORA } from '../src/caracteres.ts';

/** Con qué voz habla cada uno, por su número en caracteres.ts. */
export const locutor = (personaje: number) => (personaje === LATIGADORA ? latigadora : personalidades[personaje]);
