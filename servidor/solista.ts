import Anthropic from '@anthropic-ai/sdk';
import latigadora from '../voces/latigadora.json' with { type: 'json' };
import { LATIGADORA } from '../src/caracteres.ts';
import { DE_ELLA, type DeElla, type Ocurrencia } from '../src/guion.ts';
import { PeticionMala } from './mando.ts';
import { alAzar, gastada, linea, palabras, reir } from './textos.ts';
import type { Gasto } from './frases.ts';
import { recitar } from './chirp.ts';
import { declamar } from './eleven.ts';
import type { Claves } from './voz.ts';

// Lo que dice la chica del látigo, que pelea sola y le habla al guerrero: se lo inventa Haiku, aparte de la banda, y con su propia voz,
// de ElevenLabs (`eleven`, en voces/latigadora.json); solo si no quedan créditos, con la de reserva
// de Google: que en una pelea no se mezclen dos voces.

const MODELO = 'claude-haiku-5-5';
const RESPUESTA = 900;
const ESPERA = 10_000;
const LARGO = 70;
const RECUERDA = 40;
/** Se le escapa aunque se le diga que no: esa frase se tira. */
const EMPALAGA = /\b(cariño|guap[oa]|cielo|encanto|mi amor)\b/i;

const CUANDO: Record<DeElla, string> = {
  llega: 'acaba de dar con el guerrero: lo señala con la espada, sin bajarla, y le habla antes de pelear. No es un saludo: es una amenaza tranquila, que deje con ganas de oírla (de 5 a 11 palabras, en una o dos frases; cada vez empieza de otra manera, y no con «Ahí estás»)',
  reta: 'hay un respiro en plena pelea y le dice lo que ha visto de él: un punto flaco, o lo que va a pasarle (de 4 a 10 palabras)',
  esquivo: 'el guerrero acaba de dar un espadazo al aire (de 1 a 4 palabras)',
  tocado: 'acaba de darle un buen golpe (de 1 a 4 palabras)',
  atrapa: 'lo tiene enroscado en el látigo y va a tirar de él (de 1 a 4 palabras)',
  suelta: 'el guerrero se le acaba de soltar del látigo a la fuerza, y ella no se altera (de 1 a 5 palabras)',
  apurada: 'está malherida y no piensa retirarse (de 2 a 5 palabras)',
  gana: 'acaba de derrotar al guerrero, que está en el suelo',
};
/** Cómo lo dice: fría y amenazante cuando habla con calma, y a gritos en caliente (lo eligió el usuario el 29-12-2026). */
const FRIA = '[cold, menacing, low voice]';
const A_GRITOS = '[shouting aggressively in the middle of a sword fight]';
const EN_CALIENTE: readonly DeElla[] = ['tocado', 'atrapa', 'apurada'];
/** Sin esto, a Haiku se le ocurre siempre lo mismo. Solo para lo que tiene sitio. */
const GIROS = ['como un diagnóstico', 'como una orden', 'como una advertencia', 'con tres palabras', 'como quien ha visto caer a muchos', 'como quien instruye a un recluta', 'hablando de lo que hace con los pies', 'hablando de su cansancio', 'hablando de su prisa', 'con una verdad incómoda'];
const CON_GIRO: readonly DeElla[] = ['llega', 'reta', 'gana'];
/** Y para cuando lo señala. */
const AL_VERLO = ['lo estaba esperando', 'sabía que vendría por aquí', 'de aquí no pasa', 'lo que les pasó a los que vinieron antes', 'lo que ha visto en cómo anda', 'le han hablado de él y esperaba más', 'le da una última orden', 'cuánto va a durar esto', 'se le ha acabado el camino', 'lo elige a él, entre todos los que hay en la guerra'];
/** Lo mismo, para las cortas. */
const GOLPES = ['una sola palabra', 'una orden', 'lo que él ha hecho mal', 'lo que viene ahora', 'lo que él debería haber hecho', 'una constatación fría', 'una advertencia', 'una pregunta seca', 'como un instructor', 'lo que ella ya sabía que iba a pasar'];

const INSTRUCCIONES = `Eres guionista de un videojuego de acción y espadas, para mayores de edad. Es un mundo inventado, en guerra. El guerrero quiere acabar con el gran enemigo, y se le interpone la compañía que lo sirve. Escribes lo que le dice una de ellos, una mujer, mientras pelea sola contra él, con una espada que se suelta en látigo. ${latigadora.como}
Lo que ella sabe de sí misma y no le cuenta a nadie; es un secreto, así que nunca lo dice ni lo insinúa: ${latigadora.historia}
Así habla: ${latigadora.ejemplos.map((e) => `«${e}»`).join(' ')}

- Español de España, natural y bien hablado. Frases secas, de 2 a 7 palabras y nunca más de 42 letras, salvo que el encargo pida más, y entonces hasta 65. Que se entienda a la primera y pegue con el momento.
- Habla como una persona, no como una máquina: nada de «analizando», «objetivo», «sistema», «datos» ni parecidos, y nada de recuerdos ni de su pasado.
- Va en serio: nada de chistes, ironía, coqueteo, regodeo, coletillas («¿verdad?», «¿eh?»), amenazas de villana de dibujos ni frases de anuncio.
- Le habla a él, de tú. Está sola: no menciona a compañeros ni a quien la manda, ni pone nombre a nadie, a la guerra ni a ningún sitio. No describe lo que hace con el látigo.
- Acierta siempre: un fallo concreto de él solo lo dice si sale en lo que ha pasado. Si no hay nada, habla de algo que valga para cualquiera que pelea.
- No cuenta lo evidente, que ya se ve: nada de «te tengo», «te has soltado», «eso ha dolido», «has fallado» ni «quédate en el suelo».
- Inventa: los ejemplos son solo el tono, y usar uno, entero o cambiado, no vale. Tampoco lo ya dicho. No des cifras.
- La frase sonará un poco más tarde, justo en ese momento.
- Nada de meterse con la raza, el origen, el sexo, la orientación, el cuerpo o la discapacidad de nadie.
- texto: solo lo que se oye, sin acotaciones ni risas.`;

const FORMA = {
  type: 'object',
  properties: { frases: { type: 'array', items: { type: 'object', properties: { encargo: { type: 'integer' }, texto: { type: 'string' } }, required: ['encargo', 'texto'], additionalProperties: false } } },
  required: ['frases'],
  additionalProperties: false,
};

export const esSuyo = (datos: unknown) => Array.isArray((datos as { pide?: unknown } | null)?.pide) && (datos as { pide: { quien?: unknown }[] }).pide[0]?.quien === LATIGADORA;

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
            ...pide.map((m, i) => `${i}. ${CUANDO[m]}; enfoque: ${alAzar(m === 'llega' ? AL_VERLO : CON_GIRO.includes(m) ? GIROS : GOLPES)}`),
          ].join('\n'),
        },
      ],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: FORMA } },
    },
    { signal: corte },
  );
  if (respuesta.stop_reason !== 'end_turn') throw new Error(`Frases sin acabar: ${respuesta.stop_reason}`);
  const gasto: Gasto = { entra: respuesta.usage.input_tokens, sale: respuesta.usage.output_tokens, voz: 0, buena: 0, chirp: 0, eleven: 0 };
  const { frases } = JSON.parse(respuesta.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as { frases: { encargo: number; texto: string }[] };
  const usadas = [...latigadora.ejemplos, ...dichas].map(palabras);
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
      const textos = [...buenas.values()];
      const suya = claves.eleven ? await declamar([...buenas].map(([m, texto]) => `${EN_CALIENTE.includes(m) ? A_GRITOS : FRIA} ${texto}`), latigadora.eleven, claves.eleven, corte) : undefined;
      let audios = suya?.audios ?? [];
      gasto.eleven = suya?.gastado ?? 0;
      fallo = suya?.fallo;
      const prestada = (!suya || suya.agotada) && !audios.some(Boolean);
      if (prestada) {
        const reserva = await recitar(textos, LATIGADORA, claves.chirp, corte);
        gasto.chirp = reserva.gastado;
        audios = reserva.audios;
      }
      for (const [i, [momento, texto]] of [...buenas].entries()) if (audios[i]) yield { quien: LATIGADORA, momento, texto, audio: audios[i], ...(prestada && { prestada }) };
    } catch (error) {
      fallo = error instanceof Error ? error.message : String(error);
    }
  }
  yield { gasto, ...(fallo && { fallo }) };
}
