import Anthropic from '@anthropic-ai/sdk';
import type { Plugin } from 'vite';
import { decidir, PeticionMala } from './mando.ts';

const LETRAS_MAXIMAS = 5000;
/** Peticiones por cada vez que se enciende el servidor: es el tope de gasto (unos céntimos). */
const TOPE = 1500;
/** Dólares por millón de tokens de entrada y de salida, para ir diciendo lo gastado. */
const PRECIO = { entra: 0.1, sale: 0.5 };

/** En desarrollo, el propio vite atiende al cabecilla. La clave se queda aquí: no llega al navegador. */
export function mandoLocal(clave: string): Plugin {
  let hechas = 0;
  let gastado = 0;
  return {
    name: 'mando-local',
    apply: 'serve',
    configureServer(vite) {
      const { logger } = vite.config;
      vite.middlewares.use('/api/mando', async (peticion, respuesta) => {
        const corte = new AbortController();
        respuesta.on('close', () => corte.abort());
        try {
          if (peticion.method !== 'POST' || !peticion.headers['content-type']?.startsWith('application/json')) throw new PeticionMala('Se espera JSON');
          let cuerpo = '';
          for await (const trozo of peticion) {
            cuerpo += trozo;
            if (cuerpo.length > LETRAS_MAXIMAS) throw new PeticionMala('Demasiado largo');
          }
          if (++hechas > TOPE) {
            if (hechas === TOPE + 1) logger.warn('Haiku: tope de peticiones; el cabecilla sigue sin él hasta reiniciar.');
            respuesta.statusCode = 503;
            return void respuesta.end();
          }
          const empieza = performance.now();
          const { consejo, motivo, gasto } = await decidir(JSON.parse(cuerpo), clave, corte.signal);
          gastado += (gasto.input_tokens * PRECIO.entra + gasto.output_tokens * PRECIO.sale) / 1e6;
          logger.info(`Haiku ${Math.round(performance.now() - empieza)} ms: ${consejo.tactica} - ${motivo} (van ${gastado.toFixed(4)} $)`);
          respuesta.setHeader('Content-Type', 'application/json');
          respuesta.end(JSON.stringify(consejo));
        } catch (error) {
          if (corte.signal.aborted) return;
          // Sin clave, o con una que no vale o sin saldo, insistir no sirve.
          const inutil = error instanceof Anthropic.APIError ? [400, 401, 403].includes(error.status as number) : error instanceof Anthropic.AnthropicError;
          logger.error(`Haiku: ${error instanceof Error ? error.message : error}`);
          respuesta.statusCode = error instanceof PeticionMala || error instanceof SyntaxError ? 400 : inutil ? 503 : 502;
          respuesta.end();
        }
      });
    },
  };
}
