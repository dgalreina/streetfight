import Anthropic from '@anthropic-ai/sdk';
import claqueta from '../voces/claqueta.json' with { type: 'json' };
import { CLAQUETA } from '../src/caracteres.ts';
import { DE_ELLA, type DeElla, type Ocurrencia } from '../src/guion.ts';
import { PeticionMala } from './mando.ts';
import { alAzar, gastada, linea, palabras, reir } from './textos.ts';
import type { Gasto } from './frases.ts';
import { hablar, type Claves } from './voz.ts';

// Lo que dice la chica del látigo, que pelea sola y le habla al guerrero: se lo inventa Haiku, aparte de la banda, y siempre con la voz
// que menos tarda.

const MODELO = 'claude-haiku-5-5';
const RESPUESTA = 900;
const ESPERA = 10_000;
const LARGO = 70;
const RECUERDA = 40;
/** Se le escapa aunque se le diga que no: esa frase se tira. */
const EMPALAGA = /\b(cariño|guap[oa]|cielo|encanto|mi amor)\b/i;

const CUANDO: Record<DeElla, string> = {
  llega: 've acercarse al guerrero, solo en la calle, y abre la pelea sin prisa',
  reta: 'hay un respiro en plena pelea y se mete con él: con su forma de moverse, de colocarse o de atacar',
  esquivo: 'el guerrero acaba de dar un espadazo al aire (de 1 a 5 palabras)',
  tocado: 'acaba de darle un buen golpe (de 1 a 5 palabras)',
  atrapa: 'lo tiene enroscado en el látigo y va a tirar de él (de 1 a 5 palabras)',
  suelta: 'el guerrero se le acaba de soltar del látigo: contrariada, o reconociéndole el mérito (de 1 a 5 palabras)',
  apurada: 'está malherida y no piensa retirarse: más fría y más seria que nunca (de 2 a 6 palabras)',
  gana: 'acaba de derrotar al guerrero, que está en el suelo',
};
/** Sin esto, a Haiku se le ocurre siempre lo mismo. Solo para lo que tiene sitio. */
const GIROS = ['con una corrección de directora', 'con una pregunta', 'con falsa admiración', 'con dos palabras', 'pensando en el encuadre', 'pensando en la luz', 'como si hubiera que repetir la toma', 'sin nombrar el cine para nada', 'con una amenaza tranquila', 'con una verdad incómoda'];
const CON_GIRO: readonly DeElla[] = ['llega', 'reta', 'gana'];

const INSTRUCCIONES = `Eres guionista de un videojuego de peleas con espadas, para mayores de edad, y escribes lo que dice una enemiga, ${claqueta.nombre}, mientras pelea sola contra el guerrero en una calle, con una espada que se suelta en látigo. ${claqueta.como}
Su historia, que asoma como mucho en un detalle: ${claqueta.historia}
Así habla: ${claqueta.ejemplos.map((e) => `«${e}»`).join(' ')}

- Español de España, natural y bien hablado. Cada frase, de 2 a 8 palabras y nunca más de 45 letras: se dice en plena pelea. Que se entienda a la primera y pegue con el momento.
- Le habla a él, de tú. No tiene compañeros, no dice su propio nombre ni el de él. No describe lo que hace con el látigo.
- El rodaje es su manera de mirar, no una muletilla: como mucho una de cada dos frases lo nombra. Nada de chistes, coqueteo («cariño», «guapo», «cielo») ni frases de anuncio.
- Inventa: los ejemplos son solo el tono, y usar uno, entero o cambiado, no vale. Tampoco lo ya dicho. No des por hecho nada que no se te haya contado, ni des cifras.
- La frase sonará un poco más tarde, justo en ese momento.
- Nada de meterse con la raza, el origen, el sexo, la orientación, el cuerpo o la discapacidad de nadie.
- texto: solo lo que se oye, sin acotaciones ni risas.`;

const FORMA = {
  type: 'object',
  properties: { frases: { type: 'array', items: { type: 'object', properties: { encargo: { type: 'integer' }, texto: { type: 'string' } }, required: ['encargo', 'texto'], additionalProperties: false } } },
  required: ['frases'],
  additionalProperties: false,
};

export const esSuyo = (datos: unknown) => Array.isArray((datos as { pide?: unknown } | null)?.pide) && (datos as { pide: { quien?: unknown }[] }).pide[0]?.quien === CLAQUETA;

export async function* improvisar(datos: unknown, claves: Claves, corte: AbortSignal): AsyncGenerator<Ocurrencia | { gasto: Gasto; fallo?: string }> {
  const d = datos as Record<string, unknown>;
  const lista = (cosa: unknown): unknown[] => (Array.isArray(cosa) ? cosa : []);
  const pide = [...new Set(lista(d.pide).map((p) => (p as { momento?: unknown } | null)?.momento))].filter((m): m is DeElla => DE_ELLA.includes(m as DeElla));
  if (!pide.length) throw new PeticionMala('Encargo vacío');
  const dichas = lista(d.dichas).slice(-RECUERDA).map((t) => linea(t, LARGO));
  const pasado = lista(d.pasado).slice(-6).map((t) => linea(t, 90));
  const cliente = new Anthropic({ ...(claves.haiku && { apiKey: claves.haiku }), logLevel: 'off', timeout: ESPERA, maxRetries: 0 });
  const respuesta = await cliente.messages.create(
    {
      model: MODELO,
      max_tokens: RESPUESTA,
      thinking: { type: 'disabled' },
      system: INSTRUCCIONES,
      messages: [
        {
          role: 'user',
          content: [
            linea(d.situacion, 300),
            pasado.length ? `Lo último que ha pasado: ${pasado.join('; ')}.` : 'Aún no ha empezado.',
            dichas.length ? `Gastado, prohibido repetirlo: ${dichas.map((t) => `«${t}»`).join(' ')}` : '',
            'Escribe una frase para cada encargo:',
            ...pide.map((m, i) => `${i}. ${CUANDO[m]}${CON_GIRO.includes(m) ? ` (${alAzar(GIROS)})` : ''}`),
          ].join('\n'),
        },
      ],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: FORMA } },
    },
    { signal: corte },
  );
  if (respuesta.stop_reason !== 'end_turn') throw new Error(`Frases sin acabar: ${respuesta.stop_reason}`);
  const gasto: Gasto = { entra: respuesta.usage.input_tokens, sale: respuesta.usage.output_tokens, voz: 0, buena: 0, chirp: 0 };
  const { frases } = JSON.parse(respuesta.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as { frases: { encargo: number; texto: string }[] };
  const usadas = [...claqueta.ejemplos, ...dichas].map(palabras);
  const buenas = new Map<DeElla, string>();
  for (const { encargo, texto } of frases) {
    const momento = pide[encargo];
    const dice = reir(linea(texto, LARGO * 2)).replace(/<[^>]*>/g, '').trim();
    if (!momento || buenas.has(momento) || !dice || dice.length > LARGO || EMPALAGA.test(dice) || gastada(dice, usadas)) continue;
    buenas.set(momento, dice);
    usadas.push(palabras(dice));
  }
  let fallo: string | undefined;
  if (buenas.size) {
    try {
      const { audios, modelo, gastado } = await hablar([...buenas.values()].map((texto) => ({ texto, actua: '' })), CLAQUETA, claves, corte, true);
      gasto[modelo] += gastado;
      for (const [i, [momento, texto]] of [...buenas].entries()) if (audios[i]) yield { quien: CLAQUETA, momento, texto, audio: audios[i] };
    } catch (error) {
      fallo = error instanceof Error ? error.message : String(error);
    }
  }
  yield { gasto, ...(fallo && { fallo }) };
}
