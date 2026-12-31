import * as THREE from 'three/webgpu';
import { seVen, tocaPared } from './calle';
import { alturaSuelo, dentroDeBloque, desplazar, ESCALON, type Bloque } from './colisiones';
import type { Enemigo } from './enemigo';
import type { Jugador } from './jugador';
import type { Ladrido } from './ladridos';
import { Perro, type PosturaPerro } from './perro';

const { damp, clamp, lerp } = THREE.MathUtils;

const RADIO = 0.17;
const GRAVEDAD = 22;
/** Lo más que corre: algo más que el protagonista, para alcanzarlo; y más si se ha quedado lejos. */
const CORRE = { cerca: 10, lejos: 12.5 };
/** Dónde va, desde el protagonista: metros a un lado y hacia delante, andando, corriendo y peleando él. */
const PUESTO = { anda: [0.74, 0.12], corre: [0.95, 0.15], pelea: [1.7, -0.5] };
/** Peleando ronda a su presa: a cuántos metros, y a qué lado de ella respecto al protagonista (en radianes). Más lejos que `suelta` de él, vuelve. */
const RONDA = { metros: 2.3, lado: 1.9, suelta: 9 };
/** Segundos entre un ataque y otro, y entre dos saltos a la cara. */
const DESCANSO = [6, 9];
const ENTRE_CARAS = 20;
/** Al tobillo: velocidad, a qué distancia del otro se planta, lo que dura el mordisco, y lo que como mucho tarda en llegar. */
const TOBILLO = { corre: 9, metros: 0.43, dura: 0.45, tarda: 1.5, dano: 5 };
/** A la cara: desde qué distancias salta, lo que se encoge antes, lo que cuelga, las veces que se la quitan de un manotazo, y cada mordisco: cuándo y cuánto daño. */
const CARA = { desde: 1.1, hasta: 3.4, agazapa: 0.2, cuelga: 1.05, manotazo: 0.35, muerde: [[0, 4], [0.38, 3], [0.74, 3]] };
/** Dónde queda la cara del otro desde sus patas, colgado: más arriba y más adelante. */
const BOCA = { alto: 0.41, delante: 0.05 };
/** Si le dan: segundos que se quita de en medio, a cuántos metros por detrás de él, y los que luego no le pueden volver a dar. */
const HUIDA = { dura: 3.4, metros: 2.8, respiro: 2 };
/** Ladra al empezar la pelea y de vez en cuando mientras ronda: de cuántos a cuántos segundos. Y avisa si a él le van a dar por la espalda. */
const LADRA = { cada: [3.5, 7.5], avisa: 4, alcance: 4 };
/** Tras el chillido, segundos hasta que gime. */
const GIME = 0.75;
/** Entre las piernas, agachados: cuánto asoma por delante, y desde qué cerca se cuela. */
const DEBAJO = { delante: 0.1, cerca: 0.6 };
/** Quieto: se para a menos de `llega` y no se vuelve a mover hasta `sale`. */
const HOLGURA = { llega: 0.3, sale: 0.95 };
/** Lo más alto que salta, y lo deprisa que va en el salto. */
const SALTA = { alto: 1.5, rapidez: [4.4, 8.5], sobra: 0.28 };
/** Migas: cada cuántos metros guarda por dónde ha pasado él, y cuántas. */
const MIGAS = { cada: 0.45, cuantas: 90 };
/** Si se queda atascado estos segundos, o tan lejos, aparece por detrás a estos metros. */
const PERDIDO = { segundos: 4, metros: 30, detras: 7 };

/** Lo que hace cuando él se para: de qué a qué, y cuántos segundos. */
type Rato = 'pie' | 'sentado' | 'rasca' | 'husmea' | 'tumbado' | 'sacude';
const RATOS: Record<Rato, { dura: readonly [number, number]; luego: readonly Rato[] }> = {
  pie: { dura: [0.8, 1.6], luego: ['sentado', 'sentado', 'husmea'] },
  husmea: { dura: [1.6, 2.8], luego: ['sentado', 'pie'] },
  sentado: { dura: [3, 6.5], luego: ['rasca', 'tumbado', 'sentado', 'sacude'] },
  rasca: { dura: [1.3, 2], luego: ['sentado'] },
  tumbado: { dura: [6, 12], luego: ['sentado', 'sacude'] },
  sacude: { dura: [0.75, 0.75], luego: ['pie'] },
};
const POSTURAS = ['sigilo', 'sentado', 'tumbado', 'rasca', 'husmea', 'sacude', 'alerta', 'muerde', 'cuelga', 'agazapa', 'miedo'] as const;

const enCorto = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Sofi, el perro del protagonista: va siempre a su lado y, agachados, entre sus piernas. Pelea por su cuenta. No puede morir. */
export class Sofi {
  readonly grupo = new THREE.Group();
  private readonly perro = new Perro();
  /** Cuando ya tiene su cuerpo. */
  readonly lista = new URLSearchParams(location.search).has('muneco') ? Promise.resolve() : this.perro.encarnar(`${import.meta.env.BASE_URL}modelos/sofi.glb`);

  /** Lo que se ve; se separa del grupo para suavizar los escalones. */
  private readonly escalon = new THREE.Group();
  private readonly meta = new THREE.Vector3();
  private readonly va = new THREE.Vector3();
  private readonly suyo = new THREE.Vector3();
  private readonly antes = new THREE.Vector3();
  private readonly frente = new THREE.Vector3();
  private migas: THREE.Vector3[] = [];
  private lado = 1;
  private rapidez = 0;
  /** La velocidad que lleva cogida: arranca y frena antes que él. */
  private brio = 0;
  private subida = 0;
  private enSuelo = true;
  /** Hacia dónde y a qué velocidad va en el salto. */
  private readonly vuelo = new THREE.Vector3();
  private parado = false;
  private atascado = 0;
  private volaba = false;
  private brinca = 0;
  private rato: Rato = 'pie';
  /** En la entrada hace lo que se le dice, sin moverse del sitio. */
  actua?: { anda: number; rasca: number; contento: number; mira: readonly [number, number]; ladea: number };
  private queda = 1;
  private ladea = 0;
  private readonly peso = { sigilo: 0, sentado: 0, tumbado: 0, rasca: 0, husmea: 0, sacude: 0, alerta: 0, muerde: 0, cuelga: 0, agazapa: 0, miedo: 0 };
  /** Lo que está haciendo en la pelea, cuánto lleva, y a quién. */
  private lance: 'nada' | 'entra' | 'muerde' | 'agazapa' | 'salta' | 'cuelga' | 'huye' = 'nada';
  private reloj = 0;
  private presa?: Enemigo;
  private mordiscos = 0;
  private descanso = 1;
  private hastaCara = 2;
  private intocable = 0;
  /** Segundos hasta el próximo ladrido, hasta que pueda volver a avisar, y hasta que gima. */
  private calla = 0;
  private sinAvisar = 0;
  private gemido = 0;
  private peleaba = false;
  /** Va por el aire mirando hacia atrás. */
  private deEspaldas = false;
  private readonly desde = new THREE.Vector3();
  private readonly rostro = new THREE.Vector3();
  private readonly rumbo = new THREE.Vector3();
  /** Muerde: a quién, cuánto, hacia dónde, si es en la cara, y dónde. */
  alMorder?: (quien: Enemigo, dano: number, direccion: THREE.Vector3, cara: boolean, sitio: THREE.Vector3) => void;
  /** Ladra, gruñe, chilla o gime. */
  alSonar?: (cual: Ladrido) => void;

  constructor(
    private readonly bloques: readonly Bloque[],
    private readonly jugador: Jugador,
    private readonly enemigos: readonly Enemigo[],
  ) {
    this.lista.catch(() => {}); // Lo cuenta main.ts, que es quien la espera.
    this.escalon.add(this.perro.grupo);
    this.grupo.add(this.escalon);
    this.reiniciar();
  }

  reiniciar() {
    const { position, rotation } = this.jugador.grupo;
    this.lado = 1;
    this.antes.copy(position);
    this.suyo.set(0, 0, 0);
    this.migas = [];
    this.lance = 'nada';
    this.presa = undefined;
    this.descanso = 1;
    this.hastaCara = 2;
    this.intocable = this.calla = this.sinAvisar = this.gemido = 0;
    this.peleaba = false;
    this.ponerMeta(PUESTO.anda);
    this.aparecer(this.meta, rotation.y);
  }

  private aparecer(sitio: THREE.Vector3, giro: number) {
    this.grupo.position.copy(sitio);
    this.grupo.position.y = alturaSuelo(this.bloques, sitio);
    this.grupo.rotation.y = giro;
    this.rapidez = this.brio = this.subida = this.atascado = this.escalon.position.y = 0;
    this.enSuelo = true;
  }

  /** Su sitio, al lado de él. Si ahí hay algo, al otro lado; y si tampoco cabe, detrás. */
  private ponerMeta([lado, delante]: readonly number[]) {
    const { position: p, rotation } = this.jugador.grupo;
    const [sen, cos] = [Math.sin(rotation.y), Math.cos(rotation.y)];
    for (const l of [this.lado, -this.lado, 0]) {
      const [x, z] = l === 0 ? [0, -0.8] : [l * lado, delante];
      this.meta.set(p.x + x * cos + z * sen, p.y, p.z - x * sen + z * cos);
      if (!tocaPared(this.meta, RADIO + 0.05) && !dentroDeBloque(this.bloques, { ...this.meta, y: p.y + 0.4 }, RADIO)) return;
    }
  }

  /** Puede ir andando en línea recta de donde está a ese punto. */
  private despejado(hasta: THREE.Vector3) {
    const p = this.grupo.position;
    if (!seVen(p, hasta)) return false;
    const [dx, dz] = [hasta.x - p.x, hasta.z - p.z];
    const tramos = Math.ceil(Math.hypot(dx, dz) / 0.25);
    let y = p.y;
    for (let i = 1; i <= tramos; i++) {
      const q = { x: p.x + (dx * i) / tramos, y: y + ESCALON + 0.02, z: p.z + (dz * i) / tramos };
      if (dentroDeBloque(this.bloques, q, RADIO * 0.8)) return false;
      y = alturaSuelo(this.bloques, { ...q, y });
    }
    return true;
  }

  /** Por dónde ir: derecho a su sitio o, si hay algo en medio, por donde ha pasado él. Lo que ya ha andado del rastro, lo olvida. */
  private camino() {
    if (this.despejado(this.meta)) return this.meta;
    const { migas } = this;
    const p = this.grupo.position;
    for (let i = migas.length - 1; i >= 0; i--) {
      if (!this.despejado(migas[i])) continue;
      if (Math.hypot(migas[i].x - p.x, migas[i].z - p.z) > 0.35) return migas[i];
      // Ha llegado hasta donde se ve: a por la siguiente, aunque haya que saltar.
      migas.splice(0, i + 1);
      break;
    }
    return migas[0] ?? this.meta;
  }

  /** Si lo que tiene delante no es muy alto, lo salta. */
  private saltar(hacia: THREE.Vector3) {
    const p = this.grupo.position;
    const [dx, dz] = [hacia.x - p.x, hacia.z - p.z];
    const d = Math.hypot(dx, dz) || 1;
    let alto = 0;
    // Más deprisa, salta desde más lejos.
    const ve = Math.min(d, 0.9 + 0.13 * this.brio);
    for (let i = 1; i <= 8; i++) {
      const q = { x: p.x + (dx / d) * (i / 8) * ve, z: p.z + (dz / d) * (i / 8) * ve };
      for (const y of [0.4, 0.7, 1, 1.25, SALTA.alto, SALTA.alto + 0.4]) if (dentroDeBloque(this.bloques, { ...q, y: p.y + y }, RADIO)) alto = Math.max(alto, y);
    }
    if (alto === 0 || alto > SALTA.alto) return false;
    this.impulsar(Math.sqrt(2 * GRAVEDAD * (alto + SALTA.sobra)), dx / d, dz / d, clamp(this.brio, SALTA.rapidez[0], SALTA.rapidez[1]));
    return true;
  }

  private impulsar(subida: number, x: number, z: number, rapidez: number, deEspaldas = false) {
    this.deEspaldas = deEspaldas;
    this.subida = subida;
    this.enSuelo = false;
    this.vuelo.set(x * rapidez, 0, z * rapidez);
  }

  /** El que lo tiene en guardia: el más cercano que siga en pie. */
  private rival() {
    let cual: Enemigo | undefined;
    let menor = 14;
    for (const e of this.enemigos) {
      const d = e.grupo.position.distanceTo(this.grupo.position);
      if (e.vida > 0 && !e.escondido && d < menor) [cual, menor] = [e, d];
    }
    return cual;
  }

  /** Le pueden dar: ni huyendo, ni saltando, ni colgado de nadie. */
  get alcanzable() {
    return this.enSuelo && this.intocable <= 0 && (this.lance === 'nada' || this.lance === 'entra' || this.lance === 'muerde') && this.jugador.marcha === 'pelea';
  }

  /** Le dan: sale rodando, gime y se quita de en medio un rato. */
  recibir(direccion: THREE.Vector3) {
    const d = direccion.length() || 1;
    this.dejar();
    this.pasar('huye');
    this.presa = undefined;
    this.intocable = HUIDA.dura + HUIDA.respiro;
    this.impulsar(3.8, direccion.x / d, direccion.z / d, 4.5, true);
    this.alSonar?.('chilla');
    this.gemido = GIME;
  }

  /** Si ha llegado a morderlo, que se sepa. */
  private dejar() {
  }

  /** Lo que se le oye, aparte de los mordiscos. Si no hay pelea, o nadie sabe de ellos, no hace ruido. */
  private sonar(dt: number, pelea: boolean) {
    if (this.gemido > 0 && (this.gemido -= dt) <= 0) this.alSonar?.('gime');
    this.sinAvisar -= dt;
    const alguno = pelea && this.enemigos.some((e) => e.vida > 0 && e.sabe && e.grupo.position.distanceTo(this.grupo.position) < 14);
    if (!alguno) return void (this.peleaba = false);
    if (!this.peleaba) this.calla = 0.3;
    this.peleaba = true;
    if (this.lance !== 'nada' && this.lance !== 'entra') return;
    const { position: suyo } = this.jugador.grupo;
    if (this.sinAvisar <= 0 && this.enemigos.some((e) => e.sabe && e.estado === 'ataca' && e.grupo.position.distanceTo(suyo) < LADRA.alcance && (e.grupo.position.x - suyo.x) * this.frente.x + (e.grupo.position.z - suyo.z) * this.frente.z < 0)) {
      this.sinAvisar = LADRA.avisa;
      this.calla = 0;
    }
    this.calla -= dt;
    if (this.calla > 0) return;
    this.calla = lerp(LADRA.cada[0], LADRA.cada[1], Math.random());
    this.alSonar?.('ladra');
  }

  private pasar(lance: Sofi['lance']) {
    this.lance = lance;
    this.reloj = 0;
    this.mordiscos = 0;
  }

  /** Lo que le conviene morder a ese; nada, si no puede. */
  private interes(e: Enemigo) {
    const p = this.grupo.position;
    const { position: q, rotation } = e.grupo;
    const { position: suyo } = this.jugador.grupo;
    const lejos = p.distanceTo(q);
    const deEl = q.distanceTo(suyo);
    // A quien no sabe de ellos no lo despierta.
    if (!e.mordible || !e.sabe || e.escondido || lejos > 10 || deEl > RONDA.suelta || e.tregua(deEl) || Math.abs(q.y - p.y) > 0.6) return -Infinity;
    const ante = ((q.x - suyo.x) * this.frente.x + (q.z - suyo.z) * this.frente.z) / (deEl || 1);
    const daLaEspalda = ((q.x - p.x) * Math.sin(rotation.y) + (q.z - p.z) * Math.cos(rotation.y)) / (lejos || 1);
    let valor = 3 - 0.35 * lejos + daLaEspalda + Math.random();
    // Primero, quien va a dar al protagonista, y más si es por la espalda.
    if (e.amenaza(suyo, 4)) valor += 4;
    if (ante < -0.2) valor += 3;
    if (e === this.jugador.fijado) valor += 2;
    if (e.cubierto) valor += 1;
    // Al que ya se está llevando la paliza lo deja para él.
    if (this.jugador.tajo && ante > 0.5 && deEl < 2.4) valor -= 3;
    return valor;
  }

  private elegir() {
    let cual: Enemigo | undefined;
    let mejor = 0;
    for (const e of this.enemigos) {
      const valor = this.interes(e);
      if (valor > mejor && this.despejado(e.grupo.position)) [cual, mejor] = [e, valor];
    }
    return cual;
  }

  /** Deja lo que estuviera haciendo y se aparta de un brinco. */
  private soltar(brinco = 2.6) {
    const p = this.grupo.position;
    const q = this.presa?.grupo.position;
    const enAlto = this.lance === 'salta' || this.lance === 'cuelga';
    this.dejar();
    this.pasar('nada');
    this.descanso = lerp(DESCANSO[0], DESCANSO[1], Math.random());
    if (!q || (brinco === 0 && !enAlto)) return;
    const [dx, dz] = [p.x - q.x, p.z - q.z];
    const d = Math.hypot(dx, dz) || 1;
    this.impulsar(brinco, dx / d, dz / d, 3.6, true);
  }

  private morder(dano: number, cara: boolean) {
    const { presa } = this;
    if (!presa) return;
    const giro = this.grupo.rotation.y;
    this.rumbo.set(Math.sin(giro), 0, Math.cos(giro));
    const sitio = cara ? this.rostro.clone() : this.grupo.position.clone().addScaledVector(this.rumbo, 0.3).setY(this.grupo.position.y + 0.12);
    this.alMorder?.(presa, dano, this.rumbo, cara, sitio);
  }

  /** Dónde van sus patas para quedar colgado de la cara del otro. */
  private asidero(presa: Enemigo, sitio: THREE.Vector3) {
    const { y } = presa.grupo.rotation;
    presa.rostro(this.rostro);
    return sitio.copy(this.rostro).add(this.rumbo.set(Math.sin(y) * BOCA.delante, -BOCA.alto, Math.cos(y) * BOCA.delante));
  }

  /** La pelea. Dice si en este momento se mueve por ella. */
  private pelear(dt: number, puede: boolean) {
    this.descanso -= dt;
    this.hastaCara -= dt;
    this.intocable -= dt;
    this.reloj += dt;
    if (this.lance === 'huye') {
      if (this.reloj < HUIDA.dura && puede) return false;
      this.pasar('nada');
      this.descanso = DESCANSO[0] / 2;
    }
    if (this.lance === 'nada') {
      if (!puede || !this.enSuelo || this.descanso > 0) return false;
      this.presa = this.elegir();
      if (!this.presa) {
        this.descanso = 0.25;
        return false;
      }
      const lejos = this.grupo.position.distanceTo(this.presa.grupo.position);
      const cara = this.hastaCara <= 0 && this.presa.aferrable && lejos > CARA.desde && lejos < CARA.hasta && Math.random() < (this.presa.cubierto ? 0.85 : 0.55);
      this.pasar(cara ? 'agazapa' : 'entra');
      if (cara) this.alSonar?.('grune');
      this.parado = false;
    }
    const { presa } = this;
    if (!presa || !puede || !presa.mordible || presa.tregua(presa.grupo.position.distanceTo(this.jugador.grupo.position))) {
      this.soltar(1.6);
      return false;
    }
    const p = this.grupo.position;
    const q = presa.grupo.position;
    const [dx, dz] = [q.x - p.x, q.z - p.z];
    const d = Math.hypot(dx, dz) || 1;
    const hacia = Math.atan2(dx, dz);
    if (this.lance === 'entra' || this.lance === 'muerde') {
      const falta = d - TOBILLO.metros;
      const muerde = this.lance === 'muerde';
      const falla = this.girar(hacia, muerde ? 20 : 13, dt);
      this.brio = muerde ? 0 : damp(this.brio, TOBILLO.corre, 9, dt) * Math.max(0.3, Math.cos(Math.min(falla, 1.4)));
      const avanza = muerde ? falta * (1 - Math.exp(-22 * dt)) : Math.min(Math.max(falta, 0), this.brio * dt);
      desplazar(this.bloques, p, (dx / d) * avanza, (dz / d) * avanza, 0.12);
      if (!muerde && falta < 0.06 && falla < 0.5) this.pasar('muerde');
      else if (!muerde && this.reloj > TOBILLO.tarda) this.soltar(0);
      else if (muerde && this.mordiscos === 0 && this.reloj > 0.05) {
        this.mordiscos = 1;
        this.morder(TOBILLO.dano, false);
        this.alSonar?.('grune');
      } else if (muerde && this.reloj > TOBILLO.dura) this.soltar();
      return true;
    }
    if (this.lance === 'agazapa') {
      this.girar(hacia, 18, dt);
      this.brio = 0;
      if (this.reloj < CARA.agazapa) return true;
      this.desde.copy(p);
      this.enSuelo = false;
      this.hastaCara = ENTRE_CARAS;
      this.pasar('salta');
      this.alSonar?.('ladra');
    }
    const agarra = this.asidero(presa, this.meta);
    if (this.lance === 'salta') {
      const s = Math.min(1, this.reloj / (0.26 + 0.05 * d));
      p.lerpVectors(this.desde, agarra, s);
      p.y += 0.35 * Math.sin(Math.PI * s);
      this.subida = lerp(6, 1.5, s);
      this.girar(hacia, 16, dt);
      if (s < 1) return true;
      if (!presa.aferrable) {
        this.morder(CARA.muerde[0][1], true);
        this.soltar();
        return true;
      }
      this.pasar('cuelga');
      this.alSonar?.('grune');
    }
    // Colgado de la cara: va donde vaya ella.
    p.copy(agarra);
    this.subida = 0;
    this.girar(presa.grupo.rotation.y + Math.PI, 18, dt);
    presa.forcejear(dt);
    const toca = CARA.muerde[this.mordiscos];
    if (toca && this.reloj >= toca[0]) {
      this.mordiscos++;
      this.morder(toca[1], true);
    }
    if (this.reloj > CARA.cuelga) {
      if (Math.random() < CARA.manotazo) this.recibir(this.rumbo.set(p.x - q.x, 0, p.z - q.z));
      else this.soltar(3);
    }
    return true;
  }

  /** Mientras no ataca, ronda a su presa por un costado; y si le han dado, se queda detrás de él. */
  private rondar() {
    const { position: suyo } = this.jugador.grupo;
    const e = this.presa?.mordible && this.presa.sabe ? this.presa : this.rival();
    const q = e?.grupo.position;
    this.ponerMeta(PUESTO.pelea);
    if (!q) return;
    const lejos = Math.hypot(q.x - suyo.x, q.z - suyo.z) || 1;
    const [ux, uz] = [(suyo.x - q.x) / lejos, (suyo.z - q.z) / lejos];
    const p = this.grupo.position;
    const lado = (p.x - q.x) * uz - (p.z - q.z) * ux > 0 ? 1 : -1;
    if (this.lance === 'huye') this.va.set(suyo.x + ux * HUIDA.metros, suyo.y, suyo.z + uz * HUIDA.metros);
    else {
      if (lejos > RONDA.suelta - 1) return;
      const a = Math.atan2(ux, uz) + lado * RONDA.lado;
      this.va.set(q.x + Math.sin(a) * RONDA.metros, q.y, q.z + Math.cos(a) * RONDA.metros);
    }
    if (!tocaPared(this.va, RADIO + 0.05) && seVen(suyo, this.va) && !dentroDeBloque(this.bloques, { x: this.va.x, y: this.va.y + 0.4, z: this.va.z }, RADIO)) this.meta.copy(this.va);
  }

  /** La pone ahí, quieta y sentada. */
  colocar(sitio: THREE.Vector3, giro: number) {
    this.grupo.position.copy(sitio);
    this.grupo.rotation.y = giro;
    this.peso.sentado = 1;
    this.peso.rasca = 1;
  }

  actualizar(dt: number) {
    if (dt <= 0) return;
    const { actua, peso } = this;
    if (actua) {
      // Para darse la vuelta se medio levanta.
      peso.sentado = damp(peso.sentado, actua.anda ? 0.25 : 1, 8, dt);
      peso.rasca = damp(peso.rasca, actua.rasca, 7, dt);
      this.perro.animar(dt, { ...peso, rapidez: actua.anda, aire: false, subida: 0, mira: actua.mira, ladea: actua.ladea, contento: actua.contento, cuesta: 0 });
      return;
    }
    const { grupo: el, marcha, enSuelo: pisa } = this.jugador;
    const p = this.grupo.position;
    // A qué velocidad va él; un teletransporte no cuenta.
    this.va.subVectors(el.position, this.antes).setY(0).divideScalar(dt);
    if (this.va.length() < 14) this.suyo.lerp(this.va, 1 - Math.exp(-10 * dt));
    this.antes.copy(el.position);
    // También mientras salta: así sabe por encima de qué ha pasado.
    const ultima = this.migas[this.migas.length - 1];
    if (!ultima || Math.hypot(ultima.x - el.position.x, ultima.z - el.position.z) > MIGAS.cada) {
      this.migas.push(el.position.clone().setY(alturaSuelo(this.bloques, el.position)));
      if (this.migas.length > MIGAS.cuantas) this.migas.shift();
    }
    const suya = this.suyo.length();
    const pelea = marcha === 'pelea' && this.jugador.vida > 0;
    const sigilo = marcha === 'sigilo';

    // Se queda en el lado en el que ya está.
    this.frente.set(Math.sin(el.rotation.y), 0, Math.cos(el.rotation.y));
    const deLado = (p.x - el.position.x) * this.frente.z - (p.z - el.position.z) * this.frente.x;
    if (Math.abs(deLado) > 0.3) this.lado = Math.sign(deLado);
    if (sigilo) this.meta.copy(el.position).addScaledVector(this.frente, DEBAJO.delante);
    else if (pelea) this.rondar();
    else {
      const c = THREE.MathUtils.smoothstep(suya, 2, 6);
      this.ponerMeta([lerp(PUESTO.anda[0], PUESTO.corre[0], c), lerp(PUESTO.anda[1], PUESTO.corre[1], c)]);
    }
    const lejos = Math.hypot(this.meta.x - p.x, this.meta.z - p.z);
    const debajo = sigilo && this.enSuelo && lejos < DEBAJO.cerca && Math.abs(el.position.y - p.y) < 0.4;

    const giroPrevio = this.grupo.rotation.y;
    const { x, y, z } = p;
    const pisaba = this.enSuelo;
    const ataca = this.pelear(dt, pelea);
    this.sonar(dt, pelea);
    const enAlto = this.lance === 'salta' || this.lance === 'cuelga';
    if (ataca) this.parado = false;
    else if (!this.enSuelo) this.volar(dt);
    else if (debajo) {
      // Se cuela entre sus piernas y va con él, paso a paso.
      const k = 1 - Math.exp(-9 * dt);
      desplazar(this.bloques, p, this.suyo.x * dt + (this.meta.x - p.x) * k, this.suyo.z * dt + (this.meta.z - p.z) * k, 0.1);
      this.girar(el.rotation.y, 9, dt);
      this.parado = suya < 0.2;
      this.atascado = 0;
    } else {
      if (sigilo) this.parado = false;
      // Rondando a otro, lo que ande él no cuenta.
      if (pelea) this.suyo.multiplyScalar(0.001);
      this.seguir(dt, lejos, pelea ? 0 : suya, pelea);
    }

    // Salta con él, un poco después.
    if (!ataca && !pisa && !this.volaba && this.jugador.subida > 4 && this.rapidez > 1.5 && lejos < 2.5) this.brinca = 0.09;
    this.volaba = !pisa;
    if (this.brinca > 0 && (this.brinca -= dt) <= 0 && this.enSuelo) {
      // Si tiene algo delante, lo salta de verdad; si no, un brinco.
      const [sen, cos] = [Math.sin(this.grupo.rotation.y), Math.cos(this.grupo.rotation.y)];
      if (!this.saltar(this.va.set(p.x + 2.5 * sen, p.y, p.z + 2.5 * cos))) this.impulsar(4.6, sen, cos, this.rapidez);
    }

    // No se le mete debajo si van de pie: se aparta sin empujones.
    const [ax, az] = [p.x - el.position.x, p.z - el.position.z];
    const a = Math.hypot(ax, az);
    if (!sigilo && !ataca && a < 0.42 && a > 0.001 && this.enSuelo) desplazar(this.bloques, p, (ax / a) * 1.8 * dt, (az / a) * 1.8 * dt, RADIO);

    if (this.enSuelo) {
      const suelo = alturaSuelo(this.bloques, p);
      if (p.y - suelo > ESCALON) this.impulsar(0, Math.sin(this.grupo.rotation.y), Math.cos(this.grupo.rotation.y), Math.max(1.5, this.rapidez));
      else {
        p.y = suelo;
        // Los peldaños se suben de golpe; lo que se ve, poco a poco.
        if (pisaba) this.escalon.position.y = clamp(this.escalon.position.y + y - suelo, -0.4, 0.4);
      }
    }
    this.escalon.position.y = damp(this.escalon.position.y, 0, 14, dt);

    const real = enAlto ? 0 : Math.hypot(p.x - x, p.z - z) / dt;
    this.rapidez = damp(this.rapidez, real, this.enSuelo ? 14 : 3, dt);
    this.entretenerse(dt, debajo || pelea || ataca);
    this.posar(dt, { sigilo, debajo, pelea, gira: enCorto(this.grupo.rotation.y - giroPrevio) / dt });
  }

  private girar(hacia: number, deprisa: number, dt: number) {
    const falta = enCorto(hacia - this.grupo.rotation.y);
    this.grupo.rotation.y += clamp(falta * (1 - Math.exp(-deprisa * dt)), -11 * dt, 11 * dt);
    return Math.abs(falta);
  }

  private seguir(dt: number, lejos: number, suya: number, pelea: boolean) {
    const p = this.grupo.position;
    if (this.parado ? lejos > HOLGURA.sale || suya > 0.5 : lejos < HOLGURA.llega && suya < 0.3) this.parado = !this.parado;
    if (this.parado) {
      this.atascado = this.brio = 0;
      // Quieto, se vuelve hacia él; o hacia el enemigo.
      const mira = (pelea && this.rival()?.grupo.position) || this.jugador.grupo.position;
      const hacia = Math.atan2(mira.x - p.x, mira.z - p.z);
      if ((this.rato === 'pie' || pelea) && Math.abs(enCorto(hacia - this.grupo.rotation.y)) > (pelea ? 0.15 : 0.7)) this.girar(hacia, 5, dt);
      return;
    }
    const punto = this.camino();
    const recto = punto === this.meta && this.despejado(punto);
    this.va.set(punto.x - p.x, 0, punto.z - p.z);
    if (recto) this.va.multiplyScalar(3).add(this.suyo);
    else this.va.setLength(clamp(Math.max(3 + 1.5 * lejos, suya + 1.5), 4, CORRE.lejos));
    // Algo en medio que él ha saltado: lo salta también.
    if (!recto && !this.despejado(punto) && this.saltar(punto)) return;
    const quiere = Math.min(this.va.length(), lejos > 4 ? CORRE.lejos : CORRE.cerca);
    const antes = { x: p.x, z: p.z };
    if (quiere > 0.05) {
      const falla = this.girar(Math.atan2(this.va.x, this.va.z), 10, dt);
      this.brio = damp(this.brio, quiere, 12, dt);
      const avanza = this.brio * Math.max(0.12, Math.cos(Math.min(falla, Math.PI / 2)));
      const giro = this.grupo.rotation.y;
      desplazar(this.bloques, p, Math.sin(giro) * avanza * dt, Math.cos(giro) * avanza * dt, RADIO);
    }
    const anda = Math.hypot(p.x - antes.x, p.z - antes.z) / dt;
    this.atascado = lejos > 1.5 && anda < 0.6 ? this.atascado + dt : 0;
    if (lejos > PERDIDO.metros || (this.atascado > PERDIDO.segundos && lejos > 4)) this.alcanzar();
  }

  /** Se ha quedado atrás sin remedio: sale por donde ha pasado él, a unos metros, y llega corriendo. */
  private alcanzar() {
    const { position } = this.jugador.grupo;
    for (let i = this.migas.length - 1; i >= 0; i--) {
      const m = this.migas[i];
      if (i > 0 && m.distanceTo(position) < PERDIDO.detras) continue;
      this.migas.splice(0, i);
      return this.aparecer(m, Math.atan2(position.x - m.x, position.z - m.z));
    }
  }

  private volar(dt: number) {
    const p = this.grupo.position;
    const { y } = p;
    desplazar(this.bloques, p, this.vuelo.x * dt, this.vuelo.z * dt, RADIO);
    this.escalon.position.y += y - p.y;
    this.subida -= GRAVEDAD * dt;
    p.y += this.subida * dt;
    if (this.vuelo.lengthSq() > 0.5 && !this.deEspaldas) this.girar(Math.atan2(this.vuelo.x, this.vuelo.z), 14, dt);
    const suelo = alturaSuelo(this.bloques, p);
    if (this.subida > 0 || p.y > suelo) return;
    p.y = suelo;
    this.enSuelo = true;
    this.subida = 0;
  }

  /** Qué hace mientras está parado. */
  private entretenerse(dt: number, ocupado: boolean) {
    if (ocupado || !this.parado || !this.enSuelo) {
      this.rato = 'pie';
      this.queda = 0.9;
      this.ladea = 0;
      return;
    }
    this.queda -= dt;
    if (this.queda > 0) return;
    const { luego } = RATOS[this.rato];
    this.rato = luego[Math.floor(Math.random() * luego.length)];
    const [de, a] = RATOS[this.rato].dura;
    this.queda = lerp(de, a, Math.random());
    // A veces lo mira con la cabeza ladeada.
    this.ladea = this.rato === 'sentado' && Math.random() < 0.5 ? (Math.random() < 0.5 ? 0.38 : -0.38) : 0;
  }

  private posar(dt: number, { sigilo, debajo, pelea, gira }: { sigilo: boolean; debajo: boolean; pelea: boolean; gira: number }) {
    const { peso, rato } = this;
    const quiere = {
      sigilo: sigilo ? 1 : 0,
      sentado: rato === 'sentado' || rato === 'rasca' ? 1 : 0,
      tumbado: rato === 'tumbado' ? 1 : 0,
      rasca: rato === 'rasca' ? 1 : 0,
      husmea: rato === 'husmea' ? 1 : 0,
      sacude: rato === 'sacude' ? 1 : 0,
      alerta: pelea && this.lance !== 'huye' && this.lance !== 'cuelga' ? 1 : 0,
      muerde: this.lance === 'muerde' ? 1 : 0,
      cuelga: this.lance === 'cuelga' ? 1 : 0,
      agazapa: this.lance === 'agazapa' ? 1 : 0,
      miedo: this.lance === 'huye' ? 1 : 0,
    };
    for (const k of POSTURAS) peso[k] = damp(peso[k], quiere[k], k === 'sentado' || k === 'tumbado' ? 7 : k === 'muerde' || k === 'cuelga' || k === 'agazapa' ? 26 : 10, dt);

    const p = this.grupo.position;
    const rival = pelea ? (this.presa?.mordible ? this.presa : this.rival()) : undefined;
    const ojos = rival?.grupo.position ?? this.jugador.grupo.position;
    const [dx, dz] = [ojos.x - p.x, ojos.z - p.z];
    const lado = enCorto(Math.atan2(dx, dz) - this.grupo.rotation.y);
    const leMira = !debajo && this.lance !== 'cuelga' && this.lance !== 'muerde' && (pelea || this.parado) && this.lance !== 'huye' && Math.abs(lado) < 1.9 && rato !== 'husmea' && rato !== 'rasca';
    const mira: PosturaPerro['mira'] = leMira ? [lado, Math.atan2(ojos.y + (rival ? 1 : 1.55) - p.y - 0.4, Math.hypot(dx, dz) + 0.1)] : [clamp(gira * 0.12, -0.6, 0.6), 0];
    const [sen, cos] = [Math.sin(this.grupo.rotation.y) * 0.17, Math.cos(this.grupo.rotation.y) * 0.17];
    const delante = alturaSuelo(this.bloques, { x: p.x + sen, y: p.y, z: p.z + cos });
    const detras = alturaSuelo(this.bloques, { x: p.x - sen, y: p.y, z: p.z - cos });
    this.perro.animar(dt, {
      ...peso,
      // Al girar en el sitio también mueve las patas.
      rapidez: Math.max(this.rapidez, this.parado ? Math.min(1, Math.abs(gira) * 0.17) : 0),
      aire: !this.enSuelo && this.lance !== 'cuelga',
      subida: this.subida,
      mira,
      ladea: this.ladea,
      contento: pelea || sigilo ? 0 : this.parado ? 0.9 : 0.45,
      cuesta: Math.abs(delante - detras) > ESCALON ? 0 : Math.atan2(delante - detras, 0.34),
    });
  }
}
