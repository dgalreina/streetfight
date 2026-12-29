import { recitar } from './chirp.ts';
import { cortar } from './cortar.ts';
import { locutor } from './locutores.ts';

// Le pone voz a lo que dice un personaje, con las voces de Google que actúan. Google cuenta peticiones, no frases (10 por minuto y 100
// al día con cada voz, a medias con palacio-zhou), así que se piden varias juntas y luego se separan. Cuando no da más de sí, sigue
// chirp.ts con el mismo locutor.

/** La barata, y la buena para cuando la otra no da más de sí. */
const MODELOS = { voz: 'gemini-3.8-flash-lite-tts', buena: 'gemini-3.8-flash-tts' };
export type Modelo = keyof typeof MODELOS;
const TODOS = Object.keys(MODELOS) as Modelo[];
const POR_MINUTO = 10;
const usos: Record<Modelo, number[]> = { voz: [], buena: [] };
/** Hasta qué hora no hay que contar con ella, porque Google ha dicho que ya vale. */
const cerrada: Record<Modelo, number> = { voz: 0, buena: 0 };

/** Cuántas peticiones caben ahora con esa voz. */
function quedan(modelo: Modelo) {
  const hora = Date.now();
  usos[modelo] = usos[modelo].filter((t) => hora - t < 60_000);
  return cerrada[modelo] > hora ? 0 : POR_MINUTO - usos[modelo].length;
}

/** Cuántas caben entre las dos, y los segundos que faltan para que quepa otra. */
export function sitio() {
  const caben = TODOS.reduce((s, m) => s + quedan(m), 0);
  const abre = Math.min(...TODOS.map((m) => Math.max(cerrada[m], (usos[m][0] ?? 0) + 60_000)));
  return { caben, espera: Math.min(900, Math.max(1, Math.ceil((abre - Date.now()) / 1000))) };
}

/** Lo que Google pide esperar, en milisegundos. */
function plazo(mensaje: string) {
  const [, h = 0, m = 0, s = 0] = /retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/.exec(mensaje) ?? [];
  return (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000 || (/per day/.test(mensaje) ? 3_600_000 : 60_000);
}

const BASE = 'Español de España, buena dicción, en plena pelea a espada, natural y nada de locutor. ';
/** Cuando aún no han visto a nadie. */
const DE_CHARLA = 'Español de España, buena dicción, charlando de camino con un compañero, natural, relajado y sin gritar. ';
const ESPERA = 12_000;

export interface Claves {
  haiku: string;
  google: string;
  /** La de la voz de reserva. */
  chirp: string;
  /** La de ElevenLabs, solo para la chica del látigo; si falta, habla con la de reserva. */
  eleven?: string;
}

export interface Papel {
  texto: string;
  actua: string;
  /** Charla de camino, en vez de gritar en plena pelea. */
  tranquilo?: boolean;
}

export class VozCaida extends Error {
  constructor(
    readonly estado: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** El sonido de cada frase, en WAV y en base64, y lo gastado: tokens de sonido, o letras si ha sido la voz de reserva. */
export async function hablar(frases: readonly Papel[], personaje: number, claves: Claves, corte: AbortSignal, rapida = false) {
  const deReserva = async () => ({ modelo: 'chirp' as const, ...(await recitar(frases.map((f) => f.texto), personaje, claves.chirp, corte)) });
  if (rapida && claves.chirp) return deReserva();
  try {
    return await actuar(frases, personaje, claves.google, corte);
  } catch (error) {
    if (!claves.chirp || corte.aborted) throw error;
    if (!(error instanceof VozCaida && error.estado === 429)) console.warn(`Voz de reserva: ${error instanceof Error ? error.message : error}`);
    return deReserva();
  }
}

async function actuar(frases: readonly Papel[], personaje: number, clave: string, corte: AbortSignal) {
  const { voz, estilo } = locutor(personaje);
  for (;;) {
    const modelo = clave ? TODOS.find((m) => quedan(m) > 0) : undefined;
    if (!modelo) throw new VozCaida(429, 'No caben más frases por ahora');
    usos[modelo].push(Date.now());
    const respuesta = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'x-goog-api-key': clave, 'Content-Type': 'application/json' },
      signal: AbortSignal.any([corte, AbortSignal.timeout(ESPERA)]),
      body: JSON.stringify({
        model: MODELOS[modelo],
        input: [{ type: 'user_input', content: frases.map(({ texto, actua, tranquilo }) => ({ type: 'text', text: texto, annotations: [{ type: 'speech_metadata', style: `${tranquilo ? DE_CHARLA : BASE}${estilo}. ${actua}` }] })) }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: voz }] },
      }),
    });
    if (!respuesta.ok) {
      const mensaje = (await respuesta.text()).slice(0, 400);
      if (respuesta.status !== 429) throw new VozCaida(respuesta.status, `Google respondió ${respuesta.status}: ${mensaje.slice(0, 200)}`);
      cerrada[modelo] = Date.now() + plazo(mensaje);
      continue; // Con la otra, si queda.
    }
    const { steps, usage } = (await respuesta.json()) as { steps?: { content?: { data?: string }[] }[]; usage?: { total_output_tokens?: number } };
    const audio = steps?.flatMap((s) => s.content ?? []).find((c) => c.data)?.data;
    const trozos = audio && cortar(Buffer.from(audio, 'base64'), frases.map((f) => f.texto));
    if (!trozos) throw new VozCaida(502, audio ? 'No se han podido separar las frases' : 'Google no ha mandado sonido');
    return { audios: trozos.map((t) => t.toString('base64')), modelo, gastado: usage?.total_output_tokens ?? 0 };
  }
}
