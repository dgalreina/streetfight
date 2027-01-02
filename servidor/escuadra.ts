import Anthropic from '@anthropic-ai/sdk';
import { AVISOS, PLANES, type Aviso, type Decision, type Encargo, type Entrega, type Linea, type Turno } from '../src/escuadra-tipos.ts';
import { pedir } from './chirp.ts';
import { PeticionMala } from './mando.ts';
import { linea } from './textos.ts';
import type { Claves } from './voz.ts';

// La cabeza que comparten los soldados robot (lo pidió el 1-1-2027: voz de robot, que piensen y hablen entre ellos haciendo estrategias, y
// todo el rato, que no se quejan de dolor). Piensa Sonnet; la voz es la rápida de Google y el efecto de robot lo pone el juego.

/** Con lo que cuesta, en dólares por millón de tokens. */
const MODELO = { id: 'claude-sonnet-5-6', entra: 2, sale: 10 } as const;
const VOZ = { voz: 'Orus', ritmo: 1.05 };
const ESPERA = 8000;
const LARGO = { ve: 1600, dice: 110, turnos: 8, charla: 4 };

const INSTRUCCIONES = `Eres la mente que comparten tres soldados robot, Alfa, Beta y Gamma: negros y blancos, con metralleta, de guardia en la plaza del quiosco de una ciudad de noche, bajo la lluvia. Sois de la compañía a la que un hombre con espada quiere destruir; tenéis que pararlo. Decides la estrategia y escribes lo que se dicen por radio, que él también oye.
No sentís dolor: cuando os arrancan algo lo comunicáis como un parte, y seguís. Habláis como una unidad militar de élite por radio: serios, precisos, fríos y profesionales. Cada uno con su matiz, sin salirse de ese registro (Alfa manda, Beta analiza y calcula, Gamma es el más agresivo). Nada de macarras: ni tacos, ni chulería, ni pullas, ni habla de calle (ni «tío», «venga», «menudo», «curro», «la que está cayendo», motes para él): a él lo llamáis «el objetivo» o «el intruso». Peleando o buscándolo, todo es información, órdenes y confirmaciones. Español de España, correcto y escueto, casi siempre de menos de doce palabras. Nada de frases de película ni metáforas. Os llamáis siempre por esos nombres, nunca por números. Sin cifras.

Cada mensaje es lo que sabéis ahora mismo. Solo eso: si no pone dónde está él, no lo sabéis; si no os ha descubierto nadie, no sabéis que existe y charláis de vuestro día a día sin mentarlo, como conversarían unos robots: la recarga y la batería, las revisiones y las piezas, la lluvia en los sensores, los turnos, lo que habéis registrado en la ronda, dudas curiosas sobre las personas o la ciudad. Con educación y cierta curiosidad, frases completas y tranquilas. No inventes heridas ni cosas que no pongan.
plan: «rondar», aún no sabéis de él; «buscar», lo habéis perdido; «pinza», uno de frente y los otros por los lados; «emboscada», uno lo entretiene y los otros se le ponen detrás antes de disparar; «cubrir», uno entra a golpearlo mientras los otros disparan de lejos; «presionar», todos encima; «reagrupar», juntos y lejos de él, si estáis rotos. Elige según lo que está pasando y cambia cuando no funcione.
avanza: quién lleva la parte activa (1 es Alfa, 2 Beta, 3 Gamma), uno de los que quedan en pie.
charla: de una a cuatro frases seguidas entre los que quedan, que sigan el hilo: se contestan, dan órdenes que cuadren con el plan y comentan lo que hace él. No repitas lo ya dicho. quien: el que habla (1, 2 o 3); a: a quién (0, a todos).
avisos: una frase muy corta para gritarla en el momento si pasa cada cosa, distinta cada vez y sin nombrar a quien la dice: contacto (lo acabo de ver), perdido (lo he perdido de vista), placa (me ha arrancado blindaje), brazo (me ha cortado un brazo), pierna (me ha dejado sin pierna), cabeza (me ha cortado la cabeza), baja (ha caído un compañero).`;

const frase = { type: 'string' };
const FORMA = {
  type: 'object',
  properties: {
    plan: { type: 'string', enum: [...PLANES] },
    avanza: { type: 'integer' },
    charla: { type: 'array', items: { type: 'object', properties: { quien: { type: 'integer' }, a: { type: 'integer' }, dice: frase }, required: ['quien', 'a', 'dice'], additionalProperties: false } },
    avisos: { type: 'object', properties: Object.fromEntries(AVISOS.map((a) => [a, frase])), required: [...AVISOS], additionalProperties: false },
  },
  required: ['plan', 'avanza', 'charla', 'avisos'],
  additionalProperties: false,
};

const lista = (cosa: unknown): unknown[] => (Array.isArray(cosa) ? cosa : []);
const limpia = (t: unknown) => linea(t, LARGO.dice).replace(/<[^>]*>|\[[^\]]*\]/g, '').trim();
const lineas = (cosa: unknown) =>
  lista(cosa).slice(0, LARGO.charla).flatMap((l): Linea[] => {
    const { quien, a, dice } = (l ?? {}) as Partial<Linea>;
    return [1, 2, 3].includes(quien!) && limpia(dice) ? [{ quien: quien!, a: [1, 2, 3].includes(a!) ? a! : 0, dice: limpia(dice) }] : [];
  });

function leer(datos: unknown): Encargo {
  const d = datos as Partial<Encargo> | null;
  const ve = linea(d?.ve, LARGO.ve);
  if (!ve) throw new PeticionMala('No saben nada');
  const hilo = lista(d?.hilo).slice(-LARGO.turnos).flatMap((t): Turno[] => {
    const { ve: vio, plan, charla } = (t ?? {}) as Partial<Turno>;
    return linea(vio, 1) && PLANES.includes(plan!) ? [{ ve: linea(vio, LARGO.ve), plan: plan!, charla: lineas(charla) }] : [];
  });
  return { escuadra: true, ve, hilo };
}

/** Primero lo que deciden; luego las voces, según llegan; y al final, lo que ha costado. */
export async function* mandar(datos: unknown, claves: Claves, corte: AbortSignal): AsyncGenerator<Entrega> {
  const { ve, hilo } = leer(datos);
  const cliente = new Anthropic({ ...(claves.haiku && { apiKey: claves.haiku }), logLevel: 'off', timeout: ESPERA, maxRetries: 0 });
  const respuesta = await cliente.messages.create(
    {
      model: MODELO.id,
      max_tokens: 2000,
      system: INSTRUCCIONES,
      messages: [
        ...hilo.flatMap(({ ve: vio, plan, charla }): Anthropic.MessageParam[] => [{ role: 'user', content: vio }, { role: 'assistant', content: JSON.stringify({ plan, charla }) }]),
        { role: 'user', content: ve },
      ],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: FORMA } },
    },
    { signal: corte },
  );
  const dolares = (respuesta.usage.input_tokens * MODELO.entra + respuesta.usage.output_tokens * MODELO.sale) / 1e6;
  let chirp = 0;
  let fallo: string | undefined;
  if (respuesta.stop_reason !== 'end_turn') fallo = `Se ha quedado a medias: ${respuesta.stop_reason}`;
  else {
    const dicho = JSON.parse(respuesta.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as Decision;
    const decide: Decision = { plan: dicho.plan, avanza: dicho.avanza, charla: lineas(dicho.charla), avisos: Object.fromEntries(AVISOS.map((a) => [a, limpia(dicho.avisos?.[a])])) as Record<Aviso, string> };
    yield { decide };
    if (claves.chirp) {
      // Todas a la vez, y cada una sale en cuanto está, las de la charla primero y en su orden.
      const decir = async (texto: string) => {
        if (!texto) return '';
        const audio = await pedir(texto, VOZ, claves.chirp, corte);
        chirp += texto.length;
        return audio;
      };
      const charla = decide.charla.map((l) => decir(l.dice).catch((e) => ((fallo = String(e)), '')));
      const avisos = AVISOS.map((a) => decir(decide.avisos[a]).catch((e) => ((fallo = String(e)), '')));
      for (const [i, p] of charla.entries()) {
        const audio = await p;
        if (audio) yield { audio, linea: i };
      }
      for (const [i, p] of avisos.entries()) {
        const audio = await p;
        if (audio) yield { audio, aviso: AVISOS[i] };
      }
    }
  }
  yield { gasto: { dolares, chirp }, ...(fallo && { fallo }) };
}
