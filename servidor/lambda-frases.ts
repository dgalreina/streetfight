import type { Writable } from 'node:stream';
import { leerClave } from './claves.ts';
import { codigo } from './fallo.ts';
import { inventar } from './frases.ts';
import { PeticionMala } from './mando.ts';

// Lo que van diciendo los enemigos, en internet: una Lambda que entrega cada frase en cuanto tiene voz (ver infra/servidor.ts).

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

const LETRAS_MAXIMAS = 12_000;
const { ORIGEN, CLAVE, CLAVE_VOZ, CLAVE_CHIRP, CLAVE_ELEVEN } = process.env as Record<string, string>;

export const handler = awslambda.streamifyResponse(async ({ requestContext, headers, body = '', isBase64Encoded }, salida) => {
  let abierta: Writable | undefined;
  const abrir = (statusCode: number) => (abierta = awslambda.HttpResponseStream.from(salida, { statusCode, headers: { 'Content-Type': 'application/x-ndjson' } }));
  try {
    if (headers.origin !== ORIGEN) throw new PeticionMala('Origen desconocido');
    if (requestContext.http.method !== 'POST') throw new PeticionMala('Se espera un encargo');
    const texto = isBase64Encoded ? Buffer.from(body, 'base64').toString() : body;
    if (texto.length > LETRAS_MAXIMAS) throw new PeticionMala('Demasiado largo');
    // Sin la de ElevenLabs también hablan: con la voz de reserva.
    const [haiku, google, chirp, eleven] = await Promise.all([...[CLAVE, CLAVE_VOZ, CLAVE_CHIRP].map(leerClave), leerClave(CLAVE_ELEVEN).catch(() => '')]);
    for await (const entrega of inventar(JSON.parse(texto), { haiku, google, chirp, eleven }, new AbortController().signal)) {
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
