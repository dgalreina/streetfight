import Anthropic from '@anthropic-ai/sdk';
import personalidades from '../voces/personalidades.json' with { type: 'json' };
import { GOLPES, type Aprendido } from '../src/aprender.ts';
import { CON_REPLICA, DE_GRUPO, MOMENTOS, type Encargo, type Momento, type Ocurrencia } from '../src/guion.ts';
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
const DE_CHARLA = { largo: 110, minimo: 4, maximo: 10, mudo: 5 };
/** Cómo va la charla: con el tema, para que no haya dos iguales. */
const RUMBOS = [
  'acaban discutiendo', 'uno confiesa algo sin querer', 'uno no escucha y va a lo suyo', 'hay un malentendido', 'uno da un consejo pésimo', 'uno descubre algo del otro', 'acaban de acuerdo, para su sorpresa',
  'uno intenta impresionar y le sale mal', 'uno pide un favor', 'uno se pone serio un momento', 'se vuelve una competición', 'uno exagera y el otro lo va desmontando', 'uno tiene una teoría disparatada',
];
/** De qué hablan cuando van tranquilos. */
const TEMAS = [
  'quién les paga y por qué nunca da la cara', 'por qué hay que cerrarle esta calle al guerrero', 'la única función de Hamlet del Risas', 'el sexto asalto del Bocas, en una versión nueva',
  'qué harían si dejaran esto', 'la deuda del Primo y sus intereses', 'si se puede ser buena persona con este oficio', 'el plan de entrenamiento del Mecha, que nadie cumple', 'un libro que está leyendo uno',
  'el miedo, y quién lo reconoce', 'la cena de esta noche', 'una carta que ha escrito el Primo a su hija', 'la peor pelea en la que han estado', 'cómo se elige un buen apodo', 'quién ronca en las guardias',
  'si el destino existe o es mala organización', 'una apuesta absurda entre los dos', 'qué pondrían en su lápida', 'el silencio del Mudo', 'un plan para pedir aumento', 'lo que echan de menos de su vida de antes',
  'una cita que salió mal', 'si las espadas deberían tener nombre', 'una obra de teatro que quiere montar el Risas con la banda', 'el orden de marcha', 'un sueño raro que ha tenido uno', 'qué es exactamente ganar',
  'una mentira que alguien dijo de pequeño', 'el mejor sitio para esconderse de un cobrador', 'cómo pedir perdón', 'un vecino insoportable', 'la música que pega con una pelea', 'el botín perfecto',
  'si el dinero da la felicidad o solo la alquila', 'un curso por correspondencia', 'las reglas de la banda, que nadie escribió', 'un gato callejero que los sigue', 'el peor jefe que han tenido', 'envejecer en este oficio',
  'una receta que defiende uno a muerte', 'qué harían con un día libre', 'un amor que se fue', 'las supersticiones antes de pelear', 'una noche en el calabozo', 'si es mejor ser temido o puntual', 'un disfraz para el próximo trabajo',
  'el frío que hace en las esperas', 'quién sería el héroe si esto fuera un cuento', 'si dan más miedo los perros grandes o los pequeños',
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
const CON_GIRO: readonly Momento[] = ['empieza', 'pulla', 'fallafuego', 'solo', 'victoria'];
/** Aquí cabe la gracia. Lo demás es una pelea: van en serio. */
const CON_GRACIA: readonly Momento[] = ['empieza', 'pulla', 'fallafuego', 'victoria', 'finge', 'disimula', 'distrae', 'pillado', 'mordido'];
/** De qué puede ir una consigna: sin esto, todas piden lo mismo. */
const CONSIGNAS = [
  'que no se junten, para que no les dé a dos de un golpe', 'que le cierren la salida', 'que esperen a que falle y entren entonces', 'que uno lo entretenga y otro le entre por detrás', 'que no lo dejen respirar', 'que no lo pierdan de vista',
  'que lo arrinconen contra un muro', 'que entren por turnos, no a la vez', 'que cuiden las distancias, que su espada llega lejos', 'que no se precipiten', 'que uno se ponga a su espalda', 'algo que ha notado en cómo pelea el guerrero y cómo aprovecharlo',
];

const CUANDO: Record<Momento, string> = {
  visto: 'acaba de DESCUBRIR al guerrero y avisa a gritos a los suyos de que está ahí y hay que ir a por él (de 2 a 6 palabras, que valga igual si es la primera vez que lo ve o si lo había perdido)',
  empieza: 'es el cabecilla y aparece el guerrero: abre la pelea',
  rodear: 'es el cabecilla y ORDENA a los suyos rodearlo en círculo',
  emboscada: 'es el cabecilla y ORDENA a los suyos esconderse detrás de los muros y cajas mientras uno lo entretiene',
  altura: 'es el cabecilla y ORDENA al tirador subirse a un sitio alto y disparar desde allí',
  muro: 'es el cabecilla y ORDENA que el del escudo vaya delante y los demás detrás',
  ahora: 'es el cabecilla y da la SEÑAL de atacar todos a la vez ya mismo (de 1 a 4 palabras)',
  fuego: 'es el cabecilla y AVISA de que el guerrero va a lanzar una bola de fuego: que se aparten (de 2 a 5 palabras)',
  voy: 'le acaban de dar una orden y responde que va, con más o menos ganas (de 1 a 5 palabras)',
  duele: 'el guerrero acaba de darle un golpe a este personaje: rabia, dolor o aviso a los suyos (de 1 a 5 palabras)',
  caido: 'acaba de caer su cabecilla',
  relevo: 'toma el mando porque ha caído el cabecilla',
  solo: 'han caído todos los demás y se queda solo contra el guerrero',
  magia: 'el guerrero acaba de desaparecer y salir por otro lado con magia',
  victoria: 'acaban de derrotar al guerrero',
  falla: 'el guerrero ha dado un espadazo al aire y está descubierto: avisa a los suyos de que es el momento de entrarle (de 1 a 6 palabras)',
  fallafuego: 'el guerrero ha fallado una bola de fuego',
  acierta: 'este personaje acaba de darle un buen golpe al guerrero: anima a los suyos a rematar la faena (de 2 a 6 palabras)',
  repite: 'el guerrero repite siempre el mismo golpe: avisa a los suyos de que se le ve venir y de que lo aprovechen',
  combo: 'el guerrero acaba de encadenar muchos golpes: avisa a los suyos de que se aparten o de que no lo dejen seguir',
  esquiva: 'el guerrero no para de esquivar dando volteretas: dice a los suyos cómo pillarlo cuando acabe de rodar',
  compi: 'el guerrero acaba de tumbar a un compañero: rabia o alarma, y a cerrar el hueco. Sin bromas sobre el caído ni decir quién es',
  pierden: 'van perdiendo, casi todos malheridos: pide a los suyos aguantar, juntarse o pelear con más cabeza',
  animado: 'al guerrero le queda muy poca vida: empuja a los suyos a acabar ya, sin confiarse',
  consigna: 'en plena pelea le grita a un COMPAÑERO, o a todos, algo ÚTIL para ganar al guerrero',
  salta: 'el guerrero acaba de SALTAR y les va a caer encima: avisa a los suyos (de 1 a 5 palabras)',
  socorro: 'está malherido y PIDE AYUDA a los suyos: que lo cubran o que se lo quiten de encima (de 1 a 5 palabras)',
  charla: 'CHARLA de camino, tranquilos, sin haber visto aún al guerrero',
  busca: 'han PERDIDO de vista al guerrero, que se ha escondido, y lo buscan entre muros y cajas, TENSOS y alerta, porque puede saltar de cualquier sitio: habla mientras mira, a sus compañeros (dónde mirar, que se cubran, que ha oído algo) o al escondido para que salga. No sabe dónde está',
  finge: 'busca al guerrero, que está escondido, y hace TEATRO: anuncia en voz alta que se rinde y se marcha, para que se confíe y salga. Es mentira, y se le nota lo buen actor que se cree',
  disimula: 'acaba de VER al guerrero escondido, le da miedo y se hace el loco: dice en voz alta a los suyos que por ahí no hay nadie, con una excusa concreta y rebuscada, distinta cada vez (un ruido, un animal, un cálculo, algo que le duele, algo que se ha dejado), y se le nota demasiado. No dice que lo ha visto, ni «nadie, nadie». Si alguien le contesta, como mucho sospecha: no sabe nada',
  distrae: 'DISTRAE al guerrero, cara a cara: le habla a él para que lo mire y no se fije en nada más (un reto, una pregunta, un farol, un cumplido envenenado). Es una trampa: no se le escapa, no menciona a ningún compañero ni a nadie más, y no describe cómo va vestido',
  pillado: 'iba en silencio hacia la espalda del guerrero para atacarlo, y el guerrero se ha girado y lo ha PILLADO: se le escapa algo, cortado o con descaro (de 1 a 5 palabras)',
  aprende: 'manda y se ha dado cuenta de que el guerrero ABUSA de un golpe',
  falta: 'se da cuenta de que FALTA un compañero, que iba con ellos hace un momento: lo llama por su nombre, no contesta, y se empieza a asustar. No sabe qué le ha pasado',
  miedo: 'están MUERTOS DE MIEDO: van desapareciendo compañeros sin un ruido y no ven a nadie. Habla en voz baja, cada uno a su manera de tener miedo: el que bromea, el que reza, el que echa cuentas, el que se hace el valiente. Sin llamar a los que faltan ni decir cuántos quedan',
  cubrir: 'es el cabecilla, está MALHERIDO y se aparta a recuperarse: ORDENA a los suyos que lo cubran y no dejen pasar al guerrero, sin perder el orgullo',
  mordido: 'la PERRITA del guerrero acaba de MORDERLE a este personaje y lo suelta indignado, dolorido o sin creérselo: que se la quiten, qué hace ahí una perra, o lo que duele para lo pequeña que es (de 2 a 7 palabras). Tiene que valer igual si ha sido en la cara o en el tobillo: no dice dónde. No amenaza con hacerle daño a ella',
  pulla: 'en plena pelea hay un respiro y se mete con el GUERRERO, hablándole a él y no a un compañero, porque sí o por algo que haya pasado. Con puntería',
};

const INSTRUCCIONES = `Eres guionista de un videojuego de peleas con espadas, para mayores de edad, y escribes lo que dicen los enemigos. Son «la banda»: cinco hombres con pasado que se han juntado por dinero. Les paga alguien a quien nunca han visto para que un guerrero, el jugador, no cruce esta calle, y no saben por qué. Son gente lista e ingeniosa, venida a menos, que se conoce demasiado bien.

El tono: comedia negra con diálogos afilados, como los de una buena película de ladrones. Español de España, natural y bien hablado. Ironía, réplicas rápidas y alguna verdad que se escapa. Nada de paletos, chulos de barrio, chistes de cuñado, muletillas («tío», «chaval», «eh, tú») ni insultos porque sí: si hieren, que sea con puntería. Los tacos son cosa del Bocas, y pocos.

Los personajes:
${personalidades.map((p, i) => `${i}. El ${p.nombre}. ${p.como}\n   Su historia: ${p.historia}\n   Así habla: ${p.ejemplos.map((e) => `«${e}»`).join(' ')}`).join('\n')}

Las historias son para que sepas quién habla: se notan en cómo miran las cosas y asoman a veces en un detalle. No las cuentan enteras ni las repiten a cada frase.

Cómo escribes:
- Cada frase la dice alguien en plena pelea: cortísima, de 2 a 8 palabras y nunca más de 50 letras. Fiel a su personaje: que se sepa quién habla sin ver el nombre. Mejor una idea que dos. Primero, que se entienda y tenga sentido en ese momento (quién ha dado y quién ha recibido).
- PELEANDO VAN EN SERIO. Se juegan la vida: hablan de cómo ganar, avisan, piden y mandan. Los encargos marcados «EN SERIO» no llevan chiste, ironía, comparación ni frase ingeniosa: son gritos claros, como los de un equipo en apuros. El carácter se nota en el tono y en las palabras (el Mecha, militar; el Bocas, de ring; el Primo, asustado y educado; el Risas, sin función: directo; el Mudo, seco), no en la broma. La gracia queda para los demás encargos y para las charlas.
- Entre ellos se llaman por el nombre de vez en cuando (Risas, Bocas, Mudo, Mecha, Primo), sobre todo para mandar, picarse o contestarse, y tiran de lo que hay entre ellos. Nadie se llama a sí mismo por su nombre: el Risas nunca dice «Risas», ni el Primo «Primo». Solo nombran a los presentes. Las pullas van dirigidas al guerrero. El guerrero no sabe cómo se llaman, así que no se presentan.
- Inventa: no copies los ejemplos. Lo ya dicho está gastado, lo dijera quien lo dijera: ni las mismas palabras ni la misma broma, tampoco en las órdenes. Evita los chistes manidos.
- Saben muy bien CUÁNTOS son y quiénes: están los presentes y nadie más. Si son dos, se hablan de uno a uno, en singular, y nunca dicen «todos», «muchachos», «caballeros», «rodeadlo» ni «círculo». Si son tres o más, se reparten el trabajo llamándose por el nombre. A los caídos ya no se les pide nada. Si queda uno solo, lo sabe: no da órdenes ni llama a nadie.
- Se les oye pensar: en las órdenes y las consignas sueltan en voz alta lo que han notado de cómo pelea el guerrero, y qué piensan hacer con eso (por ejemplo, si no para de rodar: «Siempre rueda... ¡cerradle el paso!»).
- Aprovecha lo que ha pasado en la pelea cuando venga a cuento, pero sin dar cifras exactas. No des por hecho nada que no se te haya contado.
- La frase sonará un poco más tarde, justo en el momento indicado: escríbela para ese momento. Solo las pullas y las consignas pueden hablar de algo que ha pasado hace poco; las demás tienen que valer igual dentro de unos minutos.
- Si un encargo trae un giro entre paréntesis, tira por ahí a tu manera, sin nombrarlo, siempre que pegue con el personaje y el momento.
- Las órdenes y las consignas tienen que entenderse: queda claro qué deben hacer los demás. Nunca «izquierda» ni «derecha»: cada uno mira a un lado. No aseguran dónde está nadie ni qué está haciendo en ese instante, que puede haber cambiado.
- El guerrero va con una perrita blanca, pequeña y peluda, que pelea a su lado: muerde los tobillos y salta a la cara. No saben cómo se llama: «la perra», «ese bicho», «la bola de pelo». Les molesta y les da vergüenza que los tenga a raya algo tan pequeño, pero nadie habla de matarla ni de hacerle daño. Solo la nombran si el encargo o lo que ha pasado va de ella, y sin abusar.
- Al guerrero le hablan de tú. Nada de meterse con la raza, el origen, el sexo, la orientación o la discapacidad de nadie.
- texto: solo lo que se oye. Si se ríe o suspira, pon <laugh> o <sigh> en su sitio; nunca escribas la risa con letras («ja», «jaja»). Con cuentagotas: solo si de verdad se reiría.
- actua: en menos de ocho palabras, cómo lo dice (por ejemplo: «aguantándose la risa», «a voz en grito», «entre dientes»).
- responde: solo en los encargos que digan «le pueden contestar», más o menos en la mitad, el número del personaje que le contesta, de los que pueden: le manda callar, le sigue la broma, le lleva la contraria. Si nadie contesta, -1.
- respuesta y actua_respuesta: lo que contesta, aún más corto (de 1 a 5 palabras), y cómo. Vacíos si nadie contesta.

Las charlas, si te piden alguna, van aparte, en charlas, y son otra cosa:
- Dos o tres de la banda van andando por la calle, sin prisa, y hablan de sus cosas. No gritan, no hay pelea y no mencionan al guerrero.
- De 6 a 9 intervenciones en total, sin que nadie hable dos veces seguidas, de 2 a 14 palabras cada una. En quien va siempre el nombre del que habla.
- Es un diálogo de verdad: cada uno contesta a lo que acaba de decir el otro, la historia es de uno solo y los demás preguntan, opinan o se burlan, y la última es un remate con gracia. Relee quién ha contado qué antes de escribir la siguiente.
- Se nota cómo es cada uno y qué hay entre ellos. Pueden llamar al otro por su nombre, nunca a sí mismos.
- El Mudo también charla con TRES palabras como mucho cada vez, secas, y siempre sobre lo que se acaba de decir: nada de coletillas que valgan para todo: ahí el peso lo lleva el otro, que rellena los silencios.`;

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

const alAzar = <T>(cosas: readonly T[]) => cosas[Math.floor(Math.random() * cosas.length)];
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
    if (p.momento !== 'charla') return { quien, momento: p.momento as Momento, ...(typeof p.golpe === 'string' && Object.hasOwn(GOLPES, p.golpe) && { golpe: p.golpe as Aprendido }), ...(entero(p.de, personalidades.length - 1) !== undefined && { de: p.de as number }) };
    const con = (Array.isArray(p.con) ? p.con : []).slice(0, 2).filter((c: unknown): c is number => entero(c, personalidades.length - 1) !== undefined && c !== quien);
    if (!con.length) throw new PeticionMala('Charla sin pareja');
    return { quien, momento: 'charla' as Momento, con };
  });
  if (!pide.length) throw new PeticionMala('Encargo vacío');
  return {
    pide,
    presentes: d.presentes.slice(0, 5).filter((p: unknown) => entero(p, personalidades.length - 1) !== undefined),
    pasado: d.pasado.slice(-12).map((t: unknown) => linea(t, 90)),
    dichas: d.dichas.slice(-RECUERDA).map((t: unknown) => linea(t, LARGO)),
    situacion: linea(d.situacion, 500),
    rapida: d.rapida === true,
  };
}

/** Solo contestan los que ya tienen algo encargado: así no hay que pedir otra voz. */
const contestan = ({ pide, presentes, rapida }: Encargo) => presentes.filter((p) => rapida || pide.some(({ quien }) => quien === p));

/** Las órdenes, según con cuántos cuente el que manda. */
function orden(quien: number, momento: Momento, presentes: number[]) {
  const otros = presentes.filter((p) => p !== quien).map((p) => personalidades[p].nombre);
  const [solo] = otros;
  if (!otros.length) return CUANDO[momento];
  if (otros.length === 1) {
    const uno: Partial<Record<Momento, string>> = {
      visto: `acaba de DESCUBRIR al guerrero y avisa a gritos al ${solo}, que es el único que va con él, de que está ahí y hay que ir a por él (de 2 a 6 palabras)`,
      rodear: `manda, y solo tiene al ${solo}: le ORDENA ponerse al otro lado del guerrero, por detrás, para pillarlo entre los dos. Entre dos no se rodea a nadie: no digas «rodear» ni «círculo»`,
      emboscada: `manda, y solo tiene al ${solo}: le ORDENA esconderse tras un muro o una caja mientras él mismo entretiene al guerrero`,
      altura: `manda, y solo tiene al ${solo}: le ORDENA subirse a un sitio alto y disparar desde allí`,
      ahora: `manda y da al ${solo} la SEÑAL de atacar los dos a la vez ya mismo (de 1 a 4 palabras)`,
      fuego: `manda y AVISA al ${solo} de que el guerrero va a lanzar una bola de fuego: que se aparte (de 2 a 5 palabras)`,
      cubrir: `manda, está MALHERIDO y se aparta a recuperarse: le ORDENA al ${solo} que lo cubra y no deje pasar al guerrero, sin perder el orgullo. El que se aparta es él: el ${solo} se queda delante`,
      relevo: `ha caído el cabecilla y toma el mando: ya solo quedan él y el ${solo}`,
    };
    return uno[momento] ? `${uno[momento]}. Le habla a UNO: en singular` : CUANDO[momento];
  }
  const nombres = `${otros.slice(0, -1).join(', ')} y ${otros.at(-1)}`;
  if (momento === 'rodear') return `manda sobre ${otros.length} (${nombres}) y les ORDENA rodearlo: reparte, nombrando a ${otros.length > 2 ? 'dos o tres' : 'los dos'} y diciendo a cada uno por dónde (por detrás, por el otro lado, conmigo...). Nunca «izquierda» ni «derecha». Doce palabras como mucho: es una orden a gritos`;
  if (momento === 'muro' || momento === 'altura') return `${CUANDO[momento]}. Llama por su nombre al que tiene que hacerlo`;
  return `${CUANDO[momento]} (los suyos son ${otros.length}: ${nombres})`;
}

const contar = (encargo: Encargo) => {
  const { pide, presentes, pasado, dichas, situacion } = encargo;
  // Una charla puede ser para la oleada que viene: que no cuente con cómo va esta.
  const deCharla = pide.every((p) => p.con);
  return [
    deCharla ? 'Van de camino.' : situacion,
    deCharla ? '' : pasado.length ? `Lo último que ha pasado, de lo más antiguo a lo más reciente: ${pasado.join('; ')}.` : 'Acaba de empezar.',
    `Presentes (${presentes.length}): ${presentes.map((p) => personalidades[p].nombre).join(', ')}. Pueden contestar: ${contestan(encargo).map((p) => `${p} (${personalidades[p].nombre})`).join(', ') || 'nadie'}.`,
    dichas.length ? `Gastado, prohibido repetirlo: ${dichas.map((t) => `«${t}»`).join(' ')}` : '',
    'Escribe una frase para cada encargo, sin saltarte ninguno y sin pasar de 50 letras (unas ocho palabras), salvo en las charlas, que van en charlas y no en frases:',
    ...pide.map(({ quien, momento, con, golpe, de }, i) => con ? `${i}. ${personalidades[quien].nombre}: ${CUANDO.charla}, con el ${con.map((c) => personalidades[c].nombre).join(' y el ')}, en charlas. Empieza él y hablan de ${alAzar(TEMAS)}; ${alAzar(RUMBOS)}.${[quien, ...con].includes(MUDO) ? ' El Mudo, TRES palabras como mucho cada vez.' : ''}` : `${i}. La dice el ${personalidades[quien].nombre} (${personalidades[quien].como.split('.')[0].toLowerCase()}), sin decir «${personalidades[quien].nombre}»: ${DE_GRUPO.includes(momento) ? orden(quien, momento, presentes) : CUANDO[momento]}${momento === 'consigna' ? `: por ejemplo, ${alAzar(CONSIGNAS)}` : ''}${golpe ? `: ${GOLPES[golpe]}. ${presentes.length > 1 ? 'Avisa a los suyos de cuál es, para que se aparten cuando lo repita' : 'Lo dice en voz alta, y que ya no le pilla'}. Tiene que entenderse qué golpe es` : ''}${momento === 'miedo' ? (presentes.length > 1 ? '. Ya están todos pegados, cada uno vigilando un lado: que no hable de espaldas ni de juntarse' : '. Se ha quedado SOLO y habla consigo mismo') : ''}${de === undefined ? '' : `: el que falta es el ${personalidades[de].nombre}`}.${CON_REPLICA.includes(momento) ? ' Le pueden contestar.' : ''}${CON_GRACIA.includes(momento) || CON_REPLICA.includes(momento) ? '' : ' EN SERIO.'}${quien === MUDO ? ' TRES palabras como mucho, contadas, sin exclamaciones.' : CON_GIRO.includes(momento) ? ` (${GIROS[Math.floor(Math.random() * GIROS.length)]})` : ''}`),
  ].join('\n');
};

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
  const quienes = ({ quien, con = [] }: Encargo['pide'][number]) => [quien, ...con];
  const caras = [...new Set([...encargo.pide.flatMap(quienes), ...(encargo.rapida ? encargo.presentes : [])])].slice(0, caben);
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
  const contestanAqui = contestan(encargo);
  /** Lo que dice cada personaje, seguido. */
  const papeles = new Map(caras.map((quien) => [quien, [] as Papel[]]));
  const anotar = (quien: number, texto: string, actua: unknown, tranquilo = false) => papeles.get(quien)!.push({ texto, actua: linea(actua, 80), tranquilo }) - 1;
  const vistas = new Set<number>();
  const usadas = encargo.dichas.map(palabras);
  const hablan = charlas.flatMap(({ encargo: i, turnos }) => {
    const pedida = encargo.pide[i];
    if (pedida?.con === undefined || vistas.has(i)) return [];
    const suyos = turnos.slice(0, DE_CHARLA.maximo).map((t) => ({ quien: personalidades.findIndex((p) => p.nombre === t.quien), texto: reir(linea(t.texto, LARGO * 2)), actua: t.actua }));
    const vale = ({ quien, texto }: (typeof suyos)[number]) => texto && texto.length <= DE_CHARLA.largo && [pedida.quien, ...pedida.con!].includes(quien) && !seNombra(quien, texto) && (quien !== MUDO || texto.split(' ').length <= DE_CHARLA.mudo);
    if (suyos.length < DE_CHARLA.minimo || suyos[0].quien !== pedida.quien || !suyos.every(vale)) return [];
    vistas.add(i);
    return [{ pedida, turnos: suyos.map(({ quien, texto, actua }) => ({ quien, texto, cual: anotar(quien, texto, actua, true) })) }];
  });
  const dichas = frases.flatMap((f) => {
    const pedida = encargo.pide[f.encargo];
    const texto = reir(linea(f.texto, LARGO * 2));
    if (!pedida || pedida.con !== undefined || vistas.has(f.encargo) || !texto || texto.replace(/<[^>]*>/g, '').length > (DE_GRUPO.includes(pedida.momento) ? LARGO : LARGUISIMA) || seNombra(pedida.quien, texto) || gastada(texto, usadas)) return [];
    vistas.add(f.encargo);
    usadas.push(palabras(texto));
    const larga = reir(linea(f.respuesta, LARGO * 2));
    // Cortada a media palabra, no.
    const contesta = larga.length <= LARGO ? larga : '';
    const hay = contesta && CON_REPLICA.includes(pedida.momento) && f.responde !== pedida.quien && !seNombra(f.responde, contesta) && contestanAqui.includes(f.responde);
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
        const { audios, modelo, gastado } = await hablar(papel, quien, claves, corte, encargo.rapida);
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
