import Anthropic from '@anthropic-ai/sdk';
import personalidades from '../voces/personalidades.json' with { type: 'json' };
import { MOMENTOS, type Encargo, type Momento, type Ocurrencia } from '../src/guion.ts';
import { PeticionMala } from './mando.ts';
import { hablar, sitio, type Claves } from './voz.ts';

// Haiku se inventa lo que van a decir los enemigos y Google le pone voz, unos segundos antes de que haga falta.

const MODELO = 'claude-haiku-5-5';
const RESPUESTA = 2000;
const ESPERA = 10_000;
/** Frases por encargo, y letras de cada una, como mucho. */
const PEDIDAS = 12;
const LARGO = 100;
/** Las que se pasan de aquí se tiran: en plena pelea no da tiempo a oírlas. */
const LARGUISIMA = 75;
/** De lo ya dicho, cuánto se le recuerda. */
const RECUERDA = 60;
/** Por dónde puede tirar cada frase: sin esto, a Haiku se le ocurre siempre lo mismo. */
const GIROS = [
  'con una comparación absurda', 'con una pregunta', 'como si hablara con un compañero', 'presumiendo', 'con una amenaza', 'dándole un consejo falso',
  'acordándose de alguien de su familia', 'quejándose de su trabajo de matón', 'metiéndose con su espada', 'metiéndose con cómo se mueve', 'dándole la razón con sorna',
  'exagerando', 'hablando de comida', 'como si narrara el combate', 'con dos palabras y ya', 'apostando algo',
];
/** A los que les pega un giro: los demás tienen que entenderse o son un grito. */
const CON_GIRO: readonly Momento[] = ['empieza', 'pulla', 'falla', 'fallafuego', 'acierta', 'compi', 'solo', 'magia', 'pierden', 'animado', 'combo', 'repite', 'esquiva', 'victoria'];

const CUANDO: Record<Momento, string> = {
  empieza: 'es el cabecilla y aparece el guerrero: abre la pelea',
  rodear: 'es el cabecilla y ORDENA a los suyos rodearlo en círculo',
  emboscada: 'es el cabecilla y ORDENA a los suyos esconderse detrás de los muros y cajas mientras uno lo entretiene',
  altura: 'es el cabecilla y ORDENA al tirador subirse a un sitio alto y disparar desde allí',
  muro: 'es el cabecilla y ORDENA que el del escudo vaya delante y los demás detrás',
  ahora: 'es el cabecilla y da la SEÑAL de atacar todos a la vez ya mismo (de 1 a 4 palabras)',
  fuego: 'es el cabecilla y AVISA de que el guerrero va a lanzar una bola de fuego: que se aparten (de 2 a 5 palabras)',
  voy: 'le acaban de dar una orden y responde que va, con más o menos ganas (de 1 a 5 palabras)',
  duele: 'el guerrero acaba de darle un golpe a este personaje, que se queja (de 1 a 6 palabras)',
  caido: 'acaba de caer su cabecilla',
  relevo: 'toma el mando porque ha caído el cabecilla',
  solo: 'han caído todos los demás y se queda solo contra el guerrero',
  magia: 'el guerrero acaba de desaparecer y salir por otro lado con magia',
  victoria: 'acaban de derrotar al guerrero',
  falla: 'el guerrero ha dado un espadazo al aire',
  fallafuego: 'el guerrero ha fallado una bola de fuego',
  acierta: 'este personaje acaba de darle un buen golpe al guerrero y se crece',
  repite: 'el guerrero repite siempre el mismo golpe',
  combo: 'el guerrero acaba de hacer un combo espectacular',
  esquiva: 'el guerrero no para de esquivar dando volteretas',
  compi: 'el guerrero acaba de tumbar a un compañero',
  pierden: 'van perdiendo, casi todos malheridos',
  animado: 'al guerrero le queda muy poca vida',
  pulla: 'hay un momento de calma y se mete con él, porque sí o por algo que haya pasado en la pelea',
};

const INSTRUCCIONES = `Escribes lo que gritan los enemigos de un videojuego de peleas con espadas, para mayores de edad. Son una banda de cinco matones de barrio contra un único guerrero, el jugador. Hablan español de España, de la calle.

Los personajes:
${personalidades.map((p, i) => `${i}. ${p.nombre}: ${p.como} Así habla: ${p.ejemplos.map((e) => `«${e}»`).join(' ')}`).join('\n')}

Cómo escribes:
- Cada frase la grita alguien en plena pelea: cortísima, de 2 a 8 palabras y nunca más de 50 letras. Natural, con gracia y fiel a su personaje. Mejor una idea que dos. Primero que se entienda y tenga sentido en ese momento (quién ha dado y quién ha recibido); luego, la gracia.
- Inventa: no copies los ejemplos. Lo ya dicho está gastado, lo dijera quien lo dijera: ni las mismas palabras ni la misma broma, tampoco en las órdenes. Evita los chistes manidos.
- Se les oye pensar: en las órdenes y las pullas sueltan en voz alta lo que han notado de cómo pelea el guerrero, y qué piensan hacer con eso (por ejemplo, si no para de rodar: «Siempre rueda... ¡cerradle el paso!»).
- Aprovecha lo que ha pasado en la pelea cuando venga a cuento, sobre todo en las pullas, pero sin dar cifras exactas. No des por hecho nada que no se te haya contado.
- La frase sonará un poco más tarde, justo en el momento indicado: escríbela para ese momento. Solo las pullas pueden hablar de algo que ha pasado hace poco; las demás tienen que valer igual dentro de unos minutos.
- Si un encargo trae un giro entre paréntesis, tira por ahí a tu manera, sin nombrarlo, siempre que pegue con el personaje y el momento.
- Las órdenes tienen que entenderse: queda claro qué deben hacer los demás.
- Al guerrero le hablan de tú. Pueden soltar tacos e insultos, sobre todo el malhablado, pero nada de meterse con la raza, el origen, el sexo, la orientación o la discapacidad de nadie.
- texto: solo lo que se oye. Si se ríe o suspira, pon <laugh> o <sigh> en su sitio, y no lo escribas con letras.
- actua: en menos de ocho palabras, cómo lo dice (por ejemplo: «aguantándose la risa», «a voz en grito», «entre dientes»).
- responde: cuando pegue, más o menos en la mitad de las pullas y comentarios y nunca en las órdenes, señales, avisos ni quejas, el número del personaje que le contesta, de los que pueden: le manda callar, le sigue la broma, le lleva la contraria. Si nadie contesta, -1.
- respuesta y actua_respuesta: lo que contesta, aún más corto (de 1 a 5 palabras), y cómo. Vacíos si nadie contesta.`;

const FORMA = {
  type: 'object',
  properties: {
    frases: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          encargo: { type: 'integer' },
          texto: { type: 'string' },
          actua: { type: 'string' },
          responde: { type: 'integer', enum: [-1, 0, 1, 2, 3, 4] },
          respuesta: { type: 'string' },
          actua_respuesta: { type: 'string' },
        },
        required: ['encargo', 'texto', 'actua', 'responde', 'respuesta', 'actua_respuesta'],
        additionalProperties: false,
      },
    },
  },
  required: ['frases'],
  additionalProperties: false,
};

const entero = (n: unknown, max: number) => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max ? n : undefined);
const linea = (t: unknown, max: number) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Comprueba lo que llega del navegador y se queda solo con lo conocido. */
function leer(datos: unknown): Encargo {
  const d = (datos ?? {}) as Record<string, any>;
  if (!Array.isArray(d.pide) || !Array.isArray(d.presentes) || !Array.isArray(d.pasado) || !Array.isArray(d.dichas)) throw new PeticionMala('Encargo incompleto');
  const pide = d.pide.slice(0, PEDIDAS).map((p: any) => {
    const quien = entero(p?.quien, personalidades.length - 1);
    if (quien === undefined || !MOMENTOS.includes(p.momento)) throw new PeticionMala('Encargo desconocido');
    return { quien, momento: p.momento as Momento };
  });
  if (!pide.length) throw new PeticionMala('Encargo vacío');
  return {
    pide,
    presentes: d.presentes.slice(0, 5).filter((p: unknown) => entero(p, personalidades.length - 1) !== undefined),
    pasado: d.pasado.slice(-12).map((t: unknown) => linea(t, 90)),
    dichas: d.dichas.slice(-RECUERDA).map((t: unknown) => linea(t, LARGO)),
    situacion: linea(d.situacion, 200),
  };
}

/** Solo contestan los que ya tienen algo encargado: así no hay que pedir otra voz. */
const contestan = (pide: Encargo['pide'], presentes: number[]) => presentes.filter((p) => pide.some(({ quien }) => quien === p));

const contar = ({ pide, presentes, pasado, dichas, situacion }: Encargo) =>
  [
    situacion,
    pasado.length ? `Lo último que ha pasado, de lo más antiguo a lo más reciente: ${pasado.join('; ')}.` : 'Acaba de empezar.',
    `Presentes: ${presentes.map((p) => personalidades[p].nombre).join(', ')}. Pueden contestar: ${contestan(pide, presentes).map((p) => `${p} (${personalidades[p].nombre})`).join(', ') || 'nadie'}.`,
    dichas.length ? `Gastado, prohibido repetirlo: ${dichas.map((t) => `«${t}»`).join(' ')}` : '',
    'Escribe una frase para cada encargo:',
    ...pide.map(({ quien, momento }, i) => `${i}. ${personalidades[quien].nombre} (${personalidades[quien].como.split('.')[0].toLowerCase()}): ${CUANDO[momento]}.${CON_GIRO.includes(momento) ? ` (${GIROS[Math.floor(Math.random() * GIROS.length)]})` : ''}`),
  ].join('\n');

export interface Gasto {
  entra: number;
  sale: number;
  /** Tokens de sonido, de la voz barata y de la buena. */
  voz: number;
  buena: number;
  /** Letras dichas con la voz de reserva. */
  chirp: number;
}

const palabras = (texto: string) => new Set(texto.toLowerCase().replace(/<[^>]*>/g, ' ').match(/\p{L}+/gu));
/** Si se parece demasiado a algo ya dicho. Un «¡Voy!» sí se puede repetir. */
function gastada(texto: string, dichas: readonly Set<string>[]) {
  const suyas = palabras(texto);
  if (suyas.size < 3) return false;
  return dichas.some((otras) => {
    const comunes = [...suyas].filter((p) => otras.has(p)).length;
    return comunes / (suyas.size + otras.size - comunes) >= 0.7;
  });
}

/** Va soltando las frases según tienen voz; la última entrega es lo que ha costado todo. */
export async function* inventar(datos: unknown, claves: Claves, corte: AbortSignal): AsyncGenerator<Ocurrencia | { gasto: Gasto; fallo?: string; espera?: number }> {
  const encargo = leer(datos);
  // Con la voz de reserva siempre cabe.
  const { caben, espera } = claves.chirp ? { caben: Infinity, espera: 0 } : sitio();
  if (caben < 1) return yield { gasto: { entra: 0, sale: 0, voz: 0, buena: 0, chirp: 0 }, espera };
  // Cada personaje es una petición de voz.
  const caras = [...new Set(encargo.pide.map((p) => p.quien))].slice(0, caben);
  encargo.pide = encargo.pide.filter((p) => caras.includes(p.quien));
  const cliente = new Anthropic({ ...(claves.haiku && { apiKey: claves.haiku }), logLevel: 'off', timeout: ESPERA, maxRetries: 0 });
  const respuesta = await cliente.messages.create(
    {
      model: MODELO,
      max_tokens: RESPUESTA,
      thinking: { type: 'disabled' },
      system: INSTRUCCIONES,
      messages: [{ role: 'user', content: contar(encargo) }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: FORMA } },
    },
    { signal: corte },
  );
  if (respuesta.stop_reason !== 'end_turn') throw new Error(`Frases sin acabar: ${respuesta.stop_reason}`);
  const gasto: Gasto = { entra: respuesta.usage.input_tokens, sale: respuesta.usage.output_tokens, voz: 0, buena: 0, chirp: 0 };

  const { frases } = JSON.parse(respuesta.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as { frases: Record<string, any>[] };

  let fallo: string | undefined;
  const contestanAqui = contestan(encargo.pide, encargo.presentes);
  /** Lo que dice cada personaje, seguido. */
  const papeles = new Map(caras.map((quien) => [quien, [] as { texto: string; actua: string }[]]));
  const anotar = (quien: number, texto: string, actua: unknown) => papeles.get(quien)!.push({ texto, actua: linea(actua, 80) }) - 1;
  const vistas = new Set<number>();
  const usadas = encargo.dichas.map(palabras);
  const dichas = frases.flatMap((f) => {
    const pedida = encargo.pide[f.encargo];
    const texto = linea(f.texto, LARGO);
    if (!pedida || vistas.has(f.encargo) || !texto || texto.replace(/<[^>]*>/g, '').length > LARGUISIMA || gastada(texto, usadas)) return [];
    vistas.add(f.encargo);
    usadas.push(palabras(texto));
    const contesta = linea(f.respuesta, LARGO);
    const hay = contesta && f.responde !== pedida.quien && contestanAqui.includes(f.responde);
    return [
      {
        ...pedida,
        texto,
        cual: anotar(pedida.quien, texto, f.actua),
        replica: hay ? { quien: f.responde as number, texto: contesta, cual: anotar(f.responde, contesta, f.actua_respuesta) } : undefined,
      },
    ];
  });
  const voces = new Map(
    [...papeles].map(([quien, papel]) => [
      quien,
      (async () => {
        if (!papel.length) return [];
        const { audios, modelo, gastado } = await hablar(papel, quien, claves, corte);
        gasto[modelo] += gastado;
        return audios;
      })().catch((error) => {
        fallo = error instanceof Error ? error.message : String(error);
        return [] as string[];
      }),
    ]),
  );
  const enMarcha = new Map(
    dichas.map(({ quien, momento, texto, cual, replica }, i) => [
      i,
      (async (): Promise<{ i: number; hecha?: Ocurrencia }> => {
        const audio = (await voces.get(quien)!)[cual];
        const suya = replica && (await voces.get(replica.quien)!)[replica.cual];
        return { i, hecha: audio ? { quien, momento, texto, audio, ...(suya && { replica: { quien: replica.quien, texto: replica.texto, audio: suya } }) } : undefined };
      })(),
    ]),
  );
  while (enMarcha.size) {
    const { i, hecha } = await Promise.race(enMarcha.values());
    enMarcha.delete(i);
    if (hecha) yield hecha;
  }
  // Si es que Google ha dicho basta, que no se insista.
  const despues = sitio();
  yield { gasto, ...(fallo && { fallo }), ...(!claves.chirp && despues.caben < 1 && { espera: despues.espera }) };
}
