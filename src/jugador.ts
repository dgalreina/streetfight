import * as THREE from 'three/webgpu';
import { llevar, seVen } from './calle';
import { bloques as calle } from './obstaculos';
import { acomodar, frentes } from './topes';
import { alturaSuelo, dentroDeBloque, desplazar, ESCALON, type Bloque } from './colisiones';
import type { Golpe, Luchador } from './combate';
import type { Animo } from './expresion';
import { leerAgachar, leerAtaque, leerEsquiva, leerLanzar, leerMagia, leerMovimiento, leerSalto } from './entrada';
import { Muneco, pasos } from './muneco';
import { AEREOS, CHOQUE, CONTRA, ESTOCADA, GIRATORIO, LANZAR, LLEGADA, MANDOBLE, PATADAS, PICADO, PICADO_CAE, RAFAGA, REMATA, REMATE, TAJOS, posturaEn, VIAJE, type Tajo } from './tajos';

/** Andando: en guardia, y paseando sin peligro. */
const ANDAR = 2;
const PASEO = 1.5;
/** Agachado: lo que anda, lo que dobla las piernas, y lo que hay que mantener la carrera para que se levante. */
const AGACHADO = { paso: 1.7, baja: 0.3, corre: 0.6 };
/** A cuántos metros se le oye andar de pie, correr, dar tajos y usar la magia. */
export const RUIDO = { andar: 2.2, correr: 8, tajo: 9, magia: 10, fuego: 14 };
const CORRER = 8;
const RADIO = 0.3;
const GRAVEDAD = 22;
/** Impulso del salto: sube unos 1,4 m. */
const SALTO = 7.8;
/** Se puede saltar un instante después de dejar el borde, y pulsar un poco antes de tocar suelo. */
const MARGEN_BORDE = 0.1;
const MARGEN_PULSACION = 0.14;
/** Pulsar atacar un poco antes de que toque también cuenta, y el combo sigue si se tarda poco. */
const MARGEN_ATAQUE = 0.28;
const MARGEN_COMBO = 0.45;
/** Tras la esquiva, lo que se tarda como mucho en pulsar atacar para el golpe especial; y desde qué velocidad sale la estocada. */
const MARGEN_CONTRA = 0.3;
const CARRERA = 5;
const MARGEN_ESQUIVA = 0.2;
/** Hasta dónde busca un enemigo al que encararse, y a qué distancia se planta de él. */
const ALCANCE = 4;
const DISTANCIA = 1.2;
/** En el aire, lo que se echa atrás como mucho para no meterse en el otro. */
const RECULA = 0.5;
/** Lo más deprisa que persigue con una patada, en metros por segundo. */
const PERSIGUE = 12;
/** Segundos sin moverse para darlo por quieto. */
const PARADO = 0.6;
/** En el picado, a qué distancia se hinca la punta; y rematando, lo deprisa que se aparta para no pisar al que cae. */
const HINCA = 1.15;
const APARTA = 1.6;
/** Paso que da en cada tajo: sin nadie delante y como mucho. */
const PASO = 0.55;
const PASO_MAXIMO = 1.9;
const RAPIDEZ_MAXIMA = 18;
/** En el aire: diferencia de altura a la que aún va a por alguien, y velocidad a la que se deja caer con el último tajo. */
const ALTURA = 2.6;
const CAIDA = -17;
const ENCIMA = 0.35;
/** Con un enemigo fijado y más cerca que esto, anda mirándolo. */
const CARA_A_CARA = 8;
const VIDA = 100;
/**
 * Choque de espadas: cuánto puede llevar el tajo para que valga, si es el primero y si venía dando otros; la pausa sin atacar
 * que lo hace primero; los segundos para el contragolpe; y lo que recibe si pierde.
 */
const CHOCA = { justo: 0.34, seguido: 0.13, pausa: 0.3, contra: 1.15, dano: 8, empuje: 6 };
/**
 * El escudo le devuelve el tajo: la hoja vuelve por donde ha venido, y `dura` lo que queda vendido. Durante `patada` segundos, atacar es la patada
 * que aparta el escudo.
 */
const REBOTE = { vuelve: 0.15, atras: 0.13, dura: 0.36, patada: 0.7, recula: 2.4 };
/**
 * Teletransporte: lo que dura el viaje, lo que tarda en recargarse, hasta dónde alcanza, a qué distancia
 * del enemigo aparece, y desde qué cercanía sale a su espalda. Sin enemigos, avanza `solo` metros.
 */
const MAGIA = { dura: 0.17, recarga: 0.9, alcance: 16, junto: 1.8, espalda: 1.9, solo: 5, respiro: 0.25, vuelca: 0.55, derrapa: 3, mueve: 0.14 };
/** Altura a la que se queda, como mucho, si se usa en el aire contra alguien que está en el suelo. */
const SOBREVUELO = 0.9;

/** Desde esta `gala`, al pegar grita; por debajo, aprieta los dientes. */
const GRITA = 0.85;
/**
 * La postura de victoria, al acabar con la oleada: lo que espera desde que cae el último, lo que dura, cuándo guiña el ojo, desde cuándo
 * se corta si se pulsa algo, lo más que espera si está en el aire o a mitad de un golpe, y cuánto se ladea para que se vea la axila.
 */
const VICTORIA = { espera: 1, dura: 4, guiña: 1.05, corta: 0.5, caduca: 3.5, ladea: 0.3 };
/** La victoria corta, tras vencer a una sola: aprieta el puño, como un tenista. Lo que dura, y hasta cuándo aprieta los dientes antes de sonreír. */
const PUÑO = { dura: 1.9, aprieta: 0.95 };
/** Las caras que pone al quedarse solo sin haber celebrado nada, por turno. */
const GANA = ['contento', 'guiño', 'pícaro'] as const;
/** Bola de fuego: segundos hasta cargarla del todo, lo que dura el gesto y en qué momento sale de la mano. */
const FUEGO = { carga: 0.9, gesto: 0.46, sale: 0.1, alcance: 24, recula: 2.6 };
/** Saca la espada si hay alguien a estos metros, o a estos si ya sabe de él; y la guarda tras estos segundos sin peligro. */
const PELIGRO = { metros: 9, sabe: 18, calma: 2.5 };
/** Ya vencidos todos, no espera: acaba el golpe y, a estos segundos, la guarda (lo pidió el 30-12-2026). */
const ACABADO = 0.15;
/** Segundo salto, en el aire: impulso, lo que dura la vuelta, y desde qué parte puede atacar. Casi en el suelo ya no sale: cuenta como el salto siguiente. */
const DOBLE = { salto: 7.4, dura: 0.44, ataca: 0.6, cerca: 0.6 };
/**
 * La mano izquierda con el fuego: x, y, z desde el hombro, y giro del tronco. Según la carga, la va echando atrás, a la altura de la cadera;
 * al lanzarlo (por segundos), la saca de golpe hacia delante con todo el cuerpo, y el retroceso se la levanta.
 */
const CARGA_FUEGO = [
  [0, 0.26, -0.12, 0.26, 0.1],
  [0.25, 0.34, -0.26, -0.1, 0.65],
  [0.55, 0.33, -0.3, -0.3, 0.95],
  [1, 0.31, -0.3, -0.38, 1.1],
];
const LANZA_FUEGO = [
  [0, 0.3, -0.2, -0.2, 0.7],
  [0.05, 0.12, -0.04, 0.3, -0.1],
  [0.1, -0.12, 0.05, 0.57, -0.75],
  [0.17, -0.1, 0.08, 0.56, -0.75],
  [0.3, -0.07, 0.13, 0.53, -0.66],
  [0.46, 0.04, 0.02, 0.44, -0.3],
];

/** Atado: la mano izquierda, agarrando lo que lo aprieta. */
const ATADO = [-0.12, -0.2, 0.24, -0.15];

/** La patada del combo, que aparta el escudo. */
const APARTA_ESCUDO = TAJOS.find((t) => t.aparta)!;

/** Tras el golpe que acaba la pelea, lo que aguanta la postura, y desde cuándo la deja si se le manda andar. */
const POSA = { dura: 1.2, minimo: 0.5 };

/** Qué golpe sigue a otro si se pulsa a tiempo... */
function siguiente(tajo?: Tajo): Tajo {
  for (const serie of [TAJOS, PATADAS]) {
    const i = tajo ? serie.indexOf(tajo) : -1;
    if (i >= 0) return serie[i + 1] ?? TAJOS[0];
  }
  return tajo === RAFAGA ? MANDOBLE : TAJOS[0];
}

/** ...y cuál si antes se deja una pausa. */
function trasPausa(tajo?: Tajo): Tajo {
  if (tajo === TAJOS[0]) return PATADAS[0];
  if (tajo === TAJOS[1]) return RAFAGA;
  return siguiente(tajo);
}

/** Voltereta: lo que dura, a qué velocidad empieza, y entre qué momentos no le pueden dar. */
const ESQUIVA = { dura: 0.42, rapidez: 11, segura: [0.02, 0.34] };
/** Sin dirección, un brinco hacia atrás. */
const BRINCO = { subida: 2.8, rapidez: 8, encara: 3.4 };
/** Descanso entre dos esquivas, para que no sea un escudo continuo. */
const DESCANSO = 0.16;
const HERIDO = 0.34;
const EN_SUELO = 0.4;
const LEVANTARSE = 0.55;
/** Respiro sin que le puedan dar: tras un golpe y al levantarse. */
const RESPIRO = { golpe: 0.55, caida: 0.7 };

/** El protagonista, de momento un muñeco. El origen del grupo está en los pies y mira hacia +Z. */
export class Jugador implements Luchador {
  readonly vidaMaxima = VIDA;
  vida = VIDA;
  estado: 'libre' | 'esquiva' | 'herido' | 'vuelo' | 'suelo' | 'levanta' | 'magia' | 'choque' | 'atado' | 'victoria' = 'libre';
  /** Avisan de que ha dado contra el suelo (con qué velocidad) y de que esquiva. */
  alCaer?: (fuerza: number) => void;
  alEsquivar?: () => void;
  alDobleSalto?: () => void;
  /** Se teletransporta: al salir y al llegar. */
  alSalir?: () => void;
  alLlegar?: () => void;
  /** Lo agarra por la espalda; y cae en picado y revienta el suelo. */
  alAgarrar?: (quien: Luchador) => void;
  alClavar?: (sitio: THREE.Vector3) => void;
  /** Le clava la espada al que tiene sujeto. */
  alRematar?: (quien: Luchador) => void;
  /** Prende el fuego en la mano, y otra vez al llenarse; y lo lanza. */
  alCargar?: (lleno: boolean) => void;
  alLanzar?: (sitio: THREE.Vector3, rumbo: THREE.Vector3, carga: number, blanco?: Luchador) => void;
  /** Cuánto lleva cargado el fuego, de 0 a 1. */
  carga = 0;
  readonly grupo = new THREE.Group();
  enSuelo = true;
  /** Va agachado: no hace ruido y cabe detrás de un murete. */
  agachado = false;
  private encogido = 0;
  private corriendo = 0;
  private parado = 0;
  /** En qué anda, para la cámara. */
  get marcha() {
    if (this.armado) return 'pelea';
    if (this.agachado) return 'sigilo';
    if (this.parado > PARADO) return 'quieto';
    return this.corriendo > 0 ? 'corre' : 'anda';
  }

  /** Lleva la espada en la mano, y cuánto hace que no hay peligro. */
  private armado = false;
  private enCalma = Infinity;
  /** Ya ha gastado el segundo salto, y cuánto lleva de la vuelta. */
  private doblado = false;
  private pirueta = Infinity;
  /** Velocidad vertical; positiva hacia arriba. */
  subida = 0;
  private readonly muneco = new Muneco(0xb03a2e, true);
  /** Lo que se ve; se separa del grupo para suavizar los escalones. */
  private readonly modelo = new THREE.Group();
  private readonly velocidad = new THREE.Vector3();
  private readonly pedida = new THREE.Vector3();
  private sinSuelo = 0;
  private desdePulsacion = Infinity;
  /** Cuántos tajos ha empezado; cambia con cada uno. */
  ataques = 0;
  /** Cuántos movimientos distintos ha hecho: una ráfaga son varios golpes, pero un solo movimiento. */
  movimientos = 0;
  private desdeContra = Infinity;
  /** Enemigo al que van los golpes, si se ha fijado uno. */
  fijado?: Luchador;
  private actual?: Tajo;
  private desdeLanzar = Infinity;
  /** Tajos dados en este salto. */
  private aereos = 0;
  tiempo = 0;
  private desdeAtaque = Infinity;
  private desdeTajo = Infinity;
  private rumboTajo = 0;
  private impulso = 0;
  /** A quién podría rematar ahora mismo por la espalda, y a quién tiene sujeto. */
  rematable?: Luchador;
  private preso?: Luchador;
  private volverAgachado = false;
  /** A quién va el tajo: se le sigue apuntando hasta casi dar. */
  private blanco?: Luchador;

  /** Ya tiene su cuerpo de verdad. */
  readonly listo: Promise<void>;

  constructor(
    private readonly bloques: readonly Bloque[],
    private readonly enemigos: readonly Luchador[] = [],
  ) {
    this.modelo.add(this.muneco.grupo);
    this.muneco.ponerCorrea();
    // Con ?muneco en la dirección, el de antes.
    this.listo = new URLSearchParams(location.search).has('muneco') ? Promise.resolve() : this.muneco.encarnar(`${import.meta.env.BASE_URL}modelos/protagonista.glb`, `${import.meta.env.BASE_URL}modelos/espada.glb`);
    this.listo.catch(() => {}); // Lo enseña main.ts, que es quien lo espera.
    this.grupo.add(this.modelo);
  }

  /** El tajo que está dando, si está dando alguno. */
  get tajo() {
    return this.actual;
  }

  /** Aún está subiendo sobre la espada clavada. */
  get alzandose() {
    const pivote = this.tajo?.pivote;
    return !!pivote && this.tiempo < pivote.sube[1];
  }

  /** La hoja hace daño en este momento. */
  get cortando() {
    const tajo = this.tajo;
    return tajo !== undefined && !this.rebote && this.tiempo >= tajo.activo[0] && this.tiempo <= tajo.activo[1];
  }

  hoja(base: THREE.Vector3, punta: THREE.Vector3) {
    if (this.actual?.pierna || this.actual?.pivote) this.muneco.pie(base, punta, this.actual);
    else this.muneco.hoja(base, punta);
  }

  /** Lo mismo que `hoja`, para medir el golpe: sin apartarse de los cuerpos. */
  filo(base: THREE.Vector3, punta: THREE.Vector3) {
    if (this.actual?.pierna || this.actual?.pivote) this.hoja(base, punta);
    else this.muneco.corte(base, punta);
  }

  get roce() {
    return this.muneco.rozando ? this.muneco.roce : undefined;
  }

  /** El tajo que le han devuelto: en qué momento, y cuánto hace. */
  private rebote?: { desde: number; lleva: number };
  private desdeRebote = Infinity;

  /** El escudo le escupe la espada. Con el pie, girando sobre ella o en el aire, no. */
  rebotar() {
    const { tajo } = this;
    if (!tajo || tajo.pierna || tajo.pivote || !this.enSuelo || this.rebote) return;
    this.rebote = { desde: this.tiempo, lleva: 0 };
    this.desdeAtaque = this.desdeLanzar = Infinity;
    this.muneco.encajar(0, -0.5, 0.35, 0.8);
  }

  /** La postura del tajo, al revés y frenándose. */
  private rebotando(rebote: { desde: number; lleva: number }, dt: number) {
    rebote.lleva += dt;
    const va = Math.min(1, rebote.lleva / REBOTE.vuelve);
    this.tiempo = Math.max(0, rebote.desde - REBOTE.atras * (1 - (1 - va) ** 2));
    if (rebote.lleva < REBOTE.dura) return;
    this.soltar();
    this.desdeRebote = 0;
  }

  /** Veces que se ha pulsado atacar. */
  pulsos = 0;
  /** Con quién empuja más en un choque de espadas: 0, cede; 1, vence. */
  pulso = 0.5;
  /** El tajo de ahora no viene de otro. */
  private primero = true;
  /** Segundos que le quedan para soltar el contragolpe. */
  private contra = 0;
  private clavado = false;
  /** Ha dado el golpe que acaba la pelea: ni encadena ni se mueve. */
  private rematando = false;
  /** Segundos que le quedan de aguantar esa postura, en seco, mientras ella cae. */
  private posa = 0;

  /** Está soltando un tajo que puede pararle la espada a otro. */
  get chocable() {
    const { tajo } = this;
    if (!tajo || this.rebote || tajo.pierna || tajo.pivote || tajo === REMATE || !this.enSuelo || this.estado !== 'libre') return false;
    return this.tiempo <= (this.primero ? CHOCA.justo : CHOCA.seguido);
  }

  /** Las espadas se encuentran. */
  chocar(rumbo: number) {
    if (this.tajo) this.soltar();
    this.apagar();
    this.agachado = false;
    this.velocidad.set(0, 0, 0);
    this.grupo.rotation.y = this.rumboTajo = rumbo;
    this.pulso = 0.5;
    this.muneco.saltarA(CHOQUE);
    this.desdeAtaque = this.desdeLanzar = this.desdeEsquiva = this.desdeMagia = Infinity;
    this.pasar('choque');
  }

  trasChoque(atras: THREE.Vector3, gana: boolean) {
    this.pasar('libre');
    this.desdeEsquiva = this.desdeLanzar = this.desdeMagia = this.desdePulsacion = Infinity;
    if (gana) {
      this.contra = CHOCA.contra;
      this.respiro = Math.max(this.respiro, 0.35);
      return;
    }
    this.desdeAtaque = Infinity;
    this.golpear({ direccion: atras, corte: atras, empuje: CHOCA.empuje, dano: Math.min(CHOCA.dano, this.vida - 1), derriba: false });
  }

  /** Le enroscan un látigo: no puede hacer nada más que forcejear. */
  atar(rumbo: number) {
    if (this.tajo) this.soltar();
    this.apagar();
    this.agachado = false;
    this.velocidad.set(0, 0, 0);
    this.grupo.rotation.y = rumbo;
    this.desdeAtaque = this.desdeLanzar = this.desdeEsquiva = this.desdeMagia = this.desdePulsacion = Infinity;
    this.muneco.encajar(0, -0.9, 0, 0.8);
    this.pasar('atado');
  }

  /** Lo sueltan. Si se ha soltado él, puede contestar con el contragolpe. */
  desatar(gana: boolean) {
    if (this.estado !== 'atado') return;
    this.pasar('libre');
    this.desdeEsquiva = this.desdeLanzar = this.desdeMagia = this.desdePulsacion = Infinity;
    this.respiro = gana ? Math.max(this.respiro, 0.5) : 0;
    if (gana) this.contra = CHOCA.contra;
    else this.desdeAtaque = Infinity;
  }

  /** Mueve los hombros, y a cada pulsación da un tirón. */
  private forcejear(dt: number) {
    const tira = this.pulsos !== this.tirones;
    this.tirones = this.pulsos;
    const { reloj } = this;
    this.muneco.encajar(Math.sin(reloj * 11) * 2.6 * dt + (tira ? (this.pulsos % 2 ? 0.5 : -0.5) : 0), (tira ? -0.55 : 0) + Math.sin(reloj * 7) * 1.8 * dt, Math.sin(reloj * 9) * 2 * dt, 0.9);
  }

  private tirones = 0;

  /** Lo mueve sin meterlo en ningún muro. */
  apartar(dx: number, dz: number) {
    desplazar(this.bloques, this.grupo.position, dx, dz, RADIO);
  }

  private ultimo?: Tajo;
  private desdeMagia = Infinity;
  private recarga = 0;
  /** Fuego ya soltado que aún no ha salido: su carga, cuánto hace que se pidió y por dónde va el gesto. */
  private fuerzaFuego = 0;
  private desdeFuego = Infinity;
  private gesto = Infinity;
  private rumboFuego = 0;
  private destino?: Luchador;
  private brillo = 0;
  /** Segundos desde que llegó de un teletransporte. */
  private llegado = Infinity;
  private readonly origen = new THREE.Vector3();
  private readonly meta = new THREE.Vector3();
  private reloj = 0;
  private respiro = 0;
  private desdeEsquiva = Infinity;
  private descanso = 0;
  private brinco = false;
  private tumbado = 0;
  private boca: 1 | -1 = -1;
  private temblor = 0;

  get golpeable() {
    if (this.vida === 0 || this.respiro > 0) return false;
    if (this.estado === 'esquiva') return this.reloj < ESQUIVA.segura[0] || this.reloj > ESQUIVA.segura[1];
    return this.estado === 'libre' || this.estado === 'herido';
  }

  /** A cuántos metros se le oye. */
  get ruido() {
    if (this.invisible) return 0;
    if (this.tajo === REMATE) return 0;
    if (this.tajo) return RUIDO.tajo;
    const v = this.velocidad.length();
    if (this.agachado || !this.enSuelo || v < 1) return 0;
    return v > CARRERA ? RUIDO.correr : RUIDO.andar;
  }

  get invisible() {
    return this.estado === 'magia';
  }

  /** Vencido y ya tendido. */
  get vencido() {
    return this.vida === 0 && this.estado === 'suelo' && this.reloj > 0.7;
  }

  curar(cuanto: number) {
    if (this.vida > 0) this.vida = Math.min(VIDA, this.vida + cuanto);
  }

  /** Una bala: quita un poco sin cortar lo que esté haciendo. Dice si le ha dado. */
  rozadura(dano: number) {
    if (!this.golpeable) return false;
    if (this.vida <= dano) {
      const direccion = new THREE.Vector3(0, 0, -1).applyQuaternion(this.grupo.quaternion);
      this.golpear({ direccion, corte: direccion, empuje: 3, dano, derriba: true });
    } else {
      this.vida -= dano;
      this.temblor = 0.4;
    }
    return true;
  }

  golpear({ direccion, corte, empuje, dano, derriba }: Golpe): undefined {
    this.vida = Math.max(0, this.vida - dano);
    const cae = derriba || this.vida === 0;
    if (this.tajo) this.soltar();
    this.apagar();
    this.ultimo = undefined;
    this.desdeLanzar = Infinity;
    this.desdeAtaque = this.desdePulsacion = this.desdeEsquiva = this.desdeContra = Infinity;
    this.velocidad.copy(direccion).multiplyScalar(cae ? Math.max(empuje, 5) : empuje);
    this.temblor = 1;
    this.respiro = RESPIRO.golpe;
    const alReves = this.grupo.quaternion.clone().invert();
    const [hacia, filo] = [direccion.clone().applyQuaternion(alReves), corte.clone().applyQuaternion(alReves)];
    this.muneco.encajar(hacia.x * 0.6 + filo.x * 0.7, hacia.z * 0.8, filo.x, cae ? 0.7 : 0.9);
    this.pasar(cae ? 'vuelo' : 'herido');
    if (!cae) return undefined;
    this.boca = hacia.z <= 0 ? -1 : 1;
    this.subida = 4.2;
    this.enSuelo = false;
    return undefined;
  }

  /** Vuelve al centro, entero. */
  /** Acaba de dar el último golpe: a partir de aquí no hace nada más... */
  acabar() {
    this.rematando = true;
  }

  /** ...y, al volver el tiempo a su paso, se queda clavado en la postura. Girando tendido sobre la espada no puede: se pone de pie. */
  posar() {
    if (!this.rematando) return;
    this.rematando = false;
    this.posa = POSA.dura;
    this.contempla = true;
    this.celebrado = false;
    if (this.tajo?.pivote) this.soltar();
  }

  /** Alguien se está presentando: mira, sin moverse (lo pidió el 02-01-2027). */
  atento = false;

  /** No obedece a los botones. */
  private get quieto() {
    return this.rematando || this.posa > 0 || this.atento;
  }

  reiniciar() {
    this.contempla = false;
    this.puño = undefined;
    this.rematando = false;
    this.posa = 0;
    this.actual = this.preso = this.rematable = undefined;
    this.ultimo = undefined;
    this.desdeTajo = this.desdeLanzar = this.desdeContra = Infinity;
    this.grupo.position.set(0, 0, 0);
    this.grupo.rotation.y = Math.PI;
    this.modelo.position.y = this.modelo.rotation.x = 0;
    this.llegado = Infinity;
    this.velocidad.set(0, 0, 0);
    this.vida = VIDA;
    this.subida = this.tumbado = 0;
    this.enSuelo = true;
    this.agachado = this.armado = this.doblado = false;
    this.enCalma = this.pirueta = Infinity;
    this.ganada = undefined;
    this.contra = 0;
    this.rebote = undefined;
    this.desdeRebote = Infinity;
    this.clavado = false;
    this.respiro = 1;
    this.desdeAtaque = this.desdePulsacion = this.desdeEsquiva = Infinity;
    this.recarga = 0;
    this.apagar();
    this.modelo.visible = true;
    this.pasar('libre');
  }

  /** Destello y vibración al recibir; con el tiempo real, también durante la pausa. */
  vibrar(dt: number) {
    this.temblor = Math.max(0, this.temblor - dt / 0.16);
    this.muneco.grupo.position.x = this.muneco.apartado + (this.temblor > 0 ? (Math.random() - 0.5) * 0.07 * this.temblor : 0);
    this.brillo = Math.max(0, this.brillo - dt / 0.3);
    // Encendido, pero no tanto que deje de vérsele el cuerpo.
    this.muneco.destellar(this.temblor ** 2 * 0.04, 0.5 * this.brillo, 0, 0.16 * this.brillo);
  }

  /** Pierde el fuego que tuviera entre manos. */
  private apagar() {
    this.carga = 0;
    this.desdeFuego = this.gesto = Infinity;
  }

  /** Lo cargado que va el fuego que lleva en la mano, también mientras saca el brazo para lanzarlo. */
  get fuegoEnMano() {
    return this.gesto < FUEGO.sale && this.estado === 'libre' ? this.fuerzaFuego : this.carga;
  }

  /** Dónde está la mano de la magia. */
  palma(sitio: THREE.Vector3) {
    return this.muneco.palma(sitio);
  }

  private pasar(estado: Jugador['estado']) {
    this.estado = estado;
    this.reloj = 0;
  }

  /** Lleva la esquiva, el aturdimiento y las caídas. */
  private seguirEstado(dt: number) {
    this.reloj += dt;
    this.respiro -= dt;
    this.descanso -= dt;
    this.desdeEsquiva = leerEsquiva() ? 0 : this.desdeEsquiva + dt;
    const magia = leerMagia();
    this.desdeMagia = magia.toque ? 0 : this.desdeMagia + dt;
    if (this.quieto) this.desdeMagia = this.desdeEsquiva = Infinity;
    else this.prender(magia, dt);
    this.recarga -= dt;
    if (this.tajo === REMATE) this.desdeMagia = this.desdeEsquiva = Infinity; // Hasta que lo suelta, no puede hacer otra cosa.
    if ((this.estado === 'libre' || this.estado === 'esquiva') && this.recarga <= 0 && this.desdeMagia <= MARGEN_ESQUIVA) this.desaparecer();
    if (this.estado === 'libre' && this.enSuelo && this.descanso <= 0 && this.desdeEsquiva <= MARGEN_ESQUIVA) this.esquivar();
    else if (this.estado === 'esquiva' && (this.brinco ? this.enSuelo && this.reloj > 0.1 : this.reloj >= ESQUIVA.dura)) {
      this.descanso = DESCANSO;
      this.desdeContra = 0;
      this.pasar('libre');
    } else if (this.estado === 'herido' && this.reloj >= HERIDO) this.pasar('libre');
    else if (this.estado === 'vuelo' && this.enSuelo) this.pasar('suelo');
    else if (this.estado === 'suelo' && this.vida > 0 && this.reloj >= EN_SUELO) this.pasar('levanta');
    else if (this.estado === 'levanta' && this.reloj >= LEVANTARSE) {
      this.respiro = RESPIRO.caida;
      this.pasar('libre');
    }
    if (this.estado === 'vuelo') this.tumbado = Math.min(1, this.tumbado + dt / 0.34);
    else if (this.estado === 'suelo') this.tumbado = Math.min(1, this.tumbado + dt / 0.15);
    else if (this.estado === 'levanta') this.tumbado = 1 - THREE.MathUtils.smoothstep(this.reloj / LEVANTARSE, 0, 0.8);
    else this.tumbado = 0;
  }

  /** Carga el fuego mientras se mantiene el botón, y lo lanza al soltarlo. */
  private prender({ carga, suelta }: { carga: boolean; suelta: boolean }, dt: number) {
    this.desdeFuego += dt;
    if (carga && (this.estado === 'libre' || this.estado === 'esquiva')) {
      const antes = this.carga;
      this.carga = Math.min(1, antes + dt / FUEGO.carga);
      if (antes === 0 && this.carga > 0) this.alCargar?.(false);
      if (antes < 1 && this.carga === 1) this.alCargar?.(true);
    } else if (suelta && this.carga > 0) {
      this.fuerzaFuego = this.carga;
      this.desdeFuego = 0;
      this.carga = 0;
    } else if (!carga) this.carga = 0;

    // Si se suelta en plena voltereta, sale al acabarla.
    if (this.estado === 'libre' && this.desdeFuego <= ESQUIVA.dura) {
      if (this.tajo) this.soltar();
      this.desdeFuego = Infinity;
      this.gesto = 0;
      this.apuntar();
      this.grupo.rotation.y = this.rumboFuego;
      // En el aire, el lanzamiento lo sostiene un momento.
      if (!this.enSuelo) this.subida = Math.max(this.subida, 2.2);
    }
    const antes = this.gesto;
    this.gesto += dt;
    if (antes >= FUEGO.sale || this.gesto < FUEGO.sale) return;
    const blanco = this.apuntar();
    const sitio = this.palma(new THREE.Vector3());
    const rumbo = new THREE.Vector3(Math.sin(this.rumboFuego), 0, Math.cos(this.rumboFuego));
    if (blanco) rumbo.copy(blanco.grupo.position).setY(blanco.grupo.position.y + 0.95).sub(sitio).normalize();
    this.alLanzar?.(sitio, rumbo, this.fuerzaFuego, blanco);
    if (this.enSuelo) this.velocidad.set(rumbo.x, 0, rumbo.z).normalize().multiplyScalar(-FUEGO.recula * this.fuerzaFuego);
  }

  /** Decide a quién va el fuego y hacia dónde hay que mirar. */
  private apuntar() {
    const blanco = this.fijado && this.fijado.vida > 0 ? this.fijado : this.senalado(FUEGO.alcance);
    const { x, z } = this.grupo.position;
    if (blanco) this.rumboFuego = Math.atan2(blanco.grupo.position.x - x, blanco.grupo.position.z - z);
    else this.rumboFuego = this.rumboPedido();
    return blanco;
  }

  /** Le están descargando un golpe fuerte de cerca: ahí, atacar es cruzar la espada, no la patada de después de rebotar. */
  private get vieneFuerte() {
    return this.enemigos.some((e) => e.vida > 0 && e.tajo?.derriba === true && e.grupo.position.distanceTo(this.grupo.position) < CARA_A_CARA);
  }

  /** Hacia donde se empuja el control o, si no se toca, hacia donde mira la cámara. */
  private rumboPedido() {
    const { x, z } = this.pedida;
    return Math.hypot(x, z) > 0.1 ? Math.atan2(x, z) : this.giroCamara + Math.PI;
  }

  /** Con o sin camiseta (ajustes.ts). Solo cuando ya tiene su cuerpo. */
  ponerCamiseta(puesta: boolean) {
    this.muneco.ponerCamiseta(puesta);
  }

  /** Lo que se dibuja del personaje. */
  get cuerpo(): THREE.Object3D {
    return this.muneco.grupo;
  }

  /** De dónde sale el teletransporte, a dónde va y si va por el suelo. */
  get viaje() {
    return { origen: this.origen, meta: this.meta, pisa: this.enSuelo };
  }

  get magiaLista() {
    return this.recarga <= 0 && this.vida > 0;
  }

  /** Se vuelve luz y sale hacia el enemigo señalado; corta lo que esté haciendo, también en el aire. */
  private desaparecer() {
    if (this.tajo) this.soltar();
    this.desdeMagia = Infinity;
    this.origen.copy(this.grupo.position);
    this.destino = this.fijado && this.fijado.vida > 0 ? this.fijado : this.senalado();
    const { x, z } = this.pedida;
    const giro = Math.hypot(x, z) > 0.1 ? Math.atan2(x, z) : this.grupo.rotation.y;
    if (!this.destino) {
      this.meta.copy(this.origen);
      desplazar(this.bloques, this.meta, Math.sin(giro) * MAGIA.solo, Math.cos(giro) * MAGIA.solo, RADIO);
      this.meta.y = Math.max(this.meta.y, this.origen.y);
      this.grupo.rotation.y = giro;
    }
    this.alSalir?.();
    this.brillo = 1;
    this.pasar('magia');
  }

  /** Sin nadie fijado, el que esté más hacia donde se empuja el control o, si no, hacia donde mira la cámara. */
  private senalado(alcance = MAGIA.alcance) {
    const giro = this.rumboPedido();
    const aqui = this.grupo.position;
    let elegido: Luchador | undefined;
    let menor = Infinity;
    for (const e of this.enemigos) {
      const [dx, dz] = [e.grupo.position.x - aqui.x, e.grupo.position.z - aqui.z];
      const lejos = Math.hypot(dx, dz);
      if (e.vida === 0 || lejos > alcance) continue;
      const angulo = Math.atan2(dx, dz) - giro;
      const tapado = seVen(aqui, e.grupo.position) ? 0 : 40;
      const nota = tapado + lejos + 6 * Math.abs(Math.atan2(Math.sin(angulo), Math.cos(angulo)));
      if (nota < menor) [menor, elegido] = [nota, e];
    }
    return elegido;
  }

  /** Viaja hasta el enemigo, que puede estar moviéndose, y reaparece a su lado mirándolo. */
  private viajar(dt: number) {
    const posicion = this.grupo.position;
    if (this.destino) {
      const { x, y, z } = this.destino.grupo.position;
      let [dx, dz] = [this.origen.x - x, this.origen.z - z];
      const lejos = Math.hypot(dx, dz);
      if (lejos < 0.05) [dx, dz] = [-Math.sin(this.grupo.rotation.y), -Math.cos(this.grupo.rotation.y)];
      // Si ya estaba pegado a él, sale a su espalda; y si se cubre con un escudo, a la espalda del escudo.
      if (this.destino.cubierto) {
        const { y: giro } = this.destino.grupo.rotation;
        [dx, dz] = [-Math.sin(giro), -Math.cos(giro)];
      }
      const k = ((lejos < MAGIA.espalda && !this.destino.cubierto ? -1 : 1) * MAGIA.junto) / Math.max(Math.hypot(dx, dz), 0.05);
      const alto = this.destino.enElAire ? y : this.enSuelo ? y : Math.max(y, Math.min(this.origen.y, y + SOBREVUELO));
      // Se llega andando desde el enemigo, que siempre está en la calle: así no se aparece tras una pared.
      this.meta.set(x, Math.max(0, alto), z);
      llevar(this.meta, dx * k, dz * k, RADIO);
      this.grupo.rotation.y = Math.atan2(x - this.meta.x, z - this.meta.z);
    }
    const s = Math.min(1, this.reloj / MAGIA.dura);
    posicion.lerpVectors(this.origen, this.meta, s * s * (3 - 2 * s));
    this.modelo.rotation.x = MAGIA.vuelca * THREE.MathUtils.smoothstep(s, 0, 0.25) * (1 - THREE.MathUtils.smoothstep(s, 0.84, 1));
    this.brillo = 1;
    this.muneco.animar(dt, { rapidez: 0, enSuelo: false, subida: 0, giro: 0, porte: 'mano', tajo: { cual: VIAJE, tiempo: this.reloj } });
    if (s === 1) this.aparecer();
  }

  private aparecer() {
    const posicion = this.grupo.position;
    desplazar(this.bloques, posicion, 0, 0, RADIO); // Por si cae dentro de un muro o de una caja.
    // Si no hay hueco a los lados, sale encima.
    if (dentroDeBloque(this.bloques, { ...posicion, y: posicion.y + ESCALON })) posicion.y = alturaSuelo(this.bloques, { ...posicion, y: posicion.y + 3 });
    const alto = posicion.y;
    const suelo = alturaSuelo(this.bloques, posicion);
    this.enSuelo = alto - suelo < 0.3;
    posicion.y = this.enSuelo ? suelo : alto;
    // En el aire queda un momento flotando y puede volver a dar los golpes aéreos.
    this.subida = this.enSuelo ? 0 : 2.6;
    this.sinSuelo = this.enSuelo ? 0 : Infinity;
    this.aereos = 0;
    // Llega con la inercia del viaje: derrapa un poco.
    this.velocidad.set(posicion.x - this.origen.x, 0, posicion.z - this.origen.z);
    if (this.enSuelo) this.velocidad.clampLength(0, 1).multiplyScalar(MAGIA.derrapa);
    else this.velocidad.set(0, 0, 0);
    this.modelo.position.y = this.modelo.rotation.x = 0;
    this.llegado = this.enSuelo ? 0 : Infinity;
    this.enCalma = 0;
    this.recarga = MAGIA.recarga;
    this.respiro = Math.max(this.respiro, MAGIA.respiro);
    this.desdeTajo = this.desdeContra = Infinity;
    this.brillo = 1;
    this.pasar('libre');
    this.alLlegar?.();
  }

  /** Brinca lejos del que tenga encima; si no hay nadie, hacia atrás de donde mira. */
  private rumboBrinco() {
    const { x, z } = this.grupo.position;
    let mejor = BRINCO.encara;
    let rumbo = this.grupo.rotation.y;
    for (const { vida, sabe, grupo: { position: p } } of this.enemigos) {
      const lejos = Math.hypot(p.x - x, p.z - z);
      if (vida === 0 || !sabe || lejos >= mejor) continue;
      mejor = lejos;
      rumbo = Math.atan2(p.x - x, p.z - z);
    }
    return rumbo;
  }

  /** Voltereta hacia donde se pide; si no se pide nada, brinco atrás. Corta el tajo que se esté dando. */
  private esquivar() {
    if (this.tajo) this.soltar();
    this.desdeEsquiva = Infinity;
    this.brinco = this.pedida.lengthSq() < 0.01;
    this.rumboTajo = this.brinco ? this.rumboBrinco() : Math.atan2(this.pedida.x, this.pedida.z);
    if (this.brinco) {
      this.subida = BRINCO.subida;
      this.enSuelo = false;
      this.sinSuelo = Infinity;
    } else this.grupo.rotation.y = this.rumboTajo;
    this.pasar('esquiva');
    this.alEsquivar?.();
  }

  /** Empieza, encadena o termina los tajos. */
  private atacar(dt: number, quiereMoverse: boolean) {
    const pulsa = leerAtaque();
    if (pulsa) this.pulsos++;
    this.desdeAtaque = pulsa ? 0 : this.desdeAtaque + dt;
    this.contra = Math.max(0, this.contra - dt);
    this.desdeRebote += dt;
    if (this.rebote) return this.rebotando(this.rebote, dt);
    if (this.quieto) {
      leerLanzar();
      this.desdeAtaque = this.desdeLanzar = Infinity;
      if (this.posa > 0 && this.enSuelo && this.tajo) return;
    }
    this.tiempo += dt;
    // En picado aguanta la postura hasta que toca el suelo.
    if (this.actual === PICADO && !this.clavado) this.tiempo = Math.min(this.tiempo, this.enSuelo ? Infinity : PICADO_CAE);
    this.desdeTajo += dt;
    const tajo = this.tajo;
    this.desdeContra += dt;
    // En la ráfaga, cada estocada puede volver a dar.
    for (const toque of tajo?.toques ?? []) if (this.tiempo >= toque && this.tiempo - dt < toque) this.ataques++;
    this.desdeLanzar = leerLanzar() ? 0 : this.desdeLanzar + dt;
    if (this.enSuelo) this.aereos = 0;
    const libre = this.estado === 'libre' && this.pirueta >= DOBLE.dura * DOBLE.ataca;
    const pide = this.desdeAtaque <= MARGEN_ATAQUE && libre;
    this.rematable = libre && this.enSuelo && !tajo ? this.buscarEspalda() : undefined;
    if (tajo === REMATE) return this.rematar(dt);
    if (this.rematable && (pide || this.desdeLanzar <= MARGEN_ATAQUE)) return this.agarrar(this.rematable);
    if (this.contra > 0 && pide && this.enSuelo && !tajo) {
      this.contra = 0;
      return this.empezar(CONTRA);
    }
    // Mantener pulsado convierte el primer tajo en el que lanza hacia arriba.
    if (this.desdeLanzar <= MARGEN_ATAQUE && libre && this.enSuelo && tajo !== LANZAR && (!tajo || tajo === TAJOS[0] || this.tiempo >= tajo.encadena)) {
      this.empezar(LANZAR);
      return;
    }
    const aereo = this.enElAireConTajo;
    if (!this.enSuelo && (!tajo || aereo)) {
      // Mantener en el aire: cae en picado.
      if (libre && this.desdeLanzar <= 0.05 && tajo !== PICADO) {
        this.aereos = AEREOS.length;
        return this.empezar(PICADO);
      }
      if (tajo && this.tiempo >= tajo.fin) this.soltar();
      else if (pide && this.aereos < AEREOS.length && (!tajo || this.tiempo >= tajo.encadena)) this.empezar(AEREOS[this.aereos++]);
      return;
    }
    // Al tocar suelo se corta el tajo aéreo, menos el último, que acaba clavado.
    if (tajo && aereo && tajo !== PICADO) return this.soltar();
    if (tajo) {
      if (pide && this.tiempo >= tajo.encadena) this.empezar(siguiente(tajo));
      else if (!this.enSuelo || this.tiempo >= tajo.fin || (quiereMoverse && this.tiempo >= tajo.encadena + 0.06)) this.soltar();
    } else if (pide && this.desdeRebote <= REBOTE.patada && !this.vieneFuerte) this.empezar(APARTA_ESCUDO);
    else if (pide) {
      const sigue = this.desdeTajo <= MARGEN_COMBO;
      if (this.desdeContra <= MARGEN_CONTRA) this.empezar(this.brinco ? ESTOCADA : GIRATORIO);
      else if (this.velocidad.length() > CARRERA && this.pedida.length() > CARRERA) this.empezar(ESTOCADA);
      else this.empezar(sigue ? trasPausa(this.ultimo) : TAJOS[0]); // Sin pausa, ya se habría encadenado solo.
    }
  }

  /** El más cercano que esté de espaldas y sin enterarse. */
  private buscarEspalda() {
    const aqui = this.grupo.position;
    let elegido: Luchador | undefined;
    for (const e of this.enemigos) if (e.aTiro?.(aqui) && (!elegido || e.grupo.position.distanceTo(aqui) < elegido.grupo.position.distanceTo(aqui))) elegido = e;
    return elegido;
  }

  /** Lo agarra por detrás. Mientras dura no le pueden dar. */
  private agarrar(quien: Luchador) {
    this.volverAgachado = this.agachado;
    this.empezar(REMATE);
    this.alAgarrar?.(quien);
    const [dx, dz] = [quien.grupo.position.x - this.grupo.position.x, quien.grupo.position.z - this.grupo.position.z];
    this.rumboTajo = Math.atan2(dx, dz);
    this.impulso = Math.max(0, Math.hypot(dx, dz) - REMATE.distancia!) / REMATE.impacto;
    this.blanco = this.rematable = undefined;
    this.preso = quien;
    this.respiro = REMATE.fin;
    this.velocidad.set(0, 0, 0);
    quien.sujetar?.();
  }

  private rematar(dt: number) {
    const { preso, tiempo } = this;
    if (preso && tiempo >= REMATE.impacto) {
      const { x, z } = this.grupo.position;
      preso.colgar?.(x + Math.sin(this.rumboTajo) * REMATE.distancia!, z + Math.cos(this.rumboTajo) * REMATE.distancia!, this.rumboTajo);
      if (tiempo >= REMATA.clava && tiempo - dt < REMATA.clava) this.alRematar?.(preso);
      if (tiempo >= REMATA.suelta) this.dejar();
    }
    if (tiempo >= REMATE.fin || (tiempo >= REMATE.encadena && this.pedida.lengthSq() > 0)) this.soltar();
  }

  private dejar() {
    this.preso?.soltarse?.();
    this.preso = undefined;
  }

  /** El tajo que está dando es de los aéreos. */
  private get enElAireConTajo() {
    return this.actual !== undefined && AEREOS.includes(this.actual);
  }

  private soltar() {
    this.dejar();
    this.rebote = undefined;
    if (this.actual === REMATE) this.agachado = this.volverAgachado;
    this.ultimo = this.enElAireConTajo ? undefined : this.actual;
    this.actual = undefined;
    this.desdeTajo = 0;
  }

  private empezar(tajo: Tajo) {
    this.primero = !this.actual && this.desdeTajo > CHOCA.pausa;
    this.clavado = false;
    this.rebote = undefined;
    this.desdeRebote = Infinity;
    this.actual = tajo;
    this.desdeLanzar = Infinity;
    this.tiempo = 0;
    this.desdeAtaque = Infinity;
    this.ataques++;
    this.movimientos++;
    this.desdeContra = Infinity;
    const alcance = tajo.busca ?? ALCANCE;
    const aqui = this.grupo.position;
    const { x, z } = this.pedida;
    const empuja = Math.hypot(x, z) > 0.1;
    this.rumboTajo = empuja ? Math.atan2(x, z) : this.grupo.rotation.y;
    let paso = tajo.solo ?? PASO + 0.06 * this.velocidad.length();
    let mejor = alcance;
    let altura: number | undefined;
    this.blanco = undefined;
    const margen = this.enSuelo ? 1.2 : ALTURA;
    // Si hay uno fijado y está a mano, va a por él; si no, a por el más cercano.
    const aMano = (e: Luchador) => e.golpeable && Math.hypot(e.grupo.position.x - aqui.x, e.grupo.position.z - aqui.z) < alcance && Math.abs(e.grupo.position.y - aqui.y) <= margen;
    const fijado = this.fijado && aMano(this.fijado) ? this.fijado : undefined;
    for (const rival of fijado ? [fijado] : this.enemigos) {
      const { golpeable, grupo } = rival;
      const [dx, dz] = [grupo.position.x - aqui.x, grupo.position.z - aqui.z];
      const lejos = Math.hypot(dx, dz);
      if (!golpeable || lejos >= mejor || Math.abs(grupo.position.y - aqui.y) > margen) continue;
      // Si se pide ir hacia otro lado, no se le lleva la contraria.
      if (!fijado && empuja && (dx * x + dz * z) / (lejos * Math.hypot(x, z) || 1) < -0.2) continue;
      mejor = lejos;
      this.blanco = rival;
      this.rumboTajo = Math.atan2(dx, dz);
      // En el aire recula si lo tiene encima.
      paso = Math.max(this.enSuelo && !tajo.roza ? 0 : -RECULA, lejos - (tajo.distancia ?? DISTANCIA));
      // A uno que está de pie se le da desde arriba, sin bajar al suelo.
      altura = grupo.position.y - aqui.y + (rival.enElAire ? 0 : ENCIMA);
    }
    this.impulso = Math.min(paso, tajo.avanza ?? PASO_MAXIMO) / tajo.impacto;
    // En el aire se queda flotando a la altura del enemigo.
    if (!this.enSuelo) this.subida = altura === undefined ? Math.max(this.subida * 0.4, 0.6) : THREE.MathUtils.clamp(altura / tajo.impacto, -5, 6);
  }

  /** A qué velocidad va en los pasos que da a mitad de un golpe: hasta quedar a su distancia, o lo que mida el paso si no hay nadie. */
  private pisar(tajo: Tajo) {
    const paso = tajo.pasos?.find(([desde, hasta]) => this.tiempo >= desde && this.tiempo < hasta);
    if (!paso) return 0;
    const [, hasta, solo] = paso;
    if (!this.blanco?.golpeable) return solo / (hasta - paso[0]);
    const { x, z } = this.blanco.grupo.position;
    const falta = Math.hypot(x - this.grupo.position.x, z - this.grupo.position.z) - (tajo.distancia ?? DISTANCIA);
    return THREE.MathUtils.clamp(falta / (hasta - this.tiempo), 0, PERSIGUE);
  }

  /** El frenazo tras una carrera, sin echarse encima de quien tenga delante. */
  private patinar(rapidez: number, desde: number) {
    const { x, z } = this.grupo.position;
    const p = this.blanco?.golpeable ? this.blanco.grupo.position : undefined;
    return p && Math.hypot(p.x - x, p.z - z) < DISTANCIA ? 0 : rapidez * Math.exp(-9 * (this.tiempo - desde));
  }

  /** Ha caído el último: en cuanto pueda, lo celebra. */
  celebrar() {
    this.ganada = 0;
  }

  /** Ha vencido y se queda viendo cómo se va ella, hasta que se le manda hacer algo. */
  contempla = false;
  private celebrado = false;
  /** Segundos que lleva apretando el puño. */
  private puño?: number;

  /** La victoria corta: una vez, si está quieto y ya ha guardado la espada. */
  cerrarPuño() {
    if (this.celebrado || this.armado || this.tajo || !this.muneco.enSuFunda) return;
    this.celebrado = true;
    this.peleado = false;
    this.puño = 0;
  }

  private contemplar(dt: number) {
    // El golpe con el que la ha vencido aún puede estar acabando: ese no cuenta.
    const hace = this.pedida.lengthSq() > 0 || this.desdeAtaque === 0 || this.estado !== 'libre' || !this.enSuelo || this.carga > 0 || this.vida <= 0;
    if (hace && this.posa <= 0 && !this.rematando) this.contempla = false;
    if (this.puño !== undefined && ((this.puño += dt) > PUÑO.dura || hace)) this.puño = undefined;
  }

  /** Está celebrándolo, o a punto. */
  get celebra() {
    return this.ganada !== undefined || this.estado === 'victoria';
  }

  /** Se planta de cara a la cámara. Pulsar cualquier botón lo corta. */
  private festejar(dt: number) {
    if (this.estado === 'victoria') {
      const pulsa = this.reloj > VICTORIA.corta && [this.desdeAtaque, this.desdeEsquiva, this.desdeMagia, this.desdePulsacion].includes(0);
      if (this.reloj < VICTORIA.dura && !pulsa) return;
      this.peleado = false;
      this.pasar('libre');
      this.alAcabarVictoria?.();
    } else if (this.ganada !== undefined) {
      this.ganada += dt;
      if (this.ganada > VICTORIA.caduca || this.vida <= 0) this.ganada = undefined;
      else if (this.ganada > VICTORIA.espera && this.estado === 'libre' && this.enSuelo && !this.tajo && this.gesto >= FUEGO.gesto && this.carga === 0) {
        this.ganada = undefined;
        this.rumboVictoria = this.giroCamara + VICTORIA.ladea;
        this.desdeAtaque = this.desdeEsquiva = this.desdeMagia = this.desdePulsacion = Infinity;
        this.pasar('victoria');
        this.alCelebrar?.(this.giroCamara);
      }
    }
  }

  private giroCamara = 0;

  actualizar(giroCamara: number, dt: number) {
    this.giroCamara = giroCamara;
    const { lado, frente, deprisa } = this.mandado === undefined ? leerMovimiento() : { lado: 0, frente: this.mandado, deprisa: false };
    if (this.mandado === 0) this.mandado = this.actua ? 0 : undefined;
    // Pasado lo justo, si quiere andar, anda.
    this.posa = this.posa < POSA.dura - POSA.minimo && (lado || frente) ? 0 : Math.max(0, this.posa - dt);
    const sen = Math.sin(giroCamara);
    const cos = Math.cos(giroCamara);
    this.pedida
      .set(lado * cos - frente * sen, 0, -lado * sen - frente * cos)
      .clampLength(0, 1)
      .multiplyScalar(this.agachado ? AGACHADO.paso : deprisa ? CORRER : this.armado ? ANDAR : PASEO);
    if (this.quieto) this.pedida.set(0, 0, 0);
    this.parado = this.pedida.lengthSq() > 0 || this.estado !== 'libre' || !this.enSuelo ? 0 : this.parado + dt;
    this.corriendo = deprisa && this.pedida.lengthSq() > 0 ? this.corriendo + dt : 0;
    this.seguirEstado(dt);
    // Mientras lanza el fuego, casi se para.
    const lanza = this.gesto < FUEGO.gesto && this.estado === 'libre';
    if (lanza) this.pedida.multiplyScalar(0.25);
    this.atacar(dt, this.pedida.lengthSq() > 0);
    if (this.estado === 'magia') return this.viajar(dt);
    if (this.estado === 'choque' || this.estado === 'atado') this.velocidad.set(0, 0, 0);
    if (this.estado === 'atado') this.forcejear(dt);
    this.agacharse(dt);
    const libre = this.estado === 'libre';
    const tajo = this.tajo;
    if (tajo && this.blanco?.golpeable && this.tiempo < tajo.impacto * (tajo.pierna ? 0.95 : 0.85)) {
      const [dx, dz] = [this.blanco.grupo.position.x - this.grupo.position.x, this.blanco.grupo.position.z - this.grupo.position.z];
      const lejos = Math.hypot(dx, dz);
      if (lejos > 0.5) this.rumboTajo = Math.atan2(dx, dz);
      // La patada llega menos que la hoja: si el otro recula, el paso lo persigue.
      if (tajo.pierna && this.enSuelo) this.impulso = Math.max(this.impulso, Math.min((lejos - (tajo.distancia ?? DISTANCIA)) / (tajo.impacto - this.tiempo), PERSIGUE));
    }
    // En el aire se puede corregir el rumbo, pero menos.
    if (tajo) {
      const v = this.rebote ? -REBOTE.recula * Math.exp(-7 * this.rebote.lleva) : this.tiempo < tajo.impacto ? this.impulso : tajo.pasos ? this.pisar(tajo) : tajo.derrapa ? this.patinar(tajo.derrapa, tajo.impacto) : tajo === REMATE && this.tiempo > REMATA.suelta ? -APARTA : 0;
      this.velocidad.set(Math.sin(this.rumboTajo) * v, 0, Math.cos(this.rumboTajo) * v);
    } else if (this.estado === 'esquiva') {
      const v = this.brinco ? -BRINCO.rapidez : ESQUIVA.rapidez * (1 - 0.55 * (this.reloj / ESQUIVA.dura) ** 2);
      this.velocidad.set(Math.sin(this.rumboTajo) * v, 0, Math.cos(this.rumboTajo) * v);
    } else if (!libre) {
      if (this.estado !== 'vuelo') this.velocidad.multiplyScalar(Math.exp(-6.5 * dt));
    } else this.velocidad.lerp(this.pedida, 1 - Math.exp((this.enSuelo ? -11 : -3.5) * dt));

    this.desdePulsacion = leerSalto() && !this.quieto ? 0 : this.desdePulsacion + dt;
    const ocupado = tajo !== undefined && this.tiempo < tajo.activo[1];
    if (this.desdePulsacion <= MARGEN_PULSACION && this.sinSuelo <= MARGEN_BORDE && !ocupado && libre) {
      if (tajo) this.soltar();
      this.subida = SALTO;
      this.enSuelo = false;
      this.sinSuelo = this.desdePulsacion = Infinity;
    }

    this.festejar(dt);
    this.contemplar(dt);
    this.pirueta += dt;
    if (this.enSuelo || this.estado !== 'libre') this.pirueta = Infinity;
    if (this.enSuelo) this.doblado = false;
    else if (libre && !tajo && !this.doblado && this.desdePulsacion === 0 && this.sinSuelo > MARGEN_BORDE && (this.subida > -5 || this.grupo.position.y - alturaSuelo(this.bloques, this.grupo.position) > DOBLE.cerca)) {
      this.doblado = true;
      this.subida = DOBLE.salto;
      this.pirueta = this.aereos = 0;
      this.desdePulsacion = Infinity;
      this.alDobleSalto?.();
    }

    const posicion = this.grupo.position;
    const [x, y, z] = posicion.toArray();
    desplazar(this.bloques, posicion, this.velocidad.x * dt, this.velocidad.z * dt, RADIO);
    if (!this.enSuelo) posicion.y = y; // En el aire no se suben escalones: se cae sobre ellos.
    const caia = this.subida;
    this.apoyar(y, dt);
    if (this.estado === 'vuelo' && this.enSuelo) this.alCaer?.(-caia);
    // Contra un muro no se avanza: que las piernas no corran en el sitio.
    if (dt > 0) this.velocidad.set((posicion.x - x) / dt, 0, (posicion.z - z) / dt).clampLength(0, RAPIDEZ_MAXIMA);

    let giro = 0;
    const cara = this.caraAlFijado();
    const vuela = this.estado === 'vuelo' && this.velocidad.lengthSq() > 0.1;
    const brinca = this.estado === 'esquiva' && this.brinco;
    const festeja = this.estado === 'victoria';
    if (this.tajo || brinca || vuela || lanza || festeja || (libre && (this.pedida.lengthSq() > 0 || cara))) {
      const rumbo = this.tajo || brinca ? this.rumboTajo : vuela ? Math.atan2(this.velocidad.x * this.boca, this.velocidad.z * this.boca) : lanza ? this.rumboFuego : festeja ? this.rumboVictoria : cara ? cara.rumbo : Math.atan2(this.pedida.x, this.pedida.z);
      const actual = this.grupo.rotation.y;
      // Diferencia llevada a [-π, π] para girar siempre por el lado corto.
      const diferencia = Math.atan2(Math.sin(rumbo - actual), Math.cos(rumbo - actual));
      const vuelta = diferencia * (1 - Math.exp((this.tajo || brinca ? -28 : festeja ? -7 : -14) * dt));
      this.grupo.rotation.y = actual + vuelta;
      if (dt > 0) giro = vuelta / dt;
    }
    // Empujado hacia atrás, los pasos van hacia atrás.
    const avance = this.velocidad.x * Math.sin(this.grupo.rotation.y) + this.velocidad.z * Math.cos(this.grupo.rotation.y);
    const derribado = this.estado === 'vuelo' || this.estado === 'suelo';
    this.enCalma = this.tajo || this.hayPeligro() ? 0 : this.enCalma + dt;
    // Agachado se está escondiendo: no la saca porque se acerquen, y si la llevaba, la guarda (lo pidió el 02-01-2027). Así Sofi tampoco sale.
    if (this.agachado && !this.tajo) this.enCalma = Math.max(this.enCalma, PELIGRO.calma);
    if (!this.tajo && this.enCalma > ACABADO && this.enemigos.length && this.enemigos.every((e) => e.vida <= 0)) this.enCalma = Math.max(this.enCalma, PELIGRO.calma);
    this.llegado += dt;
    if (!libre || this.tajo || lanza || this.carga > 0 || !this.enSuelo || (this.pedida.lengthSq() > 0 && this.llegado > MAGIA.mueve)) this.llegado = Infinity;
    // En pleno salto no la guarda: espera a pisar.
    this.armado = this.enCalma < PELIGRO.calma || (this.armado && !this.enSuelo);
    this.muneco.animar(dt, {
      ...(derribado ? { rapidez: 0 } : this.estado === 'herido' ? { rapidez: avance } : cara && libre && !this.tajo ? pasos(this.velocidad.x, this.velocidad.z, this.grupo.rotation.y) : { rapidez: this.velocidad.length() }),
      enSuelo: this.enSuelo || derribado,
      subida: derribado ? 0 : this.subida,
      giro,
      tajo: this.estado === 'choque' ? { cual: CHOQUE, tiempo: this.pulso } : this.tajo ? { cual: this.tajo, tiempo: this.tiempo } : this.llegado < LLEGADA.fin ? { cual: LLEGADA, tiempo: this.llegado } : undefined,
      tumbado: this.tumbado,
      boca: this.boca,
      agachar: this.encogido + this.rodado + (this.estado === 'levanta' ? 0.4 * Math.sin(Math.PI * Math.min(1, this.reloj / LEVANTARSE)) : 0),
      volando: this.estado === 'vuelo',
      mano: lanza ? posturaEn(LANZA_FUEGO, this.gesto) : this.carga > 0 ? posturaEn(CARGA_FUEGO, this.carga) : this.estado === 'atado' ? ATADO : undefined,
      fuerza: lanza ? this.fuerzaFuego : this.carga,
      guardia: libre && this.enSuelo && this.armado ? 1 : 0,
      porte: this.armado && !festeja ? 'mano' : 'espalda',
      puño: this.puño,
      ocioso: this.puño === undefined && libre && !this.actua && !this.agachado && !lanza && this.carga <= 0,
      victoria: festeja ? { tiempo: this.reloj } : undefined,
      sigilo: this.enSuelo ? this.encogido / AGACHADO.baja : 0,
      pirueta: this.pirueta < DOBLE.dura ? Math.max(0.001, this.pirueta / DOBLE.dura) : 0,
      brinca: this.estado === 'esquiva' && this.brinco,
      hechizo: lanza ? 2 : this.carga > 0 ? 1 : 0,
      voltereta: this.estado === 'esquiva' && !this.brinco ? Math.min(1, this.reloj / ESQUIVA.dura) : 0,
    });
    this.respetar(dt);
    if (this.muneco.alFondo) this.alGuardar?.();
    if (this.estado === 'esquiva' && !this.brinco) this.muneco.apoyar();
    this.expresar(dt);
  }

  /** Ni la espada ni el cuerpo se meten en las paredes, en las cajas ni en los demás. */
  private respetar(dt: number) {
    const { position, rotation } = this.grupo;
    if (this.tumbado > 0.05) acomodar(calle, position, rotation.y + (this.boca < 0 ? Math.PI : 0), Math.sin((Math.PI / 2) * this.tumbado));
    if (this.estado !== 'libre' && this.estado !== 'herido') return;
    const { tajo } = this;
    if (tajo === REMATE || tajo?.pivote || tajo === PICADO || this.pirueta < DOBLE.dura) return;
    // Los golpes fuertes y los pinchos sí atraviesan; al escudo, ni esos.
    const escudos = !!tajo && !tajo.roza;
    this.muneco.frenar(dt, calle, tajo?.derriba && !tajo.pierna ? [] : frentes(position, this.enemigos, escudos));
  }

  /** De 0 a 1, lo que le falta el aire; y si ha peleado desde la última vez que se quedó tranquilo. */
  private cansa = 0;
  private peleado = false;
  /** Segundos desde que cayó el último, si aún no lo ha celebrado. */
  private ganada?: number;
  private rumboVictoria = 0;
  /** Se planta a celebrarlo mirando hacia ahí, y acaba. */
  alCelebrar?: (rumbo: number) => void;
  alAcabarVictoria?: () => void;
  /** La espada ha llegado al fondo de la funda. */
  alGuardar?: () => void;
  private gana = 0;
  /** En la entrada no manda quien juega: cuánto anda hacia delante, y la cara y la cabeza que pone (baja y vuelta, en radianes). */
  mandado?: number;
  actua?: { animo: Animo; abajo: number; lado: number };
  /** Cambia con cada pie que cae. */
  get pasoDado() {
    return this.muneco.pasoDado;
  }
  private readonly mirado = new THREE.Vector3();

  private expresar(dt: number) {
    const { tajo, estado } = this;
    if (tajo) this.peleado = true;
    const seCansa = tajo || estado === 'esquiva' || estado === 'choque' ? 0.16 : this.corriendo > AGACHADO.corre ? 0.07 : -0.1;
    this.cansa = THREE.MathUtils.clamp(this.cansa + seCansa * dt, 0, 1);
    const pega = tajo && this.tiempo < tajo.encadena;
    const fuerte = pega && ((tajo.gala ?? 0) >= GRITA || (tajo.cierre && this.tiempo >= tajo.cierre.desde));
    const duele = estado === 'herido' || estado === 'vuelo' || estado === 'suelo' || this.vida <= 0;
    // Al quedarse solo tras una pelea, sonríe; cada vez, de una manera.
    const contento = this.peleado && !this.contempla && this.enCalma > 0.5 && this.enCalma < 3;
    if (this.enCalma >= 3) {
      this.peleado = false;
      this.gana++;
    }
    const festeja = this.estado === 'victoria';
    this.muneco.miraEscena.set(this.actua?.abajo ?? 0, this.actua?.lado ?? 0);
    if (this.actua) return this.muneco.expresar(dt, this.actua.animo, 0, 0);
    const { puño } = this;
    const animo = puño !== undefined ? (puño > PUÑO.aprieta ? 'contento' : puño > 0.2 ? 'grita' : 'aprieta') : festeja ? (this.reloj > VICTORIA.guiña ? 'pícaro' : 'calma') : duele ? 'duele' : fuerte ? 'grita' : pega || estado === 'choque' || estado === 'atado' || estado === 'esquiva' ? 'aprieta' : contento ? GANA[this.gana % GANA.length] : this.enCalma === 0 ? 'alerta' : 'calma';
    const quien = this.fijado ?? this.masCerca();
    // En el pulso de espadas, a tope; en los tajos, más cuanto más fuertes.
    const empeño = estado === 'choque' || estado === 'atado' || (puño !== undefined && puño < 1.3) ? 1 : pega ? 0.6 + 0.4 * (tajo.gala ?? 0) : this.carga > 0 ? 0.5 : duele ? 0.35 : 0;
    // Celebrando, mira a la cámara.
    const { x, y, z } = this.grupo.position;
    if (festeja) this.mirado.set(x + 4 * Math.sin(this.rumboVictoria - VICTORIA.ladea), y + 1.62, z + 4 * Math.cos(this.rumboVictoria - VICTORIA.ladea));
    this.muneco.expresar(dt, animo, festeja ? 0 : this.cansa, empeño, festeja ? this.mirado : quien && this.mirado.copy(quien.grupo.position).setY(quien.grupo.position.y + 1.6 * quien.grupo.scale.y));
  }

  /** El enemigo en pie más cercano, si está a la vista. */
  private masCerca() {
    const lejos = (e: Luchador) => e.grupo.position.distanceTo(this.grupo.position);
    return this.enemigos.filter((e) => e.vida > 0 && lejos(e) < 14).sort((a, b) => lejos(a) - lejos(b))[0];
  }

  /** Lo que sale agachado de la voltereta. */
  private rodado = 0;

  /** El botón lo agacha y lo levanta; y se levanta solo si hace algo que no se puede hacer agachado. */
  private agacharse(dt: number) {
    const puede = this.estado === 'libre' && this.enSuelo && !this.tajo && this.gesto >= FUEGO.gesto;
    if (leerAgachar()) this.agachado = puede && !this.agachado;
    else if (!puede || this.corriendo > AGACHADO.corre) this.agachado = false;
    this.encogido = THREE.MathUtils.damp(this.encogido, this.agachado ? AGACHADO.baja : 0, 14, dt);
    const rueda = this.estado === 'esquiva' && !this.brinco;
    this.rodado = rueda ? 0.3 * THREE.MathUtils.smoothstep(this.reloj / ESQUIVA.dura, 0.5, 0.85) : THREE.MathUtils.damp(this.rodado, 0, 13, dt);
  }

  /** Hay alguien cerca, o lo buscan sabiendo dónde está. */
  private hayPeligro() {
    const { x, z } = this.grupo.position;
    return this.enemigos.some((e) => e.vida > 0 && Math.hypot(e.grupo.position.x - x, e.grupo.position.z - z) < (e.sabe ? PELIGRO.sabe : PELIGRO.metros));
  }

  /** Rumbo hacia el enemigo fijado, si toca andar mirándolo: corriendo se mira hacia donde se corre. */
  private caraAlFijado() {
    // Cargando el fuego, mira a quien se lo va a tirar.
    const cual = this.fijado ?? (this.carga > 0 ? this.senalado(FUEGO.alcance) : undefined);
    if (!cual || this.pedida.length() > ANDAR + 0.1) return undefined;
    const { x, z } = cual.grupo.position;
    const [dx, dz] = [x - this.grupo.position.x, z - this.grupo.position.z];
    const lejos = Math.hypot(dx, dz);
    return lejos > (this.carga > 0 ? FUEGO.alcance : CARA_A_CARA) || lejos < 0.2 ? undefined : { rumbo: Math.atan2(dx, dz) };
  }

  /** Baja escalones andando; si el desnivel es mayor, o al saltar, vuela hasta caer. */
  private apoyar(alturaPrevia: number, dt: number) {
    const posicion = this.grupo.position;
    const suelo = alturaSuelo(this.bloques, posicion);
    if (this.enSuelo && posicion.y - suelo <= ESCALON) {
      posicion.y = suelo;
      this.subida = 0;
      this.modelo.position.y -= posicion.y - alturaPrevia;
    } else {
      this.enSuelo = false;
      const aereo = this.enElAireConTajo;
      if (aereo && this.actual === PICADO) this.subida = this.tiempo < PICADO.activo[0] ? 0.8 : CAIDA;
      else if (aereo && this.tiempo >= this.actual!.impacto) this.subida = THREE.MathUtils.damp(this.subida, 0.2, 18, dt);
      else if (!aereo) this.subida -= GRAVEDAD * dt;
      posicion.y += this.subida * dt;
      if (this.subida <= 0 && posicion.y <= suelo) {
        this.modelo.position.y -= suelo - posicion.y;
        posicion.y = suelo;
        this.enSuelo = true;
        if (this.actual === PICADO && this.tiempo >= PICADO.activo[0]) {
          this.clavado = true;
          this.tiempo = Math.max(this.tiempo, PICADO_CAE);
          // Donde se hinca la hoja, algo por delante.
          this.alClavar?.(new THREE.Vector3(posicion.x + Math.sin(this.rumboTajo) * HINCA, posicion.y, posicion.z + Math.cos(this.rumboTajo) * HINCA));
        }
      }
    }
    this.sinSuelo = this.enSuelo ? 0 : this.sinSuelo + dt;
    this.modelo.position.y = THREE.MathUtils.damp(this.modelo.position.y, 0, 16, dt);
  }
}
