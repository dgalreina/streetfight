import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { codigo } from './fallo.ts';
import { decidir, PeticionMala } from './mando.ts';

// El cabecilla en internet: una Lambda con dirección propia (ver infra/servidor.ts).

interface Peticion {
  requestContext: { http: { method: string } };
  headers: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
}

const LETRAS_MAXIMAS = 5000;
const { ORIGEN, CLAVE } = process.env as Record<string, string>;
let clave: Promise<string> | undefined;

async function pedirClave() {
  const { Parameter } = await new SSMClient().send(new GetParameterCommand({ Name: CLAVE, WithDecryption: true }));
  if (!Parameter?.Value) throw new Error(`Falta ${CLAVE}`);
  return Parameter.Value;
}

/** Se pide una vez y sirve mientras la Lambda siga despierta; si falla, se vuelve a intentar. */
const leerClave = () =>
  (clave ??= pedirClave().catch((error) => {
    clave = undefined;
    throw error;
  }));

export async function handler({ requestContext, headers, body = '', isBase64Encoded }: Peticion) {
  try {
    if (headers.origin !== ORIGEN) throw new PeticionMala('Origen desconocido');
    // El juego llama al abrirse, para que esto ya esté despierto en la primera orden.
    if (requestContext.http.method === 'GET') {
      await leerClave();
      return { statusCode: 204 };
    }
    const texto = isBase64Encoded ? Buffer.from(body, 'base64').toString() : body;
    if (texto.length > LETRAS_MAXIMAS) throw new PeticionMala('Demasiado largo');
    const { consejo, gasto } = await decidir(JSON.parse(texto), await leerClave());
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...consejo, tokens: { entra: gasto.input_tokens, sale: gasto.output_tokens } }) };
  } catch (error) {
    const statusCode = codigo(error);
    if (statusCode !== 400) console.error(error instanceof Error ? `${error.name}: ${error.message.slice(0, 300)}` : 'Fallo');
    return { statusCode };
  }
}
