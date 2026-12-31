// La voz de Xemini: ElevenLabs, con el motor que actúa y no tarda mucho (0,7 s por frase): entiende
// indicaciones entre corchetes, en inglés, que no se leen. Va por créditos al mes: si se acaban, solista.ts pone las grabadas (grabar.ts).

import type { TONOS } from '../src/mente.ts';

/** Cómo se dice cada cosa. */
export const INDICA: Record<(typeof TONOS)[number], string> = {
  baja: '[cold, menacing, low voice]',
  firme: '[firm, hard, commanding voice]',
  gritos: '[shouting aggressively in the middle of a sword fight]',
  // Sus últimas palabras: una sola toma con el grito y la frase (las eligió el usuario el 30-12-2026).
  muere: '[screaming in agony, then gasping in severe pain, strained broken voice, dying, struggling to speak]',
};

const ENDPOINT = 'https://api.elevenlabs.io/v1/text-to-speech';
const MOTOR = 'eleven_v4_turbo';
/** De 0 a 1: cuanto menos, más actúa. */
const FIJEZA = 0.3;
const ESPERA = 11_000;
/** Cuántas pide a la vez: la cuenta no deja muchas más. */
const A_LA_VEZ = 3;

/** No hay créditos o la clave no vale: insistir no sirve. */
class SinCreditos extends Error {}

async function pedir(texto: string, voz: string, clave: string, corte: AbortSignal) {
  const respuesta = await fetch(`${ENDPOINT}/${voz}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': clave, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: texto, model_id: MOTOR, voice_settings: { stability: FIJEZA } }),
    signal: AbortSignal.any([corte, AbortSignal.timeout(ESPERA)]),
  });
  if (!respuesta.ok) throw new ([401, 402, 403].includes(respuesta.status) ? SinCreditos : Error)(`ElevenLabs respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 160)}`);
  const audio = Buffer.from(await respuesta.arrayBuffer()).toString('base64');
  return { audio, creditos: Number(respuesta.headers.get('character-cost')) || Math.ceil(texto.length / 2) };
}

/** El sonido de cada frase (vacío si ha fallado), en MP3 y en base64, los créditos gastados, el primer fallo y si es que ya no quedan créditos. */
export async function declamar(textos: readonly string[], voz: string, clave: string, corte: AbortSignal) {
  const audios = textos.map(() => '');
  let gastado = 0;
  let fallo: string | undefined;
  let agotada = false;
  const decir = async (i: number) => {
    try {
      const { audio, creditos } = await pedir(textos[i], voz, clave, corte);
      audios[i] = audio;
      gastado += creditos;
    } catch (error) {
      fallo ??= error instanceof Error ? error.message : String(error);
      agotada ||= error instanceof SinCreditos;
    }
  };
  // La primera, sola: si no hay créditos, no se insiste con las demás.
  if (textos.length) await decir(0);
  let i = 1;
  if (!fallo) await Promise.all(Array.from({ length: A_LA_VEZ }, async () => { while (i < textos.length && !fallo) await decir(i++); }));
  return { audios, gastado, fallo, agotada };
}
