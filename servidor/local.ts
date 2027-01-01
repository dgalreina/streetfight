import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';
import { codigo } from './fallo.ts';
import { mandar } from './escuadra.ts';
import { decidir, PeticionMala } from './mando.ts';
import { pensar } from './mente.ts';
import { registro } from './registros.ts';
import type { Claves } from './voz.ts';

const LETRAS_MAXIMAS = 30_000;
/** Peticiones por cada vez que se enciende el servidor, de órdenes y de lo que piensa Xemini: es el tope de gasto (unos dos dólares). */
const TOPE = 1500;
const TOPE_FRASES = 600;
/** Dólares por millón de tokens de Haiku, de entrada y de salida. */
const PRECIO = { entra: 0.1, sale: 0.5 };

async function leer(peticion: IncomingMessage) {
  if (peticion.method !== 'POST' || !peticion.headers['content-type']?.startsWith('application/json')) throw new PeticionMala('Se espera JSON');
  let cuerpo = '';
  for await (const trozo of peticion) {
    cuerpo += trozo;
    if (cuerpo.length > LETRAS_MAXIMAS) throw new PeticionMala('Demasiado largo');
  }
  return JSON.parse(cuerpo) as unknown;
}

/** En desarrollo, el propio vite atiende al cabecilla y a Xemini. Las claves se quedan aquí: no llegan al navegador. */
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
          // Los soldados robot: misma dirección, otra cabeza.
          if ((datos as { escuadra?: boolean }).escuadra) {
            if (++encargos > TOPE_FRASES) {
              respuesta.statusCode = 503;
              return void respuesta.end();
            }
            const desde = performance.now();
            for await (const entrega of mandar(datos, peticion.url?.includes('muda') ? { ...claves, chirp: '' } : claves, corte.signal)) {
              if (!respuesta.headersSent) respuesta.setHeader('Content-Type', 'application/x-ndjson');
              respuesta.write(`${JSON.stringify(entrega)}\n`);
              if ('decide' in entrega) logger.info(`Soldados, ${((performance.now() - desde) / 1000).toFixed(1)} s: ${entrega.decide.plan} ${entrega.decide.charla.map((l) => `${l.quien}: «${l.dice}»`).join(' ')}`);
              else if ('gasto' in entrega) {
                gastado += entrega.gasto.dolares;
                logger.info(`  ${entrega.gasto.chirp} letras de voz (van ${gastado.toFixed(4)} $)${entrega.fallo ? ` - ha fallado: ${entrega.fallo.slice(0, 200)}` : ''}`);
              }
            }
            return void respuesta.end();
          }
          // Con `?muda`, para las pruebas, piensa pero no gasta voz.
          const muda = peticion.url?.includes('muda');
          const sirve = claves.eleven;
          if (!sirve || ++encargos > TOPE_FRASES) {
            logger.warn(sirve ? 'Xemini: tope de veces; pelea callada hasta reiniciar.' : 'Xemini: falta ELEVENLABS_API_KEY en .env; no hablará.');
            respuesta.statusCode = 503;
            return void respuesta.end();
          }
          const empieza = performance.now();
          const pasa = () => ((performance.now() - empieza) / 1000).toFixed(1);
          for await (const entrega of pensar(datos, muda ? { ...claves, eleven: '' } : claves, corte.signal)) {
            if (!respuesta.headersSent) respuesta.setHeader('Content-Type', 'application/x-ndjson');
            respuesta.write(`${JSON.stringify(entrega)}\n`);
            if ('decide' in entrega) logger.info(`Xemini, ${pasa()} s: ${entrega.decide.hace}${entrega.decide.dice ? ` (${entrega.decide.tono}) «${entrega.decide.dice}»` : ', callada'}\n  Ha visto: ${(datos as { ve?: string }).ve}`);
            else if ('gasto' in entrega) {
              gastado += entrega.gasto.dolares;
              logger.info(`  ${pasa()} s en total, ${entrega.gasto.eleven} créditos de ElevenLabs (van ${gastado.toFixed(4)} $)${entrega.fallo ? ` - ha fallado: ${entrega.fallo}` : ''}`);
            }
          }
          respuesta.end();
        } catch (error) {
          if (corte.signal.aborted) return;
          logger.error(`Xemini: ${error instanceof Error ? error.message : error}`);
          if (!respuesta.headersSent) respuesta.statusCode = codigo(error);
          respuesta.end();
        }
      });
    },
  };
}
