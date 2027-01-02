import * as THREE from 'three/webgpu';
import { MECHA } from './caracteres';
import { cargarCuerpo, cargarEspada, Cuerpo } from './cuerpo';
import { Mano, PUNO, type Gesto } from './manos';
import { posturaEn, type Tajo } from './tajos';
import type { Bloque } from './colisiones';
import { primerTope, type Frente } from './topes';
import { andar, correr, vuelo, type Andar } from './andares';

const { lerp, smoothstep, damp, clamp } = THREE.MathUtils;

/** Medidas en metros. En total, 1,88 m. */
const MUSLO = 0.48;
const PANTORRILLA = 0.46;
const TOBILLO = 0.08;
const CADERA = MUSLO + PANTORRILLA + TOBILLO;
const BRAZO = 0.29;
const ANTEBRAZO = 0.26;
/** Del centro del pecho al hombro, y desde dónde gira la clavícula. */
const HOMBRO = 0.215;
const CLAVICULA = 0.045;
/** Cuánto se adelanta la cadera al resto en un tajo, en segundos: es la que empuja. */
const EMPUJA = { cadera: 0.045, cintura: 0.02 };

/** Lo que el muñeco necesita saber para moverse. */
export interface Estado {
  /** Metros por segundo sobre el suelo; negativa si va hacia atrás. */
  rapidez: number;
  enSuelo: boolean;
  /** Velocidad vertical; positiva hacia arriba. */
  subida: number;
  /** Radianes por segundo; se inclina hacia dentro de la curva. */
  giro: number;
  /** El tajo que está dando y en qué momento va. */
  tajo?: { cual: Tajo; tiempo: number };
  /** De 0, en pie, a 1, tendido. Boca arriba (-1) o boca abajo (1). */
  tumbado?: number;
  boca?: 1 | -1;
  /** Lo que dobla las piernas de más, en metros. */
  agachar?: number;
  /** Sale despedido por un golpe. */
  volando?: boolean;
  /** Voltereta: de 0, al empezar, a 1, al acabar. */
  voltereta?: number;
  /** Hacia dónde van las piernas respecto a donde mira, en radianes: para andar de lado. */
  desvio?: number;
  /** Mano izquierda, para la magia: dónde la pone (x, y, z desde el hombro) y cuánto gira el tronco. */
  mano?: readonly number[];
  /** Lo cargada que va la magia, de 0 a 1. */
  fuerza?: number;
  /** De 0, parado sin más, a 1, en guardia para pelear. */
  guardia?: number;
  /** Brinca hacia atrás. */
  brinca?: boolean;
  /** Magia: 1, reuniendo fuerza en la mano; 2, soltándola. */
  hechizo?: 0 | 1 | 2;
  /** El protagonista lleva la espada en la espalda o en la mano, y entonces por delante. Los demás, siempre en la mano. */
  porte?: 'espalda' | 'mano';
  /** De 0, de pie, a 1, agachado del todo para que no lo vean. */
  sigilo?: number;
  /** Doble salto, con una vuelta en el aire: de 0, al empezar, a 1, al acabar. */
  pirueta?: number;
  /** La victoria corta: segundos que lleva apretando el puño. */
  puño?: number;
  /** Sin nada que hacer: si además está quieto y con la espada guardada, hace tiempo (`ESPERA`). */
  ocioso?: boolean;
  /** Celebra que ha ganado, con la mano en la espada, a la espalda: segundos que lleva, y el pulgar de la otra arriba. */
  victoria?: { tiempo: number };
}

/** Lo que tarda en sacar la espada de la espalda y en guardarla; y en qué parte del gesto la agarra. */
const SACA = { dura: 0.5, guarda: 0.85, agarra: 0.42, suelta: 0.471 };
/** Guardarla va con calma y a su ritmo: desde qué parte del gesto y cuánto tarda en llegar a la siguiente. Levanta, busca la funda, entra de lado, baja, la suelta, mira cómo cae y baja el brazo. */
const RITMO_GUARDA = [[1, 0.34], [0.7, 0.13], [0.63, 0.09], [0.56, 0.2], [SACA.suelta, 0.13], [0.41, 0.12], [0.34, 0.2], [0.14, 0.18], [0, 1]];
const alGuardar = (sacada: number, dt: number) => {
  for (let k = 0; dt > 0 && sacada > 0 && k < RITMO_GUARDA.length - 1; k++) {
    const [[a, tarda], [b]] = [RITMO_GUARDA[k], RITMO_GUARDA[k + 1]];
    if (sacada <= b) continue;
    const falta = ((sacada - b) / (a - b)) * tarda;
    if (falta > dt) return sacada - ((a - b) * dt) / tarda;
    [sacada, dt] = [b, dt - falta];
  }
  return Math.max(0, sacada);
};
/** La hoja va por dentro de la funda: sube (`de`, `a`), y como el brazo no da para sacarla entera, sale de lado por el canto abierto (hasta `sale`) antes de girar. Metros. */
const CARRIL = { de: 0.45, a: 0.56, alto: 0.34, sale: 0.63, lado: 0.085 };
const alzada = (sacada: number) => CARRIL.alto * clamp((sacada - CARRIL.de) / (CARRIL.a - CARRIL.de), 0, 1);
const ladeada = (sacada: number) => CARRIL.lado * smoothstep(sacada, CARRIL.a - 0.005, CARRIL.sale);
/** Al guardarla, la mano la suelta con la hoja ya metida en la funda, y cae hasta el fondo: metros por segundo al soltarla y lo que acelera. */
const CAE = { empieza: 0.5, acelera: 9.8 };
/** Celebrando, la mano sube y baja con calma: lo que tardaría en hacer el gesto entero. */
const CON_CALMA = { sube: 1.15, baja: 1.5 };
/** Por dónde pasa la mano al sacarla, desde el hombro derecho: parte del gesto; x, y, z. Guardarla es lo mismo al revés. */
const GESTO_SACAR = [
  [0, -0.12, -0.5, 0.05],
  [0.12, -0.2, 0.05, 0.3],
  [0.25, -0.13, 0.29, 0.08],
  [0.4, 0.05, 0.2, -0.124],
  [0.63, -0.02, 0.5, -0.1],
  [0.7, -0.08, 0.47, 0.03],
  [0.78, -0.16, 0.42, 0.26],
  [0.89, 0.06, -0.33, 0.43],
  [1, 0.07, -0.29, 0.36],
];
/** Tras guardarla, la mano no deshace el camino: cae por delante del hombro. */
const GESTO_SOLTAR = [
  [0, -0.12, -0.5, 0.05],
  [0.16, -0.12, -0.2, 0.3],
  [0.22, -0.2, 0.08, 0.3],
  [0.3, -0.12, 0.27, 0.06],
  [0.36, -0.03, 0.25, -0.05],
  [0.4, 0.05, 0.2, -0.124],
];
/** Hacia dónde apunta la hoja mientras: parte del gesto; cuánto baja, hacia dónde abre y su giro. */
const HOJA_SACAR = [
  [0.4, 1.05, 1.57, 1.57],
  [0.63, 1.05, 1.57, 1.57],
  [0.7, 0.25, 2.7, Math.PI],
  [0.78, -1.75, 0, 0],
  [0.89, -0.22, 0.1, 0],
  [1, -0.5, 0.12, 0],
];
/** Aquí va la media funda (el hueso `funda`, en blender/luchador.py: las medidas, las mismas). */
const EN_ESPALDA = new THREE.Vector3(-0.16, 0.36, -0.144);
/** Sin camiseta y con la espada en la mano, la funda vacía se tumba en la correa (`arrimar`, en cuerpo.ts): entre qué partes del gesto vuelve a su sitio, antes de que llegue la hoja. */
const FUNDA_VUELVE = [0.72, 0.95] as const;
const CODO_SACAR = new THREE.Vector3(-0.75, 0.55, 0.35);
/**
 * Celebrando, como en la lámina de la victoria: en qué parte del gesto de sacarla se queda con la mano en la empuñadura; cuánto la coge más
 * arriba y cuánto la levanta; hacia dónde va el codo, abierto y a la altura de la cara (más bajo o más atrás, el brazo se retuerce); y la
 * izquierda, que levanta el pulgar delante del pecho: cuándo sube, dónde, desde su hombro, y su codo.
 */
const VICTORIA = { cintura: [-0.05, 0, 0.2], pecho: [-0.09, 0.12, -0.12], cuello: [0.27, -0.34, -0.14], hombro: [-0.08, 0.05], abre: 0.008, lado: 0.015, sube: -0.005, delante: 0.044, vence: 0.25, agarra: 0.4, arriba: 0.07, rodea: -0.55, endereza: -0.12, alza: 0.045, codo: new THREE.Vector3(-1, 2, 0.7), pulgar: [0.45, 0.85], otra: [-0.125, -0.155, 0.3], codoOtra: new THREE.Vector3(0.5, -1, -0.1) } as const;

/** Reparte una velocidad en pasos: hacia delante o hacia atrás, con las piernas giradas lo que haga falta. */
export function pasos(vx: number, vz: number, giro: number) {
  const rapidez = Math.hypot(vx, vz);
  if (rapidez < 0.15) return { rapidez, desvio: 0 };
  const rumbo = Math.atan2(vx, vz) - giro;
  const angulo = Math.atan2(Math.sin(rumbo), Math.cos(rumbo));
  if (Math.abs(angulo) <= Math.PI / 2 + 0.15) return { rapidez, desvio: angulo };
  return { rapidez: -rapidez, desvio: angulo - Math.sign(angulo) * Math.PI };
}

/** Grosor del cuerpo tendido: a qué altura queda la cadera. */
const TENDIDO = 0.14;
/** La caída tras la pirueta: muslo, rodilla y tobillo de la pierna que va más alta y de la otra, y los brazos, algo abiertos y uno más alto que el otro; recién acabada la vuelta y al buscar el suelo. */
const CAIDA = {
  alta: [-1.5, 1.75, 0.35], altaBaja: [-1.35, 1.5, 0.05],
  otra: [-0.95, 1.7, 0.55], otraBaja: [-0.42, 0.85, 0.25],
  brazo: [-0.35, 0.7, -1.0], brazoBajo: [0.05, 1.0, -0.65], derechoBajo: [0.2, 0.7, -0.55],
};

/** Lo que aguanta agachado al caer del segundo salto, contando lo que tarda en bajar (segundos). */
const AGUANTA = 0.17;

/** A qué altura va la cadera, hecho un ovillo. */
const OVILLO = 0.32;
/** Hacia dónde apunta el codo derecho al dar un tajo. */
const CODO = new THREE.Vector3(-0.7, -0.6, -0.1);

/** El giro sobre la espada clavada: altura de los hombros y distancia a ella; lo que se tumba de lado; lo que levanta los pies. */
const BANDERA = { alto: 0.72, cerca: 0.6, lado: 1.3, sube: 0.24 };
/** La espada clavada: altura de la empuñadura, y cuánto más abajo se agarra la izquierda. */
const CLAVADA = { alto: 0.89, abajo: 0.36 };
/** Las piernas mientras: la de arriba, que va por delante, y la de abajo (muslo, rodilla, tobillo y cuánto abre). */
const TIJERA = [[0.12, 0.62, 0.7, 0.05], [-0.42, 0.06, 0.45, -0.12]];

/** Agarrado a la espada clavada, los codos van altos y hacia fuera: así la muñeca no se quiebra. */
const CODO_CLAVADA = new THREE.Vector3(1, 0.25, -0.25);
/** Lo más deprisa que gira el puño, en radianes por segundo. */
const PRONA = 40;
/** Lo que se cruza el mango en la palma, siempre lo mismo: la espada va fija a la mano y lo demás lo dobla la muñeca. */
const CRUZA = 0.38;
/** El protagonista lleva los hombros algo más altos, como en la lámina. */
const ALZA_HOMBRO = 0.07;
/** Lo que gira un hombro sobre sí mismo, hacia dentro y hacia fuera, en radianes. */
const GIRA_HOMBRO = [-1.1, 1.5] as const;
/** A dos manos, cuánto más abajo que la derecha agarra la izquierda. */
const POMO = 0.1;
/** Entre qué ángulos puede quedar la hoja con el antebrazo: más allá, la muñeca no llega. */
const ALCANZA = [0.42, 1.95];

const CODO_IZQUIERDO = new THREE.Vector3(0.7, -0.6, -0.1);

/** De qué color se le pone la cabeza al Mecha, y cuánto antes de enfadarse. */
const ROJO = new THREE.Color(0xff2408);
export const COLORADO = 0.3;

const QUIETO: Estado = { rapidez: 0, enSuelo: true, subida: 0, giro: 0 };

interface Miembro {
  /** La clavícula o, en la pierna, nada: de aquí cuelga el brazo. */
  hombro?: THREE.Group;
  raiz: THREE.Group;
  medio: THREE.Group;
  punta: THREE.Group;
}

const mezclar = (a: number[], b: number[], t: number) => a.map((v, i) => lerp(v, b[i], t));

const sumar = (a: number[], b: number[]) => a.map((v, i) => v + b[i]);

/** Brazo derecho sin espada: bracea como el izquierdo, al revés. */
const reflejar = (libre: number[], vaiven: number, c: number, marcha: number) => [libre[0] - 2 * lerp(0.4, 0.95, c) * vaiven * marcha, -libre[1], libre[2]];

/** Ángulos de cadera, rodilla y tobillo para llevar el tobillo a (`z`, `y`), con la cadera a `alto`. */
function pierna(alto: number, z: number, y: number, punta: number) {
  const largo = clamp(Math.hypot(z, alto - y), 0.2, MUSLO + PANTORRILLA - 0.002);
  const rodilla = Math.PI - Math.acos((MUSLO ** 2 + PANTORRILLA ** 2 - largo ** 2) / (2 * MUSLO * PANTORRILLA));
  const adelanto = Math.acos((MUSLO ** 2 + largo ** 2 - PANTORRILLA ** 2) / (2 * MUSLO * largo));
  const muslo = -(Math.atan2(z, alto - y) + adelanto);
  return [muslo, rodilla, punta - muslo - rodilla];
}

/** Sitio del tobillo y giro del pie en un momento del paso (de 0 a 1). `c` va de andar (0) a correr (1). */
function paso(fase: number, apoyo: number, zancada: number, c: number, prota: number) {
  const medio = (zancada * apoyo) / 2;
  const talon = lerp(0.09, 0.13, c);
  const empuje = lerp(0.6, 0.9, c);
  // El protagonista, corriendo, pisa casi plano.
  const llega = lerp(-0.25, -0.08, prota * c);
  if (fase < apoyo) {
    // En el suelo: va hacia atrás a la misma velocidad a la que avanza el cuerpo, y así no patina.
    const s = fase / apoyo;
    const despegue = smoothstep(s, 0.5, 1);
    return [lerp(medio, -medio, s), TOBILLO + talon * despegue, lerp(llega, 0, smoothstep(s, 0, 0.25)) + empuje * despegue];
  }
  const s = (fase - apoyo) / (1 - apoyo);
  if (prota) {
    const [z, y, gira] = vuelo(s);
    return [lerp(-medio, medio, s) + (MUSLO + PANTORRILLA) * z, TOBILLO + talon * (1 - s) + (MUSLO + PANTORRILLA) * y, lerp(empuje, llega, s) + gira];
  }
  const arco = Math.sin(Math.PI * s ** 0.8);
  return [
    // Corriendo, la pierna se queda atrás y luego se lanza por delante de donde va a pisar.
    lerp(-medio, medio, (1 - Math.cos(Math.PI * s)) / 2) - 0.16 * c * Math.sin(2 * Math.PI * s),
    TOBILLO + talon * (1 - smoothstep(s, 0, 0.6)) + lerp(0.07, 0.36, c) * arco,
    lerp(empuje, -0.25, smoothstep(s, 0.1, 0.9)) + 0.5 * c * arco,
  ];
}

/** Lo que se deja entre la pared y la mano o la hoja; y lo que se recoge la mano, como mucho, para no atravesar a nadie. */
const HUECO_MANO = 0.13;
const HUECO_HOJA = 0.03;
const RECOGE = 0.3;

/** Muñeco articulado provisional, con los pies en el origen y mirando hacia +Z (su derecha es -X). */
/**
 * Haciendo tiempo, con la espada guardada (lo pidió el 30-12-2026: ligero). Cada pista, en segundos: cuánto ha pasado el peso a la otra
 * pierna; hacia dónde vuelve la cabeza (positivo, su izquierda), lo que la baja y lo que la ladea, en radianes; y el aire que coge. Nada
 * más guardarla suelta el cuello y respira hondo; luego mira a un lado, cambia de pierna, mira al otro y baja la vista hacia Sofi.
 */
const ESPERA_DURA = 17;
const ESPERA: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0], [5.6, 0], [7, 1], [13.6, 1], [15, 0], [17, 0]],
  [[0, 0], [0.5, 0], [1.1, -0.1], [2, 0.1], [2.8, 0], [4.1, 0], [4.8, 0.5], [6.4, 0.55], [7.3, 0], [8.4, 0], [9.2, -0.5], [10.6, -0.42], [11.4, 0.42], [13.4, 0.46], [14.3, 0], [17, 0]],
  [[0, 0], [0.5, 0], [1.1, 0.1], [2, 0.06], [2.8, -0.05], [3.8, 0], [10.6, 0], [11.5, 0.34], [13.4, 0.32], [14.3, 0], [17, 0]],
  [[0, 0], [0.4, 0], [1.05, -0.24], [1.35, -0.24], [2.05, 0.22], [2.3, 0.22], [2.9, 0], [10.7, 0], [11.6, 0.09], [13.3, 0.08], [14.3, 0], [17, 0]],
  [[0, 0], [2.4, 0], [3.4, 1], [3.7, 1], [4.9, 0], [14.2, 0], [15.3, 0.8], [15.5, 0.8], [16.7, 0], [17, 0]],
];
/**
 * Apretando el puño, como un tenista que gana el punto (lo pidió el 30-12-2026): cuándo sube, cuándo lo recoge de un tirón y cuándo lo baja, y
 * dónde lo pone, desde su hombro.
 */
const PUÑO = { sube: [0, 0.26], tira: [0.26, 0.4], baja: [1.25, 1.8], arriba: [0.02, 0.1, 0.4], recogido: [0.015, -0.05, 0.215], codo: new THREE.Vector3(0.4, -1, -0.35) } as const;
const mirando = (dedos: readonly [number, number, number], palma: readonly [number, number, number]) => {
  const y = new THREE.Vector3(...dedos).normalize().negate();
  const x = new THREE.Vector3(...palma).negate();
  x.addScaledVector(y, -x.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
};
/** El puño, con los nudillos arriba y la palma hacia él. */
const CERRADO = mirando([-0.1, 0.92, 0.3], [-0.25, 0.3, -0.9]);
function enTiempo(claves: readonly (readonly [number, number])[], segundos: number) {
  const t = segundos % ESPERA_DURA;
  let i = 0;
  while (i < claves.length - 2 && claves[i + 1][0] < t) i++;
  return lerp(claves[i][1], claves[i + 1][1], smoothstep(t, claves[i][0], claves[i + 1][0]));
}

export class Muneco {
  readonly grupo = new THREE.Group();
  /** Lo que lleva en las manos; se puede quitar y poner con `visible`. */
  readonly acero?: THREE.Group;
  readonly escudo?: THREE.Group;
  /** La cresta del que manda. */
  readonly penacho = new THREE.Group();
  private readonly cadera = new THREE.Group();
  private readonly pelvis = new THREE.Group();
  private readonly cintura = new THREE.Group();
  private readonly pecho = new THREE.Group();
  private readonly cuello = new THREE.Group();
  private readonly brazos: Miembro[];
  private readonly manos: Mano[];
  private readonly piernas: Miembro[];
  private readonly piel: THREE.MeshStandardMaterial;
  private readonly junta: THREE.MeshStandardMaterial;
  /** La de la cabeza, que al Mecha se le va encendiendo. */
  private readonly cara: THREE.MeshStandardMaterial;
  private enfado = 0;
  private carne?: Cuerpo;
  private correa?: THREE.Mesh;
  private fase = 0;
  /** Lo que se baja y se vuelve la cabeza de más, para mirar algo (la entrada). */
  readonly miraEscena = new THREE.Vector2();
  /** Cambia con cada pie que cae. */
  get pasoDado() {
    return Math.floor(this.fase * 2);
  }
  private tiempo = Math.random() * 6;
  private aire = 0;
  private agachado = 0;
  /** La pierna que lleva por delante en el salto: la que ya iba hacia delante al despegar. */
  private delantera = 1;
  /** Lo que tiene que doblarse por la caída; el cuerpo tarda un instante en llegar. */
  private encaja = 0;
  private ladeo = 0;
  private lateral = 0;
  private volaba = false;
  private trasVuelta = 0;
  private pesado = 0;
  private tela = 0;
  private aguanta = 0;
  private subidaPrevia = 0;
  /** Cuánto manda el tajo sobre la postura normal, y su última postura. */
  private pesoTajo = 0;
  private golpe = [-0.3, 0, 0, 0, 0, 0, 0, 0, 0];
  private filo = 0;
  /** El giro del tronco, adelantado: el de la cadera y el de la cintura. */
  private giros = [0, 0];
  /** Segundos que lleva haciendo tiempo, y cuánto se le nota. */
  private espera = 0;
  /** Cuánto tiene el puño arriba, y cuánto lo ha recogido ya. */
  private alzado = 0;
  private recogido = 0;
  private ocio = 0;
  private enGuardia = 0;
  /** Rapidez de hace un momento: si ahora va mucho más despacio, está frenando. */
  private inercia = 0;
  private frena = 0;
  /** Lo que se echa adelante al arrancar. */
  private arranca = 0;
  private atras = 0;
  private reune = 0;
  private suelta = 0;
  private fuerza = 0;
  private agarra = 0;
  /** Lo que hacen en el tajo la mano izquierda, la espalda y la cabeza, y cuánto manda. */
  private pesoCuerpo = 0;
  private cuerpo = [0.3, 0, 0.1, 0, 0];
  /** El giro sobre la espada clavada: cuánto manda, lo tendido que está, por dónde va y a qué distancia la ha clavado. */
  private pesoGiro = 0;
  /** Lo que el giro lo lleva a un lado; quien lo sacuda tiene que sumarlo. */
  apartado = 0;
  private bandera = 0;
  private vuelta = 0;
  private lejos = 0;
  /** Hacia dónde iba la mano derecha, desde el antebrazo: el puño gira poco a poco. */
  private readonly manoPrevia = new THREE.Vector3(0, -1, 0);
  /** Hacia dónde apunta el codo derecho en el tajo. */
  private readonly codo = CODO.clone();
  private readonly agarre = new THREE.Vector3();
  private readonly deLado = new THREE.Quaternion();
  /** 0, la espada en la espalda; 1, en la mano y en guardia. Y cuánto manda el sitio de la espalda sobre el de la mano. */
  private sacada = 1;
  private funda = 0;
  private readonly enEspalda = new THREE.Object3D();
  private readonly enFunda = new THREE.Object3D();
  /** Sin camiseta; y cuánto está la funda vacía tumbada en la correa. */
  private desnudo = false;
  private vacia = 0;
  /** Lo que le falta a la espada para llegar al fondo de la funda, y lo deprisa que cae. */
  private asoma = 0;
  private cae = 0;
  private busca = 0;
  private toca = 0;
  /** Acaba de llegar al fondo de la funda. */
  alFondo = false;
  /** Hacia dónde apunta la hoja, a la espalda. */
  private readonly vaina = new THREE.Vector3(0.42, -0.85, -0.035).normalize();
  /** Lo mismo para la pierna que da la patada. */
  private pesoPatada = 0;
  /** Las piernas de un tajo en el aire: la derecha y la izquierda. */
  private vuelo = [0, 0, 0, 0, 0, 0];
  private pesoVuelo = 0;
  private patada = [0, 0, 0, 0, 0, 0, 0];
  private conLaZurda = false;
  /** Lo que separa el golpe nuevo de la postura del anterior, que se va borrando, y cuál era. */
  private enlace: number[] = [];
  private tajoPrevio?: Tajo;
  /** Y lo mismo para la mano de la magia. */
  private pesoMano = 0;
  private sitioMano = [0.3, 0, 0.1, 0];
  /** Lo que lo dobla un golpe recibido: tres muelles (adelante, de lado y girando). */
  private readonly muelle = [0, 0, 0];
  private readonly impulso = [0, 0, 0];
  private readonly puntoBase = new THREE.Object3D();
  private readonly puntoPunta = new THREE.Object3D();

  constructor(color: number, private readonly conEspada = false, conEscudo = false) {
    this.piel = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
    this.junta = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.3), roughness: 0.5 });

    this.cara = this.piel.clone();

    this.grupo.add(this.cadera);
    this.cadera.add(this.pelvis);
    this.elipsoide(this.pelvis, 0, 0.03, 0, 0.155, 0.11, 0.11);
    this.cintura.position.y = 0.12;
    this.pelvis.add(this.cintura);
    this.elipsoide(this.cintura, 0, 0.03, 0, 0.128, 0.15, 0.092);
    this.pecho.position.y = 0.13;
    this.cintura.add(this.pecho);
    this.elipsoide(this.pecho, 0, 0.1, 0, 0.172, 0.21, 0.112);
    this.cuello.position.y = 0.32;
    this.pecho.add(this.cuello);
    this.hueso(this.cuello, 0.05, 0.062, -0.1);
    this.elipsoide(this.cuello, 0, 0.175, 0.01, 0.085, 0.118, 0.1, this.cara);
    this.elipsoide(this.cuello, 0, 0.16, 0.112, 0.014, 0.024, 0.02, this.cara); // La nariz: se ve hacia dónde mira.
    this.hacerPenacho();

    // Primero el lado izquierdo (+X) y luego el derecho.
    this.brazos = [1, -1].map((lado) => {
      const hombro = new THREE.Group();
      hombro.position.set(lado * CLAVICULA, 0.215, 0);
      this.pecho.add(hombro);
      this.elipsoide(hombro, lado * 0.07, -0.012, 0, 0.115, 0.075, 0.088);
      const m = this.miembro(hombro, lado * (HOMBRO - CLAVICULA), 0.005, [BRAZO, 0.05, 0.036], [ANTEBRAZO, 0.041, 0.026], 0.058);
      return { ...m, hombro };
    });
    this.manos = this.brazos.map(({ punta }, i) => {
      const mano = new Mano(i === 0 ? 1 : -1, this.piel);
      punta.add(mano.malla);
      return mano;
    });
    this.piernas = [1, -1].map((lado) => {
      const m = this.miembro(this.cadera, lado * 0.095, 0, [MUSLO, 0.082, 0.055], [PANTORRILLA, 0.058, 0.036], 0.08);
      const pie = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.15, 6, 14).rotateX(Math.PI / 2), this.piel);
      this.poner(m.punta, pie, 0, TOBILLO * -0.5, 0.055);
      return m;
    });
    if (conEspada) {
      this.acero = this.espada();
      this.brazos[1].punta.add(this.acero);
    }
    if (conEscudo) {
      this.escudo = this.hacerEscudo();
      this.brazos[0].punta.add(this.escudo);
    }
    this.animar(0);
  }

  /** Lo cambia por un cuerpo de verdad en cuanto se descarga; hasta entonces, y si falla, se queda el muñeco. */
  async encarnar(url: string, espada: string) {
    const [modelo, suya] = await Promise.all([cargarCuerpo(url), cargarEspada(espada)]);
    for (const o of [...this.acero!.children]) if (o instanceof THREE.Mesh) this.acero!.remove(o);
    this.acero!.add(suya);
    const { pelvis, cintura, pecho, cuello, brazos, piernas, manos } = this;
    const suyos = new Set<THREE.Material>([this.piel, this.junta, this.cara]);
    this.grupo.traverse((o) => {
      if (o instanceof THREE.Mesh && suyos.has(o.material)) o.visible = false;
    });
    if (this.correa) this.correa.visible = false;
    this.carne = new Cuerpo(modelo, { pelvis, cintura, pecho, cuello, brazos, piernas, manos, funda: this.enFunda });
    this.grupo.add(this.carne);
  }

  /** Le pone o le quita la camiseta; la correa de la funda se queda. */
  ponerCamiseta(puesta: boolean) {
    this.desnudo = !puesta;
    this.carne?.vestir(puesta);
  }

  /** Solo si tiene cuerpo de verdad. */
  expresar(...lo: Parameters<Cuerpo['expresar']>) {
    this.carne?.expresar(...lo);
  }

  private hacerPenacho() {
    const material = new THREE.MeshStandardMaterial({ color: 0xd23a26, emissive: 0x5a0f06, roughness: 0.6 });
    const pluma = new THREE.SphereGeometry(1, 12, 10);
    // Plumas en arco, de la frente a la nuca.
    for (let i = 0; i < 7; i++) {
      const a = -0.75 + i * 0.36;
      const m = new THREE.Mesh(pluma, material);
      m.scale.set(0.02, 0.085, 0.034);
      this.poner(this.penacho, m, 0, 0.175 + 0.18 * Math.cos(a), 0.01 - 0.165 * Math.sin(a));
      m.rotation.x = -a;
    }
    this.penacho.visible = false;
    this.cuello.add(this.penacho);
  }

  pintar(color: number) {
    this.piel.color.set(color);
    this.junta.color.set(color).multiplyScalar(0.3);
    this.encender(this.enfado);
  }

  /** Según quién sea (caracteres.ts). */
  vestir(quien: number) {
    this.encender(quien === MECHA ? COLORADO : 0);
  }

  /** Lo colorada que tiene la cabeza, de 0 a 1. */
  encender(enfado: number) {
    this.enfado = enfado;
    this.cara.color.copy(this.piel.color).lerp(ROJO, Math.min(1, enfado * 1.3));
  }

  /** Recibe un golpe que lo empuja hacia (`x`, `z`), en sus propios ejes, y lo gira según `lado`. */
  encajar(x: number, z: number, lado: number, fuerza: number) {
    this.impulso[0] += z * 12 * fuerza;
    this.impulso[1] -= x * 11 * fuerza;
    this.impulso[2] += lado * 11 * fuerza;
  }

  /** Dónde tiene la cara, en el mundo. */
  rostro(sitio: THREE.Vector3) {
    this.cuello.updateWorldMatrix(true, false);
    return this.cuello.localToWorld(sitio.set(0, 0.15, 0.1));
  }

  /** Lo enciende de blanco, de rojo, de azul o de verde: 0, nada; 1, del todo. */
  destellar(blanco: number, rojo = 0, azul = 0, verde = 0) {
    for (const material of [this.piel, this.junta, this.cara]) material.emissive.setRGB(blanco * 0.5 + rojo * 0.6, blanco * 0.5 + azul * 0.4 + verde * 0.5, blanco * 0.5 + azul * 1.2);
    this.carne?.destellar(blanco * 0.5 + rojo * 0.6, blanco * 0.5 + azul * 0.4 + verde * 0.5, blanco * 0.5 + azul * 1.2);
    this.cara.emissive.r += 0.9 * this.enfado ** 2;
    this.cara.emissive.g += 0.08 * this.enfado ** 2;
  }

  /** Dónde están la guarda y la punta de la espada. */
  hoja(base: THREE.Vector3, punta: THREE.Vector3) {
    this.puntoBase.getWorldPosition(base);
    this.puntoPunta.getWorldPosition(punta);
  }

  /** Dónde están la rodilla (o la cadera, si barre con toda la pierna) y la punta del pie que da. */
  pie(rodilla: THREE.Vector3, punta: THREE.Vector3, { zurda, pivote }: Tajo) {
    const pierna = this.piernas[zurda ? 0 : 1];
    (pivote ? pierna.raiz : pierna.medio).getWorldPosition(rodilla);
    pierna.punta.localToWorld(punta.set(0, -0.04, 0.14));
  }

  /** Dónde está la palma izquierda. */
  palma(sitio: THREE.Vector3) {
    const { punta } = this.brazos[0];
    punta.updateWorldMatrix(true, false);
    return punta.localToWorld(sitio.set(-0.06, -0.09, 0));
  }

  private amortiguar(dt: number) {
    const veces = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / veces;
    for (let n = 0; n < veces; n++) {
      for (let i = 0; i < 3; i++) {
        this.impulso[i] += (-120 * this.muelle[i] - 12 * this.impulso[i]) * h;
        this.muelle[i] = clamp(this.muelle[i] + this.impulso[i] * h, -0.95, 0.95);
      }
    }
  }

  /** Pasa de golpe a la postura de ese tajo, sin enlazar con la que tuviera. */
  saltarA(tajo: Tajo) {
    this.tajoPrevio = tajo;
    this.enlace = [];
    this.pesoTajo = 1;
  }

  animar(dt: number, { rapidez: avance, enSuelo, subida, giro, tajo, tumbado = 0, boca = -1, agachar = 0, volando = false, voltereta = 0, desvio = 0, mano, guardia = 0, brinca = false, hechizo = 0, fuerza = 0, porte, sigilo = 0, pirueta = 0, ocioso = false, puño, victoria }: Estado = QUIETO) {
    this.tiempo += dt;
    const rapidez = Math.abs(avance);
    this.amortiguar(dt);
    const [dobla, tuerce, gira] = this.muelle;
    const sacudida = Math.hypot(dobla, tuerce);
    const prota = porte ? 1 : 0;
    const enlaza = this.pesoTajo;
    this.pesoTajo = damp(this.pesoTajo, tajo ? 1 : 0, tajo ? 38 - 14 * prota : 13, dt);
    const corta = this.pesoTajo;
    if (tajo) {
      const va = posturaEn(tajo.cual.claves, tajo.tiempo);
      const codo = tajo.cual.codo ? posturaEn(tajo.cual.codo, tajo.tiempo) : CODO.toArray();
      // El protagonista enlaza desde donde lo dejó el golpe anterior, sin saltar a la postura nueva.
      if (prota && tajo.cual !== this.tajoPrevio) this.enlace = [...va, ...codo].map((v, k) => (k < va.length ? this.golpe[k] : this.codo.getComponent(k - va.length)) - v).map((v) => v * enlaza);
      this.enlace = this.enlace.map((v) => damp(v, 0, 38, dt));
      this.golpe = va.map((v, k) => v + (this.enlace[k] ?? 0));
      this.codo.fromArray(codo.map((v, k) => v + (this.enlace[va.length + k] ?? 0)));
      this.giros = [EMPUJA.cadera, EMPUJA.cintura].map((antes) => posturaEn(tajo.cual.claves, tajo.tiempo + antes)[5]);
      this.filo = damp(this.filo, tajo.cual.filo, 30, dt);
    }
    if (tajo?.cual.cuerpo) this.cuerpo = posturaEn(tajo.cual.cuerpo, tajo.tiempo);
    this.tajoPrevio = tajo?.cual;
    this.pesoCuerpo = damp(this.pesoCuerpo, tajo?.cual.cuerpo ? 1 : 0, tajo ? 38 : 13, dt);
    const pivote = tajo?.cual.pivote;
    if (pivote) {
      const { sube, baja, gira: vueltas } = pivote;
      this.bandera = smoothstep(tajo.tiempo, ...sube) * (1 - smoothstep(tajo.tiempo, ...baja));
      this.vuelta = 2 * Math.PI * pivote.vueltas * smoothstep(tajo.tiempo, ...vueltas);
      this.lejos = pivote.lejos;
    }
    this.pesoGiro = pivote ? 1 : damp(this.pesoGiro, 0, 18, dt);
    if (this.pesoGiro < 0.01) this.bandera = this.pesoGiro = 0;
    const tendido = this.bandera * this.pesoGiro;
    const patea = tajo?.cual.pierna;
    if (patea) this.conLaZurda = tajo.cual.zurda === true;
    if (tajo && patea) {
      const da = posturaEn(patea, tajo.tiempo);
      this.patada = this.patada.map((_, k) => da[k] ?? 0);
    }
    this.pesoPatada = damp(this.pesoPatada, patea ? 1 : 0, patea ? 40 : 14, dt);
    if (tajo?.cual.vuelo) this.vuelo = posturaEn(tajo.cual.vuelo, tajo.tiempo);
    this.pesoVuelo = damp(this.pesoVuelo, tajo?.cual.vuelo ? 1 : 0, tajo?.cual.vuelo ? 26 : 10, dt);
    const [mx, my, mz, hojaBaja, hojaAbre, tronco, vence, hunde, pies] = this.golpe;
    const pone = tajo ? (tajo.tiempo < (tajo.cual.quita ?? tajo.cual.encadena) ? tajo.cual.mano : undefined) : mano;
    // En un tajo, la mano libre no lanza magia: agarra.
    this.agarra = damp(this.agarra, tajo?.cual.mano ? 1 : 0, 20, dt);
    this.pesoMano = damp(this.pesoMano, pone ? 1 : 0, pone ? 24 : 10, dt);
    if (pone) this.sitioMano = this.sitioMano.map((v, i) => damp(v, pone[i], hechizo === 2 ? 60 : 34, dt));
    this.gloria = damp(this.gloria, victoria ? 1 : 0, victoria ? 7 : 5, dt);
    const { gloria } = this;
    // Al bajar, la mano no suelta la empuñadura hasta que el brazo se va: si no, el brazo pierde su forma estando aún en alto.
    if (victoria) this.cogida = gloria;
    else if (tajo || this.sacada < 0.12 || this.sacada > 0.62) this.cogida = 0;
    const { cogida } = this;
    if (tajo || !porte) this.sacada = 1;
    else if (victoria) this.sacada += clamp(VICTORIA.agarra - this.sacada, -dt / SACA.guarda, dt / CON_CALMA.sube);
    else if (porte === 'mano') this.sacada = Math.min(1, this.sacada + dt / SACA.dura);
    else this.sacada = cogida > 0.02 || gloria > 0.02 ? Math.max(0, this.sacada - dt / CON_CALMA.baja) : alGuardar(this.sacada, dt);
    const guarda = porte === 'espalda' && cogida < 0.02 && gloria < 0.02;
    const umbral = guarda ? SACA.suelta : SACA.agarra;
    const dentro = this.sacada < umbral;
    if (dentro && this.funda < 0.02) {
      this.asoma = alzada(this.sacada);
      this.cae = CAE.empieza;
    } else if (dentro && this.asoma > 0) {
      this.asoma = Math.max(0, this.asoma - (this.cae += CAE.acelera * dt) * dt);
      this.alFondo = this.asoma === 0;
    } else {
      this.alFondo = false;
      if (!dentro) this.asoma = 0;
    }
    this.funda = damp(this.funda, dentro ? 1 : 0, tajo ? 70 : 34, dt);
    // Al guardarla busca la funda con la cabeza, y el hombro acusa el golpecito de la espada al llegar al fondo.
    this.busca = damp(this.busca, guarda && !tajo && this.sacada < 0.8 && (!dentro || this.asoma > 0) ? 1 : 0, 9, dt);
    this.toca = this.alFondo ? 1 : damp(this.toca, 0, 11, dt);
    const { sacada } = this;
    this.reune = damp(this.reune, hechizo === 1 ? 1 : 0, 10, dt);
    this.suelta = damp(this.suelta, hechizo === 2 ? 1 : 0, hechizo === 2 ? 30 : 8, dt);
    if (hechizo) this.fuerza = damp(this.fuerza, fuerza, 14, dt);
    // Cargando se encoge sobre la bola, cada vez más tenso; al lanzarla se vuelca detrás.
    const reune = this.reune * (0.6 + 0.9 * this.fuerza);
    const suelta = this.suelta * (0.8 + 0.45 * this.fuerza);
    const tiembla = this.reune * smoothstep(this.fuerza, 0.55, 1) * 0.012 * Math.sin(this.tiempo * 71);
    // Al frenar en carrera clava un pie delante y se echa atrás; al arrancar, se inclina.
    const adelante = enSuelo && !tajo && !tumbado ? Math.max(0, avance) : 0;
    this.frena = damp(this.frena, voltereta > 0 ? 0 : smoothstep(this.inercia - adelante, 1.6, 4.5) * (enSuelo && !tajo && !tumbado ? 1 : 0), 20, dt);
    this.arranca = damp(this.arranca, clamp((adelante - this.inercia) * 0.09, 0, 0.3), 14, dt);
    this.inercia = damp(this.inercia, adelante, adelante > this.inercia ? 9 : 5, dt);
    const { frena } = this;
    const marcha = smoothstep(rapidez, 0, 1.2) * (1 - corta) * (1 - 0.9 * Math.min(1, suelta)) * (1 - 0.92 * frena);
    const c = smoothstep(rapidez, 2.2, 7);
    const zancada = lerp(lerp(lerp(1.35, lerp(1.42, 1.55, this.enGuardia), prota), lerp(1.4, 1.25, prota), sigilo), lerp(3.6, 4.3, prota), c);
    const apoyo = lerp(0.6, lerp(0.22, 0.19, prota), c);
    if (enSuelo) this.fase = (((this.fase + (avance / zancada) * dt) % 1) + 1) % 1;

    // Al caer se encoge, más cuanto más fuerte es la caída, y se recupera enseguida.
    if (enSuelo && this.volaba) {
      this.encaja = clamp(-this.subidaPrevia * 0.042, 0, prota && marcha > 0.5 ? 0.24 : lerp(0.32, 0.26, this.trasVuelta));
      // Del segundo salto cae con más peso: aguanta abajo un instante, y se levanta.
      this.pesado = this.trasVuelta;
      this.aguanta = this.pesado * AGUANTA;
      // Cae pisando con la que llevaba delante, y sigue el paso desde ahí.
      if (prota && marcha > 0.5) this.fase = this.delantera ? 0.52 : 0.02;
    }
    if (prota && !enSuelo && !this.volaba) this.delantera = marcha > 0.5 && this.fase >= 0.5 ? 0 : 1;
    // Tras la vuelta del segundo salto cae a su manera, hasta que pisa.
    if (pirueta > 0) this.trasVuelta = 1;
    else if (enSuelo) this.trasVuelta = 0;
    this.volaba = !enSuelo;
    this.subidaPrevia = subida;
    // Si ya se le manda andar, sale sin esperar.
    this.aguanta = marcha > 0.1 ? 0 : Math.max(0, this.aguanta - dt);
    if (!this.aguanta) this.encaja = damp(this.encaja, 0, lerp(9, 11, this.pesado), dt);
    this.agachado = damp(this.agachado, this.encaja, 32, dt);
    this.aire = damp(this.aire, enSuelo ? 0 : 1, enSuelo ? 34 : 16, dt);
    this.atras = damp(this.atras, brinca ? 1 : 0, brinca ? 26 : 9, dt);
    this.ladeo = damp(this.ladeo, clamp(-giro * rapidez * 0.006, -0.3, 0.3), 8, dt);

    const vaiven = Math.cos(2 * Math.PI * this.fase);
    const bote = Math.cos(4 * Math.PI * (this.fase - apoyo / 2));
    const respira = Math.sin(this.tiempo * 1.9);
    this.enGuardia = damp(this.enGuardia, guardia, 7, dt);
    const listo = this.enGuardia;
    // Quieto y con la espada a la espalda, hace tiempo.
    const espera = prota > 0 && ocioso && enSuelo && sacada <= 0 && marcha < 0.05 && listo < 0.1 && !tajo;
    this.espera = espera || this.ocio > 0.02 ? this.espera + dt : 0;
    this.ocio = damp(this.ocio, espera ? 1 : 0, espera ? 2.5 : 10, dt);
    const [cambia, vuelve, baja0, cae0, hondo] = ESPERA.map((claves) => this.ocio * enTiempo(claves, this.espera));
    // El protagonista lleva la espada por delante; los enemigos, baja y atrás.
    const alFrente = prota * listo;
    // En guardia, el peso va de un pie al otro.
    const mece = Math.sin(this.tiempo * 2.6);
    // Andando, el protagonista lleva el paso de una persona de verdad.
    const deVerdad = prota * (1 - c);
    const corre = prota * c;
    const [izquierda, derecha] = [andar(this.fase, sigilo), andar(this.fase + 0.5, sigilo)];
    const [carrera, carreraDerecha] = [correr(this.fase), correr(this.fase + 0.5)];
    const inventado = CADERA - lerp(lerp(0.055, 0.05, prota), 0.1, c) + lerp(lerp(0.02, 0.038, prota), lerp(-0.07, -0.055, prota), c) * bote;
    const enMarcha = lerp(inventado, CADERA - 0.012 + (MUSLO + PANTORRILLA) * izquierda.cadera[1], deVerdad) + corre * (0.012 + 0.055 * bote + (MUSLO + PANTORRILLA) * carrera.alto);
    const alto = lerp(CADERA - lerp(0.03 - 0.004 * respira, 0.085 - 0.008 * Math.cos(this.tiempo * 5.2), listo), enMarcha - lerp(0.03, 0.04 * (1 - sigilo), alFrente > 0 ? 1 : 0) * listo * (1 - c), marcha) - this.agachado - agachar - 0.05 * prota * sigilo * (1 - c) * (1 - this.aire) - 0.045 * this.alzado * this.recogido - hunde * corta - 0.07 * sacudida - 0.17 * frena - 0.09 * reune - 0.13 * suelta;

    // Piernas: en el suelo mandan los pies; en el aire, la postura de salto.
    const cae = smoothstep(-subida, -3, 5);
    // Arriba del todo recoge las piernas y se abre; al bajar las estira para buscar el suelo.
    const cima = 1 - smoothstep(Math.abs(subida), 0.5, 5.5);
    const caido = smoothstep(tumbado, 0, 0.6);
    const tras = this.trasVuelta * this.aire * (1 - this.pesoVuelo) * (1 - this.atras);
    const busca = smoothstep(-subida, 0.5, 8);
    const ovillo = Math.max(smoothstep(voltereta, 0, 0.22) * (1 - smoothstep(voltereta, 0.8, 1)), smoothstep(pirueta, 0, 0.2) * (1 - smoothstep(pirueta, 0.62, 0.95)));
    // La cadera se echa hacia donde va el peso: sobre una pierna parado, sobre la que pisa al andar, y adelante o a un lado al cortar.
    const pisando = Math.sin(2 * Math.PI * (this.fase - apoyo / 2 + 0.25));
    const firme = (1 - this.aire) * (1 - caido) * (1 - ovillo);
    // Andando sin peligro va algo chulo, como Dante: hombros quietos, brazos separados, pecho por delante y la cabeza algo baja.
    const chulo = prota * (1 - listo) * marcha * (1 - c) * (1 - sigilo) * firme;
    const [pesoX, pesoZ] = mezclar(mezclar([lerp(prota ? 0.03 - 0.062 * cambia : -0.032, 0.012 * mece, listo), lerp(0, -0.015 + 0.012 * mece, listo)], [lerp(0.022 * (1 - c) * pisando, (MUSLO + PANTORRILLA) * izquierda.cadera[0], deVerdad), 0], marcha), [0.07 * tronco, 0.22 * vence + 0.13 * this.pesoPatada], corta).map((v) => v * firme);
    const [, , , , venceLado, giraPatada, adelanta] = this.patada.map((v) => v * this.pesoPatada * firme);
    const echa = pesoZ + adelanta + firme * (0.13 * suelta - 0.09 * reune - 0.12 * frena);
    this.cadera.position.set(pesoX, alto + 0.012 * gloria, echa);
    // Recién caído, lo que haya que subir la cadera para que ningún pie se hunda en el suelo.
    let hundido = 0;
    this.piernas.forEach((p, i) => {
      const lado = i === 0 ? 1 : -1;
      // En un tajo, un pie va delante y el otro detrás con el talón levantado; el que cambia de sitio se alza.
      const delante = (i === 0 ? -1 : 1) * pies;
      const atras = Math.max(0, -delante);
      const alza = delante > -0.95 && delante < 0.95 ? 0.09 * (1 - this.pesoPatada) * (1 - delante * delante) * (tajo && tajo.tiempo > 0.05 ? 1 : 0) * (i === (pies > 0 ? 1 : 0) ? 1 : 0) : 0;
      // Adelante, altura, cuánto se alza el talón, hacia fuera y hacia dónde apunta.
      const enPosicion = mezclar(i === 0 ? [0.2, TOBILLO, 0, 0.13, 0.1] : [-0.21, TOBILLO + 0.012, 0.12, 0.18, 0.85], i === 1 ? [0.2, TOBILLO, 0, 0.12, 0.05] : [-0.22, TOBILLO + 0.015, 0.14, 0.17, 0.75], alFrente > 0 ? 1 : 0);
      const parado = mezclar(i === 0 ? [0.1, TOBILLO, 0, 0.15, 0.35] : [-0.05, TOBILLO, 0, 0.12, 0.2], enPosicion, Math.max(listo, sigilo));
      if (prota) {
        // De descansar a ponerse en guardia da dos pasos cortos: primero el derecho, luego el izquierdo.
        const va = Math.max(listo, sigilo);
        const da = i === 1 ? smoothstep(va, 0.02, 0.55) : smoothstep(va, 0.42, 0.97);
        const descansa = i === 1 ? [0.1, TOBILLO, 0, 0.14, 0.3] : [-0.07, TOBILLO, 0, 0.12, 0.22];
        mezclar(descansa, enPosicion, da).forEach((v, k) => (parado[k] = v));
        parado[1] += 0.06 * Math.sin(Math.PI * da);
        // Celebrando, plantado con los pies a la par.
        mezclar(parado, [i === 0 ? 0.05 : -0.02, TOBILLO, 0, 0.15, 0.32], gloria).forEach((v, k) => (parado[k] = v));
      }
      // Cuanto más se agacha, más abre la zancada.
      const plantado = [lerp(0.3, 0.46, smoothstep(hunde, 0.05, 0.24)) * delante, TOBILLO + 0.05 * atras + alza, 0.4 * atras, 0.135, 0.12 + 0.45 * atras];
      const hechiza = i === 0 ? [0.36, TOBILLO, 0, 0.12, 0.05] : [-0.36, TOBILLO + 0.045, 0.4, 0.16, 0.6];
      const clava = i === 0 ? [0.42, TOBILLO + 0.015, -0.28, 0.13, 0.1] : [-0.16, TOBILLO + 0.05, 0.45, 0.16, 0.5];
      const real = (i === 0 ? izquierda : derecha).pie;
      const pie = mezclar(mezclar(mezclar(mezclar(parado, clava, frena), hechiza, Math.max(Math.min(1, suelta), Math.min(1, reune) * (1 - marcha) * 0.8)), plantado, corta), [...mezclar(paso((this.fase + i * 0.5) % 1, apoyo, zancada, c, prota), [zancada * real[0], TOBILLO + (MUSLO + PANTORRILLA) * real[1], real[2]], deVerdad), lerp(lerp(lerp(0.075, 0.125, alFrente), 0.13, sigilo), 0.06, c), lerp(0.08, 0.2, sigilo)], marcha);
      // Pisa menos por delante y empuja más por detrás.
      pie[0] -= prota * marcha * 0.16 * c;
      // Agachado posa el pie con cuidado: lo levanta más.
      pie[1] += lerp(0.06, 0.03, prota) * sigilo * marcha * Math.max(0, Math.sin((2 * Math.PI * (((this.fase + i * 0.5) % 1) - apoyo)) / (2 * (1 - apoyo))));
      // La pierna entera gira hacia donde apunta el pie, y se abre lo que falte.
      const apunta = lado * pie[4];
      const [px, pz] = [lado * (pie[3] - 0.095) - pesoX, pie[0] - echa];
      const [fuera, frente] = [px * Math.cos(apunta) - pz * Math.sin(apunta), px * Math.sin(apunta) + pz * Math.cos(apunta)];
      const suelo = pierna(Math.hypot(alto - pie[1], fuera), frente, 0, pie[2]);
      // El protagonista sube la rodilla contraria al brazo que levanta, y sale estirado del suelo.
      const sube = prota ? (i === this.delantera ? 0 : 1) : i;
      const estira = prota * smoothstep(subida, 5.6, 7.4);
      const enVuelo = sube === 0 ? mezclar([-1.5, 1.75, 0.5], prota ? [-0.52, 0.28, 0.1] : [-0.62, 0.62, 0.15], cae) : mezclar([0.5, 0.5, 0.85], [prota ? 0.22 : 0.05, prota ? 0.75 : 0.42, 0.55], cae);
      const vuela = mezclar(enVuelo, sube === 0 ? [-0.6, 0.65, 0.5] : [0.38, 0.22, 0.95], estira);
      const salto = mezclar(mezclar(vuela, sube === 0 ? [-1.6, 1.95, 0.55] : [-0.35, 1.75, 0.8], cima * 0.85), i === 0 ? [-1.05, 0.55, -0.15] : [-0.55, 1.15, 0.3], this.atras);
      // Recogido al salir de la vuelta, con las rodillas casi a la par, y luego las baja a buscar el suelo: con una delante y otra atrás parecía que andaba.
      const flota = 0.05 * Math.sin(this.tiempo * 7 + 2 * i) * busca;
      const cayendo = sube === 0 ? mezclar(CAIDA.alta, CAIDA.altaBaja, busca) : mezclar(CAIDA.otra, CAIDA.otraBaja, busca);
      mezclar(salto, [cayendo[0] + flota, cayendo[1], cayendo[2]], tras).forEach((v, k) => (salto[k] = v));
      const enTajo = mezclar(salto, i === 1 ? this.vuelo.slice(0, 3) : this.vuelo.slice(3), this.pesoVuelo);
      const flojo = boca < 0 ? (volando ? [-0.75 - 0.2 * i, 0.7, 0.5] : [-0.3 - 0.12 * i, 0.5 + 0.2 * i, 0.4]) : [0.05, 0.15 + 0.2 * i, 0.9];
      const patada = tendido > 0 ? TIJERA[i] : this.patada;
      const pesa = tendido > 0 ? tendido : (i === 0) === this.conLaZurda ? this.pesoPatada : 0;
      const [muslo, rodilla, tobillo] = mezclar(mezclar(mezclar(mezclar(suelo, enTajo, this.aire), patada, pesa), flojo, caido), i === 0 ? [-2.05, 2.25, 0.4] : [-1.55, 2.05, 0.6], ovillo);
      const aLaRodilla = MUSLO * Math.cos(muslo) - alto;
      hundido = Math.max(hundido, TOBILLO + aLaRodilla + PANTORRILLA * Math.cos(muslo + rodilla), prota * (0.09 + aLaRodilla));
      const enTierra = firme * (1 - pesa);
      const abre = Math.atan2(fuera, alto - pie[1]);
      p.raiz.quaternion.setFromEuler(this.vueltaPierna.set(muslo, 0, lado * 0.05 * (1 - pesa) + patada[3] * pesa, 'XYZ'));
      p.raiz.quaternion.slerp(this.giroMano.setFromEuler(this.vueltaPierna.set(muslo, apunta, abre, 'YZX')), enTierra);
      p.medio.rotation.x = rodilla;
      p.punta.rotation.set(tobillo, 0, -abre * enTierra);
    });
    if (enSuelo && this.aire > 0.01 && !tumbado && !voltereta && !pirueta) this.cadera.position.y += Math.max(0, hundido);

    // Sacarla o guardarla lo hacen el brazo y el pecho, que gira hacia el mango y luego la acompaña: las piernas siguen a lo suyo.
    const sacando = prota * smoothstep(sacada, 0, 0.16) * (1 - smoothstep(sacada, 0.84, 1)) * (1 - corta) * (1 - ovillo) * (1 - caido);
    const acompana = sacando * lerp(-0.5, 0.4, smoothstep(sacada, 0.42, 0.74));

    // Tronco: los hombros giran al revés que la cadera, y la cabeza sigue mirando al frente.
    const natural = 1.25 * deVerdad * marcha * firme * (1 - corta);
    const lanzado = corre * marcha * firme * (1 - corta);
    const pelvis = izquierda.pelvis.map((n, k) => n * natural + 0.6 * lanzado * carrera.pelvis[k]);
    const pecho = izquierda.pecho.map((n, k) => n * natural + 0.8 * lanzado * (carrera.pecho[k] ?? 0));
    const torsion = (1 - prota) * lerp(0.1, 0.2, c) * marcha * (1 - this.aire) * vaiven;
    const enAire = lerp(lerp(lerp(-0.08, 0.2, cae) + 0.18 * cima, 0.5, this.atras), lerp(0.6, 0.45, busca), tras);
    const inclinaBase = lerp(lerp(0.03, lerp(0.05, prota ? lerp(0.78, 0.6, listo) : 0.36, c), marcha) + this.arranca + 0.06 * chulo + 0.1 * alFrente * (1 - c) * (1 - sigilo) + 0.12 * Math.max(0, acompana) * 1.6 + lerp(1.05, 1, prota) * sigilo * (1 - 0.15 * (1 - marcha)) * (1 - c) - 0.2 * frena + 0.26 * suelta + 0.14 * reune, enAire, this.aire) + this.agachado * (1.6 + 1.1 * this.pesado);
    const inclina = lerp(lerp(inclinaBase, vence, corta) * (1 - caido), 1.1, ovillo);
    const deMagia = this.sitioMano[3] * this.pesoMano;
    // Agachado se dobla por la cadera, con la espalda larga y el pecho abierto: si se encorva arriba, el cuello tiene que quebrarse para mirar al frente.
    const largo = prota * sigilo * (1 - c) * (1 - corta) * firme;
    // En guardia se pone de lado, con el hombro izquierdo delante; la cabeza no deja de mirar al frente.
    const perfil = (lerp(-0.62, 0.34, alFrente > 0 ? 1 : 0) * listo * (1 - lerp(0.45, 0.15, alFrente) * marcha) * (1 - c) * firme * (1 - Math.min(1, Math.max(reune, suelta))) - 0.5 * frena * firme - 0.35 * this.aire * (1 - cae * 0.6)) * (1 - corta) * (1 - ovillo) * (1 - caido);
    const [giraCadera, giraCintura, giraPecho] = [this.giros[0], this.giros[1], tronco].map((v) => v * corta + deMagia + perfil + acompana);
    // El costado se cierra hacia el lado contrario del brazo que sube, y la cadera cae del lado que no pisa.
    const costado = corta * (-0.3 * Math.max(0, my - 0.05) - 0.1 * tronco) + firme * (1 - corta) * lerp((prota ? -0.05 + 0.1 * cambia : 0.05) * (1 - listo), 0.02 * mece * listo, listo) * (1 - marcha) + 0.3 * Math.min(0, acompana);
    const ladea = firme * (lerp((prota ? 0.07 - 0.14 * cambia : -0.07) * (1 - listo) * (1 - marcha), 0.055 * pisando * (1 - prota), marcha) * (1 - corta) + 0.09 * tronco * corta + 0.2 * (this.conLaZurda ? -1 : 1) * this.pesoPatada * corta);
    const [zx, zy, zz, lomo, cabeza] = this.cuerpo;
    const entero = this.pesoCuerpo * (1 - caido) * (1 - ovillo);
    // De lado, las piernas miran hacia donde anda y el tronco deshace el giro poco a poco.
    this.lateral = damp(this.lateral, desvio * (1 - corta) * (1 - caido) * (1 - this.aire), 10, dt);
    const ladoPatada = this.conLaZurda ? 1 : -1;
    this.cadera.rotation.y = this.lateral - ladoPatada * giraPatada;
    this.pelvis.rotation.set(inclina * (0.3 + 0.2 * largo) + dobla * 0.25, -this.lateral * 0.55 - torsion * 0.6 + pelvis[0] + giraCadera * 0.34 + gira * 0.2, tuerce * 0.2 + ladea + pelvis[1] + 0.4 * ladoPatada * venceLado);
    this.cintura.rotation.set(inclina * 0.35 + 0.4 * lomo * entero + dobla * 0.45, -this.lateral * 0.25 + torsion + (pecho[0] - pelvis[0]) * 0.5 + giraCintura * 0.3 + gira * 0.35, tuerce * 0.45 - ladea * 0.7 + costado * 0.5 + (pecho[1] - pelvis[1]) * 0.5 + 0.35 * ladoPatada * venceLado);
    this.pecho.rotation.set(inclina * (0.35 - 0.25 * largo) + 0.6 * lomo * entero + 0.012 * respira + dobla * 0.35 + 0.6 * pecho[2], -this.lateral * 0.2 + torsion * 0.7 + (pecho[0] - pelvis[0]) * 0.5 + giraPecho * 0.36 + gira * 0.4, tuerce * 0.35 - ladea * 0.3 + costado * 0.5 + (pecho[1] - pelvis[1]) * 0.5 + 0.25 * ladoPatada * venceLado);
    // La cabeza llega tarde al golpe: da el latigazo.
    this.cuello.rotation.set(-inclina * lerp(lerp(0.75, 0.9, corre) - 0.1 * largo, -0.6, ovillo) - clamp(this.impulso[0] * 0.035, -0.5, 0.5) + 0.07 * chulo - 0.4 * pecho[2] + (cabeza - 0.8 * lomo) * entero, -torsion * 1.1 - pecho[0] - (giraCadera * 0.34 + giraCintura * 0.3 + giraPecho * 0.36) * 0.9 + gira * 0.4 + 0.8 * ladoPatada * giraPatada, -0.6 * ladoPatada * venceLado - clamp(this.impulso[1] * 0.035, -0.4, 0.4) - costado * 0.8 - pecho[1], 'YXZ');
    // Hace tiempo: la cabeza, y el pecho apenas la acompaña. Los hombros, quietos.
    this.pecho.rotation.x -= 0.075 * hondo;
    this.pecho.rotation.y += 0.16 * vuelve;
    this.cuello.rotation.x += baja0 + 0.03 * hondo;
    this.cuello.rotation.y += 0.84 * vuelve;
    this.cuello.rotation.z += cae0;
    // El puño: coge aire y, al recogerlo, se encoge de golpe sobre él.
    this.alzado = puño !== undefined ? smoothstep(puño, ...PUÑO.sube) * (1 - smoothstep(puño, ...PUÑO.baja)) : damp(this.alzado, 0, 12, dt);
    if (puño !== undefined) this.recogido = smoothstep(puño, ...PUÑO.tira);
    const aprieta = this.alzado * this.recogido;
    this.cintura.rotation.x += 0.13 * aprieta - 0.05 * this.alzado;
    this.pecho.rotation.x += 0.12 * aprieta - 0.05 * this.alzado;
    this.pecho.rotation.y -= 0.2 * aprieta;
    this.cuello.rotation.y += 0.16 * aprieta;
    this.cuello.rotation.x -= 0.08 * aprieta;
    this.cuello.rotation.x += this.miraEscena.x;
    this.cuello.rotation.y += this.miraEscena.y;
    if (prota) {
      this.cuello.rotation.y -= 0.3 * this.busca;
      this.cuello.rotation.x += 0.13 * this.busca;
    }

    // Tendido, gira en torno a la cadera, que baja hasta el suelo.
    const vuelco = (Math.PI / 2) * tumbado;
    if (pirueta > 0) {
      const vuelta = 2 * Math.PI * smoothstep(pirueta, 0.02, 0.9);
      this.grupo.rotation.set(vuelta, 0, 0);
      this.grupo.position.y = alto - alto * Math.cos(vuelta);
      this.grupo.position.z = -alto * Math.sin(vuelta);
    } else if (voltereta > 0) {
      const vuelta = 2 * Math.PI * smoothstep(voltereta, 0.02, 0.92);
      // Rueda sobre un hombro, no sobre la nuca.
      this.grupo.rotation.set(vuelta, 0, 0.42 * Math.sin(Math.PI * smoothstep(voltereta, 0, 0.8)));
      this.grupo.position.y = lerp(alto, OVILLO, ovillo) - alto * Math.cos(vuelta);
      this.grupo.position.z = -alto * Math.sin(vuelta);
    } else this.grupo.rotation.set(vuelco * boca, 0, this.ladeo * (1 - this.aire) * (1 - corta));
    const vueltas = tajo?.cual.gira;
    const rueda = voltereta > 0 || pirueta > 0;
    if (vueltas && !rueda) this.grupo.rotation.y = 2 * Math.PI * smoothstep(tajo.tiempo, vueltas[0], vueltas[1]);
    if (!rueda) {
      this.grupo.position.y = TENDIDO * (1 - Math.cos(vuelco));
      this.grupo.position.z = -alto * Math.sin(vuelco) * boca;
    }
    this.grupo.position.x = this.apartado = 0;
    if (this.pesoGiro > 0 && !rueda && !tumbado) this.abanderar(alto);

    const { conEspada } = this;
    // Brazos: el izquierdo bracea con la pierna contraria; el derecho lleva la espada atrás al correr.
    const [izquierdo, derecho] = this.brazos;
    // Con la espada por delante, la izquierda va atrás de contrapeso; agachado, las dos por delante, tanteando.
    const reposo = mezclar(mezclar([0.06 + 0.3 * sacando, 0.15, -0.32 - 0.24 * this.busca], [-0.3 - 0.03 * mece, 0.42, -0.95 + 0.05 * mece], listo), [0.12 + 0.03 * mece, 0.52, -1.25], alFrente);
    // Cuelgan algo por delante del cuerpo y se mecen poco.
    const mecido = ({ brazo }: Andar) => [-0.04 - inclina - 1.7 * brazo[0], 0.2, -0.3 - 1.2 * brazo[1]];
    const colgado = deVerdad * (1 - listo) * (1 - sigilo);
    // Corriendo, codos en ángulo recto; con la espada delante bracea menos y más abierto, para no darle a la empuñadura.
    const lanza = ({ adelante, codo, abre }: typeof carrera) => [0.4 - (adelante + 0.5) * (1 - 0.35 * alFrente) - inclina, 0.7 * abre + 0.2 * alFrente, -codo - 0.1];
    const andando = mezclar(mezclar([lerp(0.4, 0.95, c) * vaiven + 0.1 * c, 0.14, lerp(-0.35, -1.55, c)], mecido(izquierda), colgado), lanza(carrera), corre);
    const libre = mezclar(mezclar(reposo, andando, marcha * (1 - 0.6 * listo * (1 - c))), [-0.7 + 0.12 * vaiven * marcha, 0.3, -1.2], sigilo * (1 - c));
    const armado = mezclar(mezclar([0.02, -0.2, -0.35], [0.5 + 0.02 * mece, -0.42, -0.62], listo), [lerp(-0.25, -0.22, c) * vaiven + 0.55 * c, lerp(-0.2, -0.38, c), lerp(-0.4, -0.5, c)], marcha * (1 - 0.6 * listo * (1 - c)));
    // La derecha, sin la espada, bracea como la otra.
    const enMano = smoothstep(sacada, 0.4, 0.9);
    const suya = reflejar(libre, vaiven, c, marcha * (1 - sigilo * (1 - c)));
    suya[0] -= 0.24 * vaiven * marcha * sigilo * (1 - c);
    if (corre > 0) {
      const [x, z, e] = lanza(carreraDerecha);
      mezclar(suya, [x, -z, e], corre * marcha).forEach((v, k) => (suya[k] = v));
    }
    if (colgado > 0) {
      const [x, z, e] = mecido(derecha);
      mezclar(suya, [x, -z, e], colgado * marcha).forEach((v, k) => (suya[k] = v));
    }
    const flojo = volando ? [-1.0 * -boca, 0.7, -0.4] : [0, 1.15, boca < 0 ? -0.3 : 0];
    const suelto = mezclar(mezclar(mezclar(mezclar(libre, [-0.75, 0.75, -0.55], frena), [0.25, 0.5, -1.3], Math.min(1, reune) * 0.6), mezclar(mezclar(prota ? (this.delantera ? [-1.35, 0.7, -0.6] : [-0.6, 0.95, -0.95]) : [-1.7, 0.35, -0.75], prota ? [-0.6, 0.95, -0.7] : [-0.75, 1.2, -0.45], cae), [-0.85, 0.7, -0.35], this.atras), this.aire), [-0.3 + this.giros[1] * 0.95, 0.62 + 0.25 * Math.max(0, tronco), -1.05 + 0.35 * tronco], corta);
    mezclar(suelto, mezclar(CAIDA.brazo, CAIDA.brazoBajo, busca), tras * (1 - corta)).forEach((v, k) => (suelto[k] = v));
    const [ix, iz, ie] = mezclar(sumar(suelto, [-0.9 * sacudida, 1.0 * sacudida, -0.6 * sacudida]), flojo, caido);
    const normal = mezclar(mezclar(mezclar(mezclar(suya, armado, conEspada ? enMano : 0), [0.7, -0.85, -0.35], frena), [0.85, -0.6, -0.5], Math.min(1, suelta)), mezclar(mezclar([0.8, -0.5, -0.45], prota ? [0.3, -0.85, -0.6] : [0.1, -1.25, -0.5], cae), mezclar([0.75, -0.55, -0.9], [0.3, -0.7, -0.85], cae), 1 - enMano), this.aire);
    const [bx, bz, be] = mezclar(CAIDA.brazo, CAIDA.derechoBajo, busca);
    mezclar(normal, [bx, -bz, be], tras * (1 - corta)).forEach((v, k) => (normal[k] = v));
    const [dx, dz, de] = mezclar(sumar(normal, [-0.9 * sacudida, -1.0 * sacudida, -0.6 * sacudida]), [flojo[0], -flojo[1], flojo[2]], caido);
    // Entra en la voltereta alargando el brazo hacia el suelo, y luego se encoge.
    const alarga = voltereta > 0 ? 1 - smoothstep(voltereta, 0.18, 0.42) : 0;
    izquierdo.raiz.rotation.set(lerp(ix, lerp(-1.1, -2.3, alarga), ovillo), 0, lerp(iz + 0.015 * respira, 0.25, ovillo));
    izquierdo.medio.rotation.x = lerp(ie, lerp(-1.75, -0.35, alarga), ovillo);
    // Los hombros acompañan al brazo: suben con él, se adelantan al alargarlo y se encogen al recibir.
    const braceo = 0.2 * vaiven * marcha * lerp(0.5, 1, c) * (1 - 0.7 * deVerdad) * (1 - 0.5 * corre) * (1 - corta);
    const encoge = 0.25 * sacudida + 0.02 * respira + ALZA_HOMBRO * prota;
    this.moverHombro(izquierdo, 1, encoge + 0.1 * listo * (1 - corta) + 0.12 * corta + 0.12 * sigilo, lerp(-braceo - 0.08 * chulo + 0.12 * listo, -0.3 * tronco, corta));
    this.moverHombro(derecho, -1, encoge + corta * clamp(0.75 * (my + 0.1), -0.12, 0.42) + 0.12 * sigilo - 0.1 * sacando - 0.1 * this.toca, lerp(braceo - 0.08 * chulo - 0.12 * listo, clamp(0.75 * (mz - 0.12) + 0.3 * tronco, -0.35, 0.45), corta));
    // Celebrando, pecho fuera, erguido, y la cabeza algo ladeada hacia el brazo que levanta.
    if (gloria > 0.001) {
      for (const [o, [x, y, z]] of [[this.cintura, VICTORIA.cintura], [this.pecho, VICTORIA.pecho], [this.cuello, VICTORIA.cuello]] as const) {
        o.rotation.x += x * gloria;
        o.rotation.y += y * gloria;
        o.rotation.z += z * gloria;
      }
      // El hombro del brazo en alto, bajo y abierto: encogido, el brazo sale tumbado y tapa el antebrazo.
      const { hombro } = derecho;
      hombro!.rotation.z = lerp(hombro!.rotation.z, VICTORIA.hombro[0], gloria);
      hombro!.rotation.y = lerp(hombro!.rotation.y, VICTORIA.hombro[1], gloria);
    }
    const pulgar = victoria ? smoothstep(victoria.tiempo, ...VICTORIA.pulgar) : 0;
    this.pulgar = victoria ? pulgar : damp(this.pulgar, 0, 9, dt);
    const magia = this.pesoMano * (1 - ovillo) * (1 - caido);
    if (magia > 0.001) this.llevarMano(izquierdo, this.sitioMano[0] + tiembla, this.sitioMano[1] + tiembla * 0.7, this.sitioMano[2], magia, CODO_IZQUIERDO);
    else if (entero > 0.001) this.llevarMano(izquierdo, zx, zy, zz, entero, CODO_IZQUIERDO);
    if (this.pulgar > 0.001) this.llevarMano(izquierdo, ...VICTORIA.otra, this.pulgar, VICTORIA.codoOtra);
    if (this.alzado > 0.001) {
      const [x, y, z] = mezclar([...PUÑO.arriba], [...PUÑO.recogido], this.recogido);
      // De la fuerza que hace, tiembla.
      this.llevarMano(izquierdo, x, y + 0.004 * aprieta * Math.sin(this.tiempo * 67), z, this.alzado, PUÑO.codo);
    }
    this.sinDescoyuntar(izquierdo);
    // Con los brazos colgando se ve medio dorso de las manos, no el canto.
    const cuelga = 0.6 * (prota ? 1 : 0) * (1 - Math.min(1, chulo)) * (1 - listo) * (1 - corta) * (1 - c * marcha) * (1 - sigilo) * (1 - this.aire) * (1 - ovillo);
    // El escudo mira siempre al frente; caído, acompaña al brazo.
    if (this.escudo?.visible) this.orientarMano(izquierdo, 0.05, 0, 0, false);
    else {
      // Con la magia enseña la palma: la muñeca se echa atrás.
      const caida = listo * (1 - corta) * (1 - c) * firme;
      const palma = magia * (1 - this.agarra);
      izquierdo.punta.rotation.set(lerp(lerp(-0.12 + 0.2 * chulo, 0.42, caida), -1.05, palma), lerp(-0.85 * caida - 0.9 * chulo - cuelga, -1.45, palma), lerp(0.1 * (1 - magia), -1, magia * this.agarra));
      if (this.pulgar > 0.001) this.enseñarPulgar(izquierdo, this.pulgar);
      if (this.alzado > 0.001) this.volverMano(izquierdo, CERRADO, this.alzado);
    }
    // Agarrada a la hoja, por debajo de la derecha.
    const sujeta = pivote ? smoothstep(tajo.tiempo, pivote.clava, pivote.sube[1] - 0.04) * (1 - smoothstep(tajo.tiempo, pivote.baja[1] - 0.03, pivote.suelta + 0.03)) : 0;
    if (sujeta > 0) this.agarrarse(izquierdo, CLAVADA.alto - CLAVADA.abajo, -Math.PI / 2, sujeta);
    const [zurda, diestra] = this.manos;
    zurda.malla.rotation.x = this.escudo?.visible ? this.quiebre(izquierdo, 1) : 0;
    const cerrada: Gesto = (c > 0.5 && marcha > 0.5) || chulo > 0.4 || (prota && sigilo > 0.5) ? 'suelta' : 'relajada';
    zurda.poner(this.pulgar > 0.35 ? 'pulgar' : this.alzado > 0.15 ? 'empuna' : this.escudo?.visible || sujeta > 0.6 ? 'empuna' : magia > 0.4 ? (hechizo === 1 || tajo ? 'garra' : 'abierta') : frena > 0.4 ? 'abierta' : corta > 0.5 || this.aire > 0.6 ? 'garra' : ovillo > 0.5 ? 'empuna' : cerrada, dt);
    const lleva = this.acero?.visible && sacada >= umbral - (guarda ? 0 : 0.08);
    // Al soltarla la mano queda floja; al ir a cogerla, en garra.
    const trasSoltar: Gesto | false = guarda && sacando > 0.05 && 'relajada';
    diestra.poner(lleva ? (cogida > 0.5 ? 'espalda' : 'empuna') : corta > 0.5 || this.aire > 0.6 ? 'garra' : trasSoltar || (sacando > 0.3 ? 'garra' : cerrada), dt, lleva ? 34 : 16);
    derecho.raiz.rotation.set(lerp(dx, lerp(-1.1, -0.6, enMano), ovillo), 0, lerp(dz - 0.015 * respira, lerp(-0.25, -0.7, enMano), ovillo));
    derecho.medio.rotation.x = lerp(de, lerp(-1.75, -0.9, enMano), ovillo);
    if (!conEspada) {
      derecho.punta.rotation.set(0, 0, 0);
      return;
    }
    // En guardia, la espada por delante: apunta a la cara del otro; corriendo, algo más baja, y agachado, recogida a un lado.
    const frente = alFrente * smoothstep(sacada, 0.7, 1) * firme * (1 - frena) * (1 - Math.min(1, suelta));
    // La espada pesa: sigue el paso con algo de retraso.
    const tarde = Math.cos(2 * Math.PI * (this.fase - 0.08));
    const boteTarde = Math.cos(4 * Math.PI * (this.fase - 0.08 - apoyo / 2));
    const [fx, fy, fz, bajaFrente, abreFrente] = mezclar(mezclar([0.07 + 0.035 * tarde * marcha, -0.29 + 0.008 * mece + 0.03 * boteTarde * marcha, 0.36, -0.52 + 0.075 * boteTarde * marcha, 0.1 + 0.07 * tarde * marcha], [-0.05 + 0.03 * vaiven, -0.24 + 0.035 * bote, 0.37 + 0.07 * vaiven, -0.3 + 0.08 * bote, 0.32], c), [-0.2, -0.24 + 0.02 * bote * marcha, 0.16 + 0.05 * vaiven * marcha, 0.02 + 0.05 * bote * marcha, -0.04], sigilo * (1 - c));
    if (frente > 0.001) this.llevarMano(derecho, fx, fy, fz, frente);
    if (sacando > 0.001) {
      const [sx, sy, sz] = posturaEn(porte === 'espalda' && sacada < 0.4 ? GESTO_SOLTAR : GESTO_SACAR, sacada);
      this.llevarMano(derecho, sx, sy, sz, sacando, this.haciaCodo.copy(CODO).lerp(CODO_SACAR, (guarda ? smoothstep(sacada, 0.18, 0.36) : smoothstep(sacada, 0.16, 0.34)) * (1 - smoothstep(sacada, 0.75, 0.96))));
    }
    if (corta > 0.001) this.llevarMano(derecho, mx, my, mz, corta, this.codo);

    // La hoja apunta a donde se le dice, sin que la arrastre el vaivén del brazo.
    const [baja, abre] = mezclar(mezclar([0.62, -0.3], [0.5, -0.45], marcha), mezclar([0.2, -2.45], [0.15, -2.1], this.aire), Math.max(c, this.aire));
    // Tendido, la hoja descansa a lo largo del cuerpo; en la voltereta va de lado y no gira con él.
    const [bajaYa, abreYa] = mezclar(mezclar([lerp(lerp(baja - this.agachado * 1.6, bajaFrente, frente), hojaBaja, corta), lerp(lerp(abre, abreFrente, frente), hojaAbre, corta)], [1.5, -0.3], caido), [0.05, -1.6], ovillo);
    this.orientarMano(derecho, bajaYa, abreYa, this.filo * corta, voltereta > 0);
    if (sacando < 0.001 && !rueda && !tumbado) this.alinear(derecho.punta, corta, dt);
    else this.manoPrevia.set(0, -1, 0).applyQuaternion(derecho.punta.quaternion);
    if (sacando > 0.001 && sacada > 0.35) {
      this.giroHombro.copy(derecho.punta.quaternion);
      let k = 0;
      while (k < HOJA_SACAR.length - 2 && HOJA_SACAR[k + 1][0] < sacada) k++;
      const [a, b] = [HOJA_SACAR[k], HOJA_SACAR[k + 1]];
      this.orientarMano(derecho, b[1], b[2], b[3], false);
      this.giroClavicula.copy(derecho.punta.quaternion);
      this.orientarMano(derecho, a[1], a[2], a[3], false);
      derecho.punta.quaternion.slerp(this.giroClavicula, smoothstep(sacada, a[0], b[0])).slerp(this.giroHombro, 1 - sacando);
    }
    const floja = 1 - (guarda ? smoothstep(sacada, 0.24, 0.36) : smoothstep(sacada, 0.28, 0.4));
    if (floja > 0) derecho.punta.quaternion.slerp(this.giroMano.setFromEuler(this.vueltaPierna.set(-0.12 + 0.2 * chulo, 0.9 * chulo + cuelga, -0.1, 'XYZ')), floja);
    this.empunar(diestra, 1 - floja);
    const hincada = pivote ? smoothstep(tajo.tiempo, pivote.clava - 0.07, pivote.clava - 0.01) * (1 - smoothstep(tajo.tiempo, pivote.suelta, pivote.suelta + 0.1)) : 0;
    if (hincada > 0) {
      this.agarrarse(derecho, CLAVADA.alto, Math.PI / 2, hincada);
      this.manoPrevia.set(0, -1, 0).applyQuaternion(derecho.punta.quaternion);
    }
    const dos = tajo?.cual.dosManos;
    this.pesoDos = damp(this.pesoDos, dos && tajo.tiempo >= dos[0] && tajo.tiempo < dos[1] ? 1 : 0, dos ? 30 : 16, dt);
    if (this.pesoDos > 0.01) {
      this.asir(this.pesoDos * (1 - caido));
      zurda.malla.rotation.x = -CRUZA * this.pesoDos;
      if (this.pesoDos > 0.5) zurda.poner('empuna', dt);
    }
    derecho.raiz.position.x = -HOMBRO + CLAVICULA - VICTORIA.abre * gloria;
    const coge = cogida * smoothstep(sacada, 0.12, 0.4) * (1 - smoothstep(sacada, 0.42, 0.62));
    this.enEspalda.position.copy(EN_ESPALDA);
    // El mango se adelanta por encima del hombro: con la mano detrás de la nuca, el brazo se tuerce y enseña el tríceps en vez del bíceps.
    this.enEspalda.position.x += VICTORIA.lado * coge;
    this.enEspalda.position.y += VICTORIA.sube * coge;
    this.enEspalda.position.z += VICTORIA.delante * coge;
    this.enEspalda.quaternion.copy(this.guardada).premultiply(this.giroHombro.setFromAxisAngle(this.sitio.set(1, 0, 0), VICTORIA.vence * coge));
    this.enEspalda.quaternion.premultiply(this.giroHombro.setFromAxisAngle(this.sitio.set(0, 0, 1), VICTORIA.endereza * coge));
    // Andando, se mece un poco con retraso: solo la sujeta media funda.
    const balanceo = marcha * (1 - sacando) * (1 - corta) * firme * lerp(0.02, 0.045, c);
    if (balanceo > 0.0001) this.enEspalda.quaternion.premultiply(this.giroHombro.setFromAxisAngle(this.sitio.set(0, 0, 1), balanceo * tarde));
    this.enFunda.position.copy(this.enEspalda.position);
    this.enFunda.quaternion.copy(this.enEspalda.quaternion);
    this.vacia = Math.min(damp(this.vacia, this.desnudo ? 1 : 0, 25, dt), smoothstep(sacada, ...FUNDA_VUELVE));
    const carril = coge > 0.001 ? 0 : sacando * (guarda ? smoothstep(sacada, 0.33, 0.4) : smoothstep(sacada, 0.36, SACA.agarra)) * (1 - smoothstep(sacada, CARRIL.sale - 0.005, CARRIL.sale + 0.06));
    // Al soltarla, la mano se queda donde estaba y la espada cae sola.
    if (carril > 0.001) this.seguirCarril(derecho, alzada(guarda ? Math.max(sacada, SACA.suelta) : sacada), ladeada(sacada), carril);
    this.enEspalda.position.addScaledVector(this.sitio.set(0, 0, 1).applyQuaternion(this.enEspalda.quaternion), -VICTORIA.alza * coge - (dentro ? this.asoma : alzada(sacada)));
    if (!dentro && coge < 0.001) this.enEspalda.position.addScaledVector(this.sitio.set(0, -1, 0).applyQuaternion(this.enEspalda.quaternion), ladeada(sacada));
    if (coge > 0.001) this.cogerDeLaEspalda(derecho, coge);
    // Con el brazo en alto para meterla o sacarla, la misma carne esculpida que celebrando: sin ella, la axila y el costado se estiraban con el brazo.
    const sube = this.sitio.set(0, -1, 0).applyQuaternion(derecho.raiz.quaternion).applyQuaternion(derecho.hombro!.quaternion).y;
    const alza = Math.min(1, 3 * sacando) * smoothstep(sube, -0.15, 0.4) * (1 - Math.max(gloria, cogida)) * lerp(0.94, 1, smoothstep(sacada, 0.5, 0.66));
    // La camiseta va aparte y sin prisas: se abre una vez y se queda quieta, en vez de ir girando con el brazo.
    this.tela = damp(this.tela, Math.min(1, 3 * sacando) * smoothstep(sube, -0.65, 0.1) * (1 - Math.max(gloria, cogida)), 24, dt);
    if (this.carne) Object.assign(this.carne, { victoria: Math.max(coge, alza), celebra: coge, tela: this.tela, pulgar: this.pulgar, vacia: this.vacia });
    const metida = Math.max(this.funda, sacada >= umbral ? carril : 0);
    if (metida > 0.001) this.ponerEspada(derecho.punta, this.enEspalda, metida);
  }

  /** Dónde está rozando la hoja una pared o una caja, si la roza. */
  readonly roce = new THREE.Vector3();
  rozando = false;
  private pesoFrente = 0;
  /** Por dónde iría la hoja si no se apartara de los cuerpos: con esto se mide el golpe. */
  private readonly cruda = [new THREE.Vector3(), new THREE.Vector3()];
  private apartada = false;

  corte(base: THREE.Vector3, punta: THREE.Vector3) {
    if (!this.apartada || this.rozando) return this.hoja(base, punta);
    base.copy(this.cruda[0]);
    punta.copy(this.cruda[1]);
  }

  /**
   * Con la postura ya puesta, recoge la mano y tumba la hoja para que no se metan en `bloques` ni en los cuerpos de `delante`; si no los hay,
   * vuelve poco a poco a la postura.
   */
  frenar(dt: number, bloques: readonly Bloque[], delante: readonly Frente[]) {
    this.rozando = this.apartada = false;
    this.pesoFrente = damp(this.pesoFrente, delante.length ? 1 : 0, delante.length ? 40 : 16, dt);
    if (!this.acero?.visible || this.sacada < 1 || this.funda > 0.02 || this.bandera > 0) return;
    const brazo = this.brazos[1];
    const { punta } = brazo;
    const [mano, puno, pico, hoja, nueva, eje] = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3());
    const giro = new THREE.Quaternion();
    const medir = () => {
      punta.updateWorldMatrix(true, false);
      this.acero!.updateWorldMatrix(false, true);
      punta.getWorldPosition(mano);
      this.acero!.getWorldPosition(puno);
      this.puntoPunta.getWorldPosition(pico);
      return hoja.copy(pico).sub(puno).length();
    };
    let largo = medir();
    // La mano: que no pase la pared, y que se recoja si la hoja no cabe delante del otro.
    const centro = this.grupo.parent!.getWorldPosition(new THREE.Vector3()).setY(mano.y);
    const va = mano.clone();
    const muro = primerTope(bloques, centro, mano, HUECO_MANO);
    if (muro) va.addScaledVector(nueva.set(muro.nx, muro.ny, muro.nz), muro.d - va.dot(nueva));
    const planos: { n: THREE.Vector3; d: number }[] = [];
    for (const f of delante) {
      const n = new THREE.Vector3(f.nx, 0, f.nz);
      const [d, alto, bajo] = [f.x * f.nx + f.z * f.nz + f.sale, puno.dot(n), pico.dot(n)];
      if (bajo >= d || alto <= bajo) continue;
      const t = clamp((alto - d) / (alto - bajo), 0, 1);
      // Lo que más se acerca al centro el trozo de hoja que queda detrás del plano.
      const punta = (pico.x - f.x) * f.nz - (pico.z - f.z) * f.nx;
      const entra = lerp((puno.x - f.x) * f.nz - (puno.z - f.z) * f.nx, punta, t);
      const lado = punta * entra < 0 ? 0 : Math.min(Math.abs(punta), Math.abs(entra));
      const peso = this.pesoFrente * (1 - smoothstep(lado, f.ancho[0], f.ancho[1]));
      if (peso < 0.01) continue;
      va.addScaledVector(n, peso * clamp(0.6 * (d - bajo), 0, RECOGE));
      planos.push({ n, d: lerp(bajo, d, peso) });
    }
    this.apartada = planos.length > 0;
    if (this.apartada) this.hoja(this.cruda[0], this.cruda[1]);
    if (va.distanceToSquared(mano) > 1e-8) this.recoger(brazo, va);
    for (let n = 0; n < 3; n++) {
      largo = medir();
      hoja.divideScalar(largo);
      const tope = primerTope(bloques, puno, pico, HUECO_HOJA);
      const todos = tope ? [{ n: eje.set(tope.nx, tope.ny, tope.nz), d: tope.d }, ...planos] : planos;
      if (tope) {
        this.rozando = true;
        this.roce.copy(pico).addScaledVector(eje, tope.d - pico.dot(eje));
      }
      nueva.copy(hoja);
      for (const { n: fuera, d } of todos) {
        const cabe = clamp((puno.dot(fuera) - d) / largo, 0, 1);
        if (-nueva.dot(fuera) <= cabe + 1e-4) continue;
        // Lo que no cabe de frente se va a lo largo: hacia donde ya iba y, si iba derecha, hacia arriba.
        nueva.addScaledVector(fuera, -nueva.dot(fuera));
        nueva.y += 0.15 * (1 - Math.abs(fuera.y));
        nueva.normalize().multiplyScalar(Math.sqrt(1 - cabe * cabe)).addScaledVector(fuera, -cabe);
      }
      if (nueva.distanceToSquared(hoja) < 1e-6) break;
      const suya = punta.getWorldQuaternion(new THREE.Quaternion()).premultiply(giro.setFromUnitVectors(hoja, nueva.normalize()));
      punta.quaternion.copy(punta.parent!.getWorldQuaternion(giro).invert().multiply(suya));
    }
    if (this.pesoDos > 0.01) this.asir(this.pesoDos);
  }

  /** Lleva la muñeca a ese sitio del mundo sin girar la mano ni cambiar el codo de lado. */
  private recoger(brazo: Miembro, sitio: THREE.Vector3) {
    const { raiz, medio, punta } = brazo;
    const mira = punta.getWorldQuaternion(new THREE.Quaternion());
    const tronco = this.cadera.quaternion.clone().multiply(this.pelvis.quaternion).multiply(this.cintura.quaternion).multiply(this.pecho.quaternion);
    const enPecho = (v: THREE.Vector3) => this.pecho.worldToLocal(v);
    const hombro = enPecho(raiz.getWorldPosition(new THREE.Vector3()));
    const codo = enPecho(medio.getWorldPosition(new THREE.Vector3())).sub(hombro).applyQuaternion(tronco);
    const v = enPecho(sitio.clone());
    v.x += HOMBRO;
    v.y -= 0.22;
    v.applyQuaternion(tronco);
    this.llevarMano(brazo, v.x, v.y, v.z, 1, codo);
    medio.updateWorldMatrix(true, false);
    punta.quaternion.copy(medio.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(mira));
  }

  /** Rodando, lo sube o lo baja hasta que lo que más cuelga roza el suelo. Se llama con la postura ya puesta. */
  apoyar() {
    this.grupo.updateWorldMatrix(true, true);
    const suelo = this.grupo.parent!.getWorldPosition(this.sitio).y;
    if (this.carne) {
      this.grupo.position.y += suelo - this.carne.bajo();
      return;
    }
    let bajo = Infinity;
    const mira = (o: THREE.Object3D, radio: number, sube = 0) => {
      bajo = Math.min(bajo, this.agarre.set(0, sube, 0).applyMatrix4(o.matrixWorld).y - radio);
    };
    mira(this.cuello, 0.11, 0.14);
    mira(this.pecho, 0.14, 0.12);
    mira(this.pelvis, 0.13);
    for (const { medio, punta } of this.brazos) {
      mira(medio, 0.04);
      mira(punta, 0.05);
    }
    for (const { medio, punta } of this.piernas) {
      mira(medio, 0.06);
      mira(punta, TOBILLO);
    }
    this.grupo.position.y += suelo - bajo;
  }

  private pesoDos = 0;

  /** Lo que lleva girado el brazo izquierdo sobre sí mismo, para no saltar de media vuelta a menos media. */
  private giroZurdo = 0;

  /** Un hombro no da media vuelta: si la postura lo pide, gira hasta donde llega una persona y es la mano la que cambia de sitio. */
  private sinDescoyuntar({ raiz: { quaternion: q } }: Miembro) {
    const entera = 2 * Math.PI;
    let a = 2 * Math.atan2(q.y, q.w);
    a += entera * Math.round((this.giroZurdo - a) / entera);
    if (Math.abs(a) > 1.25 * Math.PI) a -= entera * Math.sign(a);
    this.giroZurdo = a;
    // Se frena poco a poco al acercarse al tope.
    const [dentro, fuera] = GIRA_HOMBRO;
    const tope = a > 0 ? fuera : dentro;
    const libre = 0.6 * tope;
    const cabe = Math.abs(a) <= Math.abs(libre) ? a : libre + (tope - libre) * Math.tanh((a - libre) / (tope - libre));
    if (cabe !== a) q.multiply(this.giroHombro.set(0, Math.sin((cabe - a) / 2), 0, Math.cos((cabe - a) / 2)));
  }

  /** Lleva la izquierda a la empuñadura, por debajo de la derecha, con el puño en línea con el antebrazo. */
  private asir(peso: number) {
    const [brazo, { punta: diestra }] = this.brazos;
    const [antes, raizAntes, codoAntes] = [brazo.punta.quaternion.clone(), brazo.raiz.quaternion.clone(), brazo.medio.rotation.x];
    const tronco = this.cadera.quaternion.clone().multiply(this.pelvis.quaternion).multiply(this.cintura.quaternion).multiply(this.pecho.quaternion);
    diestra.updateWorldMatrix(true, false);
    this.pecho.updateWorldMatrix(true, false);
    // Todo, en los ejes del pecho.
    const pomo = this.pecho.worldToLocal(diestra.localToWorld(this.acero!.position.clone().add(new THREE.Vector3(0, 0, -POMO))));
    const deDiestra = new THREE.Quaternion();
    for (let o: THREE.Object3D | null = diestra; o && o !== this.pecho; o = o.parent) deDiestra.premultiply(o.quaternion);
    const hoja = new THREE.Vector3(0, 0, 1).applyQuaternion(deDiestra);
    const mano = new THREE.Vector3(0, -1, 0).applyQuaternion(deDiestra);
    const giro = new THREE.Quaternion();
    const hasta = new THREE.Vector3();
    const hombro = new THREE.Vector3();
    for (let n = 0; n < 4; n++) {
      const y = mano.addScaledVector(hoja, -mano.dot(hoja)).normalize().clone().negate();
      giro.setFromRotationMatrix(this.aDestino.makeBasis(new THREE.Vector3().crossVectors(y, hoja), y, hoja));
      hasta.set(-PUNO.palma, PUNO.baja * Math.cos(CRUZA), -PUNO.baja * Math.sin(CRUZA)).applyQuaternion(giro).negate().add(pomo);
      hombro.set(HOMBRO, 0.22, 0);
      if (n === 3) {
        // Las vueltas anteriores eran para tantear: el gesto sale de donde estaba el brazo.
        brazo.raiz.quaternion.copy(raizAntes);
        brazo.medio.rotation.x = codoAntes;
      }
      const v = hasta.sub(hombro).applyQuaternion(tronco);
      this.llevarMano(brazo, v.x, v.y, v.z, n < 3 ? 1 : peso, CODO_IZQUIERDO);
      if (n < 3) {
        mano.set(0, -1, 0);
        for (let o: THREE.Object3D | null = brazo.medio; o && o !== this.pecho; o = o.parent) mano.applyQuaternion(o.quaternion);
      }
    }
    const deAntebrazo = new THREE.Quaternion();
    for (let o: THREE.Object3D | null = brazo.medio; o && o !== this.pecho; o = o.parent) deAntebrazo.premultiply(o.quaternion);
    brazo.punta.quaternion.copy(antes).slerp(deAntebrazo.invert().multiply(giro), peso);
  }

  private readonly vueltaPierna = new THREE.Euler();

  private moverHombro({ hombro }: Miembro, lado: 1 | -1, sube: number, adelanta: number) {
    hombro!.rotation.set(0, -lado * adelanta, lado * sube);
  }

  /** La espada, anclada a la palma. */
  private empunar(mano: Mano, agarra: number) {
    const dobla = this.acero!.visible ? -CRUZA * agarra : 0;
    this.acero!.quaternion.identity();
    mano.malla.rotation.x = dobla;
    this.acero!.position.set(PUNO.palma, PUNO.baja * Math.cos(CRUZA), -PUNO.baja * Math.sin(CRUZA));
  }

  /** Deja la espada en ese sitio, el de la espalda, aunque cuelgue de la mano. */
  private ponerEspada(punta: THREE.Group, sitio: THREE.Object3D, peso: number) {
    punta.updateWorldMatrix(true, false);
    sitio.updateWorldMatrix(true, false);
    this.aDestino.copy(punta.matrixWorld).invert().multiply(sitio.matrixWorld).decompose(this.sitio, this.giroHombro, this.escala);
    this.acero!.position.lerp(this.sitio, peso);
    this.acero!.quaternion.slerp(this.giroHombro, peso);
  }

  /** Lo tiende en el aire, con la cabeza hacia la espada clavada y los pies hacia fuera, y lo lleva alrededor. */
  private abanderar(alto: number) {
    const { grupo, bandera: b, vuelta } = this;
    const { x, z } = this.cadera.position;
    const hombros = alto + 0.46;
    // Se vuelca hacia delante, rueda hasta quedar de lado, levanta los pies y gira.
    this.deLado.setFromEuler(this.vueltaPierna.set(BANDERA.sube * b, vuelta, -BANDERA.lado * b, 'YXZ')).multiply(this.giroMano.setFromEuler(this.vueltaPierna.set((Math.PI / 2) * b, 0, 0, 'XYZ')));
    const lejos = lerp(this.lejos - z, BANDERA.cerca, b);
    this.sitio.set(x, hombros, z).applyQuaternion(this.deLado).negate();
    this.sitio.x += -Math.sin(vuelta) * lejos + x * (1 - b);
    this.sitio.y += lerp(hombros, BANDERA.alto, b);
    this.sitio.z += this.lejos - Math.cos(vuelta) * lejos;
    grupo.position.lerp(this.sitio, this.pesoGiro);
    grupo.quaternion.slerp(this.deLado, this.pesoGiro);
    this.apartado = grupo.position.x;
  }

  /** Pone la mano en la espada clavada, a esa altura: la derecha, con el pulgar hacia abajo (`baja` > 0), y la izquierda, hacia arriba. */
  private agarrarse(brazo: Miembro, alto: number, baja: number, peso: number) {
    const zurdo = brazo === this.brazos[0];
    const { medio, punta } = brazo;
    const antes = punta.quaternion.clone();
    const tronco = this.cadera.quaternion.clone().multiply(this.pelvis.quaternion).multiply(this.cintura.quaternion).multiply(this.pecho.quaternion);
    const codo = this.haciaCodo.copy(CODO_CLAVADA);
    if (!zurdo) codo.x *= -1;
    this.pecho.updateWorldMatrix(true, false);
    // La mano rodea la espada hasta quedar en línea con el antebrazo, que a su vez depende de dónde esté la mano.
    let hacia = this.vuelta;
    for (let n = 0; n < 4; n++) {
      const abre = baja > 0 ? hacia - Math.PI : hacia;
      this.deLado.setFromEuler(this.vueltaPierna.set(baja, abre, 0, 'YXZ'));
      this.agarre.set(zurdo ? -PUNO.palma : PUNO.palma, zurdo ? PUNO.baja : PUNO.baja * Math.cos(CRUZA), zurdo ? 0 : -PUNO.baja * Math.sin(CRUZA)).applyQuaternion(this.deLado).negate();
      this.agarre.y += alto;
      this.agarre.z += this.lejos;
      this.pecho.worldToLocal(this.grupo.parent!.localToWorld(this.agarre));
      this.agarre.x -= (zurdo ? 1 : -1) * HOMBRO;
      this.agarre.y -= 0.22;
      this.agarre.applyQuaternion(tronco);
      this.llevarMano(brazo, this.agarre.x, this.agarre.y, this.agarre.z, n < 3 ? 1 : peso, codo);
      if (n === 3) this.orientarMano(brazo, baja, abre, 0, true);
      else {
        this.sitio.set(0, -1, 0);
        for (let o: THREE.Object3D | null = medio; o && o !== this.grupo.parent; o = o.parent) this.sitio.applyQuaternion(o.quaternion);
        if (Math.hypot(this.sitio.x, this.sitio.z) > 0.15) hacia = Math.atan2(this.sitio.x, this.sitio.z);
      }
    }
    punta.quaternion.slerp(antes, 1 - peso);
  }

  /** Gira el puño sobre la espada, sin mover la hoja, hasta que la mano sigue la línea del antebrazo. */
  private alinear(punta: THREE.Group, peso: number, dt: number) {
    const [mano, y, hoja, brazo, x] = this.ejes;
    hoja.set(0, 0, 1).applyQuaternion(punta.quaternion);
    const angulo = Math.acos(clamp(-hoja.y, -1, 1));
    const cabe = clamp(angulo, ALCANZA[0], ALCANZA[1]);
    if (cabe !== angulo) hoja.applyAxisAngle(x.set(0, -1, 0).cross(hoja).normalize(), (cabe - angulo) * Math.min(1, 3 * peso));
    mano.set(0, -1, 0).applyQuaternion(punta.quaternion);
    mano.addScaledVector(hoja, -mano.dot(hoja));
    brazo.set(0, -1, 0).addScaledVector(hoja, hoja.y);
    // Con la hoja casi en línea con el brazo cualquier giro vale: manda más el filo.
    const previa = this.manoPrevia.addScaledVector(hoja, -this.manoPrevia.dot(hoja));
    if (previa.lengthSq() < 1e-4) previa.copy(mano);
    previa.normalize();
    const cuanto = 0.3 * (1 - brazo.length()) * (mano.dot(previa) < 0 ? -1 : 1);
    y.copy(mano).multiplyScalar(cuanto).add(brazo).normalize();
    mano.multiplyScalar((1 - peso) * (mano.dot(y) < 0 && peso > 0.5 ? -1 : 1)).addScaledVector(y, peso).normalize();
    const falta = Math.atan2(x.crossVectors(previa, mano).dot(hoja), previa.dot(mano));
    previa.applyAxisAngle(hoja, clamp(falta * (1 - Math.exp(-48 * dt)), -PRONA * dt, PRONA * dt));
    mano.copy(previa);
    y.copy(mano).negate();
    this.aDestino.makeBasis(x.crossVectors(y, hoja), y, hoja);
    punta.quaternion.setFromRotationMatrix(this.aDestino);
  }

  private readonly escala = new THREE.Vector3();
  private readonly haciaCodo = new THREE.Vector3();

  /** La correa que sujeta la espada a la espalda, en bandolera. */
  ponerCorrea() {
    this.sacada = 0;
    this.funda = 1;
    const cuero = new THREE.MeshStandardMaterial({ color: 0x2a1d16, roughness: 0.75 });
    const puntos = [[-0.1, 0.292, 0.02], [-0.045, 0.21, 0.108], [0.05, 0.08, 0.124], [0.148, -0.03, 0.06], [0.162, -0.05, -0.01], [0.13, -0.02, -0.075], [0.04, 0.09, -0.12], [-0.055, 0.21, -0.108]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    this.correa = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos, true), 48, 0.013, 6, true), cuero);
    this.poner(this.pecho, this.correa, 0, 0, 0);
    // El mango asoma por encima del hombro derecho y la punta queda junto a la cadera izquierda, con la hoja plana contra la espalda.
    this.enEspalda.position.copy(EN_ESPALDA);
    const hacia = this.vaina;
    const plano = new THREE.Vector3(0, 0, 1).addScaledVector(hacia, -hacia.z).normalize();
    this.enEspalda.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(plano, new THREE.Vector3().crossVectors(hacia, plano), hacia));
    this.guardada.copy(this.enEspalda.quaternion);
    this.enFunda.position.copy(EN_ESPALDA);
    this.enFunda.quaternion.copy(this.guardada);
    this.pecho.add(this.enEspalda, this.enFunda);
  }

  /** Cómo va la espada a la espalda. */
  private readonly guardada = new THREE.Quaternion();

  /** Cuánto hay que girar la mano para que siga la línea del antebrazo: del todo (1) o en parte. */
  private quiebre({ punta }: Pick<Miembro, 'punta'>, parte: number) {
    this.sitio.set(0, -1, 0).applyQuaternion(this.giroHombro.copy(punta.quaternion).invert());
    return Math.atan2(-this.sitio.z, -this.sitio.y) * parte;
  }

  private readonly sitio = new THREE.Vector3();

  private readonly giroMano = new THREE.Quaternion();
  private readonly postura = new THREE.Euler(0, 0, 0, 'YXZ');

  private orientarMano({ medio, punta }: Miembro, baja: number, abre: number, filo: number, sinVuelta: boolean) {
    punta.quaternion.identity();
    for (let o: THREE.Object3D | null = medio; o && o !== this.grupo; o = o.parent) punta.quaternion.premultiply(o.quaternion);
    if (sinVuelta) punta.quaternion.premultiply(this.grupo.quaternion);
    punta.quaternion.invert().multiply(this.giroMano.setFromEuler(this.postura.set(baja, abre, filo, 'YXZ')));
  }

  /** Pone la derecha en la empuñadura de la espada que lleva a la espalda, y la gira sobre ella hasta que sigue al antebrazo. */
  private cogerDeLaEspalda(brazo: Miembro, peso: number) {
    const [antes, raizAntes, codoAntes] = [brazo.punta.quaternion.clone(), brazo.raiz.quaternion.clone(), brazo.medio.rotation.x];
    const tronco = this.cadera.quaternion.clone().multiply(this.pelvis.quaternion).multiply(this.cintura.quaternion).multiply(this.pecho.quaternion);
    const hoja = new THREE.Vector3(0, 0, 1).applyQuaternion(this.enEspalda.quaternion);
    const [mano, y, v, giro] = [new THREE.Vector3(0.5, -0.5, -0.7), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()];
    const deAntebrazo = new THREE.Quaternion();
    // El sitio de la muñeca depende de cómo gire la mano, y al revés: unas vueltas de tanteo y la buena.
    for (let n = 0; n < 5; n++) {
      y.copy(mano).addScaledVector(hoja, -mano.dot(hoja)).normalize().applyAxisAngle(hoja, VICTORIA.rodea).negate();
      giro.setFromRotationMatrix(this.aDestino.makeBasis(v.crossVectors(y, hoja), y, hoja));
      v.set(PUNO.palma, PUNO.baja * Math.cos(CRUZA), -PUNO.baja * Math.sin(CRUZA)).applyQuaternion(giro).negate().add(this.enEspalda.position).addScaledVector(hoja, -VICTORIA.arriba);
      v.x += HOMBRO;
      v.y -= 0.22;
      v.applyQuaternion(tronco);
      if (n === 4) {
        brazo.raiz.quaternion.copy(raizAntes);
        brazo.medio.rotation.x = codoAntes;
      }
      this.llevarMano(brazo, v.x, v.y, v.z, n < 4 ? 1 : peso, VICTORIA.codo);
      deAntebrazo.identity();
      for (let o: THREE.Object3D | null = brazo.medio; o && o !== this.pecho; o = o.parent) deAntebrazo.premultiply(o.quaternion);
      mano.set(0, -1, 0).applyQuaternion(deAntebrazo);
    }
    brazo.punta.quaternion.copy(antes).slerp(deAntebrazo.invert().multiply(giro), peso);
  }

  /** La mano acompaña a la espada mientras entra o sale de la funda, levantada esos metros y sacada de lado esos otros. */
  private seguirCarril(brazo: Miembro, alto: number, lado: number, peso: number) {
    const antes = brazo.punta.quaternion.clone();
    const tronco = this.cadera.quaternion.clone().multiply(this.pelvis.quaternion).multiply(this.cintura.quaternion).multiply(this.pecho.quaternion);
    const v = new THREE.Vector3(PUNO.palma, PUNO.baja * Math.cos(CRUZA), -PUNO.baja * Math.sin(CRUZA)).applyQuaternion(this.guardada).negate().add(this.enFunda.position).addScaledVector(this.vaina, -alto).addScaledVector(this.sitio.set(0, -1, 0).applyQuaternion(this.guardada), lado);
    v.x += HOMBRO;
    v.y -= 0.22;
    v.applyQuaternion(tronco);
    this.llevarMano(brazo, v.x, v.y, v.z, peso, CODO_SACAR);
    const deAntebrazo = new THREE.Quaternion();
    for (let o: THREE.Object3D | null = brazo.medio; o && o !== this.pecho; o = o.parent) deAntebrazo.premultiply(o.quaternion);
    brazo.punta.quaternion.copy(antes).slerp(deAntebrazo.invert().multiply(this.guardada), peso);
  }

  private gloria = 0;
  private cogida = 0;
  private pulgar = 0;
  /** La espada está ya en la funda, quieta. */
  get enSuFunda() {
    return this.sacada <= 0;
  }
  /** La izquierda, con el puño hacia delante, algo cruzado, y el pulgar hacia arriba. */
  private readonly pulgarArriba = (() => {
    const y = new THREE.Vector3(0.6, -0.2, -0.78).normalize();
    const x = new THREE.Vector3().crossVectors(y, new THREE.Vector3(0, 1, 0)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
  })();

  /** Vuelve la mano como se diga, respecto al cuerpo. */
  private volverMano({ medio, punta }: Miembro, como: THREE.Quaternion, peso: number) {
    this.giroHombro.identity();
    for (let o: THREE.Object3D | null = medio; o && o !== this.grupo; o = o.parent) this.giroHombro.premultiply(o.quaternion);
    punta.quaternion.slerp(this.giroHombro.invert().multiply(como), peso);
  }

  private enseñarPulgar({ medio, punta }: Miembro, peso: number) {
    this.giroHombro.identity();
    for (let o: THREE.Object3D | null = medio; o && o !== this.grupo; o = o.parent) this.giroHombro.premultiply(o.quaternion);
    punta.quaternion.slerp(this.giroHombro.invert().multiply(this.pulgarArriba), peso);
  }

  private readonly giroPecho = new THREE.Quaternion();
  private readonly giroHombro = new THREE.Quaternion();
  private readonly giroClavicula = new THREE.Quaternion();
  private readonly ejes = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3());
  private readonly deReposo = new THREE.Matrix4();
  private readonly aDestino = new THREE.Matrix4();

  /** Dobla el brazo para poner la muñeca en (`x`, `y`, `z`) desde el hombro, en los ejes del muñeco. */
  private llevarMano({ hombro, raiz, medio }: Miembro, x: number, y: number, z: number, peso: number, haciaCodo = CODO) {
    const [u0, v0, w0, u1, v1, w1] = this.ejes;
    this.giroPecho.copy(this.cadera.quaternion).multiply(this.pelvis.quaternion).multiply(this.cintura.quaternion).multiply(this.pecho.quaternion).invert();
    u1.set(x, y, z).applyQuaternion(this.giroPecho);
    // El hombro se ha movido con la clavícula, pero la mano va al mismo sitio.
    const { position, quaternion } = hombro!;
    this.giroClavicula.copy(quaternion).invert();
    u1.x += Math.sign(position.x) * HOMBRO;
    u1.y += 0.22;
    u1.sub(position).applyQuaternion(this.giroClavicula).sub(raiz.position);
    const largo = clamp(u1.length(), 0.15, BRAZO + ANTEBRAZO - 0.01);
    u1.normalize();
    v1.copy(haciaCodo).applyQuaternion(this.giroPecho).applyQuaternion(this.giroClavicula);
    v1.addScaledVector(u1, -v1.dot(u1)).normalize();
    const codo = Math.PI - Math.acos((BRAZO ** 2 + ANTEBRAZO ** 2 - largo ** 2) / (2 * BRAZO * ANTEBRAZO));
    u0.set(0, -BRAZO - ANTEBRAZO * Math.cos(codo), ANTEBRAZO * Math.sin(codo)).normalize();
    v0.set(0, -1, 0).addScaledVector(u0, u0.y).normalize();
    this.deReposo.makeBasis(u0, v0, w0.crossVectors(u0, v0)).transpose();
    this.aDestino.makeBasis(u1, v1, w1.crossVectors(u1, v1)).multiply(this.deReposo);
    raiz.quaternion.slerp(this.giroHombro.setFromRotationMatrix(this.aDestino), peso);
    medio.rotation.x = lerp(medio.rotation.x, -codo, peso);
  }

  private poner(padre: THREE.Object3D, malla: THREE.Mesh, x: number, y: number, z: number) {
    malla.position.set(x, y, z);
    malla.castShadow = malla.receiveShadow = true;
    padre.add(malla);
  }

  private bola(padre: THREE.Object3D, radio: number) {
    this.poner(padre, new THREE.Mesh(new THREE.SphereGeometry(radio, 20, 14), this.junta), 0, 0, 0);
  }

  private elipsoide(padre: THREE.Object3D, x: number, y: number, z: number, rx: number, ry: number, rz: number, material = this.piel) {
    this.poner(padre, new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20).scale(rx, ry, rz), material), x, y, z);
  }

  /** Tramo que se estrecha, desde la articulación hacia abajo (o hacia arriba si `largo` es negativo). */
  private hueso(padre: THREE.Object3D, arriba: number, abajo: number, largo: number) {
    this.poner(padre, new THREE.Mesh(new THREE.CylinderGeometry(arriba, abajo, Math.abs(largo), 20), this.piel), 0, -largo / 2, 0);
  }

  private miembro(padre: THREE.Object3D, x: number, y: number, alto: number[], bajo: number[], hombro: number): Miembro {
    const [raiz, medio, punta] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    raiz.position.set(x, y, 0);
    padre.add(raiz);
    this.bola(raiz, hombro);
    this.hueso(raiz, alto[1], alto[2], alto[0]);
    medio.position.y = -alto[0];
    raiz.add(medio);
    this.bola(medio, alto[2] * 1.12);
    this.hueso(medio, bajo[1], bajo[2], bajo[0]);
    punta.position.y = -bajo[0];
    medio.add(punta);
    this.bola(punta, bajo[2] * 1.1);
    return { raiz, medio, punta };
  }

  /** Escudo alto y algo curvado, con el centro en la mano. */
  private hacerEscudo() {
    const escudo = new THREE.Group();
    escudo.position.z = 0.07;
    const [radio, alto, arco] = [0.55, 0.95, 1.05];
    const madera = new THREE.MeshStandardMaterial({ color: 0xa8842f, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide });
    const hierro = new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.35, metalness: 0.4, side: THREE.DoubleSide });
    const plancha = (r: number, h: number, a: number) => new THREE.CylinderGeometry(r, r, h, 14, 1, true, -a / 2, a);
    this.poner(escudo, new THREE.Mesh(plancha(radio, alto, arco), madera), 0, -0.08, -radio + 0.04);
    for (const y of [0.4, -0.56]) this.poner(escudo, new THREE.Mesh(plancha(radio + 0.012, 0.06, arco), hierro), 0, y, -radio + 0.04);
    this.poner(escudo, new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10).scale(1, 1, 0.5), hierro), 0, -0.08, 0.05);
    return escudo;
  }

  /** Espada recta, empuñada por el origen y con la hoja hacia +Z. */
  private espada() {
    const espada = new THREE.Group();
    this.puntoBase.position.z = 0.09;
    this.puntoPunta.position.z = 1;
    espada.add(this.puntoBase, this.puntoPunta);
    const acero = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.3, metalness: 0.35 });
    const cuero = new THREE.MeshStandardMaterial({ color: 0x2a1d16, roughness: 0.8 });
    const laton = new THREE.MeshStandardMaterial({ color: 0xc09a4a, roughness: 0.4, metalness: 0.4 });
    // Sección en rombo, que se afila hacia la punta.
    const hoja = new THREE.CylinderGeometry(0.024, 0.032, 0.82, 4).rotateX(Math.PI / 2).scale(0.3, 1, 1);
    const punta = new THREE.ConeGeometry(0.024, 0.11, 4).rotateX(Math.PI / 2).scale(0.3, 1, 1);
    this.poner(espada, new THREE.Mesh(hoja, acero), 0, 0, 0.49);
    this.poner(espada, new THREE.Mesh(punta, acero), 0, 0, 0.955);
    this.poner(espada, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), laton), 0, 0, 0.075);
    this.poner(espada, new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 12).rotateX(Math.PI / 2), cuero), 0, 0, -0.04);
    this.poner(espada, new THREE.Mesh(new THREE.SphereGeometry(0.025, 14, 10), laton), 0, 0, -0.16);
    return espada;
  }
}
