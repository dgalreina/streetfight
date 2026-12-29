import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';
import { codigo } from './fallo.ts';
import { inventar } from './frases.ts';
import { decidir, PeticionMala } from './mando.ts';
import { registro } from './registros.ts';
import type { Claves } from './voz.ts';

const LETRAS_MAXIMAS = 12_000;
/** Peticiones por cada vez que se enciende el servidor, de órdenes y de frases: es el tope de gasto (unos dos dólares). */
const TOPE = 1500;
const TOPE_FRASES = 600;
/** Dólares por millón de tokens: de entrada, de salida y de voz, la barata y la buena, que Google dobla en 2027; y por millón de letras, la de reserva. */
const PRECIO = { entra: 0.1, sale: 0.5, voz: Date.now() < Date.UTC(2027, 0, 1) ? 6 : 12, buena: Date.now() < Date.UTC(2027, 0, 1) ? 9 : 18, chirp: 30 };

async function leer(peticion: IncomingMessage) {
  if (peticion.method !== 'POST' || !peticion.headers['content-type']?.startsWith('application/json')) throw new PeticionMala('Se espera JSON');
  let cuerpo = '';
  for await (const trozo of peticion) {
    cuerpo += trozo;
    if (cuerpo.length > LETRAS_MAXIMAS) throw new PeticionMala('Demasiado largo');
  }
  return JSON.parse(cuerpo) as unknown;
}

/** En desarrollo, el propio vite atiende al cabecilla y se inventa las frases. Las claves se quedan aquí: no llegan al navegador. */
export function mandoLocal(claves: Claves): Plugin {
  let hechas = 0;
  let encargos = 0;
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
          if (peticion.method === 'GET') return void respuesta.end();
          const datos = await leer(peticion);
          const apunte = registro(datos);
          if (apunte) {
            logger.info(apunte);
            respuesta.statusCode = 204;
            return void respuesta.end();
          }
          if (++hechas > TOPE) {
            if (hechas === TOPE + 1) logger.warn('Haiku: tope de peticiones; el cabecilla sigue sin él hasta reiniciar.');
            respuesta.statusCode = 503;
            return void respuesta.end();
          }
          const empieza = performance.now();
          const { consejo, motivo, gasto } = await decidir(datos, claves.haiku, corte.signal);
          gastado += (gasto.input_tokens * PRECIO.entra + gasto.output_tokens * PRECIO.sale) / 1e6;
          logger.info(`Haiku ${Math.round(performance.now() - empieza)} ms: ${consejo.tactica} - ${motivo} (van ${gastado.toFixed(4)} $)`);
          respuesta.setHeader('Content-Type', 'application/json');
          respuesta.end(JSON.stringify({ ...consejo, tokens: { entra: gasto.input_tokens, sale: gasto.output_tokens } }));
        } catch (error) {
          if (corte.signal.aborted) return;
          logger.error(`Haiku: ${error instanceof Error ? error.message : error}`);
          respuesta.statusCode = codigo(error);
          respuesta.end();
        }
      });
      vite.middlewares.use('/api/frases', async (peticion, respuesta) => {
        const corte = new AbortController();
        respuesta.on('close', () => corte.abort());
        try {
          const datos = await leer(peticion);
          const sirve = claves.google || claves.chirp;
          if (!sirve || ++encargos > TOPE_FRASES) {
            logger.warn(sirve ? 'Frases: tope de encargos; siguen con lo guardado hasta reiniciar.' : 'Frases: falta GEMINI_API_KEY en .env; no hablarán.');
            respuesta.statusCode = 503;
            return void respuesta.end();
          }
          const empieza = performance.now();
          const pasa = () => ((performance.now() - empieza) / 1000).toFixed(1);
          for await (const entrega of inventar(datos, claves, corte.signal)) {
            if (!respuesta.headersSent) respuesta.setHeader('Content-Type', 'application/x-ndjson');
            respuesta.write(`${JSON.stringify(entrega)}\n`);
            if ('gasto' in entrega) {
              const { entra, sale, voz, buena, chirp, eleven } = entrega.gasto;
              gastado += (entra * PRECIO.entra + sale * PRECIO.sale + voz * PRECIO.voz + buena * PRECIO.buena + chirp * PRECIO.chirp) / 1e6;
              logger.info(`Frases en ${pasa()} s${chirp ? ', con la voz de reserva' : ''}${eleven ? `, ${eleven} créditos de ElevenLabs` : ''} (van ${gastado.toFixed(4)} $)${entrega.fallo ? ` - alguna ha fallado: ${entrega.fallo}` : ''}`);
            } else logger.info(`  ${pasa()} s ${entrega.quien} ${entrega.momento}: ${entrega.texto}${entrega.replica ? ` // ${entrega.replica.quien}: ${entrega.replica.texto}` : ''}`);
          }
          respuesta.end();
        } catch (error) {
          if (corte.signal.aborted) return;
          logger.error(`Frases: ${error instanceof Error ? error.message : error}`);
          if (!respuesta.headersSent) respuesta.statusCode = codigo(error);
          respuesta.end();
        }
      });
    },
  };
}
