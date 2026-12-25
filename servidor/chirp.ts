import personalidades from '../voces/personalidades.json' with { type: 'json' };

// La voz de reserva: Chirp 3 HD de Google, como en palacio-zhou. Es rápida (medio segundo) y sin cupo diario, y tiene los mismos
// locutores, pero no actúa: solo se le puede cambiar el ritmo.

const ENDPOINT = 'https://eu-texttospeech.googleapis.com/v1/text:synthesize';
/** A veces una petición se queda colgada: se vuelve a pedir en vez de esperarla. */
const ESPERA = 4000;
const INTENTOS = 2;

/** No entiende de gestos: la risa se escribe y el suspiro se pierde. */
const escribir = (texto: string) =>
  texto
    .replace(/<laugh>/g, 'Ja, ja.')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

async function pedir(texto: string, personaje: number, clave: string, corte: AbortSignal): Promise<string> {
  const { voz, ritmo } = personalidades[personaje];
  for (let intento = 1; ; intento++) {
    const tope = AbortSignal.timeout(ESPERA);
    try {
      const respuesta = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'X-Goog-Api-Key': clave, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { text: texto },
          voice: { languageCode: 'es-ES', name: `es-ES-Chirp3-HD-${voz}` },
          audioConfig: { audioEncoding: 'LINEAR16', speakingRate: ritmo },
        }),
        signal: AbortSignal.any([corte, tope]),
      });
      if (!respuesta.ok) throw new Error(`Chirp respondió ${respuesta.status}`, { cause: respuesta.status });
      const { audioContent } = (await respuesta.json()) as { audioContent?: string };
      if (!audioContent) throw new Error('Chirp no ha mandado sonido');
      return audioContent;
    } catch (error) {
      const inutil = error instanceof Error && typeof error.cause === 'number' && error.cause < 500;
      if (intento === INTENTOS || inutil || corte.aborted) throw error;
    }
  }
}

/** El sonido de cada frase (vacío si ha fallado), en WAV y en base64, y las letras gastadas. */
export async function recitar(textos: readonly string[], personaje: number, clave: string, corte: AbortSignal) {
  let gastado = 0;
  const hechas = await Promise.allSettled(
    textos.map(async (texto) => {
      const escrito = escribir(texto);
      const audio = await pedir(escrito, personaje, clave, corte);
      gastado += escrito.length;
      return audio;
    }),
  );
  const [fallo] = hechas.flatMap((h) => (h.status === 'rejected' ? [h.reason] : []));
  if (!gastado) throw fallo;
  return { audios: hechas.map((h) => (h.status === 'fulfilled' ? h.value : '')), gastado };
}
