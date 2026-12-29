// La voz de Xemini: ElevenLabs, con su motor más rápido (0,2 s por frase). La primera frase de una voz que lleva rato callada tarda
// de 5 a 10 s. Va por créditos al mes: si se acaban o falla, voz.ts sigue con la de reserva.

const ENDPOINT = 'https://api.elevenlabs.io/v1/text-to-speech';
const MOTOR = 'eleven_flash_v2_5';
const ESPERA = 11_000;
/** Cuántas pide a la vez: la cuenta no deja muchas más. */
const A_LA_VEZ = 3;

async function pedir(texto: string, voz: string, clave: string, corte: AbortSignal) {
  const respuesta = await fetch(`${ENDPOINT}/${voz}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': clave, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: texto, model_id: MOTOR, language_code: 'es' }),
    signal: AbortSignal.any([corte, AbortSignal.timeout(ESPERA)]),
  });
  if (!respuesta.ok) throw new Error(`ElevenLabs respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 160)}`);
  const audio = Buffer.from(await respuesta.arrayBuffer()).toString('base64');
  return { audio, creditos: Number(respuesta.headers.get('character-cost')) || Math.ceil(texto.length / 2) };
}

/** El sonido de cada frase (vacío si ha fallado), en MP3 y en base64, los créditos gastados y el primer fallo. */
export async function declamar(textos: readonly string[], voz: string, clave: string, corte: AbortSignal) {
  const audios = textos.map(() => '');
  let gastado = 0;
  let fallo: string | undefined;
  const decir = async (i: number) => {
    try {
      const { audio, creditos } = await pedir(textos[i], voz, clave, corte);
      audios[i] = audio;
      gastado += creditos;
    } catch (error) {
      fallo ??= error instanceof Error ? error.message : String(error);
    }
  };
  // La primera, sola: despierta la voz y, si no hay créditos, no se insiste con las demás.
  if (textos.length) await decir(0);
  let i = 1;
  if (!fallo) await Promise.all(Array.from({ length: A_LA_VEZ }, async () => { while (i < textos.length && !fallo) await decir(i++); }));
  return { audios, gastado, fallo };
}
