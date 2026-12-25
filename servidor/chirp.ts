import personalidades from '../voces/personalidades.json' with { type: 'json' };
import risas from '../voces/risas.json' with { type: 'json' };

// La voz de reserva: Chirp 3 HD de Google, como en palacio-zhou. Es rápida (medio segundo) y sin cupo diario, y tiene los mismos
// locutores, pero no actúa: solo se le puede cambiar el ritmo.

const ENDPOINT = 'https://eu-texttospeech.googleapis.com/v1/text:synthesize';
/** A veces una petición se queda colgada: se vuelve a pedir en vez de esperarla. */
const ESPERA = 4000;
const INTENTOS = 2;

/** No entiende de gestos: el suspiro se pierde, y la risa se pega aparte. */
const escribir = (texto: string) =>
  texto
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

/** Donde empiezan los datos de un WAV. */
const cuerpo = (wav: Buffer) => wav.indexOf('data', 12, 'latin1') + 8;
/** Lo más alto que suena, para que la risa no salga más fuerte ni más floja que la voz. */
function pico(wav: Buffer) {
  let mayor = 1;
  for (let i = cuerpo(wav); i + 1 < wav.length; i += 2) mayor = Math.max(mayor, Math.abs(wav.readInt16LE(i)));
  return mayor;
}

/** Le pone una risa suya, de las que hizo la voz que actúa (voces/risas.json), delante o detrás. Si no tiene ninguna, se queda sin ella. */
function reir(audio: string, personaje: number, delante: boolean) {
  const suyas = (risas as Record<string, string[]>)[personaje] ?? [];
  if (!suyas.length) return audio;
  const voz = Buffer.from(audio, 'base64');
  const risa = Buffer.from(suyas[Math.floor(Math.random() * suyas.length)], 'base64');
  if (voz.readUInt32LE(24) !== risa.readUInt32LE(24)) return audio;
  const k = Math.min(3, (0.85 * pico(voz)) / pico(risa));
  const suena = Buffer.from(risa.subarray(cuerpo(risa)));
  for (let i = 0; i + 1 < suena.length; i += 2) suena.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(suena.readInt16LE(i) * k))), i);
  const inicio = cuerpo(voz);
  const datos = Buffer.concat(delante ? [suena, voz.subarray(inicio)] : [voz.subarray(inicio), suena]);
  const cabecera = Buffer.from(voz.subarray(0, inicio));
  cabecera.writeUInt32LE(inicio - 8 + datos.length, 4);
  cabecera.writeUInt32LE(datos.length, inicio - 4);
  return Buffer.concat([cabecera, datos]).toString('base64');
}

/** El sonido de cada frase (vacío si ha fallado), en WAV y en base64, y las letras gastadas. */
export async function recitar(textos: readonly string[], personaje: number, clave: string, corte: AbortSignal) {
  let gastado = 0;
  const hechas = await Promise.allSettled(
    textos.map(async (texto) => {
      const escrito = escribir(texto);
      if (!escrito) return '';
      const audio = await pedir(escrito, personaje, clave, corte);
      gastado += escrito.length;
      return texto.includes('<laugh>') ? reir(audio, personaje, texto.trimStart().startsWith('<laugh>')) : audio;
    }),
  );
  const [fallo] = hechas.flatMap((h) => (h.status === 'rejected' ? [h.reason] : []));
  if (!gastado) throw fallo;
  return { audios: hechas.map((h) => (h.status === 'fulfilled' ? h.value : '')), gastado };
}
