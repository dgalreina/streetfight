/**
 * Los tres soldados robot de la pérgola (1-1-2027, por aprobar), el segundo enemigo: patrullan sin saber de él, y se puede uno esconder o pasar sin
 * que lo vean; si lo ve uno, avisa a los demás y van a por él en grupo: uno lo fija de frente y los otros lo rodean por los lados. Se rompen a
 * espadazos: las placas saltan enseguida y los miembros, con los golpes fuertes. Lo que ven y oyen es lo de sigilo.ts; su cuerpo, soldado.ts.
 */
import * as THREE from 'three/webgpu';
import { camino, enCalle, libreHastaPared, llevar, seVen } from './calle';
import { bajar } from './carga';
import { alturaSuelo, desplazar, distanciaLibre, type Bloque } from './colisiones';
import { separacion, type Golpe } from './combate';
import { Enemigo } from './enemigo';
import { GESTOS_ROBOT, type Gesto, type NombreGesto } from './gestos-robot';
import { montarRobot, PLACAS, type Robot } from './robot';
import { Sigilo, type Presa } from './sigilo';
import { Soldado, TALLA } from './soldado';
import { DURA } from './deshacer';
import { deshace as deshaceSuena } from './sonido';
import * as sonido from './sonido';
import type { Plan } from './escuadra-tipos';
import { Tiros } from './tiros';

const RADIO = 0.34;
const VIDA = 70;
/** Desde este daño un golpe es fuerte; y con menos de esta parte de su vida, un golpe fuerte le arranca algo. */
const FUERTE = 22;
const TULLE = 0.7;
/** Lo que andan y corren de verdad sus gestos, en metros por segundo. */
const ANDA = { patrulla: 1.15 * TALLA, corre: 4.3 * TALLA, cojea: 0.42 * TALLA, arrastra: 0.5 * TALLA };
const VA = { patrulla: 1.15, acude: 3.6, busca: 2.4, cojo: 0.9, rastrero: 0.55 };
/** Las balas: lo que quita cada una, lo que se abren (radianes), lo deprisa que le siguen la puntería y desde qué lejos disparan. */
const BALA = { dano: 1.5, abre: 0.035, sigue: 5, lejos: 18 };
/** El golpe con el arma y el puñetazo: desde dónde se lanzan, hasta dónde dan, cuándo y lo que quitan. */
const CULATA = { desde: 1.7, da: 1.75, en: 0.43, dano: 12, empuje: 4.5, espera: 2.2 };
const PUNO = { desde: 1.6, en: 1.85, empieza: 1.25, dano: 9, empuje: 3.5 };
/** Peleando en grupo: cada cuánto se recolocan, cuántos disparan a la vez y lo que esperan entre uno y otro. */
const GRUPO = { recoloca: 2.6, aLaVez: 2, entre: 0.9, avisa: 0.5 };
/** Si él se va así de lejos de la pérgola y ninguno lo ve en este rato, vuelven a su ronda. */
const VUELVEN = { lejos: 38, tras: 14 };
/** Cada estrategia: dónde se pone el que lleva la parte activa y dónde los otros dos (distancia al jugador y ángulo desde el primero). */
const CERCOS: Partial<Record<Plan, { activo: [number, number]; otros: [number, number][] }>> = {
  pinza: { activo: [7, 0], otros: [[7, 2.2], [7, -2.2]] },
  emboscada: { activo: [9, 0], otros: [[5, 2.8], [6, -2.6]] },
  cubrir: { activo: [0, 0], otros: [[10, 0.9], [10, -0.9]] },
  presionar: { activo: [0, 0], otros: [[3, 2.1], [3, -2.1]] },
  reagrupar: { activo: [11, 0], otros: [[11, 0.3], [11, -0.3]] },
};
/** Vencido: lo que quedan las piezas en el suelo antes de deshacerse. */
const QUEDAN = 4;
/** Más lejos que esto del jugador, ni se dibujan. */
const SE_VEN = 75;
/** Sus rondas por la plaza de la pérgola: metros de calle y metros a un lado del centro. */
const RONDAS = [
  [[133, 7.5], [146, 8.5], [159, 7]],
  [[158, -7.5], [145, -8.5], [132, -7]],
  [[160, -5], [162, 0], [160, 5]],
] as const;

type Tullido = 'cojo' | 'rastrero' | 'manco' | 'ciego';
const CORTA: Record<Tullido, NombreGesto> = { cojo: 'cojea', rastrero: 'arrastra', manco: 'sinBrazo', ciego: 'ciego' };

const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const vc = new THREE.Vector3();
const dura = (n: NombreGesto) => (GESTOS_ROBOT[n] as Gesto).dura;

export class Patrullero extends Enemigo {
  soldado?: Soldado;
  /** Lo que le han arrancado que le cambia la forma de pelear. */
  tullido?: Tullido;
  /** Lo que le queda sin poder hacer nada, encajando un golpe. */
  private encaja = 0;
  private sacude = 0;
  private muerto = 0;
  private pausaTiro = 0;
  /** Por dónde va su ronda, en qué sentido y lo que le queda parado. */
  private punto = 0;
  private sentidoRonda = 1;
  private parado = 0;
  private atascado = 0;
  private rodea = 1;
  /** Dónde apunta: el pecho del jugador, con retraso. */
  private readonly mira = new THREE.Vector3();
  /** Su sitio en el cerco, y si no dispara hasta llegar a él. */
  sitio?: { x: number; z: number };
  aguarda = false;
  alHerir?: (dano: number, empuje: number, quien: Patrullero) => void;
  alDisparo?: (boca: THREE.Vector3, rumbo: THREE.Vector3) => void;
  alChispa?: (sitio: THREE.Vector3, rumbo: THREE.Vector3, cuantas: number) => void;
  private jugador = new THREE.Vector3();

  constructor(
    bloques: readonly Bloque[],
    private readonly ronda: readonly (readonly [number, number])[],
  ) {
    super(bloques);
    this.muneco.grupo.removeFromParent();
    // Con esto crece también lo que se le puede dar (combate.ts).
    this.grupo.scale.setScalar(TALLA);
    this.sabe = false;
  }

  /** Baja a su cuerpo. */
  poner(soldado: Soldado) {
    this.soldado = soldado;
    soldado.clavado = true;
    soldado.alTirar = (boca, rumbo) => this.tirar(boca, rumbo);
    soldado.alChispa = (s, r, k) => this.alChispa?.(s, r, Math.round(k * 24));
    soldado.robot.visible = false;
  }

  get robot(): Robot | undefined {
    return this.soldado?.robot;
  }

  /** Vuelve entero al principio de su ronda. */
  formar() {
    const [s, lado] = this.ronda[0];
    const { x, z } = enCalle(s, lado);
    const sigue = enCalle(this.ronda[1][0], this.ronda[1][1]);
    this.reiniciar(x, z, Math.atan2(sigue.x - x, sigue.z - z), VIDA);
    this.colocar(x, z, this.grupo.rotation.y);
    this.sabe = this.ve = false;
    this.tranquilo = true;
    this.tullido = undefined;
    this.encaja = this.sacude = this.muerto = this.pausaTiro = this.parado = this.atascado = 0;
    this.punto = 1;
    this.sentidoRonda = 1;
    this.sitio = undefined;
    const { soldado } = this;
    if (!soldado) return this.retirar();
    soldado.robot.position.copy(this.grupo.position);
    soldado.robot.rotation.y = this.grupo.rotation.y;
    soldado.robot.visible = soldado.robot.sueltos.visible = true;
    soldado.reponer();
  }

  override retirar() {
    super.retirar();
    const { robot } = this;
    if (robot) robot.visible = robot.sueltos.visible = false;
  }

  // --- Lo que ven los demás.

  override get golpeable() {
    return this.vida > 0 && this.estado !== 'fuera' && this.estado !== 'sujeto';
  }

  override get despierto() {
    return this.vida > 0 && this.estado !== 'sujeto' && this.estado !== 'fuera';
  }

  override get desprevenido() {
    return !this.sabe && this.aCiegas > 1 && this.estado === 'pie';
  }

  override get conBarra() {
    return this.sabe || this.vida < this.vidaMaxima;
  }

  override get tajo() {
    return undefined;
  }

  override get cortando() {
    return false;
  }

  override get chocable() {
    return false;
  }

  override get tendido() {
    return undefined;
  }

  override get mordible() {
    return this.vida > 0 && this.enPie && this.sabe;
  }

  override get aferrable() {
    return false;
  }

  override filo(base: THREE.Vector3, punta: THREE.Vector3) {
    base.copy(this.grupo.position).y += 1;
    punta.copy(base);
  }

  override hoja(base: THREE.Vector3, punta: THREE.Vector3) {
    this.filo(base, punta);
  }

  override get roce() {
    return undefined;
  }

  override esquivar() {
    return false;
  }

  override amenaza(sitio: THREE.Vector3, distancia: number) {
    const s = this.soldado;
    return !!s && this.estado === 'ataca' && s.gesto === 'culatazo' && s.tiempo > CULATA.en - 0.16 && s.tiempo < CULATA.en + 0.05 && this.grupo.position.distanceTo(sitio) < Math.min(distancia, 2.4);
  }

  /** Le han esquivado el golpe en el último instante: se queda descolocado. */
  override venderse(_dura: number) {
    this.pausaTiro = 3;
    this.encaja = 1.6;
    this.pasar('roto');
  }

  // --- Lo que le hacen.

  override golpear({ direccion, empuje, dano, derriba, aparta, rompe }: Golpe): undefined {
    const s = this.soldado;
    if (!s || this.vida <= 0) return undefined;
    const fuerte = derriba || aparta === true || rompe === true || dano >= FUERTE;
    this.vida = Math.max(0, this.vida - dano);
    this.alDanar?.(dano, direccion);
    this.sacude = 1;
    this.velocidad.copy(direccion).multiplyScalar(Math.min(empuje, fuerte ? 3 : 1.2));
    sonido.metal(fuerte);
    this.saltarPlacas(direccion, fuerte ? 2 : 1);
    if (this.vida === 0) return void this.morir();
    if (fuerte && !this.tullido && this.vida < this.vidaMaxima * TULLE) return void this.tullir(direccion);
    // Sin una pierna ya no tiene postura con la que encajarlo: se sacude y sigue.
    if (this.tullido) return undefined;
    // Con la ráfaga ya saliendo, un golpe flojo no la corta.
    if (!fuerte && this.estado === 'ataca' && s.gesto === 'dispara' && s.tiempo > 0.5) return undefined;
    const cual: NombreGesto = fuerte ? 'golpeFuerte' : 'golpe';
    this.mover(cual);
    this.encaja = dura(cual) * (fuerte ? 0.75 : 0.6);
    this.pasar('roto');
    return undefined;
  }

  /** Saltan las placas que mira hacia donde le han dado. */
  private saltarPlacas(direccion: THREE.Vector3, cuantas: number) {
    const r = this.robot!;
    r.updateWorldMatrix(true, true);
    const puestas = PLACAS.filter((p) => r.tiene(p)).map((p) => {
      const sitio = r.huesos.get(p)!.getWorldPosition(new THREE.Vector3());
      return { p, sitio, nota: (sitio.x - this.grupo.position.x) * direccion.x + (sitio.z - this.grupo.position.z) * direccion.z + Math.random() * 0.25 };
    });
    puestas.sort((a, b) => a.nota - b.nota);
    for (const { p, sitio } of puestas.slice(0, cuantas)) {
      const vuela = new THREE.Vector3(direccion.x * 2 + Math.random() - 0.5, 1.5 + Math.random() * 1.5, direccion.z * 2 + Math.random() - 0.5);
      r.romper(p, vuela, va.set(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7).clone());
      this.alChispa?.(sitio, vuela.clone().normalize(), 9);
    }
  }

  private tullir(direccion: THREE.Vector3) {
    const dado = Math.random();
    this.tullido = dado < 0.32 ? 'cojo' : dado < 0.55 ? 'rastrero' : dado < 0.88 ? 'manco' : 'ciego';
    const cual = CORTA[this.tullido];
    this.mover(cual);
    this.encaja = dura(cual);
    this.pasar('roto');
    this.velocidad.copy(direccion).multiplyScalar(1);
    sonido.averia();
  }

  /** Cae para no levantarse. */
  private morir() {
    const s = this.soldado!;
    this.vida = 0;
    this.muerto = 0;
    // Quien ya va cojo o a rastras no tiene cómo caer de rodillas: se desarma donde está.
    if (this.tullido === 'cojo' || this.tullido === 'rastrero') {
      for (const p of ['cabeza', 'brazo_i', 'brazo_d', 'cintura', 'muslo_i', 'pierna_i', 'pelvis'] as const) {
        s.robot.romper(p, new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5), new THREE.Vector3(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 4 - 2));
      }
    } else this.mover('muerte');
    this.pasar('suelo');
    sonido.apagado();
  }

  override sujetar() {
    this.velocidad.set(0, 0, 0);
    this.mover('guardia');
    this.pasar('sujeto');
  }

  override colgar(x: number, z: number, giro: number) {
    if (this.estado !== 'sujeto') return;
    this.grupo.position.x = x;
    this.grupo.position.z = z;
    this.grupo.rotation.y = giro;
  }

  /** Por la espalda se le corta la cabeza, sin ruido. */
  override rematar() {
    const antes = this.vida;
    this.vida = 0;
    this.muerto = 0;
    this.alDanar?.(antes);
    this.mover('muerteEspalda');
  }

  override soltarse() {
    if (this.estado !== 'sujeto') return;
    if (this.vida === 0) return this.pasar('suelo');
    this.pasar('pie');
  }

  override morder(dano: number, direccion: THREE.Vector3) {
    if (this.vida <= dano) return void this.golpear({ direccion, corte: direccion, empuje: 1, dano, derriba: false });
    this.vida -= dano;
    this.alDanar?.(dano, direccion);
    this.sacude = 0.6;
    this.pausaTiro = Math.max(this.pausaTiro, 0.6);
  }

  override vibrar(dt: number) {
    this.sacude = Math.max(0, this.sacude - dt / 0.14);
  }

  override despejar(camara: THREE.Vector3, tapa = 1.6) {
    const { robot } = this;
    if (!robot || this.estado === 'fuera') return;
    const { x, y, z } = this.grupo.position;
    const alto = THREE.MathUtils.clamp(camara.y, y, y + 1.8);
    robot.visible = Math.hypot(camara.x - x, camara.y - alto, camara.z - z) > tapa && this.grupo.position.distanceTo(this.jugador) < SE_VEN;
    robot.sueltos.visible = this.grupo.position.distanceTo(this.jugador) < SE_VEN;
  }

  // --- Lo que hace.

  override actualizar(jugador: THREE.Vector3, pelea: boolean, _turno: boolean, dt: number) {
    const s = this.soldado;
    this.jugador.copy(jugador);
    if (!s || this.estado === 'fuera') return;
    this.aCiegas = this.sabe ? 0 : this.aCiegas + dt;
    this.pausaTiro -= dt;
    const pecho = vc.copy(jugador).setY(jugador.y + 1.1);
    this.mira.lerp(pecho, this.mira.distanceToSquared(pecho) > 16 ? 1 : 1 - Math.exp(-BALA.sigue * dt));
    const { position } = this.grupo;
    const antes = s.tiempo;
    const [x, z] = [position.x, position.z];
    let quiere = 0;

    if (this.estado === 'suelo') {
      this.muerto += dt;
      this.frenar(5, dt);
      const deshace = this.muerto - QUEDAN;
      if (deshace > 0) {
        if (deshace - dt <= 0) deshaceSuena(0.4);
        s.robot.deshacer(deshace, position.y);
        if (deshace > DURA) return this.retirar();
      }
    } else if (this.estado === 'roto') {
      this.frenar(5, dt);
      this.encaja -= dt;
      if (this.tullido === 'manco' && s.gesto === 'sinBrazo') this.pegar(antes, s.tiempo + dt, PUNO, pelea);
      if (this.encaja <= 0) {
        // Sin cabeza, cuando acaba de dar palos de ciego, se apaga.
        if (this.tullido === 'ciego') this.morir();
        else this.pasar('pie');
      }
    } else if (this.estado === 'ataca') {
      this.frenar(8, dt);
      const dx = jugador.x - position.x, dz = jugador.z - position.z;
      if (s.gesto === 'dispara') this.encarar(Math.atan2(dx, dz), 5, dt);
      else if (s.tiempo < 0.2) this.encarar(Math.atan2(dx, dz), 12, dt);
      if (s.gesto === 'culatazo') this.pegar(antes, s.tiempo + dt, CULATA, pelea);
      if (s.gesto === 'sinBrazo') this.pegar(antes, s.tiempo + dt, PUNO, pelea);
      if (s.tiempo >= (s.gesto === 'alarma' ? dura('alarma') : dura(s.gesto))) this.pasar('pie');
    } else if (this.estado === 'pie') quiere = this.moverse(jugador, pelea, dt);

    if (this.estado !== 'sujeto') desplazar(this.bloques, position, this.velocidad.x * dt, this.velocidad.z * dt, RADIO);
    if (this.estado !== 'suelo') position.y = THREE.MathUtils.damp(position.y, alturaSuelo(this.bloques, { x: position.x, y: position.y + 0.3, z: position.z }), 15, dt);
    const anda = dt > 0 ? Math.hypot(position.x - x, position.z - z) / dt : 0;
    if (this.estado === 'pie') {
      this.caminar(anda, quiere);
      // Si quiere andar y no avanza, prueba por un lado.
      if (quiere > 0.5 && anda < quiere * 0.35) {
        this.atascado = 0.8;
        this.rodea = Math.random() < 0.5 ? 1 : -1;
      }
    }
    const { robot } = s;
    robot.position.x = position.x + (this.sacude > 0 ? (Math.random() - 0.5) * 0.06 * this.sacude : 0);
    robot.position.z = position.z;
    if (this.estado !== 'suelo') robot.position.y = position.y;
    robot.rotation.y = this.grupo.rotation.y;
    // Agarrado por la espalda se queda clavado hasta que le cortan.
    if (this.estado === 'sujeto' && this.vida > 0) s.ritmo = 0;
    else if (this.estado !== 'pie') s.ritmo = 1;
    s.actualizar(dt, (px, pz) => alturaSuelo(this.bloques, { x: px, y: position.y + 0.3, z: pz }));
    this.apartar(0, 0);
  }

  /** Pone el gesto, y corre el sitio lo que se hubiera movido con el anterior. */
  private mover(nombre: NombreGesto) {
    const s = this.soldado!;
    const { position } = this.grupo;
    const r = s.robot;
    r.position.copy(position);
    r.rotation.y = this.grupo.rotation.y;
    s.hacer(nombre);
    s.ritmo = 1;
    const [dx, dz] = [r.position.x - position.x, r.position.z - position.z];
    if (dx || dz) desplazar(this.bloques, position, dx, dz, RADIO);
  }

  /** El gesto de andar que toca a la velocidad a la que va. */
  private caminar(anda: number, quiere: number) {
    const s = this.soldado!;
    let cual: NombreGesto = 'guardia';
    let ritmo = 1;
    const v = quiere > 0.1 ? anda : 0;
    if (this.tullido === 'cojo') [cual, ritmo] = ['cojeando', v / ANDA.cojea];
    else if (this.tullido === 'rastrero') [cual, ritmo] = ['arrastrando', v / ANDA.arrastra];
    else if (v > (s.gesto === 'corre' ? 1.8 : 2.4)) [cual, ritmo] = ['corre', v / ANDA.corre];
    else if (v > 0.25) [cual, ritmo] = ['patrulla', v / ANDA.patrulla];
    if (s.gesto !== cual) this.mover(cual);
    s.ritmo = THREE.MathUtils.clamp(ritmo, 0, 2.5);
  }

  /** Decide a dónde va; devuelve a qué velocidad quiere ir. */
  private moverse(jugador: THREE.Vector3, pelea: boolean, dt: number) {
    const { position } = this.grupo;
    const dx = jugador.x - position.x, dz = jugador.z - position.z;
    const lejos = Math.hypot(dx, dz);
    const corre = this.tullido === 'cojo' ? VA.cojo : this.tullido === 'rastrero' ? VA.rastrero : VA.acude;
    const ir = (a: { x: number; z: number }, v: number) => {
      const ruta = camino(position, a);
      let rumbo = Math.atan2(ruta.x - position.x, ruta.z - position.z);
      if ((this.atascado -= dt) > 0) rumbo += this.rodea * 1.35;
      const va = ruta.queda < 0.3 ? 0 : Math.min(v, ruta.queda * 3);
      const suave = 1 - Math.exp(-7 * dt);
      this.velocidad.x += (Math.sin(rumbo) * va - this.velocidad.x) * suave;
      this.velocidad.z += (Math.cos(rumbo) * va - this.velocidad.z) * suave;
      if (va > 0.1) this.encarar(rumbo, 6, dt);
      return va;
    };
    const quieto = (hacia?: { x: number; z: number }, prisa = 6) => {
      this.frenar(8, dt);
      if (hacia) this.encarar(Math.atan2(hacia.x - position.x, hacia.z - position.z), prisa, dt);
      return 0;
    };

    if (this.tranquilo) {
      if ((this.parado -= dt) > 0) return quieto();
      const [s, lado] = this.ronda[this.punto];
      const meta = enCalle(s, lado);
      if (Math.hypot(meta.x - position.x, meta.z - position.z) < 0.6) {
        if (this.punto === 0 || this.punto === this.ronda.length - 1) {
          this.sentidoRonda *= -1;
          this.parado = 2 + Math.random() * 3;
        }
        this.punto = THREE.MathUtils.clamp(this.punto + this.sentidoRonda, 0, this.ronda.length - 1);
        return quieto();
      }
      return ir(meta, VA.patrulla);
    }
    if (!pelea) return quieto(jugador);

    if (!this.sabe) {
      const { rastro } = this;
      if (!rastro || rastro.quieto || rastro.llegado) return quieto(rastro?.sitio, 5);
      rastro.llegado = camino(position, rastro.sitio).queda < 0.7;
      return ir(rastro.sitio, Math.min(corre, rastro.deprisa ? VA.acude : VA.busca));
    }

    const armado = this.tullido === undefined;
    const aLaVista = this.ve && seVen(position, jugador);
    if (this.pausaTiro <= 0 && aLaVista && Math.abs(jugador.y - position.y) < 0.8) {
      if (armado && lejos < CULATA.desde) {
        this.lanzar('culatazo', CULATA.espera);
        return 0;
      }
      if (this.tullido === 'manco' && lejos < PUNO.desde) {
        this.lanzar('sinBrazo', CULATA.espera);
        this.soldado!.tiempo = PUNO.empieza;
        return 0;
      }
    }
    // Manco, a rastras o cojo, se le echa encima; entero, va a su sitio del cerco.
    if (!armado) return lejos < 1.2 ? quieto(jugador) : ir(jugador, corre);
    const meta = this.sitio ?? jugador;
    const enSitio = Math.hypot(meta.x - position.x, meta.z - position.z) < 1;
    if (!aLaVista) return ir(this.sitio && !enSitio ? this.sitio : this.pista, corre);
    return enSitio ? quieto(jugador, 8) : ir(meta, corre);
  }

  private lanzar(nombre: NombreGesto, espera: number) {
    this.mover(nombre);
    this.pausaTiro = espera + Math.random();
    this.ataques++;
    this.velocidad.set(0, 0, 0);
    this.pasar('ataca');
  }

  /** Puede abrir fuego: entero, a tiro y viéndolo. */
  get listoParaTirar() {
    const p = this.grupo.position;
    return this.estado === 'pie' && this.sabe && this.ve && !this.tullido && this.pausaTiro <= 0 && !(this.aguarda && this.sitio && Math.hypot(this.sitio.x - p.x, this.sitio.z - p.z) > 1.5) && p.distanceTo(this.jugador) < BALA.lejos && p.distanceTo(this.jugador) > CULATA.desde && seVen(p, this.jugador);
  }

  /** Da una orden señalando, si está parado. */
  senalar() {
    if (this.velocidad.lengthSq() < 0.5) this.avisar();
  }

  disparar() {
    this.lanzar('dispara', 2.2);
  }

  /** Lo ha descubierto: se clava y lo señala. */
  avisar() {
    if (this.estado !== 'pie' || this.tullido) return;
    this.lanzar('alarma', 0.5);
    this.encarar(Math.atan2(this.jugador.x - this.grupo.position.x, this.jugador.z - this.grupo.position.z), 30, 1);
    sonido.servo();
  }

  /** El golpe con el arma o el puñetazo, cuando llega a su momento. */
  private pegar(antes: number, ahora: number, golpe: { en: number; dano: number; empuje: number }, pelea: boolean) {
    if (!pelea || !(antes < golpe.en && ahora >= golpe.en)) return;
    const { position, rotation } = this.grupo;
    const [dx, dz] = [this.jugador.x - position.x, this.jugador.z - position.z];
    const lejos = Math.hypot(dx, dz);
    if (lejos > CULATA.da || Math.abs(this.jugador.y - position.y) > 0.8) return;
    if (lejos > 0.3 && (dx * Math.sin(rotation.y) + dz * Math.cos(rotation.y)) / lejos < 0.4) return;
    this.alHerir?.(golpe.dano, golpe.empuje, this);
  }

  private tirar(boca: THREE.Vector3, suyo: THREE.Vector3) {
    const rumbo = va.copy(this.mira).sub(boca).normalize();
    // El que está ciego, o de espaldas, tira por donde apunta el arma.
    if (this.tullido === 'ciego' || rumbo.dot(suyo) < 0.7) rumbo.copy(suyo);
    const abre = () => (Math.random() - 0.5) * BALA.abre * 2;
    rumbo.x += abre();
    rumbo.y += abre();
    rumbo.z += abre();
    rumbo.normalize();
    const pared = libreHastaPared(boca, rumbo.x, rumbo.z, 40, 0);
    let lejos = Math.min(pared, distanciaLibre(this.bloques.filter((b) => !b.dejaVer), boca, rumbo, 40, 0));
    const fin = vb.copy(boca).addScaledVector(rumbo, lejos);
    const pies = this.jugador;
    const punto = new THREE.Vector3();
    const da = separacion(boca, fin, pies.clone().setY(pies.y + 0.3), pies.clone().setY(pies.y + 1.55), punto) < 0.24;
    if (da) lejos = punto.distanceTo(boca);
    this.alDisparo?.(boca, rumbo.clone().multiplyScalar(lejos));
    if (da) this.alHerir?.(BALA.dano, 0, this);
    sonido.tiro(Math.max(0, 1 - boca.distanceTo(pies) / 30));
  }
}

/** Los tres, como grupo. */
export class Patrulla {
  readonly todos: readonly Patrullero[];
  readonly sigilo: Sigilo;
  readonly tiros = new Tiros((sitio, rumbo) => this.alImpactar?.(sitio, va.copy(rumbo).negate().clone()));
  alImpactar?: (sitio: THREE.Vector3, rumbo: THREE.Vector3) => void;
  /** Alguno ha dado la alarma. */
  alerta = false;
  private recoloca = 0;
  private relevo = 0;
  private perdido = 0;
  private aviso?: number;
  /** La estrategia que llevan, y cuál de ellos hace la parte activa: lo decide su cabeza (escuadra.ts). */
  plan: Plan = 'pinza';
  private avanza = 0;
  private readonly plaza = enCalle(146, 0);

  constructor(bloques: readonly Bloque[]) {
    this.todos = RONDAS.map((r) => new Patrullero(bloques, r));
    this.sigilo = new Sigilo(this.todos, bloques);
    this.sigilo.alDescubrir = (quien) => this.descubrir(quien as Patrullero);
    for (const p of this.todos) p.alDisparo = (boca, tramo) => this.tiros.tirar(boca, tramo, tramo.length());
  }

  /** Baja el modelo. Sin él, no salen. */
  async cargar(url: string) {
    const modelo = await montarRobot(await bajar(url));
    for (const p of this.todos) p.poner(new Soldado(modelo));
  }

  /** Lo que va a la escena. */
  get figuras(): THREE.Object3D[] {
    return [this.tiros, ...this.todos.flatMap((p) => (p.robot ? [p.robot, p.robot.sueltos] : []))];
  }

  /** Pelean con él. */
  get peleando() {
    return this.alerta && this.todos.some((p) => p.vida > 0 && p.sabe);
  }

  reiniciar() {
    this.alerta = false;
    this.aviso = undefined;
    this.recoloca = this.relevo = this.perdido = 0;
    this.plan = 'pinza';
    this.avanza = 0;
    for (const p of this.todos) p.formar();
  }

  ordenar(plan: Plan, avanza: number) {
    if (plan === this.plan && avanza === this.avanza) return;
    this.plan = plan;
    this.avanza = avanza;
    this.recoloca = 0;
  }

  private descubrir(quien: Patrullero) {
    if (this.alerta) return;
    this.alerta = true;
    quien.avisar();
    this.aviso = GRUPO.avisa;
  }

  actualizar(jugador: THREE.Vector3, presa: Presa | undefined, pelea: boolean, dt: number) {
    const vivos = this.todos.filter((p) => p.vida > 0);
    if (presa && pelea && vivos.length) {
      this.sigilo.actualizar(jugador, presa, undefined, dt);
      if (this.aviso !== undefined && (this.aviso -= dt) <= 0) {
        this.aviso = undefined;
        for (const p of vivos) if (!p.sabe) this.sigilo.sentir(p, jugador);
      }
      // Aunque sea un golpe lo que lo ha descubierto, es una alarma.
      if (!this.alerta && vivos.some((p) => p.sabe)) this.descubrir(vivos.find((p) => p.sabe)!);
      this.cercar(vivos, jugador, dt);
      this.volver(vivos, jugador, dt);
    }
    for (const p of this.todos) p.actualizar(jugador, pelea, false, dt);
  }

  /** Uno lo fija de frente y los otros se le van a los lados, por la espalda. */
  private cercar(vivos: readonly Patrullero[], jugador: THREE.Vector3, dt: number) {
    const saben = vivos.filter((p) => p.sabe);
    this.relevo -= dt;
    if (!saben.length) return;
    if ((this.recoloca -= dt) <= 0) {
      this.recoloca = GRUPO.recoloca;
      const lejos = (p: Patrullero) => p.grupo.position.distanceTo(jugador);
      const { activo, otros } = CERCOS[this.plan] ?? CERCOS.pinza!;
      const elegido = this.todos[this.avanza];
      const primero = saben.includes(elegido) ? elegido : [...saben].sort((a, b) => lejos(a) - lejos(b))[0];
      const base = Math.atan2(primero.grupo.position.x - jugador.x, primero.grupo.position.z - jugador.z);
      const sitio = ([radio, angulo]: [number, number]) => {
        const a = base + angulo + (Math.random() - 0.5) * 0.4;
        const s = { x: jugador.x, z: jugador.z };
        llevar(s, Math.sin(a) * radio, Math.cos(a) * radio, RADIO + 0.3);
        return s;
      };
      primero.sitio = sitio(activo);
      primero.aguarda = false;
      const libres = saben.filter((p) => p !== primero);
      // A cada uno, el hueco que le quede más a mano.
      for (const h of otros.map(sitio)) {
        const lejosDe = (p: Patrullero) => Math.hypot(p.grupo.position.x - h.x, p.grupo.position.z - h.z);
        libres.sort((a, b) => lejosDe(a) - lejosDe(b));
        const p = libres.shift();
        if (!p) break;
        p.sitio = h;
        p.aguarda = this.plan === 'emboscada';
      }
    }
    const tirando = vivos.filter((p) => p.estado === 'ataca' && p.soldado?.gesto === 'dispara').length;
    if (this.relevo > 0 || tirando >= GRUPO.aLaVez) return;
    const listos = saben.filter((p) => p.listoParaTirar);
    if (!listos.length) return;
    listos[Math.floor(Math.random() * listos.length)].disparar();
    this.relevo = GRUPO.entre;
  }

  /** Si se ha ido y lo han perdido, cada uno a su ronda. */
  private volver(vivos: readonly Patrullero[], jugador: THREE.Vector3, dt: number) {
    const fuera = this.alerta && !vivos.some((p) => p.sabe) && Math.hypot(jugador.x - this.plaza.x, jugador.z - this.plaza.z) > VUELVEN.lejos;
    this.perdido = fuera ? this.perdido + dt : 0;
    if (this.perdido < VUELVEN.tras) return;
    this.alerta = false;
    this.perdido = 0;
    for (const p of vivos) {
      p.tranquilo = true;
      p.rastro = p.sitio = undefined;
    }
  }

  dibujar(camara: THREE.Camera, dt: number) {
    this.tiros.actualizar(camara, dt);
  }
}
