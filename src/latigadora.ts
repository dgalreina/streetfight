/**
 * La chica del látigo: abre la partida, ella sola. De lejos barre y restalla con el látigo suelto, o te lo enrosca y tira de ti (machacar
 * atacar te suelta); de cerca lo recoge y es una espada, con un tacón al final. Al recogerlo se queda vendida: ahí hay que darle.
 * Lo que decide y lo que le pasa va sobre Enemigo, con el muñeco escondido; lo que se ve es su cuerpo (chica.ts) con sus gestos.
 */
import { Estudio, type Mana } from './estudio';
import * as THREE from 'three/webgpu';
import { bajar } from './carga';
import { LATIGADORA } from './caracteres';
import { DURA, Deshacer } from './deshacer';
import { Chica, montarChica } from './chica';
import type { Bloque } from './colisiones';
import type { Golpe } from './combate';
import { Enemigo } from './enemigo';
import { APUNTA, type Claves, GESTOS_CHICA, type GestoChica, muestra, type Postura } from './gestos-chica';
import type { Jugador } from './jugador';
import type { Hace } from './mente';
import type { Tajo } from './tajos';
import { primerTope } from './topes';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

const VIDA = 560;
/** Su paso y su carrera, en metros por segundo, y desde qué velocidad corre. */
const ANDA = 1.42;
const CORRE = 5.2;
const YA_CORRE = 2.7;
/** Más lejos que esto, corre; y la distancia a la que se queda dando vueltas. */
const LEJOS = 6;
const MIDE = [3.3, 4.2] as const;
/** Segundos entre un ataque y otro: lo mínimo y lo que se le suma al azar. */
const ESPERA = [0.6, 0.9] as const;
/** Más cerca que esto, siempre la espada; de ahí a donde llega, siempre el látigo (lo pidió el 29-12-2026). */
const CERCA = 2.2;
const ALCANCE = 4.7;
/** Cuánto antes de cada golpe avisa, y cuánto antes deja de seguirte. */
const AVISO = 0.3;
const SE_LANZA = 0.1;
/** Desde cuánto antes alarga el paso para llegar, y lo que da de sí el látigo si hace falta: como mucho. */
const ZANCADA = 0.42;
const ESTIRA = { mide: 4, tope: 1.15 };
/** Lo más cerca que se te echa. */
const PEGADA = 0.8;
/** Vendida recibe de más; y lo que duran sus sacudidas, floja y fuerte. */
const VENDIDA = 1.5;
/**
 * Lo que se sabe: desde dónde lo ve venir un golpe, y el fuego o la magia; lo que aguanta la guardia tras salir el golpe; lo que la
 * mantiene si se le aparece al lado; a qué velocidad va la bola (fuego.ts) y cuánto antes de que llegue salta; y hasta
 * cuánto antes de que salga su propio golpe puede dejarlo para cubrirse.
 */
const APRENDIDO = { metros: 5.5, lejos: 30, aguanta: 0.3, magia: 0.9, bola: 19, antes: 0.3, deja: 0.12 };
const SACUDE = { golpe: 0.5, tambaleo: 1.35 };
/** Con qué probabilidad esquiva un tajo, desde dónde y cada cuánto. */
const ESQUIVA = { probable: 0.22, metros: 3, cada: 3.5, segura: 0.62, fin: 1.15 };
/**
 * Que pelee, no que encaje (lo pidió el 30-12-2026: pegado a ella se la encerraba): tras dos o tres golpes seguidos cruza la espada
 * delante. Lo que le des ahí rebota, salvo la patada, que le abre la guardia. Desde la guardia salta atrás, para sacar el látigo, o
 * contesta con el tajo fuerte. `sube`, lo que aguanta sin que le den; `tras`, lo que tarda en contestar; `cada`, hasta que vuelve a poder.
 */
const GUARDIA = { sube: 1.1, tras: 0.16, cada: 2.4, probable: 0.3, salta: 0.55, abierta: 1.1 };
/** Segundos sin dar el tajo fuerte tras los que es lo siguiente que hace de cerca: que el pulso de espadas salga en todas las peleas. */
const TOCA_TAJAZO = 14;
/** El salto atrás: desde cuándo se le puede dar otra vez, cuándo acaba y el hueco que necesita detrás. Y cuánto aguanta pegada antes de darlo. */
const SALTO = { segura: 0.76, fin: 1.1, hueco: 3.2, pegada: 6 };
/**
 * El agarre: cuándo te alcanza, entre qué distancias y con cuánto a un lado; cuándo te suelta para la patada; con cuánta fuerza
 * empiezas, lo que suma cada pulsación y lo que aprieta ella por segundo.
 */
const AGARRE = { llega: 0.64, desde: 0.9, hasta: 4.7, lado: 0.5, suelta: 2.6, empieza: 0.25, suma: 0.18, aprieta: 0.15 };
/** Si no te coge, lo que le queda de gesto es recoger el látigo: el final del latigazo. */
const RECOGE = 1.8;
/** Rematarla por la espalda no la mata: la parte de vida que pierde. */
const REMATADA = 0.35;
/** En qué momento del combo tiene las hojas cruzadas al chocar. */
const CRUZADA = 0.44;
/** Segundos que tarda en enlazar una postura con otra. */
const ENLAZA = 0.2;
/** Vencida: a los cuántos segundos empieza a deshacerse, ya de rodillas, y lo que mide así, en metros. */
const ACABA = { empieza: 1.5, alto: 1.42 };
/** Sus últimas palabras: en qué punto de la caída se queda mientras las dice, ya de rodillas, y cuánto antes de acabarlas empieza a deshacerse. */
const DESPEDIDA = { rodillas: 1.4, antes: 0.8 };
/** Lo mismo, si cae tumbada. */
const TENDIDA = { empieza: 0.45, alto: 0.5 };

/** Al presentarse, lo más que aguanta apuntándote, lo que tarda en ir y venir la postura, y lo cerca que hay que ponerse para que lo deje. */
const PRESENTA = { aguanta: 18, respira: 1.5, cerca: 2.8, quieta: 0.9 };

/** Peleando solo grita; habla cuando la dejan libre (lo pidió el 29-12-2026): tan lejos, y tanto rato sin golpes. Si te acercas a `calla`, se calla y pelea. */
const LIBRE = { lejos: 5, calla: 3, tranquila: 0.8 };
/**
 * Lo que decide su cabeza (mente.ts), mientras dure: a qué distancia se pone y lo que se lo piensa entre un ataque y otro (multiplica).
 * Las distancias de cada arma no cambian: de cerca, espada, y de lejos, látigo.
 */
const PLANES: Record<Hace, { mide: number; espera: number }> = {
  atacar: { mide: 1.5, espera: 0.4 },
  esperar: { mide: 4.2, espera: 1.6 },
  lejos: { mide: 4.2, espera: 0.8 },
  atrapar: { mide: 3.4, espera: 0.4 },
  rodear: { mide: 3.6, espera: 1.5 },
};
/** Pensando qué decir, se queda a esta distancia sin quitarle ojo, como mucho estos segundos. */
const PENSANDO = { mide: 5.6, aguanta: 6 };
/** Los gestos con los que habla, por turno, y lo que tarda la voz en salir tras empezar el gesto. */
const AL_HABLAR = ['cala', 'niega', 'llama'] as const;
export const TOMA_AIRE = 0.3;

/** Un golpe suyo. `parte`, con qué da. Los tiempos, los de su gesto. */
interface Suyo extends Tajo {
  parte: 'hoja' | 'latigo' | 'pie_i' | 'pie_d';
}
const da = (parte: Suyo['parte'], activo: [number, number], dano: number, empuje: number, cambios: Partial<Tajo> = {}): Suyo => ({
  nombre: 'látigo', claves: [], filo: 0, activo, impacto: activo[1], encadena: 9, fin: 9, dano, empuje, derriba: false, pausa: 0.07, temblor: 0.06, parte,
  ...(parte.startsWith('pie') && { pierna: [] }), ...cambios,
});

type Ataque = 'latigazo' | 'restallido' | 'agarre' | 'doble' | 'estocada' | 'combo' | 'tajazo';
/** Cada ataque: sus golpes, cuándo se queda vendida y cuándo acaba. */
const ATAQUES: Record<Ataque, { golpes: Suyo[]; vendida: [number, number]; fin: number }> = {
  latigazo: { golpes: [da('latigo', [0.68, 1.04], 9, 4, { distancia: 2.8 }), da('latigo', [1.18, 1.44], 9, 4, { distancia: 3.3 })], vendida: [1.5, 2.6], fin: 2.6 },
  restallido: { golpes: [da('latigo', [1.18, 1.5], 25, 7, { derriba: true, temblor: 0.12, pausa: 0.1, distancia: 3.1 })], vendida: [1.5, 2.55], fin: 2.55 },
  doble: { golpes: [da('hoja', [0.34, 0.6], 8, 3, { distancia: 0.95 }), da('hoja', [0.88, 1.26], 11, 5, { distancia: 0.95 })], vendida: [1.4, 2], fin: 2 },
  estocada: { golpes: [da('hoja', [0.35, 0.56], 13, 5, { distancia: 1.2 })], vendida: [0.7, 1.3], fin: 1.3 },
  combo: { golpes: [da('hoja', [0.34, 0.6], 8, 3, { distancia: 0.95 }), da('hoja', [0.88, 1.26], 10, 4, { distancia: 0.95 }), da('pie_d', [2.08, 2.3], 15, 7, { derriba: true, temblor: 0.12, pausa: 0.1, distancia: 1.05 })], vendida: [2.35, 3.2], fin: 3.2 },
  // El único que hay que ganar a pulso si se cruzan las espadas; y no lo cortan los golpes.
  tajazo: { golpes: [da('hoja', [0.9, 1.1], 22, 7, { derriba: true, temblor: 0.14, pausa: 0.12, distancia: 1.1 })], vendida: [1.2, 2.1], fin: 2.1 },
  agarre: { golpes: [da('pie_i', [AGARRE.suelta, 2.8], 18, 9, { derriba: true, temblor: 0.14, pausa: 0.12 })], vendida: [2.9, 4.1], fin: 4.1 },
};

const [va, vb] = [new THREE.Vector3(), new THREE.Vector3()];
const ARRIBA = new THREE.Vector3(0, 1, 0);
/** Lo de la postura que va en metros desde donde está plantada: la cadera y los pies (dónde llevan la x y la z). */
const PLANTA = [['cad', 0, 2], ['pd', 0, 1], ['pi', 0, 1]] as const;
/** Lo que gira con el tronco. */
const DE_ARRIBA = ['md', 'bl', 'codo', 'mi', 'di', 'ni', 'codi'] as const;

/** Segundos que le dura la cara de dolor: al recibir un golpe, y al caer. */
const MUECA = [0.55, 1.3];
const DE_BRAZOS = [...DE_ARRIBA, 'hi'] as const;

export class Latigadora extends Enemigo {
  /** Lo que se dibuja; va en la escena, no dentro del grupo. */
  readonly figura = new THREE.Group();
  private chica?: Chica;
  /** A quién ata. */
  rival?: Jugador;
  /** Lo tiene enroscado, y de 0 a 1 lo que lleva él de soltarse. */
  private atrapado?: { lejos: number; pulsos: number; hace: number };
  forcejeo = 0;
  alAtrapar?: () => void;
  alSoltarse?: () => void;
  alAtacar?: () => void;
  /** El látigo revienta contra el suelo. */
  alRestallar?: (sitio: THREE.Vector3) => void;

  private ataque: Ataque = 'latigazo';
  private anterior?: Ataque;
  private cual = 0;
  /** Desde dónde y hacia dónde empezó el gesto. */
  private readonly origen = new THREE.Vector3();
  private rumbo = 0;
  private reaccion: 'golpe' | 'tambaleo' = 'golpe';
  /** Lo que le queda con la guardia baja tras una esquiva perfecta. */
  private expuesta = 0;
  private seguidas = 0;
  private sinEsquivar = 0;
  /** Lo que sabe de cómo pelea él; lo que él está haciendo, si se lo sabe; si la guardia de ahora es por eso; y cuándo salta del fuego. */
  private readonly estudio = new Estudio();
  private viendo?: Mana;
  private aprendido = false;
  private saltaEn = 0;
  alPararAprendido?: (que: Mana) => void;
  /** Lo que le queda cubriéndose; si ha parado algo y va a contestar; y hasta que pueda volver a cubrirse. */
  private guarda = 0;
  private paro = false;
  private sinCubrirse = 0;
  private aguanta = 2;
  /** Lo que lleva pegada a ti, y si aún no ha abierto la pelea con el látigo. */
  private pegada = 0;
  private sinTajazo = 0;
  private abre = true;
  private presentada = false;
  /** Segundos que lleva apuntándote con la espada; nada, si no lo está haciendo. */
  private apuntando?: number;
  /** Aún no ha dicho, entera, la frase con la que te recibe (lo lleva solista.ts); y si ya se la ha oído empezar. */
  porDecir = false;
  /** Al presentarse, lo que lleva quieta antes de levantar la espada. */
  private plantada = 0;
  /** Tiene pensado qué decir al morir (lo pone solista.ts), y los segundos que le quedan diciéndolo. */
  muereHablando = false;
  porDespedir = 0;
  private aguardando = 0;
  private hablo = false;
  /** Hablándote con gestos; `aunque`, estés donde estés. */
  private hablando?: { aunque: boolean };
  private queGesto = Math.floor(Math.random() * AL_HABLAR.length);
  /** Lo que ha decidido, y los segundos que le queda; y si se ha parado a pensar. */
  plan?: { que: Hace; queda: number };
  pensando = false;
  private pensado = 0;
  /** Segundos que lleva libre: tú lejos, y sin golpes de por medio. */
  libre = 0;
  private sinGolpes = 0;
  readonly actuada = true;
  /** Vuelve a la pelea con la palabra en la boca. */
  alCallar?: () => void;
  /** Empieza a presentarse, y acaba. */
  alApuntar?: () => void;
  alBajar?: () => void;
  private mide = 2.8;
  private gira = 1;
  private readonly previa = new THREE.Vector3();

  // Lo que se ve.
  private actual: GestoChica = 'espera';
  private momento = 0;
  private enlace = 1;
  private desde?: Postura;
  private fase = 0;
  private tuerce = 0;
  /** De 0 a 1, cuánto lleva los brazos en guardia al andar. */
  private alerta = 0;
  /** La boca: lo que la abre lo que está diciendo (voces.ts), y segundos que le quedan de mueca de dolor. */
  abreBoca = 0;
  readonly deshacer = new Deshacer();
  /** Donde está su cuerpo de verdad: tendida, lejos de donde pisaba. Hacia ahí mira la cámara. */
  readonly centro = new THREE.Vector3();
  private encendida = false;
  alDeshacerse?: () => void;
  /** Acaba de caer para no levantarse. */
  alVencida?: () => void;
  private sufre = 0;
  private teniaVida = 0;

  constructor(bloques: readonly Bloque[]) {
    super(bloques);
    this.voz = LATIGADORA;
    this.muneco.grupo.visible = false;
  }

  /** Baja su cuerpo. Sin él, no sale. */
  async cargar(url: string) {
    this.chica = new Chica(await montarChica(await bajar(url)));
    const { latigo } = this.chica;
    this.figura.add(this.chica, latigo);
    latigo.tope = (de, a) => primerTope(this.cerca, de, a, 0.03);
  }

  get lista() {
    return this.chica !== undefined;
  }

  /** Los bloques que tiene a mano: el látigo solo mira esos. */
  private cerca: readonly Bloque[] = [];
  private miraCerca = 0;

  venir(x: number, z: number) {
    this.reiniciar(x, z, 0, VIDA, 1, 1, 'latigo');
    this.presentada = this.encendida = false;
    this.porDecir = this.hablo = this.muereHablando = false;
    this.porDespedir = 0;
    this.expuesta = 0;
    this.guarda = this.sinCubrirse = this.pegada = this.sinTajazo = this.saltaEn = 0;
    this.viendo = undefined;
    this.aprendido = false;
    this.estudio.empezar();
    this.paro = false;
    this.abre = true;
    this.deshacer.olvidar();
    this.seguidas = this.sinEsquivar = this.forcejeo = 0;
    this.atrapado = this.anterior = undefined;
    this.hablando = undefined;
    this.libre = this.sinGolpes = 0;
    this.plan = undefined;
    this.pensando = false;
    this.poner('espera', 0);
    this.desde = undefined;
    this.enlace = 1;
    this.chica?.parar();
  }

  /** Se va deshaciendo en luz (deshacer.ts). */
  private deshacerse({ empieza, alto }: typeof ACABA) {
    const t = this.tiempo - empieza;
    if (t <= 0) return;
    if (!this.encendida) this.alDeshacerse?.();
    this.encendida = true;
    this.deshacer.poner(t, va.set(this.centro.x, this.grupo.position.y, this.centro.z), alto);
    if (t > DURA) this.retirar();
  }

  /** Las motas siguen volando cuando ella ya no está. */
  brillar(dt: number) {
    if (this.chica) this.deshacer.actualizar(dt, this.chica.malla, this.chica.latigo.nudos);
  }

  protected override acabar() {
    if (this.porDespedir > DESPEDIDA.antes) this.tiempo = Math.min(this.tiempo, TENDIDA.empieza);
    this.deshacerse(TENDIDA);
  }

  override retirar() {
    super.retirar();
    this.encendida = false;
    this.deshacer.olvidar();
    this.figura.visible = false;
  }

  override colocar(x: number, z: number, giro: number) {
    super.colocar(x, z, giro);
    this.chica?.parar();
  }

  // --- Lo que ven los demás.

  /** Mientras se presenta, nada escrito encima (30-12-2026). */
  rotulada = false;
  override get conBarra() {
    return this.rotulada;
  }

  /** Ya se pelea: ha acabado de presentarse (desde que se calla, aunque aún esté bajando la espada), o le han dado antes. */
  get peleando() {
    if (this.estado === 'fuera') return false;
    const callada = this.apuntando === undefined || (this.hablo && !this.porDecir);
    return this.vida < this.vidaMaxima || (this.presentada && callada);
  }

  /** Se está presentando: la cámara está con ella. */
  get presentandose() {
    return this.apuntando !== undefined && !this.peleando;
  }

  /** Con qué está atacando. */
  get conQue() {
    return this.ataque;
  }

  private get golpe() {
    return this.elegido as Suyo;
  }

  /** Está recogiendo el látigo, o con la pierna aún en alto. */
  get vendida() {
    const [desde, hasta] = ATAQUES[this.ataque].vendida;
    return this.estado === 'ataca' && this.tiempo > desde && this.tiempo < hasta;
  }

  override get golpeable() {
    if (this.estado === 'brinca') return this.vida > 0 && this.tiempo > (this.actual === 'salto' ? SALTO.segura : ESQUIVA.segura);
    return super.golpeable || (this.estado === 'grita' && this.vida > 0);
  }

  override get despierto() {
    return this.vida > 0 && this.estado !== 'suelo' && this.estado !== 'vuelo';
  }

  override get cortando() {
    return super.cortando && (this.ataque !== 'agarre' || this.pillado);
  }

  /** Las espadas solo se cruzan cuando lo lleva recogido. */
  override get chocable() {
    return this.estado === 'ataca' && this.vida > 0 && this.golpe.parte === 'hoja';
  }

  override amenaza(sitio: THREE.Vector3, distancia: number) {
    if (this.estado === 'ataca' && this.ataque === 'agarre' && !this.pillado) return Math.abs(this.tiempo - AGARRE.llega) < 0.16 && this.grupo.position.distanceTo(sitio) < AGARRE.hasta + 0.4;
    return super.amenaza(sitio, this.golpe.parte === 'latigo' ? Math.max(distancia, ALCANCE + 0.4) : distancia);
  }

  /** La estela la deja el propio látigo (latigo.ts). */
  get alzandose() {
    return true;
  }

  override get roce() {
    return this.chica?.latigo.roce;
  }

  get margen() {
    return this.golpe.parte === 'latigo' ? 0.2 : this.golpe.parte === 'hoja' ? 0.09 : 0;
  }

  get cuerda() {
    return this.estado === 'ataca' && this.golpe.parte === 'latigo' ? this.chica?.latigo.nudos : undefined;
  }

  override filo(base: THREE.Vector3, punta: THREE.Vector3) {
    // El pie, solo cuando da: antes, lo que avisa es el látigo.
    const parte = this.estado === 'ataca' && this.tiempo > this.golpe.activo[0] - (this.ataque === 'combo' ? 0.4 : 0.05) ? this.golpe.parte : 'hoja';
    if (!this.chica) super.filo(base, punta);
    else if (parte === 'pie_i' || parte === 'pie_d') {
      const s = parte.slice(-1);
      base.setFromMatrixPosition(this.chica.hueso(`pierna_${s}`));
      va.setFromMatrixPosition(this.chica.hueso(`punta_${s}`));
      punta.copy(va).sub(base).setLength(0.1).add(va);
    } else {
      const { nudos } = this.chica.latigo;
      base.copy(nudos[0]);
      punta.copy(nudos[nudos.length - 1]);
    }
  }

  override hoja(base: THREE.Vector3, punta: THREE.Vector3) {
    this.filo(base, punta);
  }

  override rostro(sitio: THREE.Vector3) {
    return this.chica ? sitio.set(0, 0.13, 0.1).applyMatrix4(this.chica.hueso('cuello')) : super.rostro(sitio);
  }

  /** Mientras habla, y cuando la dejas libre para hablar: si no, Sofi no la dejaba abrir la boca. */
  override tregua(lejos: number) {
    return this.estado === 'grita' || lejos > LIBRE.lejos;
  }

  // --- Lo que le pasa.

  override golpear(golpe: Golpe) {
    const dano = Math.round(golpe.dano * (this.vendida || this.expuesta > 0 ? VENDIDA : 1));
    // Vencida de pie, se derrumba a su manera; en el aire o por los aires, como todos.
    if (this.vida <= dano && !this.enElAire && !golpe.lanza) return this.derrumbarse(golpe, dano);
    // Lanzada, un golpe flojo no la para: hay que esquivar, darle fuerte o esperar a que recoja el látigo.
    if (this.estado === 'ataca' && !this.vendida && ((!golpe.derriba && !golpe.aparta) || this.ataque === 'tajazo')) {
      this.vida -= dano;
      this.alDanar?.(dano, golpe.direccion);
      this.temblor = 0.7;
      return undefined;
    }
    // Los finales con fuego son incortables: le deshacen la guardia.
    if (golpe.rompe) this.guarda = 0;
    if (this.guarda > 0 && this.estado === 'pie' && !golpe.sorpresa && (!golpe.lanza || this.aprendido) && this.deFrente(golpe)) return this.parar(golpe);
    const antes = this.vida;
    const respuesta = super.golpear({ ...golpe, dano });
    this.boca = -1;
    if (this.estado === 'pie') this.sacudir(golpe.empuje > 5 || golpe.aparta === true ? 'tambaleo' : 'golpe');
    else if (this.estado === 'vuelo') this.poner('caida', 0.12);
    this.espera = Math.min(this.espera, 0.3);
    if (this.vida === antes) return respuesta;
    // Caer no le borra la cuenta: al levantarse se cubre antes.
    if (golpe.rompe) return respuesta;
    this.seguidas++;
    if (this.seguidas >= this.aguanta && this.estado === 'pie') this.cubrirse();
    return respuesta;
  }

  private deFrente({ direccion }: Golpe) {
    const giro = this.grupo.rotation.y;
    return direccion.x * Math.sin(giro) + direccion.z * Math.cos(giro) < -0.2;
  }

  /** Se sabe lo que le viene: se vuelve y lo para, sea lo que sea, también si está encajando golpes. */
  private pararlo(jugador: THREE.Vector3, cuanto: number) {
    // Si estaba empezando un golpe, lo deja; ya lanzado, no puede.
    if (this.estado === 'ataca' && !this.vendida && !this.pillado && this.cual === 0 && this.tiempo < this.elegido.activo[0] - APRENDIDO.deja) this.pasar('pie');
    if (this.expuesta > 0 || this.vida <= 0 || this.estado !== 'pie' || !this.sabe) return false;
    const { position: p, rotation } = this.grupo;
    rotation.y = Math.atan2(jugador.x - p.x, jugador.z - p.z);
    if (this.guarda <= 0) this.poner('cubre', 0);
    this.seguidas = this.aturdido = 0;
    this.guarda = cuanto;
    this.paro = false;
    this.aprendido = true;
    return true;
  }

  private cubrirse() {
    if (this.sinCubrirse > 0 || this.expuesta > 0 || this.vida <= 0 || this.estado !== 'pie' || !this.sabe) return false;
    this.seguidas = this.aturdido = 0;
    this.sinCubrirse = GUARDIA.cada;
    this.aprendido = false;
    this.guarda = GUARDIA.sube;
    this.paro = false;
    this.aguanta = Math.random() < 0.5 ? 2 : 3;
    this.poner('cubre', 0);
    return true;
  }

  /** Lo que le llega mientras se cubre. La patada le abre la guardia; lo demás rebota, y enseguida contesta. */
  private parar({ direccion, aparta }: Golpe): 'parado' | 'abierto' {
    this.temblor = 0.35;
    this.velocidad.copy(direccion).multiplyScalar(aparta ? 3 : 1.4);
    // Si se lo sabe, ni la patada le abre la guardia.
    if (aparta && !this.aprendido) {
      this.guarda = 0;
      this.expuesta = GUARDIA.abierta;
      this.sacudir('tambaleo', GUARDIA.abierta);
      return 'abierto';
    }
    this.paro = true;
    this.guarda = this.aprendido ? Math.max(this.guarda, GUARDIA.tras) : GUARDIA.tras;
    if (this.aprendido && this.viendo) this.alPararAprendido?.(this.viendo);
    return 'parado';
  }

  private derrumbarse({ direccion, empuje }: Golpe, dano: number): undefined {
    this.vida = 0;
    this.alDanar?.(dano, direccion);
    this.temblor = 1;
    this.velocidad.copy(direccion).multiplyScalar(Math.min(empuje, 3));
    this.poner('derrota', 0);
    this.pasar('roto');
  }

  private sacudir(cual: 'golpe' | 'tambaleo', dura: number = SACUDE[cual]) {
    this.reaccion = cual;
    this.aturdido = Math.max(dura, this.expuesta);
    this.poner(cual, 0);
  }

  /** Corta lo que estuviera haciendo y se tambalea: ni ataca ni se escapa. */
  override venderse(dura: number) {
    if (this.vida <= 0 || this.enElAire || (this.estado !== 'pie' && this.estado !== 'ataca')) return;
    this.guarda = 0;
    this.soltar(true);
    this.pasar('pie');
    this.esperar();
    this.expuesta = dura;
    this.sacudir('tambaleo', dura);
  }

  override morder(dano: number, direccion: THREE.Vector3, cara: boolean) {
    const antes = this.estado;
    // Un mordisco en el tobillo ni la tambalea ni le baja la guardia: si no, Sofi se la dejaba vendida a él todo el rato (lo pidió el 31-12-2026).
    if (!cara && this.vida > dano) {
      this.vida -= dano;
      this.alDanar?.(dano, direccion);
      this.temblor = 0.5;
      return;
    }
    super.morder(dano, direccion, cara);
    this.guarda = 0;
    if (this.estado === 'pie' && this.vida > 0) this.sacudir('golpe', Math.max(this.aturdido, SACUDE.golpe));
    else if (antes === 'ataca') this.temblor = 0.5;
  }

  override forcejear(dt: number) {
    super.forcejear(dt);
    if (this.actual !== 'tambaleo' || this.momento > 1) this.poner('tambaleo', 0.25);
  }

  override chocar(rumbo: number) {
    super.chocar(rumbo);
    this.poner('combo', CRUZADA);
  }

  override trasChoque(direccion: THREE.Vector3, pierde: boolean, largo: boolean) {
    super.trasChoque(direccion, pierde, largo);
    if (pierde) this.sacudir('tambaleo', this.aturdido);
  }

  override rematar() {
    const quita = Math.min(this.vida - 1, Math.round(this.vidaMaxima * REMATADA));
    this.vida -= quita;
    this.alDanar?.(quita);
    this.temblor = 1;
    this.clavado = true;
  }

  override soltarse() {
    if (this.estado !== 'sujeto') return;
    // Se le escapa de entre las manos y se vuelve: ya sabe quién es.
    this.sabe = true;
    this.presentada = true;
    this.pista.copy(this.rival?.grupo.position ?? this.pista);
    this.escapar();
  }

  override sujetar() {
    super.sujetar();
    this.poner('golpe', 0.05);
  }

  /** Ve venir un tajo: si se lo sabe, lo para; si no, a veces se quita girando. */
  verVenir(jugador: THREE.Vector3, tajo: Tajo) {
    if (this.pendiente(jugador, APRENDIDO.metros)) {
      this.viendo = this.estudio.ve(tajo);
      // Los finales con fuego no se pueden parar: se aparta.
      if (this.viendo && tajo.rompe) return this.saltarAtras();
      if (this.viendo && this.pararlo(jugador, tajo.activo[1] + APRENDIDO.aguanta)) return;
    }
    if (this.estado !== 'pie' || this.aturdido > 0 || this.guarda > 0 || !this.sabe || this.grupo.position.distanceTo(jugador) > ESQUIVA.metros) return;
    if (Math.random() < GUARDIA.probable && this.cubrirse()) return;
    if (this.sinEsquivar <= 0 && Math.random() < ESQUIVA.probable) this.escapar();
  }

  /** Le ha dado: lo que él estuviera haciendo se queda a medias y no cuenta como repetido. */
  cortarSerie() {
    this.estudio.cortar();
  }

  /** Está en la pelea y lo tiene a la vista, a esa distancia como mucho. */
  private pendiente(jugador: THREE.Vector3, metros: number) {
    return this.sabe && !this.tranquilo && this.vida > 0 && this.estado !== 'fuera' && this.grupo.position.distanceTo(jugador) < metros;
  }

  /** Lanza una bola de fuego: si ya se lo sabe, salta cuando le va a llegar. */
  verFuego(jugador: THREE.Vector3) {
    if (!this.pendiente(jugador, APRENDIDO.lejos) || !this.estudio.usa('fuego')) return;
    this.saltaEn = Math.max(0.01, this.grupo.position.distanceTo(jugador) / APRENDIDO.bola - APRENDIDO.antes);
  }

  /** Se le aparece al lado con magia: si ya se lo sabe, la encuentra cubierta. */
  verMagia(jugador: THREE.Vector3, loVeia: boolean) {
    // Al desaparecer la despista; si se lo sabe, no.
    const sabe = this.sabe;
    this.sabe = loVeia;
    if (this.pendiente(jugador, APRENDIDO.lejos) && this.estudio.usa('magia') && this.pararlo(jugador, APRENDIDO.magia)) this.viendo = 'magia';
    else this.sabe = sabe;
  }

  /** Salta atrás para sacar el látigo; con una pared a la espalda, se quita de lado. */
  private saltarAtras() {
    if (this.expuesta > 0) return;
    const { position: p, rotation } = this.grupo;
    va.copy(p).setY(p.y + 1);
    vb.set(p.x - Math.sin(rotation.y) * SALTO.hueco, p.y + 1, p.z - Math.cos(rotation.y) * SALTO.hueco);
    if (primerTope(this.cerca, va, vb, 0.3) !== undefined) return this.escapar();
    this.seguidas = this.aturdido = this.guarda = this.pegada = 0;
    this.empezarGesto('salto');
    this.pasar('brinca');
  }

  private escapar() {
    if (this.expuesta > 0) return;
    this.seguidas = this.aturdido = this.guarda = this.pegada = 0;
    this.sinEsquivar = ESQUIVA.cada;
    this.empezarGesto('esquiva');
    this.pasar('brinca');
  }

  // --- Lo que hace.

  override actualizar(jugador: THREE.Vector3, pelea: boolean, _turno: boolean, dt: number) {
    if (this.estado === 'fuera') return;
    this.previa.copy(this.velocidad);
    this.sinEsquivar -= dt;
    if (this.saltaEn > 0 && (this.saltaEn -= dt) <= 0 && ['pie', 'levanta', 'grita'].includes(this.estado)) {
      if (this.estado === 'grita') this.alCallar?.();
      this.alPararAprendido?.('fuego');
      this.escapar();
    }
    this.expuesta = Math.max(0, this.expuesta - dt);
    this.sinCubrirse -= dt;
    this.sinTajazo += dt;
    if (this.estado !== 'pie') this.guarda = 0;
    if (this.aturdido > 0 && this.estado === 'pie') this.espera -= dt; // Encajando también va pensando cómo contestar.
    if ((this.miraCerca -= dt) <= 0) {
      this.miraCerca = 0.25;
      const { x, z } = this.grupo.position;
      this.cerca = this.bloques.filter((b) => !b.dejaVer && Math.hypot((b.x0 + b.x1) / 2 - x, (b.z0 + b.z1) / 2 - z) < 4.5 + Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2);
    }
    if (pelea && this.estado === 'pie' && this.sabe && this.aturdido <= 0 && !this.presentada) {
      this.presentada = true;
      this.empezarGesto('apunta');
      this.pasar('grita');
      this.apuntando = this.plantada = 0;
      // El corte de cámara lo tapa: si no, seguía andando y se le echaba encima.
      this.velocidad.x = this.velocidad.z = 0;
      this.enlace = 1;
      this.centro.copy(this.grupo.position);
      this.alApuntar?.();
    }
    const antes = this.estado;
    const tenia = this.vida;
    super.actualizar(jugador, pelea, true, dt); // Está sola: no espera turno.
    // Si la esperan encima al levantarse, sale girando en vez de volver a cobrar.
    if (pelea && antes === 'levanta' && this.estado === 'pie') {
      this.espera = 0;
      if (this.grupo.position.distanceTo(jugador) < 2.6) this.saltarAtras();
    }
    this.sinGolpes = this.aturdido <= 0 && this.vida === tenia ? this.sinGolpes + dt : 0;
    const suelta = pelea && this.estado === 'pie' && this.sabe && this.ve && this.sinGolpes > LIBRE.tranquila && this.grupo.position.distanceTo(jugador) > LIBRE.lejos;
    this.libre = suelta ? this.libre + dt : 0;
    if (this.estado !== 'grita') this.hablando = undefined;
    if (this.plan && this.estado !== 'grita' && (this.plan.queda -= dt) < 0) this.plan = undefined;
    this.pensado = this.pensando ? this.pensado + dt : 0;
    if (this.apuntando !== undefined && this.estado !== 'grita') {
      this.apuntando = undefined;
      this.alBajar?.();
    }
    if (this.pillado && (this.estado !== 'ataca' || this.ataque !== 'agarre' || !pelea)) this.soltar(true);
    this.dibujarse(dt);
  }

  /** Lo tiene atado. */
  private get pillado() {
    return this.atrapado !== undefined;
  }

  protected override decidir(jugador: THREE.Vector3, { queda: lejos, seVe }: { queda: number; seVe: boolean }, dt: number) {
    if (!seVe || !this.ve) return;
    const { x, y, z } = this.grupo.position;
    const rumbo = Math.atan2(jugador.x - x, jugador.z - z);
    if (this.guarda > 0) {
      this.velocidad.copy(this.previa).multiplyScalar(Math.exp(-8 * dt));
      this.encarar(rumbo, 10, dt);
      if ((this.guarda -= dt) > 0) return;
      // Ha parado algo: contesta, saltando atrás o con el tajo fuerte.
      const fuerte = lejos < CERCA + 0.4 && (this.sinTajazo > TOCA_TAJAZO || Math.random() > GUARDIA.salta);
      if (this.paro && fuerte) this.atacarCon('tajazo');
      else if (this.paro) this.saltarAtras();
      else this.espera = Math.min(this.espera, 0.2);
      return;
    }
    // Pegada mucho rato, o al empezar: se va atrás a por el látigo.
    this.pegada = lejos < CERCA + 0.5 ? this.pegada + dt : 0;
    if (this.abre ? lejos < CERCA + 0.5 : this.pegada > SALTO.pegada) {
      this.abre = false;
      return this.saltarAtras();
    }
    // Mientras piensa no corre tras él ni ataca, salvo que se le eche encima.
    const quieta = this.pensando && this.pensado < PENSANDO.aguanta && lejos > ALCANCE - 0.6;
    const plan = this.plan?.que;
    const mide = quieta ? PENSANDO.mide : plan ? PLANES[plan].mide : this.mide;
    // Da vueltas a su alrededor, sin prisa y sin dejar de mirarlo; si va a por él, derecha y corriendo.
    const decidida = plan === 'atacar' && !quieta;
    const espera = plan === 'esperar' && lejos < LEJOS * 2;
    const quiere = espera || (quieta && lejos > PENSANDO.mide) ? 0 : lejos > (decidida ? CERCA + 0.6 : LEJOS) ? CORRE : clamp((lejos - mide) * 2.2, -ANDA * 0.8, ANDA);
    const vuelta = lejos < LEJOS && !espera && !decidida ? this.gira * ANDA * (plan === 'rodear' ? 1.3 : quieta ? 0.45 : 1) * (1 - 0.7 * Math.min(1, Math.abs(quiere / ANDA))) : 0;
    va.set(Math.sin(rumbo) * quiere + Math.cos(rumbo) * vuelta, 0, Math.cos(rumbo) * quiere - Math.sin(rumbo) * vuelta);
    if (lejos <= LEJOS && !decidida) va.clampLength(0, ANDA);
    this.velocidad.copy(this.previa).lerp(va, 1 - Math.exp(-6 * dt)).setY(0);
    if (Math.random() < dt * 0.25) this.gira *= -1;

    if (lejos < LEJOS) this.espera -= dt / (plan ? PLANES[plan].espera : 1);
    // Si va a por él, no se para a medio camino a dar latigazos.
    if (quieta || (decidida && lejos > CERCA) || this.espera > 0 || lejos > ALCANCE || Math.abs(jugador.y - y) > 0.9) return;
    const azar = Math.random();
    let ataque: Ataque;
    if (lejos < CERCA) {
      if (this.sinTajazo > TOCA_TAJAZO) return this.atacarCon('tajazo');
      if (azar < (plan === 'lejos' ? 0.6 : 0.14)) return this.saltarAtras(); // Coge distancia para el látigo.
      ataque = azar < 0.4 ? 'doble' : azar < 0.56 ? 'estocada' : azar < 0.76 ? 'combo' : 'tajazo';
      if (ataque === this.anterior) ataque = ataque === 'estocada' ? 'doble' : 'estocada';
    } else {
      ataque = plan === 'atrapar' ? 'agarre' : this.abre ? 'latigazo' : azar < 0.4 ? 'latigazo' : azar < 0.7 ? 'restallido' : 'agarre';
      if (plan === 'atrapar') this.plan = undefined; // Ya lo ha intentado.
      else if (ataque === this.anterior) ataque = ataque === 'agarre' ? 'latigazo' : 'agarre';
    }
    this.atacarCon(ataque);
  }

  atacarCon(ataque: Ataque) {
    this.abre = false;
    this.guarda = 0;
    if (ataque === 'tajazo') this.sinTajazo = 0;
    this.anterior = this.ataque = ataque;
    this.cual = 0;
    this.elegido = ATAQUES[ataque].golpes[0];
    this.ataques++;
    this.empezarGesto(ataque);
    this.pasar('ataca');
    this.alAtacar?.();
  }

  /** Se planta y te habla con las manos: la voz la pone solista.ts. */
  hablar(aunque = false) {
    if (this.estado !== 'pie' || this.aturdido > 0 || this.guarda > 0 || this.vida <= 0) return false;
    this.hablando = { aunque };
    this.empezarGesto(AL_HABLAR[this.queGesto++ % AL_HABLAR.length]);
    this.pasar('grita');
    return true;
  }

  private empezarGesto(cual: GestoChica) {
    this.origen.copy(this.grupo.position);
    this.rumbo = this.grupo.rotation.y;
    this.poner(cual, 0);
  }

  protected override esperar() {
    this.espera = ESPERA[0] + Math.random() * ESPERA[1];
    this.mide = lerp(MIDE[0], MIDE[1], Math.random());
  }

  /** Va por donde la lleva su propio gesto. */
  private seguirGesto(antes: number, dt: number) {
    if (dt <= 0) return;
    const [a, b] = [camino(this.actual, antes), camino(this.actual, this.tiempo)];
    const [x, z] = [(b.x - a.x) / dt, (b.z - a.z) / dt];
    const [sen, cos] = [Math.sin(this.rumbo), Math.cos(this.rumbo)];
    this.velocidad.set(x * cos + z * sen, 0, z * cos - x * sen);
    this.grupo.rotation.y = this.rumbo + b.gira;
  }

  protected override atacar(jugador: THREE.Vector3, antes: number, dt: number) {
    const { golpes, fin } = ATAQUES[this.ataque];
    const cruza = (momento: number) => antes < momento && this.tiempo >= momento;
    const golpe = this.golpe;
    const { x, z } = this.grupo.position;
    const [dx, dz] = [jugador.x - x, jugador.z - z];
    const lejos = Math.hypot(dx, dz);
    const falta = golpe.activo[0] - this.tiempo;
    const suelta = this.ataque === 'agarre' && !this.pillado ? AGARRE.llega - this.tiempo : falta;
    // Te sigue con la mirada hasta que lanza el golpe.
    if (suelta > SE_LANZA && !this.pillado) {
      const a = Math.atan2(dx, dz) - this.rumbo;
      this.rumbo += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-7 * dt));
    }
    this.seguirGesto(antes, dt);
    // De cerca, alarga el paso si hace falta; y no se te mete encima.
    if (golpe.distancia && falta > 0 && falta < ZANCADA) {
      const v = clamp((lejos - golpe.distancia) / falta, 0, golpe.parte === 'hoja' ? 3.5 : 2.6);
      this.velocidad.x += (dx / (lejos || 1)) * v;
      this.velocidad.z += (dz / (lejos || 1)) * v;
    }
    const acerca = (this.velocidad.x * dx + this.velocidad.z * dz) / (lejos || 1);
    if (lejos < PEGADA && acerca > 0) {
      this.velocidad.x -= (dx / (lejos || 1)) * acerca;
      this.velocidad.z -= (dz / (lejos || 1)) * acerca;
    }

    if (this.chica) this.chica.latigo.estira = golpe.parte === 'latigo' ? clamp(lejos / ESTIRA.mide, 1, ESTIRA.tope) : 1;
    if (this.ataque === 'agarre') this.agarrar(jugador, cruza, dt);
    else {
      if (cruza(golpe.activo[0] - AVISO)) this.alAvisar?.();
      if (cruza(golpe.activo[0])) this.alCortar?.(golpe.derriba);
    }
    if (this.ataque === 'restallido' && cruza(1.38) && this.chica) this.alRestallar?.(this.chica.latigo.nudos[20].clone().setY(this.grupo.position.y));
    // El siguiente golpe del mismo ataque.
    if (this.tiempo > golpe.activo[1] && this.cual < golpes.length - 1) {
      this.elegido = golpes[++this.cual];
      this.ataques++;
    }
    if (this.tiempo < fin) return;
    this.pasar('pie');
    this.esperar();
  }

  private agarrar(jugador: THREE.Vector3, cruza: (momento: number) => boolean, dt: number) {
    const { rival } = this;
    if (cruza(AGARRE.llega - AVISO)) this.alAvisar?.();
    if (cruza(AGARRE.llega - 0.12)) this.alCortar?.(false);
    if (cruza(AGARRE.llega)) {
      const [dx, dz] = [jugador.x - this.origen.x, jugador.z - this.origen.z];
      const [sen, cos] = [Math.sin(this.rumbo), Math.cos(this.rumbo)];
      const [delante, lado] = [dx * sen + dz * cos, Math.abs(dx * cos - dz * sen)];
      if (rival?.golpeable && this.ve && delante > AGARRE.desde && delante < AGARRE.hasta && lado < AGARRE.lado && Math.abs(jugador.y - this.origen.y) < 0.5) {
        this.atrapado = { lejos: delante, pulsos: rival.pulsos, hace: 0 };
        this.forcejeo = AGARRE.empieza;
        rival.atar(this.rumbo + Math.PI);
        this.alAtrapar?.();
      } else {
        // Ha fallado: lo recoge.
        this.ataque = 'latigazo';
        this.cual = 1;
        this.elegido = ATAQUES.latigazo.golpes[1];
        this.tiempo = RECOGE;
        this.origen.copy(this.grupo.position);
        this.poner('latigazo', RECOGE);
        return;
      }
    }
    const { atrapado } = this;
    if (!atrapado || !rival) return;
    atrapado.hace += dt;
    this.forcejeo = Math.max(0, this.forcejeo + (rival.pulsos - atrapado.pulsos) * AGARRE.suma - AGARRE.aprieta * dt);
    atrapado.pulsos = rival.pulsos;
    if (this.forcejeo >= 1) {
      this.soltar(true);
      this.pasar('pie');
      this.esperar();
      this.sacudir('tambaleo', 1.5);
      this.alSoltarse?.();
      return;
    }
    // Lo lleva a donde dice el gesto, a tirones.
    const lejos = lerp(atrapado.lejos, muestra(GESTOS_CHICA.agarre, this.tiempo).coge[1], smoothstep(atrapado.hace, 0, 0.5));
    const p = rival.grupo.position;
    rival.apartar(this.origen.x + Math.sin(this.rumbo) * lejos - p.x, this.origen.z + Math.cos(this.rumbo) * lejos - p.z);
    if (cruza(AGARRE.suelta)) {
      this.alCortar?.(true);
      rival.desatar(false);
    }
    if (this.tiempo > this.golpe.activo[1]) this.atrapado = undefined;
  }

  private soltar(gana: boolean) {
    this.atrapado = undefined;
    this.forcejeo = 0;
    if (this.rival?.estado === 'atado') this.rival.desatar(gana);
  }

  /** La esquiva, la presentación y la derrota. */
  protected override propio(jugador: THREE.Vector3, dt: number) {
    const antes = this.tiempo - dt;
    if (this.estado === 'roto') {
      this.frenar(6, dt);
      // De rodillas, respirando, hasta que casi ha acabado de hablar.
      if (this.porDespedir > DESPEDIDA.antes && this.tiempo > DESPEDIDA.rodillas - 0.1) {
        this.aguardando += dt;
        this.tiempo = DESPEDIDA.rodillas - 0.1 + 0.08 * Math.sin(this.aguardando * 2.6);
      }
      this.deshacerse(ACABA);
      return;
    }
    if (this.estado === 'brinca') {
      this.seguirGesto(antes, dt);
      if (this.tiempo < (this.actual === 'salto' ? SALTO.fin : ESQUIVA.fin)) return;
      this.pasar('pie');
      this.espera = 0; // Y contesta.
      return;
    }
    this.frenar(8, dt);
    this.encarar(Math.atan2(jugador.x - this.grupo.position.x, jugador.z - this.grupo.position.z), 5, dt);
    const cerca = this.grupo.position.distanceTo(jugador);
    if (this.hablando) {
      const encima = !this.hablando.aunque && cerca < LIBRE.calla;
      if (encima) this.alCallar?.();
      // Si la frase es más larga que el gesto, sigue con otro.
      if (!encima && this.tiempo > GESTOS_CHICA.cala.dura - 0.5 && this.habla > 0.6) {
        this.empezarGesto(AL_HABLAR[this.queGesto++ % AL_HABLAR.length]);
        this.tiempo = TOMA_AIRE;
      }
      if (encima || this.tiempo > GESTOS_CHICA.cala.dura - 0.1 || (this.tiempo > TOMA_AIRE + 0.5 && this.habla <= 0)) {
        this.pasar('pie');
        this.espera = Math.min(this.espera, 0.2);
      }
      return;
    }
    // Primero, plantada: la cámara le va subiendo desde las botas, y la espada se levanta cuando llega a ella.
    if (this.apuntando === 0 && this.plantada < PRESENTA.quieta) {
      this.plantada += dt;
      this.tiempo = Math.min(this.tiempo, 0.03);
    }
    // Te apunta hasta que acaba de hablar, respirando.
    if (this.apuntando !== undefined && this.habla > 0) this.hablo = true;
    if (this.apuntando !== undefined && this.porDecir && this.apuntando < PRESENTA.aguanta && (this.apuntando > 0 || this.tiempo > APUNTA.desde)) {
      this.apuntando += dt;
      this.tiempo = lerp(APUNTA.desde, APUNTA.hasta, 0.5 - 0.5 * Math.cos((this.apuntando * Math.PI) / PRESENTA.respira));
    }
    // Si te le echas encima, se deja de presentaciones.
    const encima = (this.tiempo > 0.6 || this.plantada > 0.5) && cerca < PRESENTA.cerca;
    if (encima) this.alCallar?.();
    if (encima || this.tiempo > GESTOS_CHICA.apunta.dura - 0.1) this.pasar('pie');
  }

  // --- Lo que se ve.

  protected override moverMuneco() {}

  protected override respetar(jugador: THREE.Vector3, dt: number) {
    if (!this.enPie) super.respetar(jugador, dt);
  }

  override despejar(camara: THREE.Vector3, tapa = 2) {
    const { x, y, z } = this.grupo.position;
    const alto = clamp(camara.y, y, y + 1.9);
    this.figura.visible = this.estado !== 'fuera' && Math.hypot(camara.x - x, camara.y - alto, camara.z - z) > tapa * 0.75;
  }

  override vibrar(dt: number) {
    super.vibrar(dt);
    this.muneco.grupo.visible = false;
    if (!this.chica) return;
    // Apenas: la luz del golpe se la dan las chispas (destello.ts). Del todo blanca parecía provisional.
    const luce = this.temblor ** 2 * 0.035;
    this.chica.malla.material.emissive.setRGB(luce, luce * 0.75, luce * 0.5);
    // Antes de cada golpe, la luz del látigo se le pone morada, muy viva.
    const falta = this.estado !== 'ataca' ? Infinity : (this.ataque === 'agarre' && !this.pillado ? AGARRE.llega : this.golpe.activo[0]) - this.tiempo;
    const alarma = falta > 0.65 ? 0 : falta > 0 ? 1 - falta / 0.65 : this.tiempo <= this.golpe.activo[1] || this.pillado ? 1 : 0;
    this.chica.latigo.alarmar(THREE.MathUtils.damp(this.chica.latigo.alarma, alarma, 14, dt));
  }

  /** Empieza a verse otro gesto, enlazando desde la postura que tenga. */
  private poner(cual: GestoChica, momento: number) {
    if (this.chica?.pose.cad) this.desde = structuredClone(this.chica.pose);
    this.enlace = 0;
    this.actual = cual;
    this.momento = momento;
  }

  private seguir(cual: GestoChica, momento = 0) {
    if (this.actual !== cual) this.poner(cual, momento);
  }

  private dibujarse(dt: number) {
    const { chica, estado } = this;
    if (!chica) return;
    this.figura.visible = estado !== 'fuera';
    const v = Math.hypot(this.velocidad.x, this.velocidad.z);
    let rumboPasos = 0;
    this.momento += dt;
    if (estado === 'ataca' || estado === 'brinca' || estado === 'grita' || estado === 'roto') this.momento = this.tiempo;
    else if (estado === 'choque') this.momento = CRUZADA + 0.03 * Math.sin(this.tiempo * 60);
    else if (estado === 'sujeto') this.momento = Math.min(this.momento, 0.22);
    else if (estado === 'salta') this.seguir('correr');
    else if (estado === 'vuelo') this.momento = Math.min(this.momento, this.enElAire ? 0.4 : 0.55);
    else if (estado === 'suelo') this.momento = clamp(this.momento, 0.55, 1.7);
    else if (estado === 'levanta') this.momento = Math.max(2.05, this.momento);
    else if (this.actual === 'caida' && this.momento < 3.3) {
      // Acaba de levantarse antes de seguir.
      this.aturdido = Math.max(this.aturdido, 0.05);
    } else if (this.aturdido > 0) this.seguir(this.reaccion);
    else if (this.guarda > 0) this.seguir('cubre');
    else if (v > 0.3) {
      // Mira al jugador y pisa hacia donde va: de lado, cruzando los pies; hacia atrás, al revés.
      const a = Math.atan2(this.velocidad.x, this.velocidad.z) - this.grupo.rotation.y;
      rumboPasos = Math.atan2(Math.sin(a), Math.cos(a));
      this.seguir(v > YA_CORRE ? 'correr' : 'andar', this.fase);
    } else this.seguir(this.sabe && !this.tranquilo ? 'guardia' : 'espera');

    const datos: Claves = GESTOS_CHICA[this.actual];
    let atras = false;
    if (datos.rapidez) {
      atras = Math.abs(rumboPasos) > 1.75;
      if (atras) rumboPasos -= Math.PI * Math.sign(rumboPasos);
      this.momento += dt * ((atras ? -1 : 1) * clamp(v / datos.rapidez, 0.5, 1.5) - 1);
      this.fase = this.momento;
    }
    this.tuerce = THREE.MathUtils.damp(this.tuerce, clamp(rumboPasos, -1.15, 1.15), 7, dt);

    // La postura, contada desde donde pisa: lo que avanza el gesto ya lo ha andado el grupo.
    const p = muestra(datos, this.momento);
    const nueva = Object.fromEntries(Object.entries(p).map(([k, w]) => [k, [...w]])) as unknown as Postura;
    // Rodeándote no baja la espada: las piernas andan y los brazos siguen en guardia.
    this.alerta = THREE.MathUtils.damp(this.alerta, this.actual === 'andar' && this.sabe && !this.tranquilo ? 1 : 0, 9, dt);
    if (this.actual === 'andar' && this.alerta > 0.001) {
      const g = muestra(GESTOS_CHICA.guardia, this.tiempo);
      for (const k of DE_BRAZOS) nueva[k] = nueva[k].map((x, i) => lerp(x, g[k][i], this.alerta));
    }
    if (!datos.bucle && !datos.rapidez) {
      const c = camino(this.actual, this.momento);
      const quieta = this.actual === 'caida' || this.actual === 'derrota' ? 0 : 1;
      for (const [k, i, j] of PLANTA) {
        nueva[k][i] -= (c.x - p.va[0]) * quieta;
        nueva[k][j] -= (c.z - p.va[1]) * quieta;
      }
    }
    if (Math.abs(this.tuerce) > 0.01) torcer(nueva, -this.tuerce);
    if (!this.pillado) nueva.coge = [0, 2.7];
    nueva.va = [0, 0, 0]; // El giro ya lo lleva el grupo.
    this.enlace = Math.min(1, this.enlace + dt / ENLAZA);
    if (this.desde && this.enlace < 1) {
      const w = smoothstep(this.enlace, 0, 1);
      for (const k of Object.keys(nueva) as (keyof Postura)[]) if (k !== 'coge') nueva[k] = nueva[k].map((n, i) => lerp(this.desde![k][i], n, w));
    }
    Object.assign(chica.pose, nueva);

    const tiembla = this.temblor > 0 ? (Math.random() - 0.5) * 0.05 * this.temblor : 0;
    chica.rotation.y = this.grupo.rotation.y + this.tuerce;
    chica.position.copy(this.grupo.position);
    chica.position.x += tiembla;
    // Gira sobre la cadera.
    va.set(nueva.cad[0], 0, nueva.cad[2]);
    chica.position.add(vb.copy(va).applyAxisAngle(ARRIBA, this.grupo.rotation.y)).sub(va.applyAxisAngle(ARRIBA, chica.rotation.y));
    chica.updateMatrixWorld(true);
    const { latigo } = chica;
    latigo.cuerpos.length = 0;
    latigo.suelo = this.grupo.position.y;
    if (this.rival) {
      const { position: r } = this.rival.grupo;
      latigo.presa.sitio.set(r.x, r.y + 1.12, r.z);
      if (!this.pillado && this.rival.golpeable) latigo.cuerpos.push(r);
    }
    latigo.apagar(this.deshacer.cuanto > 0.2);
    // La tinta avisa: lo que viene te tumba.
    latigo.negra = this.estado === 'ataca' && this.ataque === 'restallido';
    // La cara: le duele, habla, o ya no se levanta.
    this.sufre = this.vida < this.teniaVida ? MUECA[this.vida === 0 ? 1 : 0] : Math.max(0, this.sufre - dt);
    if (this.vida === 0 && this.teniaVida > 0) this.alVencida?.();
    this.teniaVida = this.vida;
    const { cara } = chica;
    const caida = this.vida === 0 && this.sufre === 0;
    cara.duele = THREE.MathUtils.damp(cara.duele, this.sufre > 0 ? 1 : 0, this.sufre > 0 ? 30 : 7, dt);
    cara.abre = THREE.MathUtils.damp(cara.abre, Math.max(this.abreBoca, caida ? 0.22 : this.sufre > 0 ? 0.3 : 0), 28, dt);
    chica.colocar(dt);
    const baja = this.centro.y;
    chica.cadera(this.centro);
    const y = this.grupo.position.y - (this.estado === 'suelo' ? 0.45 : 0);
    this.centro.y = this.vida > 0 ? y : THREE.MathUtils.damp(baja, y, 4, dt);
  }
}

/** Por dónde lleva ese gesto la cadera, y lo que gira, contado desde que empieza. */
function camino(cual: GestoChica, t: number) {
  const gesto: Claves = GESTOS_CHICA[cual];
  const [a, b] = [muestra(gesto, 0), muestra(gesto, t)];
  return { x: b.cad[0] + b.va[0] - a.cad[0] - a.va[0], z: b.cad[2] + b.va[1] - a.cad[2] - a.va[1], gira: b.va[2] - a.va[2] };
}

/** El tronco, los brazos y la cara giran `cuanto` respecto a las piernas. */
function torcer(p: Postura, cuanto: number) {
  p.cin[1] += cuanto * 0.4;
  p.pec[1] += cuanto * 0.45;
  p.cab[1] += cuanto;
  const [sen, cos] = [Math.sin(cuanto * 0.85), Math.cos(cuanto * 0.85)];
  for (const k of DE_ARRIBA) {
    const [x, y, z] = p[k];
    p[k] = [x * cos + z * sen, y, z * cos - x * sen];
  }
}
