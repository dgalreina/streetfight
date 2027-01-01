import * as THREE from 'three/webgpu';
import { camino, seVen } from './calle';
import { FURIA, MODOS } from './caracteres';
import type { Golpe, Luchador } from './combate';
import { alturaSuelo, desplazar, distanciaLibre, ESCALON, type Bloque } from './colisiones';
import { acomodar, frentes } from './topes';
import type { Orden } from './mando';
import { COLORADO, Muneco, pasos, type Estado } from './muneco';
import { ATAQUES_ENEMIGO, CHOQUE, DISPARO, EMPELLON, VENCIDO, type Tajo } from './tajos';
import { TIPOS, type Clase, type Tipo } from './tipos';
import type { Hablante } from './voces';

const RADIO = 0.3;
const GRAVEDAD = 20;
const VIDA = 80;
/** Lanzado hacia arriba cae más despacio, para dar tiempo a seguirlo; cada golpe en el aire lo sostiene menos. */
const GRAVEDAD_LANZADO = 13;
const CANSANCIO = 0.86;
const ANDAR = 2.4;
const CORRER = 4.6;
/** Con más distancia que esta, corre. */
const LEJOS = 5.5;
/** Si se queda muy atrás, aprieta el paso para alcanzar al jugador. */
const PERDIDO = 13;
const ALCANZAR = 8.5;
/** Sin turno para atacar, da vueltas a su alrededor. */
const RODEAR = 1.2;
/** Lo que avanza como mucho al atacar. */
const PASO_MAXIMO = 1.5;
/** Espera entre un ataque y otro, en segundos: entre la primera y la suma de las dos. */
const ESPERA = [0.5, 0.9];
/** Tras un golpe se queda sin reaccionar este tiempo. */
const ATURDIDO = 0.5;
/** Cuánto antes del corte brilla la espada, y cuánto antes deja de seguirte: ahí se le puede esquivar. */
const AVISO = 0.24;
const SE_LANZA = 0.12;
/** Esquivar con menos de este margen antes del corte es una esquiva perfecta. */
const JUSTO = 0.15;
/** El escudo tapa lo que venga de frente (coseno del ángulo). Un golpe fuerte se lo aparta un rato, en segundos. */
const TAPA = -0.3;
const ABIERTO = 1.5;
/** Dónde pone la mano del escudo: x, y, z desde el hombro, y giro del tronco. */
const CUBIERTO = [-0.16, -0.12, 0.42, 0] as const;
const APARTADO = [0.42, -0.2, -0.05, 0.5] as const;
/** Al esquivar: lo que brinca y lo deprisa que se aparta. */
const BRINCO = { sube: 2.7, aparta: 6 };
/** El tirador recula si el jugador se acerca más que esto. */
const AGOBIO = 5;
/** Salta lo que le corta el paso, si no es más alto que esto. En el salto avanza a esta velocidad. */
const SALTA = 2.4;
const AVANCE = 3.6;
const AVANCE_RAPIDO = 6;
/** Si el jugador se queda subido a algo estos segundos, sube a por él desde esta distancia. */
const SUBIDO = 0.7;
const DESDE = 3.6;
/** Más cerca de la cámara que esto taparía la pantalla: no se dibuja. */
const TAPA_VISTA = 2;
/** Cumpliendo una orden: a qué velocidad va, y a cuánto del sitio cuenta como llegado (y como salido). */
const ACUDIR = 5;
const LLEGA = 0.4;
const SALE = 0.9;
/** Lo que se encoge al esconderse, y la mano izquierda del cabecilla al dar órdenes. */
const ESCONDIDO = 0.5;
const RODILLA = 0.36;
const SENALA = [-0.05, 0.12, 0.5, -0.35] as const;
/** Buscando al jugador: lo que corre a donde lo ha visto u oído, y lo que anda mirando escondites, tranquilo y nervioso. */
const RASTREA = { corre: 4.4, anda: 1.9, nervioso: 4 };
/** Tiene que llevar perdido al jugador este rato para que un golpe lo pille por sorpresa. */
const DESPREVENIDO = 1;
/** Cuando lo muerde Sofi: segundos que se tambalea, los que tarda en reponerse cuando le suelta la cara, y lo deprisa que da tumbos. */
const MORDIDO = { tambalea: 0.55, suelta: 0.35, tumbos: 0.9 };
/** Por la espalda: desde qué distancia se le puede agarrar, lo de espaldas que tiene que estar (coseno), y la parte de su vida que pierde el que manda. */
const ESPALDA = { metros: 1.9, coseno: -0.25, jefe: 0.6 };
/** Lo que se lleva las manos al cuello, sujeto. */
const AHOGO = [0.02, 0.1, 0.2, 0.15] as const;
/** El cabecilla aguanta más. */
const MANDO = 1.35;
/** Al perder un choque de espadas: lo que retrocede y lo que se queda vendido, si solo se lo han parado y si le han ganado empujando; y la guardia que le quita al Patrón. */
const VENDIDO = { empuje: [3.6, 4.4], dura: [1.5, 1.7], guardia: [30, 60] };
/** Al ganarlo: con qué velocidad se le echa encima. */
const ARROLLA = 2.6;
const EN_SUELO = 0.8;
const LEVANTARSE = 0.75;
const DESAPARECER = 2.6;

/** A dónde va el que no sabe dónde está el jugador. Lo decide sigilo.ts. */
export interface Rastro {
  /** `cara`, si es un escondite, es el muro o la caja que tiene delante. */
  sitio: { x: number; z: number; cara?: { x: number; z: number } };
  deprisa?: boolean;
  /** Va de paseo, a esta velocidad, en metros por segundo. */
  paso?: number;
  /** Se queda parado, mirando hacia allí. */
  quieto?: boolean;
  llegado?: boolean;
  /** Va a juntarse con los demás, y allí mira hacia este rumbo. */
  mira?: number;
  /** Lo que gira la cabeza al mirar alrededor, en radianes. */
  vuelta?: number;
}

/** Enemigo de prueba: persigue, avisa y ataca; recibe golpes, retrocede, cae y se levanta. */
export class Enemigo implements Luchador, Hablante {
  readonly grupo = new THREE.Group();
  /** Lo que ocupa; se mueve con él y desaparece cuando está en el suelo. */
  readonly cuerpo: Bloque = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0, dejaVer: true };
  vidaMaxima = VIDA;
  /** Lo rápido que prepara y suelta los ataques. */
  private ritmo = 1;
  private pega = 1;
  vida = VIDA;
  /** Le quitan vida: cuánta, y hacia dónde iba el golpe. */
  alDanar?: (dano: number, hacia?: THREE.Vector3) => void;
  estado: 'pie' | 'ataca' | 'salta' | 'vuelo' | 'suelo' | 'levanta' | 'sujeto' | 'roto' | 'brinca' | 'grita' | 'choque' | 'fuera' = 'pie';
  ataques = 0;
  clase: Clase = 'soldado';
  private tipo: Tipo = TIPOS.soldado;
  private quien = 0;
  /** Le queda por hacer un amago, y si el ataque de ahora lo es. */
  private amago = false;
  /** Hacia qué lado tiene que dar la vuelta para ponerse a la espalda del jugador; 0 si ya está. */
  espalda = 0;
  habla = 0;
  /** Dónde cree que está el jugador; si lo sabe de verdad (lo ve, o se lo dicen), si lo está viendo, y por dónde lo busca. */
  readonly pista = new THREE.Vector3();
  sabe = true;
  ve = true;
  rastro?: Rastro;
  /** Lo ha visto y se hace el loco. */
  disimula = false;
  /** La está pagando a golpes con un muro o una caja, y los que le quedan. */
  private porrazo?: { sitio: { x: number; z: number }; quedan: number };
  alAporrear?: (sitio: { x: number; z: number }) => void;
  /** De 0 a 1, el miedo que tiene: van cayendo y no sabe cómo. */
  miedo = 0;
  protected clavado = false;
  /** Lo que dobla las piernas de más, y dónde pone la mano izquierda. */
  protected hunde = 0;
  protected gesto?: Estado['mano'];
  private herida = 0;
  private encoge = 0;
  /** El jugador lo tiene a tiro por la espalda. */
  marcado = false;
  /** Se le ve la barra de vida. */
  get conBarra() {
    return true;
  }
  /** Entretiene al jugador: solo amaga. */
  distrae = false;
  /** Segundos que le quedan de esquivar, o de aguantar firme con el escudo. */
  private quiebro = 0;
  /** Viene andando con los suyos y aún no sospecha nada. */
  tranquilo = false;
  /** De 0 a 1, lo harto que está de buscar. */
  nervios = 0;
  /** Segundos que lleva sin saber dónde está el jugador. */
  protected aCiegas = 0;
  private frente = 0;
  /** Lo que le ha mandado el cabecilla. Se le olvida si lo hieren. */
  orden?: Orden;
  /** Ya ha dicho que está en su sitio. */
  avisado = false;
  private encogido = 0;
  /** Segundos que le quedan de lanzarse a la carrera a por el jugador. */
  private carrera = 0;
  /** Le han apartado el escudo: segundos que le quedan sin él. */
  private abierto = 0;
  /** Ataques que lleva seguidos. */
  protected seguidos = 0;
  /** Bola que se le enciende en la mano mientras prepara el disparo. */
  private readonly carga = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.5, 4), fog: false }));
  alDisparar?: (sitio: THREE.Vector3) => void;
  /** Avisa de que ha dado contra el suelo, con la velocidad a la que caía. */
  alCaer?: (fuerza: number) => void;
  /** Está a punto de cortar. */
  alAvisar?: () => void;
  /** Suelta el tajo; dice si es de los fuertes. */
  alCortar?: (fuerte: boolean) => void;
  protected readonly muneco: Muneco;
  protected readonly velocidad = new THREE.Vector3();
  private readonly local = new THREE.Vector3();
  private readonly corteInverso = new THREE.Quaternion();
  private readonly corte = new THREE.Vector3();
  protected elegido: Tajo = ATAQUES_ENEMIGO[0];
  protected tiempo = 0;
  private tumbado = 0;
  protected boca: 1 | -1 = -1;
  protected temblor = 0;
  protected aturdido = 0;
  protected espera = 1.5;
  private impulso = 0;
  /** Rodeo para salvar un obstáculo: hacia qué lado y cuánto le queda. */
  private rodeo = 0;
  private lado = Math.random() < 0.5 ? -1 : 1;
  private lanzado = false;
  private toques = 0;
  private apoyo = 0;
  /** Segundos que lleva el jugador más alto que él. */
  private subido = 0;

  constructor(protected readonly bloques: readonly Bloque[]) {
    this.muneco = new Muneco(TIPOS.soldado.color, true, true);
    this.grupo.add(this.muneco.grupo, this.carga);
    this.carga.scale.setScalar(0.0001);
  }

  get golpeable() {
    return (this.enPie || this.estado === 'salta' || this.enElAire) && this.vida > 0 && (this.quiebro <= 0 || this.cubierto);
  }

  /** Quién es de la banda (caracteres.ts): de ahí salen su voz, lo que lleva puesto y cómo pelea. */
  set voz(quien: number) {
    this.quien = quien;
    this.muneco.vestir(quien);
  }

  get voz() {
    return this.quien;
  }

  get modo() {
    return MODOS[this.quien];
  }

  /** De 0 a 1, lo fuera de sí que está: solo le pasa al Mecha, según pierde vida. */
  get furia() {
    return this.modo.explota && this.vidaMaxima ? 1 - this.vida / this.vidaMaxima : 0;
  }

  /** Por cuánto se multiplica el daño que hace. */
  get fuerza() {
    return this.pega * this.modo.fuerza * (1 + FURIA.fuerza * this.furia);
  }

  protected get prisa() {
    return this.ritmo * (1 + FURIA.ritmo * this.furia);
  }

  /** Es el que da las órdenes. */
  set manda(si: boolean) {
    this.muneco.penacho.visible = si;
  }

  get manda() {
    return this.muneco.penacho.visible;
  }

  /** Sale de cabecilla: con más vida. */
  ascender() {
    this.vida = this.vidaMaxima = Math.round(this.vidaMaxima * MANDO);
  }

  /** Está escondido: no se le ve ni la barra de vida. */
  get escondido() {
    return this.encogido > 0.1 && this.orden?.agacha === true;
  }

  /** Se está recuperando, con los suyos delante. */
  get curando() {
    return this.orden?.cura === true && this.orden.llegado === true && this.estado === 'pie' && this.aturdido <= 0;
  }

  /** Se sabe el golpe: con escudo lo aguanta y, si no, brinca a un lado. Dice si ha podido. */
  esquivar(jugador: THREE.Vector3, dura: number) {
    if (this.estado !== 'pie' || !this.sabe || this.curando) return false;
    this.quiebro = dura;
    this.aturdido = 0;
    if (this.cubierto) return true;
    const { x, z } = this.grupo.position;
    const d = Math.hypot(x - jugador.x, z - jugador.z) || 1;
    const [ax, az] = [(x - jugador.x) / d, (z - jugador.z) / d];
    const lado = Math.random() < 0.5 ? 1 : -1;
    const k = BRINCO.aparta / Math.hypot(1, 0.6);
    this.velocidad.set((az * lado + ax * 0.6) * k, BRINCO.sube, (-ax * lado + az * 0.6) * k);
    this.pasar('salta');
    this.espera = Math.min(this.espera, 0.25); // Y contesta.
    return true;
  }

  /** Lo han pillado yendo por la espalda: se queda cortado. */
  cortarse() {
    this.aturdido = 0.9;
    this.temblor = 0.4;
    this.muneco.encajar(0, -0.5, 0, 0.5);
  }

  /** Le toca atacar ya, dentro de esos segundos. */
  apremiar(espera: number) {
    this.espera = espera;
    this.carrera = 2.5;
  }

  aTiro(desde: THREE.Vector3) {
    if (this.estado !== 'pie' || this.vida === 0 || !this.desprevenido) return false;
    const { position: p, rotation } = this.grupo;
    const [dx, dy, dz] = [desde.x - p.x, desde.y - p.y, desde.z - p.z];
    const lejos = Math.hypot(dx, dz);
    if (lejos > ESPALDA.metros || lejos < 0.05 || Math.abs(dy) > 0.5) return false;
    if ((dx * Math.sin(rotation.y) + dz * Math.cos(rotation.y)) / lejos > ESPALDA.coseno || !seVen(p, desde)) return false;
    const libre = this.bloques.filter((b) => !b.dejaVer);
    return distanciaLibre(libre, { x: p.x, y: p.y + 0.8, z: p.z }, { x: dx / lejos, y: 0, z: dz / lejos }, lejos, 0) > lejos - 0.05;
  }

  sujetar() {
    this.clavado = false;
    this.orden = this.rastro = undefined;
    this.velocidad.set(0, 0, 0);
    this.habla = 0;
    this.pasar('sujeto');
  }

  colgar(x: number, z: number, giro: number) {
    if (this.estado !== 'sujeto') return;
    this.grupo.position.x = x;
    this.grupo.position.z = z;
    this.grupo.rotation.y = giro;
  }

  /** Le clavan la espada. El que manda aguanta, si le quedaba vida. */
  rematar() {
    const antes = this.vida;
    this.vida = this.manda ? Math.max(0, this.vida - Math.round(this.vidaMaxima * ESPALDA.jefe)) : 0;
    this.alDanar?.(antes - this.vida);
    this.temblor = 1;
    this.clavado = true;
    this.muneco.encajar(0, -0.9, 0, 0.8);
  }

  soltarse() {
    if (this.estado !== 'sujeto') return;
    const giro = this.grupo.rotation.y;
    this.velocidad.set(Math.sin(giro) * 0.9, 0.8, Math.cos(giro) * 0.9);
    this.boca = 1;
    this.lanzado = false;
    this.pasar('vuelo');
  }

  /** Con quién empuja más en un choque de espadas: 0, cede; 1, vence. */
  pulso = 0.5;
  /** Cómo sale del choque, y por dónde va: aparta al otro de un empellón, o se le va la espada. */
  private salida = EMPELLON;
  private reloj = Infinity;

  /** Está soltando un tajo de espada de los que se pueden parar con otra. */
  get chocable() {
    return this.estado === 'ataca' && !this.amago && !this.porrazo && this.clase !== 'tirador' && this.vida > 0;
  }

  /** Las espadas se encuentran. */
  chocar(rumbo: number) {
    this.velocidad.set(0, 0, 0);
    this.orden = undefined;
    this.grupo.rotation.y = rumbo;
    this.pulso = 0.4;
    this.pasar('choque');
  }

  /** Si pierde, sale hacia atrás y se queda vendido. */
  trasChoque(direccion: THREE.Vector3, pierde: boolean, largo: boolean) {
    this.pasar('pie');
    this.esperar();
    if (!pierde) {
      if (!largo) return;
      this.salida = EMPELLON;
      this.reloj = 0;
      this.aturdido = EMPELLON.fin;
      this.velocidad.copy(direccion).multiplyScalar(-ARROLLA);
      return;
    }
    const k = largo ? 1 : 0;
    this.aturdido = VENDIDO.dura[k];
    this.velocidad.copy(direccion).multiplyScalar(VENDIDO.empuje[k]);
    this.temblor = 0.6;
    this.salida = VENCIDO;
    this.reloj = 0;
    this.muneco.encajar(0, -1.1, 0.3, 0.6);
    this.desequilibrar(VENDIDO.guardia[k]);
  }

  /** Le han esquivado en el último instante: se queda con la guardia baja estos segundos. Cada uno, a su manera. */
  venderse(_dura: number) {}

  /** Le quita equilibrio: a los de la banda, nada. */
  desequilibrar(_cuanto: number) {}

  /** Ataques seguidos, como mucho; y prepara el siguiente, si es distinto. */
  protected get cuantosSeguidos() {
    return this.tipo.seguidos + (this.furia > FURIA.encadena && this.clase !== 'tirador' ? 1 : 0);
  }

  protected encadenar() {}

  /** Lo que hace en los estados que solo tiene el Patrón (patron.ts), y si en ellos va por el aire. */
  protected propio(_jugador: THREE.Vector3, _dt: number) {}

  protected get vuela() {
    return false;
  }

  get aporrea() {
    return this.porrazo !== undefined;
  }

  /** Se lía a golpes con lo que tiene delante. */
  aporrear(sitio: { x: number; z: number }, veces: number) {
    if (this.estado !== 'pie' || this.aturdido > 0 || this.clase === 'tirador') return;
    this.porrazo = { sitio, quedan: veces };
    this.elegido = ATAQUES_ENEMIGO[1];
    this.amago = false;
    this.pasar('ataca');
  }

  get tajo() {
    return this.estado === 'ataca' ? this.elegido : undefined;
  }

  get cortando() {
    return this.estado === 'ataca' && !this.porrazo && this.clase !== 'tirador' && this.tiempo >= this.elegido.activo[0] && this.tiempo <= this.elegido.activo[1];
  }

  /** Tiene el escudo por delante: atacando o aturdido, no. */
  get cubierto() {
    return this.clase === 'escudo' && this.vida > 0 && this.estado === 'pie' && this.aturdido <= 0 && this.abierto <= 0;
  }

  get enElAire() {
    return this.estado === 'vuelo' && this.lanzado;
  }

  /** Puede recibir el turno de atacar. */
  get dispuesto() {
    return this.estado === 'pie' && this.sabe && this.aturdido <= 0 && (!this.orden || ((this.orden.tira === true || this.orden.guarda === true) && this.orden.llegado === true));
  }

  /** Puede ver y oír: ni por los aires ni en el suelo. */
  get despierto() {
    return this.vida > 0 && (this.enPie || this.estado === 'salta');
  }

  /** Un golpe lo pillaría por sorpresa. */
  get desprevenido() {
    return !this.sabe && this.aCiegas > DESPREVENIDO && this.enPie;
  }

  get enPie() {
    return this.estado === 'pie' || this.estado === 'ataca';
  }

  filo(base: THREE.Vector3, punta: THREE.Vector3) {
    this.muneco.corte(base, punta);
  }

  get roce() {
    return this.muneco.rozando ? this.muneco.roce : undefined;
  }

  /** Tendido o cayendo: hacia dónde le queda la cabeza y lo largo que es en el suelo. */
  get tendido() {
    if (this.tumbado < 0.5 || this.estado === 'fuera') return undefined;
    return { rumbo: this.grupo.rotation.y + (this.boca < 0 ? Math.PI : 0), largo: 1.7 * Math.sin((Math.PI / 2) * this.tumbado) * this.grupo.scale.y };
  }

  private estampado = false;

  /** Ni el cuerpo caído ni la espada se meten en paredes, cajas o personas. */
  protected respetar(jugador: THREE.Vector3, dt: number) {
    const { position, rotation, scale } = this.grupo;
    if (this.tumbado > 0.05) {
      const mueve = acomodar(this.bloques, position, rotation.y + (this.boca < 0 ? Math.PI : 0), Math.sin((Math.PI / 2) * this.tumbado) * scale.y);
      const v = Math.hypot(this.velocidad.x, this.velocidad.z);
      // Contra la pared: suena y pierde lo que llevaba.
      if (mueve > 0.02 && v > 2 && this.estado === 'vuelo') {
        if (!this.estampado) this.alCaer?.(v * 0.8);
        this.estampado = true;
        this.velocidad.x *= 0.3;
        this.velocidad.z *= 0.3;
      }
    } else this.estampado = false;
    if (!this.enPie || this.clase === 'tirador') return;
    const delante = this.presa && !(this.tajo && !this.tajo.roza) ? frentes(position, [this.presa], false) : [];
    if (jugador.distanceToSquared(position) < 900) this.muneco.frenar(dt, this.bloques, delante);
  }

  /** A quien ataca: su espada no lo atraviesa. */
  presa?: Luchador;

  hoja(base: THREE.Vector3, punta: THREE.Vector3) {
    this.muneco.hoja(base, punta);
  }

  /** Lo mueve sin meterlo en ningún muro. */
  apartar(dx: number, dz: number) {
    desplazar(this.bloques, this.grupo.position, dx, dz, RADIO);
    this.ocupar();
  }

  /** Vuelve entero, en ese sitio. */
  reiniciar(x: number, z: number, giro = 0, vida = VIDA, ritmo = 1, fuerza = 1, clase: Clase = 'soldado') {
    this.clase = clase;
    this.tipo = TIPOS[clase];
    this.muneco.pintar(this.tipo.color);
    this.muneco.escudo!.visible = clase === 'escudo';
    this.muneco.acero!.visible = clase !== 'tirador';
    this.carrera = this.abierto = this.seguidos = this.habla = this.encogido = 0;
    this.orden = this.rastro = undefined;
    this.nervios = this.aCiegas = 0;
    this.sabe = this.ve = true;
    this.tranquilo = this.disimula = this.distrae = false;
    this.quiebro = this.miedo = 0;
    this.marcado = false;
    this.manda = this.avisado = false;
    vida = Math.round(vida * this.tipo.vida);
    this.pega = fuerza * this.tipo.fuerza;
    this.amago = false;
    this.espalda = 0;
    this.vidaMaxima = vida;
    this.ritmo = ritmo * this.tipo.ritmo;
    this.grupo.visible = true;
    this.grupo.rotation.y = giro;
    this.lanzado = false;
    this.grupo.position.set(x, 0, z);
    this.vida = vida;
    this.tumbado = 0;
    this.aturdido = 0;
    this.velocidad.set(0, 0, 0);
    this.pasar('pie');
    this.esperar();
    this.espera += 0.8;
    this.ocupar();
  }

  /** Lo pone en otro sitio. */
  colocar(x: number, z: number, giro: number) {
    this.grupo.position.set(x, alturaSuelo(this.bloques, { x, y: 0.3, z }), z);
    this.grupo.rotation.y = giro;
    this.ocupar();
  }

  /** Vencido, en el suelo: se hunde y desaparece hasta que lo llame la cuadrilla. */
  protected acabar(suelo: number) {
    this.grupo.position.y = suelo - Math.max(0, this.tiempo - 1.4) * 0.45;
    if (this.tiempo > DESAPARECER) {
      this.grupo.visible = false;
      this.pasar('fuera');
    }
  }

  /** Lo saca de la pelea. */
  retirar() {
    this.vida = 0;
    this.grupo.visible = false;
    this.pasar('fuera');
    this.ocupar();
  }

  /** Segundos que le quedan con Sofi colgado de la cara. */
  private agarrado = 0;

  /** Sofi puede morderlo ahora; y si además puede quedarse colgado de su cara. */
  /** Sofi lo deja en paz con el jugador a esos metros. */
  tregua(_lejos: number) {
    return false;
  }

  get mordible() {
    return this.vida > 0 && this.enPie && !this.porrazo;
  }

  get aferrable() {
    return this.mordible;
  }

  rostro(sitio: THREE.Vector3) {
    return this.muneco.rostro(sitio);
  }

  /** Lo muerde Sofi. En el tobillo se tambalea, y se le corta el ataque si es flojo y aún no ha salido; en la cara, siempre. */
  morder(dano: number, direccion: THREE.Vector3, cara: boolean): void {
    if (this.vida <= dano) {
      this.golpear({ direccion, corte: direccion, empuje: 2.5, dano, derriba: false, sorpresa: true });
      return;
    }
    this.vida -= dano;
    this.alDanar?.(dano, direccion);
    this.temblor = 0.6;
    this.orden = undefined;
    this.local.copy(direccion).applyQuaternion(this.corteInverso.copy(this.grupo.quaternion).invert());
    this.muneco.encajar(this.local.x * 0.5, cara ? -0.6 : 0.5, this.lado * 0.4, cara ? 0.6 : 0.75);
    if (this.estado === 'ataca') {
      if (!cara && (this.elegido.derriba || this.tiempo >= this.elegido.activo[0])) return;
      this.pasar('pie');
      this.esperar();
    }
    this.aturdido = Math.max(this.aturdido, MORDIDO.tambalea);
  }

  /** Con Sofi en la cara no puede atacar ni taparse: da tumbos y manotazos. */
  forcejear(dt: number): void {
    this.agarrado = 0.12;
    this.aturdido = Math.max(this.aturdido, MORDIDO.suelta);
    this.abierto = Math.max(this.abierto, MORDIDO.suelta);
    this.tumbos += dt;
    const { y: giro } = this.grupo.rotation;
    const v = MORDIDO.tumbos;
    this.velocidad.x = -Math.sin(giro + Math.sin(this.tumbos * 5)) * v;
    this.velocidad.z = -Math.cos(giro + Math.sin(this.tumbos * 5)) * v;
    this.grupo.rotation.y += Math.sin(this.tumbos * 7) * 2.2 * dt;
    this.muneco.encajar(Math.sin(this.tumbos * 13) * 5 * dt, -3.2 * dt, Math.sin(this.tumbos * 11) * 5 * dt, 1);
  }

  private tumbos = 0;

  /** Está a punto de cortar, o cortando ya, a esa distancia o menos. */
  amenaza(sitio: THREE.Vector3, distancia: number) {
    if (this.estado !== 'ataca' || this.amago || this.porrazo || this.grupo.position.distanceTo(sitio) > distancia) return false;
    return this.tiempo >= this.elegido.activo[0] - JUSTO * this.prisa && this.tiempo <= this.elegido.activo[1];
  }

  golpear({ direccion, corte, empuje, dano, derriba, aparta, vertical, lanza, sorpresa }: Golpe): 'parado' | 'abierto' | undefined {
    const fuerte = derriba || aparta === true;
    this.local.copy(direccion).applyQuaternion(this.corteInverso.copy(this.grupo.quaternion).invert());
    if (this.cubierto && !sorpresa && this.local.z < TAPA) {
      this.temblor = fuerte ? 0.6 : 0.25;
      this.muneco.encajar(0, this.local.z, 0, fuerte ? 0.6 : 0.2);
      this.velocidad.copy(direccion).multiplyScalar(fuerte ? 3.5 : 1.6);
      if (fuerte && this.quiebro <= 0) {
        this.abierto = ABIERTO;
        this.aturdido = ATURDIDO;
      } else this.espera = Math.min(this.espera, 0.35); // Tras parar, contesta pronto.
      return fuerte && this.quiebro <= 0 ? 'abierto' : 'parado';
    }
    if (aparta) this.abierto = ABIERTO; // Aunque lo pille contraatacando.
    this.orden = undefined;
    // Con la espada ya brillando no se detiene por un golpe flojo: hay que esquivar o darle fuerte.
    if (this.estado === 'ataca' && !this.porrazo && !derriba && this.tiempo >= this.elegido.activo[0] - AVISO && this.vida > dano) {
      this.vida -= dano;
      this.alDanar?.(dano, direccion);
      this.temblor = 0.7;
      return undefined;
    }
    const arriba = this.enElAire;
    this.vida = Math.max(0, this.vida - dano);
    this.alDanar?.(dano, direccion);
    const cae = derriba || arriba || this.vida === 0;
    const porAire = arriba || lanza === true;
    this.velocidad.copy(direccion).multiplyScalar(cae && !porAire ? Math.max(empuje, 5) : empuje);
    this.temblor = 1;
    this.aturdido = ATURDIDO;
    this.pasar('pie'); // Si estaba atacando, se le corta el ataque.
    this.esperar();

    const alReves = this.grupo.quaternion.clone().invert();
    this.local.copy(direccion).applyQuaternion(alReves);
    this.corte.copy(corte).applyQuaternion(alReves);
    this.muneco.encajar(this.local.x * 0.6 + this.corte.x * 0.7, this.local.z * 0.8, this.corte.x, cae ? 0.7 : 1);
    if (!cae) return undefined;
    this.boca = this.local.z <= 0 ? -1 : 1;
    if (porAire) {
      this.toques = arriba ? this.toques + 1 : 0;
      const sube = vertical ?? 3.5;
      this.velocidad.y = sube > 0 ? sube * CANSANCIO ** this.toques : sube;
    } else this.velocidad.y = 4;
    this.lanzado = porAire && this.velocidad.y > 0;
    this.pasar('vuelo');
    return undefined;
  }

  /** `pelea` es falso si el jugador ha caído: entonces no lo persigue. Solo ataca si es su `turno`. */
  actualizar(jugador: THREE.Vector3, pelea: boolean, turno: boolean, dt: number) {
    if (this.estado === 'fuera') return;
    const posicion = this.grupo.position;
    const antes = this.tiempo;
    this.abierto = Math.max(0, this.abierto - dt);
    this.quiebro = Math.max(0, this.quiebro - dt);
    this.agarrado = Math.max(0, this.agarrado - dt);
    this.aCiegas = this.sabe ? 0 : this.aCiegas + dt;
    this.tiempo += this.estado === 'ataca' ? dt * this.prisa : dt;
    const { x, z } = posicion;
    if (this.estado === 'pie') this.acechar(jugador, pelea, turno, dt);
    else if (this.porrazo) this.desahogarse(this.porrazo, antes, dt);
    else if (this.estado === 'ataca') this.atacar(jugador, antes, dt);
    else if (this.estado === 'roto' || this.estado === 'brinca' || this.estado === 'grita') this.propio(jugador, dt);
    desplazar(this.bloques, posicion, this.velocidad.x * dt, this.velocidad.z * dt, RADIO);
    // Vencido, se hunde: el suelo es el que pisaba al caer.
    if (this.estado !== 'suelo' || this.vida > 0) this.apoyo = posicion.y;
    const suelo = alturaSuelo(this.bloques, { x: posicion.x, y: Math.max(posicion.y, this.apoyo), z: posicion.z });
    if (this.estado === 'choque') this.velocidad.set(0, 0, 0);
    let agachar = 0;
    // Con la espada dentro se va doblando; asustado, se encoge.
    this.herida = this.estado === 'sujeto' && this.clavado ? Math.min(1, this.herida + dt / 0.4) : 0;
    if (this.herida > 0) this.muneco.encajar(0, 1.1 * this.herida * dt * 9, 0, 1);
    this.encoge += ((this.sabe || !this.enPie ? 0 : this.miedo) - this.encoge) * Math.min(1, 5 * dt);
    this.encogido = THREE.MathUtils.damp(this.encogido, this.estado === 'pie' && this.orden?.agacha && this.orden.llegado ? ESCONDIDO : this.curando ? RODILLA : 0, 10, dt);

    if (this.vuela) {
      // La altura la lleva patron.ts.
    } else if (this.estado === 'vuelo') {
      // Lanzado, va recostado en el aire hasta que empieza a caer de verdad.
      const hasta = this.lanzado && this.velocidad.y > -4 ? 0.45 : 1;
      this.tumbado += THREE.MathUtils.clamp(hasta - this.tumbado, -dt / 0.36, dt / 0.36);
      this.velocidad.y -= (this.lanzado ? GRAVEDAD_LANZADO : GRAVEDAD) * dt;
      posicion.y += this.velocidad.y * dt;
      // Cae a favor del empujón: de espaldas si le dan de frente y de bruces si le dan por detrás.
      if (Math.hypot(this.velocidad.x, this.velocidad.z) > 0.3) this.encarar(Math.atan2(this.velocidad.x * this.boca, this.velocidad.z * this.boca), 16, dt);
      if (this.velocidad.y < 0 && posicion.y <= suelo) {
        posicion.y = suelo;
        this.alCaer?.(-this.velocidad.y);
        this.lanzado = false;
        // Si lo estampan, casi no rebota.
        this.velocidad.y *= this.velocidad.y < -10 ? -0.12 : -0.3;
        if (this.velocidad.y < 1) this.pasar('suelo');
      }
    } else if (this.estado === 'salta') {
      this.velocidad.y -= GRAVEDAD * dt;
      posicion.y += this.velocidad.y * dt;
      if (this.velocidad.y < 0 && posicion.y <= suelo) {
        posicion.y = suelo;
        this.pasar('pie');
      }
    } else if (posicion.y - suelo > ESCALON + 0.05 && this.vida > 0) {
      // Se acaba el sitio donde pisaba: cae.
      this.velocidad.y = 0;
      this.pasar('salta');
    } else {
      posicion.y = THREE.MathUtils.damp(posicion.y, suelo, 20, dt);
      this.velocidad.y = 0;
      if (this.estado === 'suelo') {
        this.frenar(7, dt);
        this.tumbado = Math.min(1, this.tumbado + dt / 0.2);
        if (this.vida > 0 && this.tiempo > EN_SUELO) this.pasar('levanta');
        if (this.vida === 0) this.acabar(suelo);
      } else if (this.estado === 'levanta') {
        this.frenar(7, dt);
        const s = Math.min(1, this.tiempo / LEVANTARSE);
        this.tumbado = 1 - THREE.MathUtils.smoothstep(s, 0, 0.8);
        agachar = 0.4 * Math.sin(Math.PI * s);
        if (s === 1) this.pasar('pie');
      }
    }

    const giro = this.grupo.rotation.y;
    const [vx, vz] = dt > 0 ? [(posicion.x - x) / dt, (posicion.z - z) / dt] : [0, 0];
    // Si algo le corta el paso, lo salta; y si no puede, prueba a rodearlo.
    const queria = Math.hypot(this.velocidad.x, this.velocidad.z);
    if (this.estado === 'pie' && this.aturdido <= 0 && dt > 0 && queria > 1 && Math.hypot(vx, vz) < queria * 0.5 && this.rodeo <= 0 && !this.saltar()) {
      this.rodeo = 0.9;
      this.lado = Math.random() < 0.5 ? -1 : 1;
    }
    this.reloj += dt;
    const sale = this.estado === 'pie' && this.reloj < this.salida.fin;
    // Empujando no le afecta que los demás vayan despacio.
    this.moverMuneco(this.estado === 'choque' ? dt * 4 : dt, {
      guardia: this.enGuardia ? 1 : 0,
      // Los pasos van hacia donde se mueve, aunque mire al jugador.
      ...(this.enPie || this.estado === 'levanta' || this.estado === 'roto' ? pasos(vx, vz, giro) : { rapidez: 0 }),
      enSuelo: this.estado !== 'salta' && !this.vuela,
      subida: this.estado === 'salta' ? this.velocidad.y : 0,
      giro: 0,
      tajo: this.estado === 'choque' ? { cual: CHOQUE, tiempo: this.pulso } : sale ? { cual: this.salida, tiempo: this.reloj } : this.tajo && { cual: this.elegido, tiempo: this.tiempo },
      tumbado: this.tumbado,
      boca: this.boca,
      agachar: agachar + this.encogido + 0.16 * this.herida + 0.17 * this.encoge + this.hunde,
      volando: this.estado === 'vuelo',
      mano: this.gesto ? this.gesto : this.agarrado > 0 && this.enPie ? [0.02 + 0.07 * Math.sin(this.tumbos * 24), 0.16 + 0.05 * Math.sin(this.tumbos * 19), 0.3, 0.1] : this.estado === 'sujeto' ? AHOGO : !this.enPie ? undefined : this.clase === 'escudo' ? (this.cubierto ? CUBIERTO : APARTADO) : this.manda && this.sabe && this.habla > 0 && this.estado === 'pie' ? SENALA : undefined,
    });
    this.respetar(jugador, dt);
    this.encender();
    this.ocupar();
  }

  /** Dibuja la postura. La chica (latigadora.ts) tiene su propio cuerpo y no usa el muñeco. */
  protected moverMuneco(dt: number, estado: Estado) {
    this.muneco.animar(dt, estado);
  }

  /** Se pone en postura de pelear: sabe del jugador y no está muerto de miedo. */
  protected get enGuardia() {
    return this.sabe && this.enPie && this.miedo === 0;
  }

  /** Salta encima de lo que tiene delante, si llega. */
  private saltar() {
    const { x, y, z } = this.grupo.position;
    const v = Math.hypot(this.velocidad.x, this.velocidad.z);
    const [dx, dz] = [this.velocidad.x / v, this.velocidad.z / v];
    const alto = alturaSuelo(this.bloques, { x: x + dx * 0.6, y: y + SALTA - ESCALON, z: z + dz * 0.6 }) - y;
    if (alto <= ESCALON) return false;
    const avance = this.carrera > 0 ? AVANCE_RAPIDO : AVANCE;
    this.velocidad.set(dx * avance, Math.sqrt(2 * GRAVEDAD * (alto + 0.15)), dz * avance);
    this.pasar('salta');
    return true;
  }

  /** Salta para caer junto al jugador, que está `sube` metros más arriba. */
  private subirA(sube: number, dx: number, dz: number) {
    const v = Math.sqrt(2 * GRAVEDAD * (sube + 0.35));
    const tarda = v / GRAVEDAD + Math.sqrt((2 * 0.35) / GRAVEDAD);
    const lejos = Math.hypot(dx, dz) || 1;
    const k = Math.max(0, lejos - 0.65) / lejos / tarda;
    this.velocidad.set(dx * k, v, dz * k);
    this.subido = 0;
    this.pasar('salta');
  }

  /** El disparo crece en la mano antes de salir. */
  private encender() {
    const prepara = this.clase === 'tirador' && this.estado === 'ataca' && this.tiempo < DISPARO.activo[0];
    this.carga.scale.setScalar(prepara ? 0.2 + 0.8 * (this.tiempo / DISPARO.activo[0]) : 0.0001);
    if (!prepara) return;
    this.muneco.hoja(this.carga.position, this.corte);
    this.grupo.worldToLocal(this.carga.position);
  }

  /** Se quita de en medio si está pegado a la cámara. */
  despejar(camara: THREE.Vector3, tapa = TAPA_VISTA) {
    const { x, y, z } = this.grupo.position;
    const alto = THREE.MathUtils.clamp(camara.y, y, y + 1.8);
    this.muneco.grupo.visible = Math.hypot(camara.x - x, camara.y - alto, camara.z - z) > tapa;
  }

  /** Vibra en el sitio mientras dura la pausa del impacto; usa el tiempo real, no el del juego. */
  vibrar(dt: number) {
    this.temblor = Math.max(0, this.temblor - dt / 0.14);
    this.muneco.grupo.position.x = (Math.random() - 0.5) * (0.07 * this.temblor + (this.sabe ? 0 : 0.014 * this.miedo));
    // Se va encendiendo de rojo mientras prepara el tajo.
    const carga = this.estado === 'ataca' && !this.porrazo ? THREE.MathUtils.clamp(this.tiempo / this.elegido.activo[0], 0, 1) * (this.tiempo > this.elegido.activo[1] ? 0 : 1) : 0;
    if (this.modo.explota) this.muneco.encender(COLORADO + (1 - COLORADO) * this.furia);
    this.muneco.destellar(this.temblor ** 2, carga ** 2, 0, this.curando ? 0.45 + 0.35 * Math.sin(performance.now() / 160) : 0);
  }

  /** Se acerca, guarda la distancia y elige el momento de atacar. */
  private acechar(jugador: THREE.Vector3, pelea: boolean, turno: boolean, dt: number) {
    const [dx, dz] = [jugador.x - this.grupo.position.x, jugador.z - this.grupo.position.z];
    // Si hay una pared por medio, va por la calle hasta dar con él.
    const ruta = camino(this.grupo.position, jugador);
    const lejos = ruta.queda;
    this.aturdido -= dt;
    if (this.aturdido > 0) return this.frenar(5.5, dt);
    if (pelea && !this.sabe) return this.rastrear(dt);
    const haciaDonde = ruta.seVe ? Math.atan2(dx, dz) : Math.atan2(ruta.x - this.grupo.position.x, ruta.z - this.grupo.position.z);
    if (lejos > 0.1 && !this.orden) this.encarar(haciaDonde, this.tipo.gira, dt);
    if (!pelea) return this.frenar(6, dt);

    if (this.orden) {
      this.acudir(this.orden, haciaDonde, dt);
      if (!turno || !(this.orden.tira || this.orden.guarda) || !this.orden.llegado) return;
      return this.decidir(jugador, ruta, dt);
    }
    const sube = jugador.y - this.grupo.position.y;
    this.subido = sube > 0.9 ? this.subido + dt : 0;
    if (turno && ruta.seVe && this.clase !== 'tirador' && this.subido > SUBIDO && lejos < DESDE && sube < SALTA) return this.subirA(sube, dx, dz);

    this.rodeo -= dt;
    this.carrera -= dt;
    let rumbo = haciaDonde;
    if (this.rodeo > 0) rumbo += this.lado * 1.35;
    const corro = this.tipo.corro + this.modo.aparte;
    // Está escondido ahí mismo: salta lo que lo tapa, o lo rodea, hasta tenerlo a la vista.
    const tapado = !this.ve && this.clase !== 'tirador';
    const quiere = THREE.MathUtils.clamp((lejos - (turno ? (tapado ? 0.3 : this.tipo.guardia) : corro)) * 3, lejos < AGOBIO && this.clase === 'tirador' ? -ANDAR * 1.3 : -1.3, (lejos > PERDIDO || (this.carrera > 0 && turno)) && this.clase !== 'tirador' ? ALCANZAR : (lejos > LEJOS ? CORRER : ANDAR) * this.tipo.paso * (1 + FURIA.paso * this.furia));
    const suave = 1 - Math.exp(-7 * dt);
    // Sin turno da vueltas alrededor, y de vez en cuando cambia de sentido.
    if (Math.random() < dt * 0.35) this.lado *= -1;
    // El traidor, en cambio, va derecho a la espalda del jugador y allí se queda.
    const lado = this.modo.traidor ? this.espalda * 2.6 : this.lado;
    const vuelta = !turno && lejos < corro + 1.5 ? lado * RODEAR * this.tipo.paso : 0;
    this.velocidad.x += (Math.sin(rumbo) * quiere + Math.cos(rumbo) * vuelta - this.velocidad.x) * suave;
    this.velocidad.z += (Math.cos(rumbo) * quiere - Math.sin(rumbo) * vuelta - this.velocidad.z) * suave;

    if (turno) this.decidir(jugador, ruta, dt);
  }

  /** No sabe dónde está el jugador: va a mirar a donde le toca y, al llegar, a un lado y a otro. */
  private rastrear(dt: number) {
    const { rastro } = this;
    const { x, z } = this.grupo.position;
    if (!rastro) return this.frenar(6, dt);
    if (rastro.quieto) {
      this.encarar(Math.atan2(rastro.sitio.x - x, rastro.sitio.z - z), 7, dt);
      this.frente = this.grupo.rotation.y;
      return this.frenar(8, dt);
    }
    if (rastro.llegado) {
      this.encarar((rastro.mira ?? this.frente) + (rastro.vuelta ?? 0), rastro.mira === undefined ? 8 : 5, dt);
      return this.frenar(8, dt);
    }
    const ruta = camino(this.grupo.position, rastro.sitio);
    const lejos = ruta.queda > PERDIDO;
    rastro.llegado = rastro.paso === undefined && ruta.queda < (rastro.mira === undefined ? 0.7 : 0.2);
    this.rodeo -= dt;
    let rumbo = Math.atan2(ruta.x - x, ruta.z - z);
    if (this.rodeo > 0) rumbo += this.lado * 1.35;
    const v = rastro.mira !== undefined && ruta.queda < 1.2 ? ruta.queda * 3.5 + 0.3 : rastro.paso ?? (lejos ? ALCANZAR : rastro.deprisa ? RASTREA.corre : THREE.MathUtils.lerp(RASTREA.anda, RASTREA.nervioso, this.nervios));
    const suave = 1 - Math.exp(-7 * dt);
    this.velocidad.x += (Math.sin(rumbo) * v - this.velocidad.x) * suave;
    this.velocidad.z += (Math.cos(rumbo) * v - this.velocidad.z) * suave;
    this.encarar(rumbo + (rastro.vuelta ?? 0), rastro.paso === undefined ? 7 : 3.5, dt);
    this.frente = this.grupo.rotation.y;
  }

  /** Va corriendo a donde le han mandado; al llegar se queda mirando al jugador. */
  private acudir(orden: Orden, alJugador: number, dt: number) {
    const { position } = this.grupo;
    const ruta = camino(position, orden.sitio);
    const arriba = orden.alto === undefined || position.y > orden.alto - 0.3;
    orden.llegado = arriba && ruta.queda < (orden.llegado ? SALE : LLEGA);
    this.rodeo -= dt;
    let rumbo = Math.atan2(ruta.x - position.x, ruta.z - position.z);
    if (this.rodeo > 0) rumbo += this.lado * 1.35;
    const v = Math.min(ruta.queda * 5, ACUDIR * Math.max(1, this.tipo.paso));
    const suave = 1 - Math.exp(-9 * dt);
    this.velocidad.x += (Math.sin(rumbo) * v - this.velocidad.x) * suave;
    this.velocidad.z += (Math.cos(rumbo) * v - this.velocidad.z) * suave;
    // De camino mira a donde va, salvo que esté ya cerca.
    this.encarar(ruta.queda > 2.5 && this.clase !== 'escudo' ? rumbo : alJugador, 9, dt);
  }

  /** Con el turno, elige el momento y el ataque. */
  protected decidir(jugador: THREE.Vector3, { queda: lejos, seVe }: { queda: number; seVe: boolean }, dt: number) {
    const { alcance } = this.tipo;
    const tira = this.clase === 'tirador';
    // A ciegas no se ataca: ni a través de una pared ni de una caja.
    if (!seVe || !this.ve) return;
    if (lejos < alcance + 0.5) this.espera -= dt;
    if (this.espera > 0 || lejos > alcance || (!tira && Math.abs(jugador.y - this.grupo.position.y) > 0.9)) return;
    this.seguidos = 1;
    // El rápido solo da tajos ligeros.
    this.elegido = tira ? DISPARO : ATAQUES_ENEMIGO[this.clase === 'rapido' || Math.random() < 0.62 ? 0 : 1];
    this.amago = !tira && (this.distrae || Math.random() < this.modo.amaga);
    if (!this.amago) this.ataques++;
    this.pasar('ataca');
  }

  /** Golpe tras golpe contra un muro, hasta que se cansa o da con el jugador. */
  private desahogarse(porrazo: NonNullable<Enemigo['porrazo']>, antes: number, dt: number) {
    const { impacto, fin } = this.elegido;
    const { x, z } = this.grupo.position;
    this.encarar(Math.atan2(porrazo.sitio.x - x, porrazo.sitio.z - z), 10, dt);
    this.frenar(9, dt);
    if (antes < impacto && this.tiempo >= impacto) this.alAporrear?.(porrazo.sitio);
    if (this.tiempo < fin) return;
    if (this.sabe || --porrazo.quedan <= 0) return this.pasar('pie');
    this.pasar('ataca');
  }

  protected atacar(jugador: THREE.Vector3, antes: number, dt: number) {
    const { activo, impacto, fin, derriba } = this.elegido;
    const cruza = (momento: number) => antes < momento && this.tiempo >= momento;
    const seLanza = activo[0] - SE_LANZA;
    const [dx, dz] = [jugador.x - this.grupo.position.x, jugador.z - this.grupo.position.z];
    if (this.tiempo < seLanza) {
      this.encarar(Math.atan2(dx, dz), 9, dt);
      this.frenar(9, dt);
    }
    // El amago se queda a medias justo antes de que brille la espada: si brilla, va en serio.
    if (this.amago && this.tiempo >= activo[0] - AVISO - 0.05) {
      this.amago = false;
      this.pasar('pie');
      this.espera = 0.3 + Math.random() * 0.3;
      return;
    }
    if (cruza(activo[0] - AVISO)) this.alAvisar?.();
    if (cruza(activo[0]) && this.clase === 'tirador') this.alDisparar?.(this.grupo.localToWorld(this.corte.copy(this.carga.position)));
    else if (cruza(activo[0])) this.alCortar?.(derriba);
    if (cruza(seLanza)) this.impulso = this.clase === 'tirador' ? 0 : THREE.MathUtils.clamp(Math.hypot(dx, dz) - (this.elegido.distancia ?? 1.15), 0, this.elegido.avanza ?? PASO_MAXIMO) / (impacto - seLanza);
    if (this.tiempo >= seLanza) {
      const v = this.tiempo < impacto ? this.impulso * this.prisa : 0;
      this.velocidad.set(Math.sin(this.grupo.rotation.y) * v, 0, Math.cos(this.grupo.rotation.y) * v);
    }
    // Encadena otro si el jugador sigue a mano.
    if (this.seguidos < this.cuantosSeguidos && this.tiempo > activo[1] + 0.12 && Math.hypot(dx, dz) < this.tipo.alcance + 0.6) {
      this.seguidos++;
      this.ataques++;
      this.encadenar();
      return this.pasar('ataca');
    }
    if (this.tiempo < fin) return;
    this.pasar('pie');
    this.esperar();
    this.aturdido = this.modo.vendido;
  }

  protected esperar() {
    this.espera = (ESPERA[0] + Math.random() * ESPERA[1]) * this.tipo.espera * this.modo.espera * (1 - FURIA.espera * this.furia);
  }

  protected frenar(fuerza: number, dt: number) {
    const queda = Math.exp(-fuerza * dt);
    this.velocidad.x *= queda;
    this.velocidad.z *= queda;
  }

  protected pasar(estado: Enemigo['estado']) {
    if (estado !== 'ataca') this.porrazo = undefined;
    this.estado = estado;
    this.tiempo = 0;
  }

  protected encarar(rumbo: number, prisa: number, dt: number) {
    const actual = this.grupo.rotation.y;
    this.grupo.rotation.y = actual + Math.atan2(Math.sin(rumbo - actual), Math.cos(rumbo - actual)) * (1 - Math.exp(-prisa * dt));
  }

  protected ocupar() {
    const { x, y, z } = this.grupo.position;
    const alto = this.enPie || this.estado === 'roto' || this.estado === 'grita' || this.estado === 'choque' || this.estado === 'salta' || this.estado === 'levanta' ? y + 1.8 : -1;
    Object.assign(this.cuerpo, { x0: x - RADIO, x1: x + RADIO, z0: z - RADIO, z1: z + RADIO, y0: alto > 0 ? y : -2, y1: alto });
  }
}
