import { leerClave } from './claves.ts';
import { codigo } from './fallo.ts';
import { decidir, PeticionMala } from './mando.ts';
import { registro } from './registros.ts';

// El cabecilla en internet: una Lambda con dirección propia (ver infra/servidor.ts).

interface Peticion {
  requestContext: { http: { method: string } };
  headers: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
}

const LETRAS_MAXIMAS = 5000;
/** Los registros de la caja negra (src/caja.ts) llevan más renglones, pero no llegan a Haiku. */
const REGISTRO_MAXIMO = 12_000;
const { ORIGEN, CLAVE } = process.env as Record<string, string>;
export async function handler({ requestContext, headers, body = '', isBase64Encoded }: Peticion) {
  try {
    if (headers.origin !== ORIGEN) throw new PeticionMala('Origen desconocido');
    // El juego llama al abrirse, para que esto ya esté despierto en la primera orden.
    if (requestContext.http.method === 'GET') {
      await leerClave(CLAVE);
      return { statusCode: 204 };
    }
    const texto = isBase64Encoded ? Buffer.from(body, 'base64').toString() : body;
    if (texto.length > REGISTRO_MAXIMO) throw new PeticionMala('Demasiado largo');
    const datos: unknown = JSON.parse(texto);
    const apunte = registro(datos);
    if (apunte) {
      console.log(apunte);
      return { statusCode: 204 };
    }
    if (texto.length > LETRAS_MAXIMAS) throw new PeticionMala('Demasiado largo');
    const { consejo, gasto } = await decidir(datos, await leerClave(CLAVE));
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...consejo, tokens: { entra: gasto.input_tokens, sale: gasto.output_tokens } }) };
  } catch (error) {
    const statusCode = codigo(error);
    if (statusCode !== 400) console.error(error instanceof Error ? `${error.name}: ${error.message.slice(0, 300)}` : 'Fallo');
    return { statusCode };
  }
}
