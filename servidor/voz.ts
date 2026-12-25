import personalidades from '../voces/personalidades.json' with { type: 'json' };

// Le pone voz a una frase, con las voces de Google que actúan.

/** La barata, y la buena para cuando la otra no da más de sí. Cada una admite unas cuantas peticiones por minuto. */
const MODELOS = { voz: 'gemini-3.8-flash-lite-tts', buena: 'gemini-3.8-flash-tts' };
export type Modelo = keyof typeof MODELOS;
const POR_MINUTO = 10;
const usos: Record<Modelo, number[]> = { voz: [], buena: [] };

/** Cuántas frases caben ahora en cada una, y los segundos que faltan para que quepa otra. */
export function sitio() {
  const hora = Date.now();
  const quedan = (Object.keys(usos) as Modelo[]).map((m) => {
    usos[m] = usos[m].filter((t) => hora - t < 60_000);
    return POR_MINUTO - usos[m].length;
  });
  const primera = Math.min(...Object.values(usos).map((u) => u[0] ?? hora));
  return { caben: quedan[0] + quedan[1], espera: Math.ceil((primera + 60_000 - hora) / 1000) };
}

/** Se guarda el turno en la primera que tenga sitio. */
function turno(): Modelo {
  sitio();
  const modelo = usos.voz.length < POR_MINUTO ? 'voz' : 'buena';
  if (usos[modelo].length >= POR_MINUTO) throw new VozCaida(429, 'No caben más frases en este minuto');
  usos[modelo].push(Date.now());
  return modelo;
}

const BASE = 'Español de España, acento de Madrid, en plena pelea callejera, natural y nada de locutor. ';
const ESPERA = 12_000;

export class VozCaida extends Error {
  constructor(
    readonly estado: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** Devuelve el sonido en WAV y en base64, y los tokens de sonido que ha gastado. */
export async function hablar(texto: string, personaje: number, actua: string, clave: string, corte: AbortSignal) {
  const { voz, estilo } = personalidades[personaje];
  const modelo = turno();
  const respuesta = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'x-goog-api-key': clave, 'Content-Type': 'application/json' },
    signal: AbortSignal.any([corte, AbortSignal.timeout(ESPERA)]),
    body: JSON.stringify({
      model: MODELOS[modelo],
      input: [{ type: 'user_input', content: [{ type: 'text', text: texto, annotations: [{ type: 'speech_metadata', style: `${BASE}${estilo}. ${actua}` }] }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: voz }] },
    }),
  });
  if (!respuesta.ok) throw new VozCaida(respuesta.status, `Google respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 200)}`);
  const { steps, usage } = (await respuesta.json()) as { steps?: { content?: { data?: string }[] }[]; usage?: { total_output_tokens?: number } };
  const audio = steps?.flatMap((s) => s.content ?? []).find((c) => c.data)?.data;
  if (!audio) throw new VozCaida(502, 'Google no ha mandado sonido');
  return { audio, modelo, tokens: usage?.total_output_tokens ?? 0 };
}
