import Anthropic from '@anthropic-ai/sdk';
import frases from '../voces/frases.json' with { type: 'json' };
import { HECHOS, type Consejo, type Hecho, type Parte } from '../src/consejo.ts';
import type { Tactica } from '../src/mando.ts';

// Lo que decide el cabecilla, sin saber quién lo sirve: en el ordenador, vite (servidor/local.ts).

const MODELO = 'claude-haiku-5-5';
const RESPUESTA = 200;
/** Si tarda más, ya no llega a tiempo: el juego decide solo, así que no se reintenta. */
const ESPERA = 3200;

export class PeticionMala extends Error {}

const TACTICAS: Record<Tactica, string> = {
  rodear: 'los demás se abren en círculo y atacan a la vez a tu señal. Buena si se queda quieto o encadena golpes sobre uno; peor si se escapa con magia.',
  emboscada: 'uno lo entretiene y el resto se esconde agachado detrás de muretes y cajas, y le salen a tu señal o cuando se acerca. Los más heridos descansan. Buena si vais perdiendo o si persigue mucho.',
  altura: 'el tirador se sube a un alto y dispara desde allí mientras los demás pelean. Buena si el jugador no usa magia ni fuego para alcanzarlo.',
  pinza: 'uno lo entretiene de frente, hablándole y amagando, mientras otro da la vuelta en silencio y le ataca por la espalda. Buena si sois pocos o si se fija mucho en uno; peor si no para quieto.',
  muro: 'el del escudo va delante y los demás detrás, y al llegar salen por los lados. Buena si lanza fuego o ataca siempre de frente.',
};
const CLASES = { soldado: 'soldado', escudo: 'soldado con escudo', rapido: 'espadachín rápido y frágil', tirador: 'tirador', patron: 'el Patrón', latigo: '' };
const CUENTA: Record<Hecho, string> = {
  esquiva: 'volteretas',
  teletransporte: 'teletransportes con magia',
  fuego: 'bolas de fuego',
  sube: 'veces que se subió a algo',
};

const numero = (n: unknown, max: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : 0);
const barajar = <T>(cosas: readonly T[]) => cosas.map((c) => [Math.random(), c] as const).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
const esTactica = (t: unknown): t is Tactica => typeof t === 'string' && Object.hasOwn(TACTICAS, t);

/** Comprueba lo que llega del navegador y se queda solo con lo conocido. */
function leer(datos: unknown): Parte {
  const d = (datos ?? {}) as Record<string, any>;
  if (!Array.isArray(d.enemigos) || !Array.isArray(d.posibles) || !Array.isArray(d.pasadas)) throw new PeticionMala('Parte incompleto');
  const enemigos = d.enemigos.slice(0, 5).map((e: any) => {
    if (!Object.hasOwn(CLASES, String(e?.clase))) throw new PeticionMala('Enemigo desconocido');
    return { id: numero(e.id, 4), clase: e.clase as Parte['enemigos'][number]['clase'], vida: numero(e.vida, 100), lejos: numero(e.lejos, 99) };
  });
  const posibles = [...new Set(d.posibles.filter(esTactica))] as Tactica[];
  if (enemigos.length < 2 || !posibles.length) throw new PeticionMala('No hay nada que decidir');
  return {
    oleada: numero(d.oleada, 999),
    enemigos,
    vida: numero(d.vida, 100),
    posibles,
    hechos: Object.fromEntries(HECHOS.map((h) => [h, numero(d.hechos?.[h], 99)])),
    pasadas: d.pasadas.slice(-6).filter((p: any) => esTactica(p?.tactica)).map((p: any) => ({ tactica: p.tactica, hizo: numero(p.hizo, 100), costo: numero(p.costo, 500) })),
  };
}

const INSTRUCCIONES = `Eres el cabecilla de una banda en un juego de acción con espadas. Mandas a los tuyos contra un único guerrero muy hábil, el jugador. Cada pocos segundos te llega cómo va la pelea y decides la siguiente orden.

Tus tácticas:
${Object.entries(TACTICAS).map(([t, que]) => `- ${t}: ${que}`).join('\n')}

Cómo decides:
- Fíjate en cómo pelea el jugador y en lo que ha funcionado o no. Repite lo que le hace daño, pero sin volverte previsible: no más de dos veces seguidas lo mismo.
- Que sea divertido: si le queda poca vida, dale algún respiro; si os está arrasando, junta a los tuyos y ponte astuto.
- motivo: en menos de diez palabras, por qué.
- tactica: solo una de las que puedes mandar ahora; las que no se pueden, ni las nombres. Al empezar, cuando aún no sabes cómo pelea, no abras siempre igual.
- otra: tu segunda opción, distinta, también de las que puedes mandar ahora. Si solo hay una, repítela.
- frase: el número de la frase que gritas, de las de esa táctica. Ve cambiando.
- cebo: el número de quien entretiene al jugador si mandas emboscada; mejor uno sano y resistente. En las demás tácticas no cuenta.
- prisa: true para volver a mandar enseguida, false para dejar respirar.`;

function contar({ oleada, enemigos, vida, posibles, hechos, pasadas }: Parte) {
  const imposibles = Object.keys(TACTICAS).filter((t) => !posibles.includes(t as Tactica));
  const hizo = HECHOS.filter((h) => hechos[h]).map((h) => `${hechos[h]} ${CUENTA[h]}`);
  return [
    `Oleada ${oleada}. Al jugador le queda el ${vida}% de la vida.`,
    `Los tuyos: ${enemigos.map((e, i) => `n.º ${e.id}${i ? '' : ' (tú)'}, ${CLASES[e.clase]}, vida ${e.vida}%, a ${e.lejos} m`).join('; ')}.`,
    `Desde tu última orden, el jugador: ${hizo.join(', ') || 'casi nada'}.`,
    pasadas.length ? `Órdenes anteriores, de la más antigua a la última: ${pasadas.map((p) => `${p.tactica} (él perdió ${p.hizo}% de vida; vosotros, ${p.costo}% entre todos)`).join('; ')}.` : 'Aún no has dado ninguna orden.',
    imposibles.length ? `Ahora mismo NO se puede: ${imposibles.join(', ')}.` : '',
    `Puedes mandar ahora SOLO ${posibles.length === 1 ? 'esta' : 'una de estas'}:`,
    // Barajadas: si no, tiende a la primera.
    ...barajar(posibles).map((t) => `- ${t}: ${barajar(frases[t].map((f, i) => `${i + 1} «${f}»`)).join(' ')}`),
  ].join('\n');
}

/** Siempre la misma: cambiarla en cada pregunta la hace tardar más. Lo que no toque se descarta después. */
const FORMA = {
  type: 'object',
  properties: {
    motivo: { type: 'string' },
    tactica: { type: 'string', enum: Object.keys(TACTICAS) },
    otra: { type: 'string', enum: Object.keys(TACTICAS) },
    frase: { type: 'integer', enum: [1, 2, 3] },
    cebo: { type: 'integer', enum: [0, 1, 2, 3, 4] },
    prisa: { type: 'boolean' },
  },
  required: ['motivo', 'tactica', 'otra', 'frase', 'cebo', 'prisa'],
  additionalProperties: false,
};

/** Decide la siguiente orden. `motivo` es solo para verlo en la consola. */
export async function decidir(datos: unknown, clave: string, corte?: AbortSignal): Promise<{ consejo: Consejo; motivo: string; gasto: Anthropic.Usage }> {
  const parte = leer(datos);
  // Sin clave propia, la librería usa la sesión de este ordenador, si la hay.
  const cliente = new Anthropic({ ...(clave && { apiKey: clave }), logLevel: 'off', timeout: ESPERA, maxRetries: 0 });
  const respuesta = await cliente.messages.create(
    {
      model: MODELO,
      max_tokens: RESPUESTA,
      // Sin pensar antes: aquí manda la rapidez.
      thinking: { type: 'disabled' },
      system: INSTRUCCIONES,
      messages: [{ role: 'user', content: contar(parte) }],
      output_config: {
        effort: 'low',
        format: {
          type: 'json_schema',
          schema: FORMA,
        },
      },
    },
    { signal: corte },
  );
  if (respuesta.stop_reason !== 'end_turn') throw new Error(`Orden sin acabar: ${respuesta.stop_reason}`);
  const { motivo, tactica: primera, otra: segunda, frase, cebo, prisa } = JSON.parse(respuesta.content.map((b) => (b.type === 'text' ? b.text : '')).join(''));
  const [tactica, otra] = [primera, segunda].filter((t) => parte.posibles.includes(t));
  if (!tactica) throw new Error('Ha mandado algo imposible');
  // Si esa táctica no tiene tantas frases, el juego elige una.
  return { consejo: { tactica, ...(otra && { otra }), frase: numero(frase, 3) - 1, cebo: numero(cebo, 4), prisa: prisa === true }, motivo: String(motivo).slice(0, 120), gasto: respuesta.usage };
}
