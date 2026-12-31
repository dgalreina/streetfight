import * as THREE from 'three/webgpu';
import { apartarDeParedes, libreHastaPared, seVen } from './calle';
import { distanciaLibre, type Bloque } from './colisiones';
import { leerCamara } from './entrada';

/** Campo de visión en grados, y lo que se abre como mucho en el teletransporte. */
const ABERTURA = 50;
const TIRON = 20;
const SENSIBILIDAD = 0.005;
const ALTURA_MIRADA = 1.46;
/** Muy cerca, por falta de sitio, mira más abajo: si no, tirado en el suelo no se le ve. Y los planos cortos no acercan de `cerca`. */
const ACORRALADO = { mira: 0.7, desde: 2.4, hasta: 1.4, sube: 3.5, cerca: 3 };
const INCLINACION = { min: -0.25, max: 1.3 };
/** Si, ni subiendo, caben `falta` metros detrás, gira hasta que quepan `sobra`, a `gira` radianes por segundo, y hasta `prisa` veces más
 * si ya casi no queda sitio. */
const DESPEGA = { falta: 2, sobra: 2.5, gira: 1.8, prisa: 2.5 };
/** Lo que hay que dejar libre alrededor de su cabeza: a qué altura está, cuánto, y lo que se queda atrás la cámara si pasa por encima. */
const CABEZA = { alto: 1.55, radio: 1.25, atras: 0.3 };
/** Si lo que mira cambia más que esto en un instante (al empezar, al teletransportarse), va de golpe. */
const DE_GOLPE = 2.5;
/** Hueco que se deja entre la cámara y los muros. */
const MARGEN = 0.2;
/** Con menos distancia que esta, ella tapa la pantalla o desaparece. */
const HOLGURA = 1.9;
/**
 * Escaparates, miradores y columnas salen de la pared, y los toldos y balcones, más aún: de las fachadas se queda a `margen`, y por encima de
 * `alto`, a `vuelo`.
 */
const FACHADA = { margen: 0.9, vuelo: 1.5, alto: 2.7 };
/**
 * Si detrás no caben `sitio` metros (de espaldas a una pared), gira hasta donde quepan en vez de pegarse a él: lo menos posible, a `gira`
 * radianes por segundo, y sin llevar la contraria a quien esté moviendo la cámara (`calma`, segundos).
 */
/** Lo más que se arrima para no quedar metida entre hojas. */
const HOJAS_CERCA = 1.3;
const RODEO = { sitio: 2.8, calma: 0.8, gira: 0.9, angulos: [0.3, 0.6, 0.9, 1.25, 1.6, 2.1, 2.6, Math.PI] };
/**
 * Los planos cortos no pasan a través de columnas ni farolas: de lo que sea más alto que `desde` se apartan `hueco` metros. Si al girar se
 * van a meter en una, giran al otro lado, y si ya están tapados buscan el ángulo limpio más cercano, a `gira` radianes por segundo.
 */
const POSTES = { desde: 1, hueco: 0.65, vale: 0.9, gira: 2.5 };
/**
 * La cámara de seguir tampoco se queda detrás de una columna, una farola o una jardinera (lo señaló el revisor el 30-12-2026): gira
 * alrededor, poco y despacio. `grueso`, lo que se le suma a un poste; `hojas`, la parte del follaje que tapa; `angulos`, lo que prueba.
 */
const ESTORBO = { grueso: 0.5, hojas: 0.75, cadera: 0.85, angulos: [0.1, 0.2, 0.3, 0.42] };
/** Lo que prueba a levantarse si detrás no hay sitio; las últimas, casi desde arriba, solo si está acorralado. */
const ALZAS = [0, 0.2, 0.4, 0.75, 1.05];
/** Un plano de lado que no llegue a esta parte de su distancia se cambia por uno desde detrás. */
const CABE = { parte: 0.65, acerca: 0.85 };
/** Con un enemigo fijado: se ladea un poco para que el jugador no lo tape, y mira hacia un punto entre los dos. */
const LADEO = 0.3;
const INCLINACION_FIJADA = 0.24;
/**
 * En vertical, el fijado tiene que verse siempre: se ladea menos cuanto más lejos está (`aparta`, metros hacia un lado, como mucho), mira más hacia él
 * y, si aun así se acerca al borde (`tope`; 1 es el borde), gira con él sin esperar, hasta `gira` radianes por segundo.
 */
const FIJADO_ESTRECHO = { aparta: 0.6, hacia: 0.5, sigue: 9, tope: 0.55, gira: 9 };
const HACIA_ENEMIGO = 1.6;
/** Lo que puede apartarse el jugador del centro, a cada lado: 1 es el borde de la pantalla. */
const ENCUADRE = { quieto: 0.3, moviendose: 0.42 };
/** Si se sale de golpe más de estos metros (teletransporte), la cámara va deprisa pero sin dar un salto. */
const SALTO = 2;
const REENCUADRE = 30;
/** Arrastre lateral, en píxeles, para pasar a otro enemigo. */
const CAMBIO = 60;
const DISTANCIA = { min: 2.2, max: 10 };
/** Cuánto se puede acercar o alejar a mano, por la distancia de cada momento. */
const A_MANO = { min: 0.6, max: 2.2 };
/**
 * Como la de Final Fantasy XVI: pegada a él si está quieto, algo menos andando, y lejos peleando. `metros` es la distancia; `lado`, lo que lo
 * aparta a la izquierda del centro (1 es el borde), para despejar lo que tiene delante; `deprisa`, lo que tarda en ponerse.
 */
const ZOOM = {
  quieto: { metros: 2.9, lado: 0.38, deprisa: 1.3 },
  anda: { metros: 3.3, lado: 0.28, deprisa: 2 },
  corre: { metros: 3.9, lado: 0.2, deprisa: 2 },
  sigilo: { metros: 3.8, lado: 0.24, deprisa: 2.5 },
  pelea: { metros: 4.6, lado: 0, deprisa: 3 },
};
/** En vertical, con los botones abajo, no se acerca más que esto; y peleando se aleja otro poco, que no caben. */
const ZOOM_ESTRECHO = { minimo: 3.9, pelea: 5.7 };
/** Cuerpo a cuerpo se mete en la pelea: a `metros` (`estrecho`, en vertical) con el otro a `desde`, y lo de siempre ya a `hasta`. */
const CUERPO_A_CUERPO = { metros: 3.4, estrecho: 4.5, desde: 1.6, hasta: 4.2 };
export type Marcha = keyof typeof ZOOM;
/**
 * Peleando sin fijar a nadie: mira un poco hacia el más cercano, se aleja si se separan y, si no se ha tocado la cámara en un rato,
 * gira sin prisa para que no se tape ni se salga. Los ángulos son desde el centro: 0, justo detrás del jugador.
 */
const PELEA = { hacia: 0.3, tope: 1.1, desde: 3, aleja: 0.45, mas: 1.6, calma: 1.4, minimo: 0.24, maximo: 0.85, gira: 1.5 };
/** En el aire se aleja y mira algo desde abajo. */
const VUELO = { desde: 1.3, aleja: 0.2, baja: 0.12 };

/** Un plano corto para un momento grande: se acerca, aguanta y vuelve. */
export interface Toma {
  /** Segundos: lo que tarda en llegar (0, de golpe), lo que dura en total y lo que tarda en volver. */
  entra: number;
  dura: number;
  sale: number;
  /** Distancia: en metros o, con `lado` sin decir, en parte de la que hubiera. */
  distancia: number;
  /** Ángulo con la línea que une a los dos; si se dice, se pone de lado, por donde haya sitio. */
  lado?: number;
  inclinacion?: number;
  /** Si hay sitio, se pone a la izquierda del jugador: es el puño que aprieta al vencer. */
  izquierda?: boolean;
  /** A qué altura mira, y hacia quién: 0, el jugador; 1, el otro. */
  altura?: number;
  entre?: number;
  /** Campo de visión y ladeo de la imagen. */
  abre?: number;
  ladea?: number;
  /** Mientras dura, gira despacio alrededor, alejándose del jugador: radianes por segundo. */
  orbita?: number;
  /** Lo que sube la mirada en la segunda mitad, en metros. */
  sube?: number;
  /** Empieza así de cerca y así de bajo, y en esos segundos llega a su sitio: recorre a alguien de los pies a la cara. A medio camino se aleja `abre` metros de más, para verlo entero. */
  nace?: { distancia: number; altura: number; segundos: number; abre: number };
  /** Con el móvil en vertical, a qué distancia se queda, cuánto abre de más y por qué lado se pone, si no vale lo de siempre. */
  vertical?: { minimo: number; abre: number; lado?: number; entre?: number };
}

/** Los planos, por orden de importancia: uno no corta a otro que valga más. */
export const TOMAS = {
  golpazo: { entra: 0.05, dura: 0.26, sale: 0.4, distancia: 0.68, abre: 46, ladea: 0.05 },
  // Encima de los dos y girando, lo justo para verlo; enseguida vuelve, que hay que pegarle.
  perfecta: { entra: 0.08, dura: 0.7, sale: 0.45, distancia: 2.4, lado: 1, inclinacion: -0.02, altura: 1.1, entre: 0.4, abre: 40, ladea: -0.08, orbita: 0.45 },
  // De las botas a la cara, muy cerca, mientras levanta la espada; y ahí se queda mientras habla.
  presenta: { entra: 0, dura: 9, sale: 0, distancia: 0.95, lado: 0.5, inclinacion: -0.06, altura: 1.57, entre: 1, abre: 40, orbita: 0.05, nace: { distancia: 1.15, altura: 0.24, segundos: 2.5, abre: 1.5 }, vertical: { minimo: 2.4, abre: 14, lado: -0.46 } },
  parada: { entra: 0, dura: 0.42, sale: 0.35, distancia: 3.1, lado: 1.05, inclinacion: 0.02, altura: 1.02, entre: 0.5, abre: 44, ladea: 0.07 },
  remate: { entra: 0.12, dura: 1.3, sale: 0.45, distancia: 2.7, lado: 1.2, inclinacion: 0.05, altura: 1.15, entre: 0.5, abre: 42, ladea: -0.05 },
  ultimo: { entra: 0.06, dura: 0.95, sale: 0.6, distancia: 3.6, lado: 0.9, inclinacion: 0.02, altura: 1.05, entre: 0.5, abre: 46, ladea: 0.06 },
  // El golpe que la vence: primero, encima del impacto, casi parado; luego, desde el suelo y girando, los dos contra el relámpago.
  impacto: { entra: 0, dura: 9, sale: 0, distancia: 1.75, lado: 1.15, inclinacion: 0, altura: 1.22, entre: 0.8, abre: 34, ladea: 0.12, orbita: 0.25 },
  final: { entra: 0, dura: 9, sale: 0, distancia: 3.1, lado: 1.35, inclinacion: -0.2, altura: 1.0, entre: 0.5, abre: 42, ladea: -0.06, orbita: 0.55, izquierda: true },
  deshace: { entra: 0.45, dura: 4, sale: 0.8, distancia: 3.3, lado: 1, inclinacion: -0.02, altura: 1.1, sube: 0.95, entre: 0.8, abre: 46, orbita: 0.13, izquierda: true, vertical: { minimo: 4.3, abre: 17, lado: 0.75, entre: 0.6 } },
  victoria: { entra: 0.75, dura: 9, sale: 0.8, distancia: 1.7, lado: 0.12, inclinacion: -0.02, altura: 1.52, entre: 0, abre: 36, vertical: { minimo: 2.35, abre: 13 } },
  choque: { entra: 0, dura: 9, sale: 0.35, distancia: 3.4, lado: 1.2, inclinacion: -0.02, altura: 0.98, entre: 0.5, abre: 42, ladea: 0.08 },
} satisfies { [nombre: string]: Toma };
const ORDEN = Object.keys(TOMAS);
/** Con el móvil en vertical no caben los dos de lado: se pone más detrás, abre más y no se acerca tanto. */
const ESTRECHO = { desde: 0.8, lado: 0.5, abre: 17, minimo: 3.2, hacia: 0.5, cerca: 0.95 };

/** Cámara en tercera persona que orbita alrededor de un objetivo. */
export class CamaraOrbital {
  readonly camara = new THREE.PerspectiveCamera(ABERTURA, 1, 0.1, 500);
  /** Giro horizontal; el movimiento de la protagonista es relativo a él. */
  giro = 0;
  private inclinacion = 0.12;
  private distanciaPedida: number = ZOOM.quieto.metros;
  /** Lo que se ha acercado o alejado a mano: multiplica a la de cada momento. */
  private aMano = 1;
  private metros: number = ZOOM.quieto.metros;
  private hombro = 0;
  private distancia: number = ZOOM.quieto.metros;
  private readonly direccion = new THREE.Vector3();
  private readonly mirada = new THREE.Vector3();
  private readonly destino = new THREE.Vector3();
  private iniciada = false;
  /** Lo que se levanta de más por falta de sitio. */
  private alza = 0;

  /** Se pide pasar al enemigo de ese lado. */
  alCambiar?: (lado: number) => void;
  private arrastre = 0;
  /** De 0 a 1: abre el campo de visión, para dar sensación de velocidad. */
  tiron = 0;
  private toma?: Toma;
  private rango = 0;
  private tiempoToma = 0;
  private foco?: THREE.Vector3;
  /** Segundos que lleva el plano, aunque esté sostenido. */
  private recorrido = 0;
  private giroToma = 0;
  /** A qué lado de los dos se ha puesto. */
  private sentido = 1;
  private readonly medio = new THREE.Vector3();
  /** Hacia qué lado se está despegando de un muro (0, no lo hace), y lo deprisa que gira por eso. */
  private haciaMuro = 0;
  private lleva = 0;
  private readonly miraba = new THREE.Vector3();
  private readonly guardada = new THREE.Vector3();
  private sinTocar = Infinity;
  private aparte = 0;
  /** Con uno fijado, lo que se aparta de su sitio para no dar con la pared. */
  private rodeo = 0;
  /** Dónde está él este fotograma. */
  private readonly el = new THREE.Vector3();
  /** Lo que le queda por girar para apartarse de lo que estorba; con uno fijado, desde su sitio. */
  private desviado = 0;

  constructor(private readonly bloques: readonly Bloque[]) {}

  /** Empieza un plano corto. `foco` es el otro: se le sigue mientras dura. */
  enfocar(cual: keyof typeof TOMAS, objetivo: THREE.Vector3, foco?: THREE.Vector3, talla = 1) {
    const toma: Toma = { ...TOMAS[cual] };
    if (toma.lado !== undefined) toma.distancia *= talla;
    else if (this.estrecho) Object.assign(toma, { distancia: Math.max(toma.distancia, ESTRECHO.cerca), entre: 0.36 });
    if (this.estrecho && toma.vertical?.entre !== undefined) toma.entre = toma.vertical.entre;
    const lateral = toma.lado !== undefined && this.estrecho ? (toma.vertical?.lado ?? (toma.entre !== 1 ? toma.lado * ESTRECHO.lado : toma.lado)) : toma.lado;
    if (this.toma && this.tiempoToma < this.toma.dura && this.rango > ORDEN.indexOf(cual)) return;
    this.rango = ORDEN.indexOf(cual);
    // Si aún está volviendo de otro, sigue desde donde va.
    this.tiempoToma = toma.entra * this.pesoToma();
    this.toma = toma;
    this.recorrido = 0;
    this.foco = foco;
    this.giroToma = 0;
    if (lateral === undefined || !foco) return;
    const eje = Math.atan2(objetivo.x - foco.x, objetivo.z - foco.z);
    this.guardada.copy(this.mirada);
    this.mirada.copy(objetivo).lerp(foco, 0.5).y += toma.altura ?? ALTURA_MIRADA;
    apartarDeParedes(this.mirada, FACHADA.margen + 0.02);
    // De los dos lados, el que tenga sitio; y si los dos lo tienen, el que esté más a mano.
    let mejor = -Infinity;
    // Con el lado puesto para el móvil en vertical, ese, si cabe: por el otro se saldría la espada.
    const preferido = this.estrecho && toma.vertical?.lado !== undefined && !toma.izquierda;
    let sitio = 0;
    for (const lado of [lateral, -lateral]) {
      const giro = eje + lado;
      const falta = preferido ? (lado === lateral ? 0 : Math.PI) : Math.abs(Math.atan2(Math.sin(giro - this.giro), Math.cos(giro - this.giro)));
      const cabe = Math.min(this.despejado(toma.inclinacion ?? 0, giro, toma.distancia), toma.distancia);
      const nota = cabe * 3 - falta + (toma.izquierda && lado < 0 ? Math.PI : 0);
      if (nota > mejor) [mejor, this.giroToma, sitio, this.sentido] = [nota, giro, cabe, Math.sign(lado)];
    }
    this.mirada.copy(this.guardada);
    if (sitio < toma.distancia * CABE.parte) Object.assign(toma, { lado: undefined, inclinacion: undefined, distancia: CABE.acerca });
  }

  /** El plano que haya no avanza: aguanta donde está (la órbita sigue). */
  sostener() {
    if (this.toma) this.tiempoToma = Math.min(this.tiempoToma, this.toma.entra + 1.2);
  }

  /** Acaba el plano que haya, y vuelve. */
  /** Que el plano no se acabe todavía. */
  aguantar() {
    if (this.toma) this.tiempoToma = Math.min(this.tiempoToma, this.toma.dura);
  }

  desenfocar() {
    if (this.toma) this.tiempoToma = Math.max(this.tiempoToma, this.toma.dura);
  }

  /** Lo quita del todo y se coloca de golpe en su sitio: para empezar de nuevo. */
  cortar() {
    this.toma = undefined;
    this.iniciada = false;
  }

  /** Está en un plano corto con ese. */
  enPlano(foco: THREE.Vector3) {
    return this.toma !== undefined && this.foco === foco;
  }

  private pesoToma() {
    const { toma, tiempoToma: t } = this;
    if (!toma) return 0;
    const { smoothstep } = THREE.MathUtils;
    return t < toma.entra ? smoothstep(t, 0, toma.entra) : 1 - smoothstep(t, toma.dura, toma.dura + toma.sale);
  }

  /** Distancia real a la protagonista, ya recortada por los muros. */
  get cercania() {
    return this.distancia;
  }

  /** Apunta la cámara con esa inclinación y dice cuánto puede alejarse. */
  private probar(inclinacion: number, giro = this.giro, distancia = this.distanciaPedida + this.aparte, buscando = false) {
    const plano = Math.cos(inclinacion);
    this.direccion.set(Math.sin(giro) * plano, Math.sin(inclinacion), Math.cos(giro) * plano);
    const libre = distanciaLibre(this.bloques, this.mirada, this.direccion, distancia, MARGEN);
    const { x, y, z } = this.direccion;
    const bajo = libreHastaPared(this.mirada, x, z, libre, FACHADA.margen);
    // Por debajo de los toldos puede arrimarse más; para subir de ahí, tiene que estar más fuera.
    const sube = y > 0 ? Math.max(0, FACHADA.alto - this.mirada.y) / y : Infinity;
    return this.sinHojas(Math.min(bajo, Math.max(libreHastaPared(this.mirada, x, z, libre, FACHADA.vuelo), sube)), buscando);
  }

  /**
   * Si a esa distancia quedaría metida entre hojas, se queda justo antes de ellas; pero antes unas hojas delante que pegada a él. Buscando
   * hacia dónde girar (`buscando`), en cambio, lo que dan las hojas cuenta entero: así se aparta de ellas.
   */
  private sinHojas(libre: number, buscando: boolean) {
    const { x: ox, y: oy, z: oz } = this.mirada;
    const { x: dx, y: dy, z: dz } = this.direccion;
    for (const { bulto, x0, x1, z0, z1 } of this.bloques) {
      if (!bulto) continue;
      const [ex, ez, y] = [ox - (x0 + x1) / 2, oz - (z0 + z1) / 2, oy + dy * libre];
      if (y < bulto.y0 || y > bulto.y1 || Math.hypot(ex + dx * libre, ez + dz * libre) >= bulto.r) continue;
      // Por dónde entra en él, visto desde arriba. Si lo que mira ya está dentro, no hay antes.
      const [a, b, c] = [dx * dx + dz * dz, ex * dx + ez * dz, ex * ex + ez * ez - bulto.r ** 2];
      const antes = c > 0 && a > 1e-6 ? (-b - Math.sqrt(Math.max(0, b * b - a * c))) / a : 0;
      if (c > 0 && (buscando || antes >= HOJAS_CERCA)) libre = Math.min(libre, Math.max(0, antes));
    }
    return libre;
  }

  /** Lo que hay que girar desde `giro` para que quepa detrás: nada, si ya cabe. */
  private hueco(giro: number, inclinacion: number) {
    const necesita = Math.min(RODEO.sitio, this.distanciaPedida);
    let mejor = this.probar(inclinacion, giro, undefined, true);
    let cual = 0;
    if (mejor >= necesita) return 0;
    for (const angulo of RODEO.angulos) {
      for (const desvio of [angulo, -angulo]) {
        const cabe = this.probar(inclinacion, giro + desvio, undefined, true);
        if (cabe > mejor + 0.15) [mejor, cual] = [cabe, desvio];
      }
      if (mejor >= necesita) break;
    }
    return cual;
  }

  /** Si por ahí hay algo entre él (por la cadera: lo primero que se pierde) y la cámara: un poste, una jardinera o el follaje. */
  private estorbo(giro: number, inclinacion: number) {
    const plano = Math.cos(inclinacion);
    const hasta = this.distanciaPedida + this.aparte;
    const { x: ox, y: oy, z: oz } = this.el;
    const de = [ox, oy + ESTORBO.cadera, oz];
    const va = [
      this.mirada.x + Math.sin(giro) * plano * hasta - de[0],
      this.mirada.y + Math.sin(inclinacion) * hasta - de[1],
      this.mirada.z + Math.cos(giro) * plano * hasta - de[2],
    ];
    const a = va[0] * va[0] + va[2] * va[2];
    return this.bloques.some(({ mueble, bulto, x0, x1, y0, y1, z0, z1 }) => {
      const poste = mueble && y1 - y0 >= POSTES.desde;
      if (!poste && !bulto) return false;
      // La caja: por dónde entra y sale de cada par de caras.
      const gordo = poste ? ESTORBO.grueso / 2 : 0;
      let [entra, sale] = [0, 1];
      for (const [k, min, max] of [[0, x0 - gordo, x1 + gordo], [1, y0, y1], [2, z0 - gordo, z1 + gordo]]) {
        const [p, q] = [(min - de[k]) / va[k], (max - de[k]) / va[k]];
        [entra, sale] = [Math.max(entra, Math.min(p, q)), Math.min(sale, Math.max(p, q))];
      }
      if (entra > 0 && entra < sale) return true;
      if (!bulto) return false;
      const [ex, ez] = [de[0] - (x0 + x1) / 2, de[2] - (z0 + z1) / 2];
      const [b, c] = [ex * va[0] + ez * va[2], ex * ex + ez * ez - (bulto.r * ESTORBO.hojas) ** 2];
      if (c <= 0 || b * b <= a * c) return false;
      const corta = (-b - Math.sqrt(b * b - a * c)) / a;
      const y = de[1] + va[1] * corta;
      return corta > 0 && corta < 1 && y > bulto.y0 && y < bulto.y1;
    });
  }

  /**
   * Lo que hay que girar desde `giro` para que un poste, una jardinera o el follaje dejen de taparlo, o lo que le quedaba por girar
   * (`antes`): poco, o nada. Por una pared casi nunca gira (`despegar`): se acerca y sube. Girando sola junto a los muros se volvía loca (lo señaló el 31-12-2026).
   */
  private sortear(giro: number, inclinacion: number, antes: number) {
    if (!this.estorbo(giro, inclinacion)) return 0;
    const necesita = Math.min(RODEO.sitio, this.distanciaPedida, this.probar(inclinacion, giro, undefined, true));
    const vale = (g: number) => !this.estorbo(g, inclinacion) && this.probar(inclinacion, g, undefined, true) >= necesita;
    // A donde iba, si sigue valiendo; y por el mismo lado, que cambiando a cada rato no salía nunca.
    if (Math.abs(antes) > 0.02 && vale(giro + antes)) return antes;
    const lado = Math.sign(antes) || 1;
    for (const angulo of ESTORBO.angulos) for (const desvio of [angulo * lado, -angulo * lado]) if (vale(giro + desvio)) return desvio;
    return 0;
  }

  /** Lo más que cabe por ahí, subiendo lo que haga falta. */
  private cabe(giro: number) {
    let mejor = 0;
    for (const alza of ALZAS) {
      mejor = Math.max(mejor, this.probar(Math.min(this.inclinacion + alza, INCLINACION.max), giro));
      if (mejor >= DESPEGA.sobra) break;
    }
    return mejor;
  }

  /** Lo que hay que girar desde `giro` para que quepa detrás, por el lado por el que ya iba si se puede; 0, si ya cabe o no hay por dónde. */
  private salida(giro: number) {
    if (this.cabe(giro) >= (this.haciaMuro ? DESPEGA.sobra : DESPEGA.falta)) return 0;
    for (const angulo of this.haciaMuro ? RODEO.angulos : []) if (this.cabe(giro + angulo * this.haciaMuro) >= DESPEGA.sobra) return angulo * this.haciaMuro;
    for (const angulo of RODEO.angulos) {
      const [a, b] = [this.cabe(giro + angulo), this.cabe(giro - angulo)];
      if (Math.max(a, b) >= DESPEGA.sobra) return a >= b ? angulo : -angulo;
    }
    return 0;
  }

  /**
   * De espaldas a un muro la cámara se le metía en la cabeza (lo vio el 31-12-2026): gira hasta donde quepa, siempre hacia el mismo lado,
   * arrancando y frenando con suavidad, y más deprisa cuanto menos sitio quede.
   */
  private despegar(dt: number) {
    this.haciaMuro = Math.sign(this.salida(this.giro));
    const prisa = this.haciaMuro ? THREE.MathUtils.lerp(DESPEGA.prisa, 1, THREE.MathUtils.smoothstep(this.cabe(this.giro), 0.8, DESPEGA.falta)) : 1;
    this.lleva = THREE.MathUtils.damp(this.lleva, this.haciaMuro * DESPEGA.gira * prisa, this.haciaMuro ? 8 : 5, dt);
    return this.lleva * dt;
  }

  /** Lo que cabe un plano por ahí, sin paredes, hojas ni postes de por medio. */
  private despejado(inclinacion: number, giro: number, distancia: number) {
    let libre = this.probar(inclinacion, giro, distancia, true);
    const { x: ox, z: oz } = this.mirada;
    const { x: dx, z: dz } = this.direccion;
    const a = dx * dx + dz * dz;
    for (const { mueble, x0, x1, y0, y1, z0, z1 } of this.bloques) {
      if (!mueble || y1 - y0 < POSTES.desde) continue;
      const [ex, ez] = [ox - (x0 + x1) / 2, oz - (z0 + z1) / 2];
      const [b, c] = [ex * dx + ez * dz, ex * ex + ez * ez - ((x1 - x0) / 2 + POSTES.hueco) ** 2];
      // Lo que mira ya está pegado a él: no hay por dónde esquivarlo.
      if (c <= 0 || b * b <= a * c) continue;
      const corta = (-b - Math.sqrt(b * b - a * c)) / a;
      if (corta >= 0) libre = Math.min(libre, corta);
    }
    return libre;
  }

  /** Lo que gira el plano este fotograma, sin meterse detrás de nada. */
  private girarPlano(toma: Toma, inclinacion: number, distancia: number, peso: number, dt: number) {
    const limpio = (giro: number) => this.despejado(inclinacion, giro, distancia) >= distancia * POSTES.vale;
    const sigue = this.giroToma + (toma.orbita ?? 0) * this.sentido * dt * peso;
    if (limpio(sigue)) {
      this.giroToma = sigue;
      return;
    }
    if (limpio(this.giroToma)) {
      this.sentido = -this.sentido;
      return;
    }
    for (let desvio = 0.15; desvio < 2; desvio += 0.15) {
      for (const lado of [desvio, -desvio]) {
        if (!limpio(this.giroToma + lado)) continue;
        // Si el plano acaba de empezar, se pone ahí sin más.
        this.giroToma += this.tiempoToma <= toma.entra + dt * 2 ? lado : THREE.MathUtils.clamp(lado, -POSTES.gira * dt, POSTES.gira * dt);
        return;
      }
    }
  }

  ajustarTamano(ancho: number, alto: number) {
    this.camara.aspect = ancho / alto;
    this.camara.updateProjectionMatrix();
  }

  private get estrecho() {
    return this.camara.aspect < ESTRECHO.desde;
  }

  /** Media anchura de lo que se ve, a un metro de la cámara. */
  private semiancho() {
    return Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2)) * this.camara.aspect;
  }

  /** Si el jugador se acerca al borde, la cámara se va con él: nunca sale de plano. */
  private encuadrar(objetivo: THREE.Vector3, dt: number) {
    const [cos, sen] = [Math.cos(this.giro), Math.sin(this.giro)];
    const [dx, dz] = [objetivo.x - this.mirada.x, objetivo.z - this.mirada.z];
    const lado = dx * cos - dz * sen;
    const fondo = Math.max(0.5, this.distancia * Math.cos(this.inclinacion + this.alza) - (dx * sen + dz * cos));
    const tope = ENCUADRE.moviendose * this.semiancho() * fondo;
    let sobra = lado - THREE.MathUtils.clamp(lado, -tope, tope);
    if (Math.abs(sobra) > SALTO) sobra *= 1 - Math.exp(-REENCUADRE * dt);
    this.mirada.x += sobra * cos;
    this.mirada.z -= sobra * sen;
  }

  /** Si el fijado se acerca al borde, gira hacia él. */
  private retener(fijado: THREE.Vector3, dt: number) {
    const [cos, sen] = [Math.cos(this.giro), Math.sin(this.giro)];
    const [dx, dz] = [fijado.x - this.mirada.x, fijado.z - this.mirada.z];
    const lado = dx * cos - dz * sen;
    const fondo = Math.max(0.5, this.distancia * Math.cos(this.inclinacion + this.alza) - (dx * sen + dz * cos));
    const tope = FIJADO_ESTRECHO.tope * this.semiancho();
    const sobra = Math.atan(lado / fondo) - Math.atan(THREE.MathUtils.clamp(lado / fondo, -tope, tope));
    this.giro -= THREE.MathUtils.clamp(sobra, -FIJADO_ESTRECHO.gira * dt, FIJADO_ESTRECHO.gira * dt);
  }

  /** Sin tocar la cámara, gira lo justo para que el rival no quede tapado ni fuera. */
  private seguirPelea(objetivo: THREE.Vector3, rival: THREE.Vector3, dt: number) {
    const [dx, dz] = [objetivo.x - rival.x, objetivo.z - rival.z];
    if (this.sinTocar < PELEA.calma || Math.hypot(dx, dz) < 0.9) return;
    const vuelta = this.giro - Math.atan2(dx, dz);
    const angulo = Math.atan2(Math.sin(vuelta), Math.cos(vuelta));
    const quiere = (angulo < 0 ? -1 : 1) * THREE.MathUtils.clamp(Math.abs(angulo), PELEA.minimo, PELEA.maximo);
    this.giro += THREE.MathUtils.clamp((quiere - angulo) * 3, -PELEA.gira, PELEA.gira) * dt;
  }

  /** `rival` es el enemigo más cercano con el que se pelea, si no hay ninguno fijado. */
  actualizar(objetivo: THREE.Vector3, dt: number, fijado?: THREE.Vector3, rival?: THREE.Vector3, marcha: Marcha = 'quieto') {
    const gesto = leerCamara();
    // Donde miraba, llevado con él: de ahí parte lo que se aparte de los muros.
    this.miraba.copy(this.mirada).add(objetivo).sub(this.el);
    this.el.copy(objetivo);
    this.sinTocar = gesto.giroX || gesto.giroY || gesto.palancaX ? 0 : this.sinTocar + dt;
    const { clamp, damp } = THREE.MathUtils;
    if (fijado) {
      if (gesto.cambio !== 0) this.alCambiar?.(gesto.cambio);
      this.arrastre = damp(this.arrastre + gesto.giroX, 0, 3, dt);
      if (Math.abs(this.arrastre) > CAMBIO) {
        this.alCambiar?.(Math.sign(this.arrastre));
        this.arrastre = 0;
      }
      const [dx, dz] = [objetivo.x - fijado.x, objetivo.z - fijado.z];
      if (Math.hypot(dx, dz) > 0.9) {
        const ladeo = this.estrecho ? Math.min(LADEO, FIJADO_ESTRECHO.aparta / Math.hypot(dx, dz)) : LADEO;
        const sitio = Math.atan2(dx, dz) + ladeo;
        const muro = this.salida(sitio);
        this.haciaMuro = Math.sign(muro);
        const hueco = muro || (this.sinTocar > RODEO.calma ? this.sortear(sitio, this.inclinacion, this.desviado) : 0);
        this.desviado = hueco;
        this.rodeo = this.iniciada ? damp(this.rodeo, hueco, 4, dt) : hueco;
        const falta = sitio + this.rodeo - this.giro;
        this.giro += Math.atan2(Math.sin(falta), Math.cos(falta)) * (1 - Math.exp(-(this.estrecho ? FIJADO_ESTRECHO.sigue : 5) * dt));
      }
      this.inclinacion = damp(this.inclinacion, Math.max(this.inclinacion, INCLINACION_FIJADA), 4, dt);
    } else {
      this.arrastre = 0;
      this.rodeo = 0;
      const gira = (gesto.giroX + gesto.palancaX) * SENSIBILIDAD;
      // Contra un muro, la cámara topa: girándola a mano tampoco se mete en él.
      if (gira && this.iniciada) {
        const hay = this.cabe(this.giro - gira);
        if (hay >= DESPEGA.falta || hay > this.cabe(this.giro)) this.giro -= gira;
      } else this.giro -= gira;
      const suelta = this.sinTocar > RODEO.calma && this.iniciada;
      // De espaldas a la pared no cabe ni subiendo: se va de lado.
      if (this.iniciada) this.giro += this.despegar(dt);
      const desvio = suelta && !this.haciaMuro ? this.sortear(this.giro, this.inclinacion, this.desviado) : 0;
      const da = clamp(desvio, -RODEO.gira * dt, RODEO.gira * dt);
      if (desvio) this.giro += da;
      else if (rival) this.seguirPelea(objetivo, rival, dt);
      this.desviado = desvio - da;
    }
    this.inclinacion = clamp(
      this.inclinacion + gesto.giroY * SENSIBILIDAD,
      INCLINACION.min,
      INCLINACION.max,
    );
    const zoom = ZOOM[marcha];
    const otro = fijado ?? rival;
    const lejos = otro ? Math.hypot(otro.x - objetivo.x, otro.z - objetivo.z) : 0;
    let metros = !this.estrecho ? zoom.metros : marcha === 'pelea' ? ZOOM_ESTRECHO.pelea : Math.max(zoom.metros, ZOOM_ESTRECHO.minimo);
    if (marcha === 'pelea' && otro) {
      const cerca = this.estrecho ? CUERPO_A_CUERPO.estrecho : CUERPO_A_CUERPO.metros;
      metros = THREE.MathUtils.lerp(cerca, metros, THREE.MathUtils.smoothstep(lejos, CUERPO_A_CUERPO.desde, CUERPO_A_CUERPO.hasta));
    }
    this.metros = this.iniciada ? damp(this.metros, metros, zoom.deprisa, dt) : metros;
    this.aMano = clamp(this.aMano + gesto.zoom * 0.12, A_MANO.min, A_MANO.max);
    this.distanciaPedida = clamp(this.metros * this.aMano, DISTANCIA.min, DISTANCIA.max);
    this.hombro = damp(this.hombro, this.estrecho || fijado || rival ? 0 : zoom.lado, zoom.deprisa, dt);

    this.tiempoToma += dt;
    if (this.toma && this.tiempoToma >= this.toma.dura + this.toma.sale) this.toma = undefined;
    const { toma } = this;
    const peso = this.pesoToma();
    const abertura = THREE.MathUtils.lerp(ABERTURA + TIRON * this.tiron, (toma?.abre ?? ABERTURA) + (toma?.lado !== undefined && this.estrecho ? (toma.vertical?.abre ?? ESTRECHO.abre) : 0), peso);
    if (Math.abs(abertura - this.camara.fov) > 0.01) {
      this.camara.fov = abertura;
      this.camara.updateProjectionMatrix();
    }
    const vuela = clamp((objetivo.y - VUELO.desde) / 0.8, 0, 1);
    this.aparte = damp(this.aparte, (otro ? clamp((lejos - PELEA.desde) * PELEA.aleja, 0, PELEA.mas) : 0) + VUELO.aleja * vuela, 3, dt);
    this.destino.copy(objetivo);
    if (fijado) {
      this.direccion.copy(fijado).sub(objetivo).multiplyScalar(this.estrecho ? FIJADO_ESTRECHO.hacia : 0.4).clampLength(0, HACIA_ENEMIGO);
      // En vertical la pantalla es estrecha: solo se mira hacia el enemigo lo que quepa sin perder al jugador.
      const [cos, sen] = [Math.cos(this.giro), Math.sin(this.giro)];
      const lado = this.direccion.x * cos - this.direccion.z * sen;
      const cabe = ENCUADRE.quieto * this.semiancho() * this.distancia;
      const sobra = lado - clamp(lado, -cabe, cabe);
      this.direccion.x -= sobra * cos;
      this.direccion.z += sobra * sen;
      this.destino.add(this.direccion);
    } else if (rival) this.destino.add(this.direccion.copy(rival).sub(objetivo).setY(0).multiplyScalar(this.estrecho ? ESTRECHO.hacia : PELEA.hacia).clampLength(0, PELEA.tope));
    // Mirando algo a su derecha, él queda a la izquierda.
    this.destino.y += THREE.MathUtils.lerp(ACORRALADO.mira, ALTURA_MIRADA, THREE.MathUtils.smoothstep(this.distancia, ACORRALADO.hasta, ACORRALADO.desde));
    this.direccion.set(Math.cos(this.giro), 0, -Math.sin(this.giro));
    const aparta = this.hombro * this.semiancho() * this.distancia;
    // Si a ese lado hay una caja o un muro, solo hasta donde quepa.
    if (aparta > 0.01) this.destino.addScaledVector(this.direccion, Math.max(0, distanciaLibre(this.bloques, this.destino, this.direccion, aparta, MARGEN)));
    if (this.iniciada) this.mirada.lerp(this.destino, 1 - Math.exp(-12 * dt));
    else this.mirada.copy(this.destino);
    this.encuadrar(objetivo, dt);
    if (fijado && this.estrecho) this.retener(fijado, dt);
    // Nunca mira desde el otro lado de una pared.
    if (!seVen(objetivo, this.mirada)) this.mirada.set(objetivo.x, this.mirada.y, objetivo.z);
    apartarDeParedes(this.mirada, FACHADA.margen + 0.02);
    // En las esquinas de las fachadas eso cambia de golpe hasta un metro: se va a ello sin tirones.
    if (this.iniciada && this.miraba.distanceTo(this.mirada) < DE_GOLPE) {
      this.miraba.sub(this.mirada);
      const cambia = this.miraba.length();
      const paso = Math.max(cambia * (1 - Math.exp(-9 * dt)), Math.min(cambia, 0.4 * dt));
      if (cambia > 1e-4) this.mirada.addScaledVector(this.miraba, 1 - paso / cambia);
    }

    // En un rincón no cabría detrás de ella: se levanta hasta donde haya sitio.
    const holgura = Math.min(HOLGURA, this.distanciaPedida);
    if (!this.iniciada && !fijado) this.giro += this.hueco(this.giro, this.inclinacion);
    const base = this.inclinacion - VUELO.baja * vuela;
    let quiere = 0;
    let mejor = -1;
    for (const alza of ALZAS) {
      const cabe = this.probar(Math.min(base + alza, INCLINACION.max));
      if (cabe > mejor + 0.2) [mejor, quiere] = [cabe, alza];
      if (cabe >= holgura) break;
    }
    this.alza = damp(this.alza, quiere, quiere > this.alza ? ACORRALADO.sube : 5, dt);
    const libre = this.probar(Math.min(base + this.alza, INCLINACION.max));
    // Se acerca deprisa pero sin tirones, sin llegar nunca a atravesar el muro, y se aleja con suavidad.
    const muro = libreHastaPared(this.mirada, this.direccion.x, this.direccion.z, DISTANCIA.max, MARGEN);
    this.distancia = this.iniciada ? Math.min(Math.max(libre, muro), damp(this.distancia, libre, libre < this.distancia ? 11 : 4, dt)) : libre;
    this.iniciada = true;
    if (toma && peso > 0) return this.rodar(toma, peso, objetivo, base + this.alza, dt);
    this.camara.position.copy(this.mirada).addScaledVector(this.direccion, this.distancia);
    this.salvarCabeza();
    this.camara.lookAt(this.mirada);
  }

  /** Mientras no quepa detrás, por encima de su cabeza: a través de ella, nunca. */
  private salvarCabeza() {
    const { position: p } = this.camara;
    const y = this.el.y + CABEZA.alto;
    let [dx, dz] = [p.x - this.el.x, p.z - this.el.z];
    let lado = Math.hypot(dx, dz);
    if (lado >= CABEZA.radio || Math.hypot(lado, p.y - y) >= CABEZA.radio) return;
    // Justo encima no sabría hacia dónde es arriba: siempre un poco hacia atrás.
    if (lado < CABEZA.atras) {
      [dx, dz] = [Math.sin(this.giro) * CABEZA.atras, Math.cos(this.giro) * CABEZA.atras];
      lado = CABEZA.atras;
      p.x = this.el.x + dx;
      p.z = this.el.z + dz;
    }
    p.y = y + Math.sqrt(CABEZA.radio ** 2 - lado ** 2);
  }

  /** Coloca la cámara entre donde estaría y donde la quiere el plano. */
  private rodar(toma: Toma, peso: number, objetivo: THREE.Vector3, inclinacion: number, dt: number) {
    const { lerp } = THREE.MathUtils;
    const deLado = toma.lado !== undefined && this.foco !== undefined;
    const viaje = toma.nace ? THREE.MathUtils.smoothstep(this.recorrido, 0, toma.nace.segundos) : 1;
    this.recorrido += dt;
    this.guardada.copy(this.mirada);
    if (this.foco) {
      this.medio.copy(objetivo).lerp(this.foco, toma.entre ?? 0.4);
      this.medio.y += lerp(toma.nace?.altura ?? 0, toma.altura ?? ALTURA_MIRADA, toma.nace ? viaje : 1) + (toma.sube ?? 0) * THREE.MathUtils.smootherstep(this.tiempoToma / toma.dura, 0.5, 1);
      this.mirada.lerp(this.medio, peso);
      apartarDeParedes(this.mirada, FACHADA.margen + 0.02);
    }
    // Tan abajo, mirando hacia arriba se daría con el suelo: nace recto y se inclina al subir.
    const inclina = toma.nace ? lerp(0, toma.inclinacion ?? 0, viaje) : (toma.inclinacion ?? inclinacion);
    const llega = Math.max(toma.distancia, this.estrecho ? (toma.vertical?.minimo ?? ESTRECHO.minimo) : 0);
    const pide = deLado ? lerp(toma.nace ? (toma.nace.distancia / toma.distancia) * llega : llega, llega, viaje) + (toma.nace?.abre ?? 0) * Math.sin(Math.PI * viaje) : Math.max(this.distancia * toma.distancia, Math.min(this.distancia, ACORRALADO.cerca));
    if (deLado) this.girarPlano(toma, inclina, pide, peso, dt);
    const falta = deLado ? Math.atan2(Math.sin(this.giroToma - this.giro), Math.cos(this.giroToma - this.giro)) : 0;
    const distancia = lerp(this.distancia, pide, peso);
    const libre = this.probar(lerp(inclinacion, inclina, peso), this.giro + falta * peso, distancia);
    this.camara.position.copy(this.mirada).addScaledVector(this.direccion, libre);
    this.camara.lookAt(this.mirada);
    this.camara.rotateZ((toma.ladea ?? 0) * peso);
    this.mirada.copy(this.guardada);
  }
}
