import Anthropic from '@anthropic-ai/sdk';
import { PeticionMala } from './mando.ts';

/** Con qué código se contesta a un fallo: con 503 el juego ya no vuelve a preguntar. */
export function codigo(error: unknown) {
  if (error instanceof PeticionMala || error instanceof SyntaxError) return 400;
  // Sin clave, o con una que no vale o sin saldo, insistir no sirve. Los cortes de red y las esperas, sí.
  if (error instanceof Anthropic.APIError) return [400, 401, 403].includes(error.status as number) ? 503 : 502;
  return error instanceof Anthropic.AnthropicError ? 503 : 502;
}
