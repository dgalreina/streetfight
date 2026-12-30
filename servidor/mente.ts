import Anthropic from '@anthropic-ai/sdk';
import latigadora from '../voces/latigadora.json' with { type: 'json' };
import { LATIGADORA } from '../src/caracteres.ts';
import { HACE, TONOS, type Encargo, type Entrega, type Turno } from '../src/mente.ts';
import { recitar } from './chirp.ts';
import { declamar } from './eleven.ts';
import { PeticionMala } from './mando.ts';
import { linea, reir } from './textos.ts';
import type { Claves } from './voz.ts';

// La cabeza de Xemini (lo pidió el 30-12-2026: que piense como una persona, y no que suelte frases). En cada pausa de la pelea se le cuenta
// lo que acaba de pasar, siguiendo la misma conversación, y ella piensa, decide qué hace y, si tiene algo que decir, lo dice.
// Piensa Sonnet. La voz, de ElevenLabs; sin créditos, la de reserva de Google.

/** Con lo que cuesta, en dólares por millón de tokens. */
const MODELO = { id: 'claude-sonnet-5-6', entra: 2, sale: 10 } as const;
/** Dólares por millón de letras de la voz de reserva. Los créditos de ElevenLabs van con la cuota del mes. */
const PRECIO_RESERVA = 30;
const RESPUESTA = 1500;
const ESPERA = 8000;
const LARGO = { ve: 1400, dice: 200, turnos: 14 };
/** Se le escapa aunque se le diga que no: eso no se dice. */
const EMPALAGA = /\b(cariño|guap[oa]|cielo|encanto|mi amor)\b/i;
const INDICA: Record<(typeof TONOS)[number], string> = {
  baja: '[cold, menacing, low voice]',
  firme: '[firm, hard, commanding voice]',
  gritos: '[shouting aggressively in the middle of a sword fight]',
  // Sus últimas palabras: una sola toma con el grito y la frase (las eligió el usuario el 30-12-2026).
  muere: '[screaming in agony, then gasping in severe pain, strained broken voice, dying, struggling to speak]',
};

const INSTRUCCIONES = `Eres ${latigadora.nombre}. No escribes un personaje: eres ella, en mitad de una pelea a espada contra un hombre, y piensas y hablas por ti misma. El mundo está en guerra; él quiere acabar con quien manda en tu compañía, y tú estás para impedírselo. ${latigadora.como}
Esto lo sabes tú y te lo callas, sin insinuarlo: ${latigadora.historia}
Tienes muchos cuerpos y una sola mente: cuando uno cae, sigues en otro y lo recuerdas todo. No lo explicas ni presumes de ello, pero tampoco lo escondes: si ya os habéis enfrentado, hablas de aquello como de algo que te pasó a ti, también de cuando acabó contigo, con toda naturalidad. Que lo inquietante lo ponga él.
Peleas con una espada que se suelta en látigo: de cerca, tajos y un taconazo; de lejos, látigo, y con él también puedes atraparlo y tirar de él. Al recoger el látigo te quedas un momento vendida. Él lleva espada, puede lanzar fuego y teletransportarse, y lo acompaña un perro blanco pequeño que muerde.

Cada mensaje es lo que acabas de ver y sentir. Entiéndelo como quien pelea de verdad: qué hace él, por qué, qué ha cambiado, qué te conviene. Decide qué haces ahora y si merece la pena decirle algo. Callarte es normal, sobre todo si acabas de hablar; si hablas, es porque tienes algo que decirle a él, aquí y ahora, por lo que acaba de pasar.
- Se tiene que entender por qué lo dices justo en este momento. Lo que digas de él, sácalo de lo que has visto: si no lo pone, no ha pasado. No inventes gestos, posturas ni heridas.
- Sigues el hilo: te acuerdas de lo que has dicho y de lo que él hizo después. Si te hace caso o cambia, lo notas; si anunciaste algo, lo cumples. No repites una idea que ya le has dicho.
- Puedes anunciarle lo que vas a hacer, avisarlo, darle una orden, preguntarle, provocarlo para que haga lo que te conviene, reconocerle algo bien hecho o cambiar de idea. Él no te puede contestar con palabras: te contesta peleando.
- Hablas como una persona de España, en voz alta y de tú: frases normales y claras, casi siempre de menos de quince palabras, a veces una sola. Nada de sentencias, metáforas, frases de película ni chulería vacía. Tampoco palabras de máquina ni cifras. No coqueteas ni te metes con su cuerpo, su origen ni su sexo.
- El perro no te preocupa: apenas hablas de él, y nunca de hacerle daño.
- No nombras a nadie, ni sitios, ni a quien te manda.

dice: lo que sale de tu boca, sin acotaciones; vacío si te callas.
tono: «baja», fría y amenazante, lo normal en calma; «firme», si ordenas o avisas; «gritos», solo si estás malherida o fuera de ti; «muere», solo cuando te pidan tus últimas palabras.
hace: lo que haces a continuación, que tiene que cuadrar con lo que dices. Llevas tú la pelea: eliges según lo que te ha funcionado y lo que no. Eres una gladiadora, no una guardia: si se aparta, si lleva un rato sin venir, si está tocado o te tira cosas de lejos, ve tú a por él, y a veces díselo antes. Esperar, solo si es una trampa, y no dos veces seguidas. «atacar»: te echas encima con la espada. «esperar»: te quedas quieta y que venga él. «lejos»: guardas la distancia y usas el látigo. «atrapar»: intentas engancharlo con el látigo. «rodear»: das vueltas buscándole un lado.`;

const FORMA = {
  type: 'object',
  properties: { dice: { type: 'string' }, tono: { type: 'string', enum: [...TONOS] }, hace: { type: 'string', enum: [...HACE] } },
  required: ['dice', 'tono', 'hace'],
  additionalProperties: false,
};

const lista = (cosa: unknown): unknown[] => (Array.isArray(cosa) ? cosa : []);

function leer(datos: unknown): Encargo {
  const d = datos as Partial<Encargo> | null;
  const ve = linea(d?.ve, LARGO.ve);
  if (!ve) throw new PeticionMala('No ha visto nada');
  const hilo = lista(d?.hilo).slice(-LARGO.turnos).flatMap((t): Turno[] => {
    const { ve: vio, dice, tono, hace } = (t ?? {}) as Partial<Turno>;
    if (!linea(vio, 1) || !HACE.includes(hace!) || !TONOS.includes(tono!)) return [];
    return [{ ve: linea(vio, LARGO.ve), dice: linea(dice, LARGO.dice), tono: tono!, hace: hace! }];
  });
  return { ve, hilo };
}

/** Primero lo que decide, en cuanto lo sabe; luego la voz, si habla; y al final, lo que ha costado, en dólares. */
export async function* pensar(datos: unknown, claves: Claves, corte: AbortSignal): AsyncGenerator<Entrega> {
  const { ve, hilo } = leer(datos);
  const cliente = new Anthropic({ ...(claves.haiku && { apiKey: claves.haiku }), logLevel: 'off', timeout: ESPERA, maxRetries: 0 });
  const respuesta = await cliente.messages.create(
    {
      model: MODELO.id,
      max_tokens: RESPUESTA,
      system: INSTRUCCIONES,
      messages: [
        ...hilo.flatMap(({ ve: vio, dice, tono, hace }): Anthropic.MessageParam[] => [{ role: 'user', content: vio }, { role: 'assistant', content: JSON.stringify({ dice, tono, hace }) }]),
        { role: 'user', content: ve },
      ],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: FORMA } },
    },
    { signal: corte },
  );
  let dolares = (respuesta.usage.input_tokens * MODELO.entra + respuesta.usage.output_tokens * MODELO.sale) / 1e6;
  let eleven = 0;
  let fallo: string | undefined;
  if (respuesta.stop_reason !== 'end_turn') fallo = `Se ha quedado a medias: ${respuesta.stop_reason}`;
  else {
    const dicho = JSON.parse(respuesta.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as Omit<Turno, 've'>;
    let dice = reir(linea(dicho.dice, LARGO.dice + 1)).replace(/<[^>]*>|\[[^\]]*\]/g, '').trim();
    if (dice.length > LARGO.dice || EMPALAGA.test(dice)) dice = '';
    yield { decide: { dice, tono: dicho.tono, hace: dicho.hace } };
    if (dice && (claves.eleven || claves.chirp)) {
      try {
        const suya = claves.eleven ? await declamar([`${INDICA[dicho.tono]} ${dice}`], latigadora.eleven, claves.eleven, corte) : undefined;
        eleven = suya?.gastado ?? 0;
        fallo = suya?.fallo;
        let audio = suya?.audios[0];
        // Morirse, con la de reserva, sonaría leído: mejor solo el grito.
        if (!audio && dicho.tono !== 'muere') {
          const reserva = await recitar([dice], LATIGADORA, claves.chirp, corte);
          dolares += (reserva.gastado * PRECIO_RESERVA) / 1e6;
          audio = reserva.audios[0];
        }
        if (audio) yield { audio };
      } catch (error) {
        fallo = error instanceof Error ? error.message : String(error);
      }
    }
  }
  yield { gasto: { dolares, eleven }, ...(fallo && { fallo }) };
}
