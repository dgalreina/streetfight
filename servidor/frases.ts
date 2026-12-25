import Anthropic from '@anthropic-ai/sdk';
import personalidades from '../voces/personalidades.json' with { type: 'json' };
import { MOMENTOS, type Encargo, type Momento, type Ocurrencia } from '../src/guion.ts';
import { PeticionMala } from './mando.ts';
import { hablar, sitio, type Claves, type Papel } from './voz.ts';

// Haiku se inventa lo que van a decir los enemigos y Google le pone voz, unos segundos antes de que haga falta.

const MODELO = 'claude-haiku-5-5';
const RESPUESTA = 3000;
const ESPERA = 10_000;
/** Frases por encargo, y letras de cada una, como mucho. */
const PEDIDAS = 12;
const LARGO = 100;
/** Las que se pasan de aquí se tiran: en plena pelea no da tiempo a oírlas. */
const LARGUISIMA = 80;
/** En una charla hay más calma: letras por intervención, y cuántas, como poco y como mucho. Si el Mudo dice más palabras que estas, no es él. */
const DE_CHARLA = { largo: 110, minimo: 3, maximo: 7, mudo: 5 };
/** De qué hablan cuando van tranquilos. */
const TEMAS = [
  'quién les paga y por qué nunca da la cara', 'por qué hay que cerrarle esta calle al guerrero', 'la única función de Hamlet del Risas', 'el sexto asalto del Bocas, en una versión nueva',
  'qué harían si dejaran esto', 'la deuda del Primo y sus intereses', 'si se puede ser buena persona con este oficio', 'el plan de entrenamiento del Mecha, que nadie cumple', 'un libro que está leyendo uno',
  'el miedo, y quién lo reconoce', 'la cena de esta noche', 'una carta que ha escrito el Primo a su hija', 'la peor pelea en la que han estado', 'cómo se elige un buen apodo', 'quién ronca en las guardias',
  'si el destino existe o es mala organización', 'una apuesta absurda entre los dos', 'qué pondrían en su lápida', 'el silencio del Mudo', 'un plan para pedir aumento', 'lo que echan de menos de su vida de antes',
  'una cita que salió mal', 'si las espadas deberían tener nombre', 'una obra de teatro que quiere montar el Risas con la banda', 'el orden de marcha', 'un sueño raro que ha tenido uno', 'qué es exactamente ganar',
];
/** El Mudo no gasta más de tres palabras, así que a él no se le dan ideas. */
const MUDO = 2;
/** De lo ya dicho, cuánto se le recuerda. */
const RECUERDA = 60;
/** Por dónde puede tirar cada frase: sin esto, a Haiku se le ocurre siempre lo mismo. */
const GIROS = [
  'con una comparación inesperada', 'con una pregunta envenenada', 'comentándoselo a un compañero', 'presumiendo', 'con una amenaza tranquila', 'dándole un consejo malintencionado',
  'desde su antiguo oficio', 'con algo que deja entrever su pasado', 'analizando su técnica', 'con falsa admiración', 'dándole la razón con sorna', 'con una exageración', 'con ironía muy seca',
  'como si narrara el combate', 'con dos palabras y ya', 'con una apuesta', 'con una verdad incómoda',
];
/** A los que les pega un giro: los demás tienen que entenderse o son un grito. */
const CON_GIRO: readonly Momento[] = ['empieza', 'pulla', 'falla', 'fallafuego', 'acierta', 'compi', 'solo', 'magia', 'pierden', 'animado', 'combo', 'repite', 'esquiva', 'victoria'];

const CUANDO: Record<Momento, string> = {
  visto: 'acaba de DESCUBRIR al guerrero y avisa a gritos a los suyos de que está ahí y hay que ir a por él (de 2 a 6 palabras, que valga igual si es la primera vez que lo ve o si lo había perdido)',
  charla: 'CHARLA de camino, tranquilos, sin haber visto aún al guerrero',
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
  pulla: 'en plena pelea hay un respiro y se mete con el GUERRERO, hablándole a él y no a un compañero, porque sí o por algo que haya pasado',
};

const INSTRUCCIONES = `Eres guionista de un videojuego de peleas con espadas, para mayores de edad, y escribes lo que dicen los enemigos. Son «la banda»: cinco hombres con pasado que se han juntado por dinero. Les paga alguien a quien nunca han visto para que un guerrero, el jugador, no cruce esta calle, y no saben por qué. Son gente lista e ingeniosa, venida a menos, que se conoce demasiado bien.

El tono: comedia negra con diálogos afilados, como los de una buena película de ladrones. Español de España, natural y bien hablado. Ironía, réplicas rápidas y alguna verdad que se escapa. Nada de paletos, chulos de barrio, chistes de cuñado, muletillas («tío», «chaval», «eh, tú») ni insultos porque sí: si hieren, que sea con puntería. Los tacos son cosa del Bocas, y pocos.

Los personajes:
${personalidades.map((p, i) => `${i}. El ${p.nombre}. ${p.como}\n   Su historia: ${p.historia}\n   Así habla: ${p.ejemplos.map((e) => `«${e}»`).join(' ')}`).join('\n')}

Las historias son para que sepas quién habla: se notan en cómo miran las cosas y asoman a veces en un detalle. No las cuentan enteras ni las repiten a cada frase.

Cómo escribes:
- Cada frase la dice alguien en plena pelea: cortísima, de 2 a 8 palabras y nunca más de 50 letras. Ingeniosa y fiel a su personaje: que se sepa quién habla sin ver el nombre. Mejor una idea que dos. Primero que se entienda y tenga sentido en ese momento (quién ha dado y quién ha recibido); luego, la gracia.
- Entre ellos se llaman por el nombre de vez en cuando (Risas, Bocas, Mudo, Mecha, Primo), sobre todo para mandar, picarse o contestarse, y tiran de lo que hay entre ellos. Nadie se llama a sí mismo por su nombre: el Risas nunca dice «Risas», ni el Primo «Primo». Solo nombran a los presentes. Las pullas van dirigidas al guerrero. El guerrero no sabe cómo se llaman, así que no se presentan.
- Inventa: no copies los ejemplos. Lo ya dicho está gastado, lo dijera quien lo dijera: ni las mismas palabras ni la misma broma, tampoco en las órdenes. Evita los chistes manidos.
- Se les oye pensar: en las órdenes y las pullas sueltan en voz alta lo que han notado de cómo pelea el guerrero, y qué piensan hacer con eso (por ejemplo, si no para de rodar: «Siempre rueda... ¡cerradle el paso!»).
- Aprovecha lo que ha pasado en la pelea cuando venga a cuento, sobre todo en las pullas, pero sin dar cifras exactas. No des por hecho nada que no se te haya contado.
- La frase sonará un poco más tarde, justo en el momento indicado: escríbela para ese momento. Solo las pullas pueden hablar de algo que ha pasado hace poco; las demás tienen que valer igual dentro de unos minutos.
- Si un encargo trae un giro entre paréntesis, tira por ahí a tu manera, sin nombrarlo, siempre que pegue con el personaje y el momento.
- Las órdenes tienen que entenderse: queda claro qué deben hacer los demás.
- Al guerrero le hablan de tú. Nada de meterse con la raza, el origen, el sexo, la orientación o la discapacidad de nadie.
- texto: solo lo que se oye. Si se ríe o suspira, pon <laugh> o <sigh> en su sitio; nunca escribas la risa con letras («ja», «jaja»). Con cuentagotas: solo si de verdad se reiría.
- actua: en menos de ocho palabras, cómo lo dice (por ejemplo: «aguantándose la risa», «a voz en grito», «entre dientes»).
- responde: cuando pegue, más o menos en la mitad de las pullas y comentarios y nunca en las órdenes, señales, avisos ni quejas, el número del personaje que le contesta, de los que pueden: le manda callar, le sigue la broma, le lleva la contraria. Si nadie contesta, -1.
- respuesta y actua_respuesta: lo que contesta, aún más corto (de 1 a 5 palabras), y cómo. Vacíos si nadie contesta.

Las charlas, si te piden alguna, van aparte, en charlas, y son otra cosa:
- Dos de la banda van andando por la calle, sin prisa, y hablan de sus cosas. No gritan, no hay pelea y no mencionan al guerrero.
- De 4 a 6 intervenciones en total, turnándose, de 2 a 14 palabras cada una. En quien va siempre el nombre del que habla.
- Es un diálogo de verdad: cada uno contesta a lo que acaba de decir el otro, la historia es de uno solo y el otro pregunta, opina o se burla, y la última es un remate con gracia. Relee quién ha contado qué antes de escribir la siguiente.
- Se nota cómo es cada uno y qué hay entre ellos. Pueden llamar al otro por su nombre, nunca a sí mismos.
- El Mudo también charla con TRES palabras como mucho cada vez, secas («Qué asco.», «Con cebolla.», «Mal pagado.»): ahí el peso lo lleva el otro, que rellena los silencios.`;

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
    charlas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          encargo: { type: 'integer' },
          turnos: {
            type: 'array',
            items: {
              type: 'object',
              properties: { quien: { type: 'string', enum: personalidades.map((p) => p.nombre) }, texto: { type: 'string' }, actua: { type: 'string' } },
              required: ['quien', 'texto', 'actua'],
              additionalProperties: false,
            },
          },
        },
        required: ['encargo', 'turnos'],
        additionalProperties: false,
      },
    },
  },
  required: ['frases', 'charlas'],
  additionalProperties: false,
};

const entero = (n: unknown, max: number) => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max ? n : undefined);
const linea = (t: unknown, max: number) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** La risa escrita con letras se leería tal cual: se cambia por una de verdad. */
const reir = (t: string) => t.replace(/[¡¿]?(?<!\p{L})(?:(?:j[aei]+[\s,.…-]*)+j?|(?:h[aei]+[\s,.…-]*){2,}h?)(?!\p{L})[!?]*[,.…]*/giu, ' <laugh> ').replace(/(<laugh>\s*)+/g, '<laugh> ').replace(/\s+/g, ' ').trim();

/** Comprueba lo que llega del navegador y se queda solo con lo conocido. */
function leer(datos: unknown): Encargo {
  const d = (datos ?? {}) as Record<string, any>;
  if (!Array.isArray(d.pide) || !Array.isArray(d.presentes) || !Array.isArray(d.pasado) || !Array.isArray(d.dichas)) throw new PeticionMala('Encargo incompleto');
  const pide = d.pide.slice(0, PEDIDAS).map((p: any) => {
    const quien = entero(p?.quien, personalidades.length - 1);
    if (quien === undefined || !MOMENTOS.includes(p.momento)) throw new PeticionMala('Encargo desconocido');
    if (p.momento !== 'charla') return { quien, momento: p.momento as Momento };
    const con = entero(p.con, personalidades.length - 1);
    if (con === undefined || con === quien) throw new PeticionMala('Charla sin pareja');
    return { quien, momento: 'charla' as Momento, con };
  });
  if (!pide.length) throw new PeticionMala('Encargo vacío');
  return {
    pide,
    presentes: d.presentes.slice(0, 5).filter((p: unknown) => entero(p, personalidades.length - 1) !== undefined),
    pasado: d.pasado.slice(-12).map((t: unknown) => linea(t, 90)),
    dichas: d.dichas.slice(-RECUERDA).map((t: unknown) => linea(t, LARGO)),
    situacion: linea(d.situacion, 300),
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
    'Escribe una frase para cada encargo, sin saltarte ninguno y sin pasar de 50 letras (unas ocho palabras), salvo en las charlas, que van en charlas y no en frases:',
    ...pide.map(({ quien, momento, con }, i) => con !== undefined ? `${i}. ${personalidades[quien].nombre}: ${CUANDO.charla}, con el ${personalidades[con].nombre}, en charlas. Empieza él y hablan de ${TEMAS[Math.floor(Math.random() * TEMAS.length)]}.${[quien, con].includes(MUDO) ? ' El Mudo, TRES palabras como mucho cada vez.' : ''}` : `${i}. La dice el ${personalidades[quien].nombre} (${personalidades[quien].como.split('.')[0].toLowerCase()}), sin decir «${personalidades[quien].nombre}»: ${CUANDO[momento]}.${quien === MUDO ? ' TRES palabras como mucho, contadas, sin exclamaciones.' : CON_GIRO.includes(momento) ? ` (${GIROS[Math.floor(Math.random() * GIROS.length)]})` : ''}`),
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
/** Se llama a sí mismo por su nombre: suena a que habla otro. */
const seNombra = (quien: number, texto: string) => palabras(texto).has(personalidades[quien].nombre.toLowerCase());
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
  const quienes = ({ quien, con }: Encargo['pide'][number]) => (con === undefined ? [quien] : [quien, con]);
  const caras = [...new Set(encargo.pide.flatMap(quienes))].slice(0, caben);
  encargo.pide = encargo.pide.filter((p) => quienes(p).every((q) => caras.includes(q)));
  if (!encargo.pide.length) return yield { gasto: { entra: 0, sale: 0, voz: 0, buena: 0, chirp: 0 }, espera };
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

  const { frases, charlas } = JSON.parse(respuesta.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as { frases: Record<string, any>[]; charlas: { encargo: number; turnos: { quien: string; texto: string; actua: string }[] }[] };

  let fallo: string | undefined;
  const contestanAqui = contestan(encargo.pide, encargo.presentes);
  /** Lo que dice cada personaje, seguido. */
  const papeles = new Map(caras.map((quien) => [quien, [] as Papel[]]));
  const anotar = (quien: number, texto: string, actua: unknown, tranquilo = false) => papeles.get(quien)!.push({ texto, actua: linea(actua, 80), tranquilo }) - 1;
  const vistas = new Set<number>();
  const usadas = encargo.dichas.map(palabras);
  const hablan = charlas.flatMap(({ encargo: i, turnos }) => {
    const pedida = encargo.pide[i];
    if (pedida?.con === undefined || vistas.has(i)) return [];
    const suyos = turnos.slice(0, DE_CHARLA.maximo).map((t) => ({ quien: personalidades.findIndex((p) => p.nombre === t.quien), texto: reir(linea(t.texto, LARGO * 2)), actua: t.actua }));
    const vale = ({ quien, texto }: (typeof suyos)[number]) => texto && texto.length <= DE_CHARLA.largo && [pedida.quien, pedida.con].includes(quien) && !seNombra(quien, texto) && (quien !== MUDO || texto.split(' ').length <= DE_CHARLA.mudo);
    if (suyos.length < DE_CHARLA.minimo || suyos[0].quien !== pedida.quien || !suyos.every(vale)) return [];
    vistas.add(i);
    return [{ pedida, turnos: suyos.map(({ quien, texto, actua }) => ({ quien, texto, cual: anotar(quien, texto, actua, true) })) }];
  });
  const dichas = frases.flatMap((f) => {
    const pedida = encargo.pide[f.encargo];
    const texto = reir(linea(f.texto, LARGO));
    if (!pedida || pedida.con !== undefined || vistas.has(f.encargo) || !texto || texto.replace(/<[^>]*>/g, '').length > LARGUISIMA || seNombra(pedida.quien, texto) || gastada(texto, usadas)) return [];
    vistas.add(f.encargo);
    usadas.push(palabras(texto));
    const contesta = reir(linea(f.respuesta, LARGO));
    const hay = contesta && f.responde !== pedida.quien && !seNombra(f.responde, contesta) && contestanAqui.includes(f.responde);
    return [
      {
        pedida,
        turnos: [
          { quien: pedida.quien, texto, cual: anotar(pedida.quien, texto, f.actua) },
          ...(hay ? [{ quien: f.responde as number, texto: contesta, cual: anotar(f.responde, contesta, f.actua_respuesta) }] : []),
        ],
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
    [...hablan, ...dichas].map(({ pedida, turnos }, i) => [
      i,
      (async (): Promise<{ i: number; hecha?: Ocurrencia }> => {
        const sonidos = await Promise.all(turnos.map(async ({ quien, cual }) => (await voces.get(quien)!)[cual]));
        // Cada una lleva dentro la que le contesta; donde falte el sonido, se acaba.
        let dicha: Ocurrencia['replica'];
        const hasta = sonidos.findIndex((audio) => !audio);
        for (const [j, { quien, texto }] of [...turnos.entries()].slice(0, hasta < 0 ? undefined : hasta).reverse()) dicha = { quien, texto, audio: sonidos[j], ...(dicha && { replica: dicha }) };
        return { i, hecha: dicha && { ...pedida, ...dicha } };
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
