import type { Writable } from 'node:stream';
import { leerClave } from './claves.ts';
import { mandar } from './escuadra.ts';
import { codigo } from './fallo.ts';
import { PeticionMala } from './mando.ts';
import { pensar } from './mente.ts';

// Lo que piensan y dicen Xemini y los soldados robot, en internet: una Lambda que entrega cada cosa en cuanto la tiene (ver infra/servidor.ts).

interface Peticion {
  requestContext: { http: { method: string } };
  headers: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
}

/** Lo pone Amazon. */
declare const awslambda: {
  streamifyResponse(atiende: (peticion: Peticion, salida: Writable) => Promise<void>): unknown;
  HttpResponseStream: { from(salida: Writable, cabecera: { statusCode: number; headers?: Record<string, string> }): Writable };
};

const LETRAS_MAXIMAS = 30_000;
const { ORIGEN, CLAVE, CLAVE_ELEVEN, CLAVE_CHIRP } = process.env as Record<string, string>;

export const handler = awslambda.streamifyResponse(async ({ requestContext, headers, body = '', isBase64Encoded }, salida) => {
  let abierta: Writable | undefined;
  const abrir = (statusCode: number) => (abierta = awslambda.HttpResponseStream.from(salida, { statusCode, headers: { 'Content-Type': 'application/x-ndjson' } }));
  try {
    if (headers.origin !== ORIGEN) throw new PeticionMala('Origen desconocido');
    if (requestContext.http.method !== 'POST') throw new PeticionMala('Se espera un encargo');
    const texto = isBase64Encoded ? Buffer.from(body, 'base64').toString() : body;
    if (texto.length > LETRAS_MAXIMAS) throw new PeticionMala('Demasiado largo');
    // Sin la de la voz piensan igual, pero no hablan.
    const datos = JSON.parse(texto) as { escuadra?: boolean };
    const piensa = datos.escuadra ? mandar : pensar;
    const [haiku, eleven, chirp] = await Promise.all([leerClave(CLAVE), datos.escuadra ? '' : leerClave(CLAVE_ELEVEN).catch(() => ''), datos.escuadra ? leerClave(CLAVE_CHIRP).catch(() => '') : '']);
    for await (const entrega of piensa(datos, { haiku, google: '', chirp, eleven }, new AbortController().signal)) {
      if ('gasto' in entrega && entrega.fallo) console.warn(entrega.fallo.slice(0, 300));
      (abierta ?? abrir(200)).write(`${JSON.stringify(entrega)}\n`);
    }
  } catch (error) {
    const estado = codigo(error);
    if (estado !== 400) console.error(error instanceof Error ? `${error.name}: ${error.message.slice(0, 300)}` : 'Fallo');
    if (!abierta) abrir(estado).write('\n');
  }
  abierta?.end();
});
