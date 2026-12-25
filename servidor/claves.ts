import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';

const claves = new Map<string, Promise<string>>();

async function pedir(nombre: string) {
  const { Parameter } = await new SSMClient().send(new GetParameterCommand({ Name: nombre, WithDecryption: true }));
  if (!Parameter?.Value) throw new Error(`Falta ${nombre}`);
  return Parameter.Value;
}

/** Se pide una vez y sirve mientras la Lambda siga despierta; si falla, se vuelve a intentar. */
export function leerClave(nombre: string) {
  let clave = claves.get(nombre);
  if (!clave) {
    clave = pedir(nombre).catch((error) => {
      claves.delete(nombre);
      throw error;
    });
    claves.set(nombre, clave);
  }
  return clave;
}
