/** Lo que sabe cada enemigo de dónde está el jugador: si lo ve, si lo oye, si se lo dicen, y cómo lo buscan cuando lo pierden. */
import type { Vector3 } from 'three/webgpu';
import { camino, seVen, sitioCerca } from './calle';
import { distanciaLibre, type Bloque } from './colisiones';
import type { Enemigo } from './enemigo';
import { escondites, type Escondite } from './escondites';
import { Ronda } from './ronda';

/** Lo que se nota del jugador. */
export interface Presa {
  readonly agachado: boolean;
  /** A cuántos metros se le oye ahora mismo. */
  readonly ruido: number;
  /** Está en mitad de un teletransporte: ni se le ve ni se le oye. */
  readonly invisible: boolean;
}

/** Hasta dónde ven, y lo abierta que tienen la vista (coseno del ángulo): a la espalda, nada. */
const VISTA = { metros: 30, angulo: 0.3 };
/** De paseo van distraídos: hasta dónde ven al jugador de pie y agachado, y lo abierta que tienen la vista. */
const DISTRAIDO = { de_pie: 16, agachado: 10, angulo: 0.5 };
const OJOS = 1.6;
/** Alturas a las que se le puede ver, de pie y agachado: la cabeza y el cuerpo. */
const DE_PIE = [1.6, 1];
const AGACHADO = [0.85, 0.5];
/** Lo que tarda en reconocerlo uno que lo había perdido: lo mínimo, por cada metro, y cuánto más si está agachado. */
const RECONOCE = { minimo: 0.12, metro: 0.035, agachado: 1.7 };
/** Al dejar de verlo, este rato aún sabe por dónde anda. */
const MEMORIA = 1;
/** A cuántos metros se avisan unos a otros, y lo que tarda el otro en enterarse. */
const GRITO = { metros: 10, tarda: 0.4 };
/** Al perderlo o al oír algo se queda parado pensando. */
const DUDA = 0.6;
/** Lo que tarda como mucho en llegar a un sitio: si no, es que no puede. */
const TOPE = 7;
/** Hasta dónde buscan escondites desde donde lo vieron, y cuánto tarda uno ya mirado en volver a ser sospechoso. */
const ALREDEDOR = 14;
const OLVIDA = 16;
/** Desde esta distancia, un escondite a la vista se da por mirado. */
const MIRA = 6;
/** Dos no van al mismo sitio, si están más cerca que esto. */
const REPARTO = 2.6;
/** Segundos buscando hasta que están de los nervios. */
const NERVIOS = 18;
/** Si se ha ido así de lejos, le siguen el rastro pasados estos segundos. */
const HUIDO = { metros: 26, segundos: 6 };

interface Idea {
  /** Segundos desde la última noticia. */
  sinNoticia: number;
  /** De 0 a 1, lo que lleva reconocido. */
  visto: number;
  oido: number;
  buscando: number;
  duda: number;
  parado: number;
  edad: number;
  /** Escondites que ha mirado él, por su número, y cuándo. */
  mirados: Map<Escondite, number>;
  /** Va a donde lo vio por última vez, o registra los alrededores. */
  registra: boolean;
}

const nueva = (): Idea => ({ sinNoticia: 0, visto: 0, oido: 0, buscando: 0, duda: 0, parado: 0, edad: 0, mirados: new Map(), registra: false });

export class Sigilo {
  /** Uno lo descubre después de haberlo perdido; y lo pierden todos. */
  alDescubrir?: (quien: Enemigo) => void;
  alPerder?: () => void;
  /** Dan con el jugador por primera vez en la oleada; y dejan de estar tranquilos. */
  alEncontrar?: () => void;
  alAlarmarse?: () => void;
  private readonly ronda: Ronda;
  private encontrado = false;
  private readonly ideas = new Map<Enemigo, Idea>();
  /** Con cabecilla, lo que mira uno lo saben todos. */
  private comun = new Map<Escondite, number>();
  private reloj = 0;
  private repaso = 0;
  private perdido = false;

  constructor(
    private readonly enemigos: readonly Enemigo[],
    private readonly bloques: readonly Bloque[],
  ) {
    this.ronda = new Ronda(bloques);
  }

  /** Vienen de camino, sin sospechar nada. */
  get calma() {
    const vivos = this.enemigos.filter((e) => e.vida > 0);
    return vivos.length > 0 && vivos.every((e) => e.tranquilo);
  }

  /** Alguno sabe dónde está el jugador. */
  get sabeAlguno() {
    return this.enemigos.some((e) => e.vida > 0 && e.sabe);
  }

  /** Sale una oleada: vienen de lejos, sin saber dónde está el jugador, que recorre la calle en ese `sentido`. */
  empezar(jugador: Vector3, sentido: number) {
    this.comun = new Map();
    this.perdido = true;
    this.encontrado = false;
    const vivos = this.enemigos.filter((e) => e.vida > 0);
    for (const e of vivos) {
      this.ideas.set(e, { ...nueva(), sinNoticia: MEMORIA });
      e.sabe = e.ve = false;
      e.tranquilo = true;
      e.pista.copy(jugador);
    }
    this.ronda.formar(vivos, jugador, sentido);
  }

  /** `manda`, el cabecilla, reparte la búsqueda; sin él, cada uno mira por su cuenta. */
  actualizar(jugador: Vector3, presa: Presa, manda: Enemigo | undefined, dt: number) {
    this.reloj += dt;
    const vivos = this.enemigos.filter((e) => e.vida > 0);
    for (const e of vivos) this.mirar(e, jugador, presa, dt);
    const gritan = vivos.filter((e) => e.ve);
    for (const e of vivos) this.enterarse(e, gritan, jugador, presa, dt);
    this.repaso -= dt;
    if (this.repaso <= 0) {
      this.repaso = 0.2;
      for (const e of vivos) if (!e.sabe && !e.tranquilo) this.registrar(e, !!manda);
    }
    this.ronda.avanzar(jugador, dt);
    for (const e of vivos) if (!e.sabe && !e.tranquilo) this.buscar(e, vivos, jugador, !!manda, dt);
    if (!this.encontrado && this.sabeAlguno) {
      this.encontrado = true;
      this.alEncontrar?.();
    }
    const perdido = vivos.length > 0 && !this.sabeAlguno;
    if (perdido && !this.perdido) this.alPerder?.();
    this.perdido = perdido;
  }

  /** Suena algo en un sitio: quien ande perdido y lo oiga va a ver. */
  sonar(sitio: Vector3, metros: number) {
    for (const e of this.enemigos) if (e.vida > 0 && !e.sabe) this.oir(e, sitio, metros);
  }

  /** Se ha teletransportado desde `antes`: los que no lo ven llegar lo pierden. */
  saltar(antes: Vector3, jugador: Vector3, presa: Presa) {
    for (const e of this.enemigos) {
      if (e.vida === 0 || !e.sabe || this.alaVista(e, jugador, presa)) continue;
      this.idea(e).sinNoticia = MEMORIA;
      this.perder(e);
      e.pista.copy(antes);
    }
  }

  /** Le han dado: ya sabe de dónde ha venido. */
  sentir(e: Enemigo, jugador: Vector3) {
    e.pista.copy(jugador);
    this.saber(e, 0);
  }

  private idea(e: Enemigo) {
    let idea = this.ideas.get(e);
    if (!idea) this.ideas.set(e, (idea = nueva()));
    return idea;
  }

  /** Lo tiene delante y nada los separa. */
  private alaVista(e: Enemigo, jugador: Vector3, { agachado, invisible }: Presa) {
    const { x, y, z } = e.grupo.position;
    const [dx, dz] = [jugador.x - x, jugador.z - z];
    const lejos = Math.hypot(dx, dz);
    const alcanza = !e.tranquilo ? VISTA.metros : agachado ? DISTRAIDO.agachado : DISTRAIDO.de_pie;
    if (invisible || !e.despierto || lejos > alcanza) return false;
    const giro = e.grupo.rotation.y;
    if (lejos > 0.3 && (dx * Math.sin(giro) + dz * Math.cos(giro)) / lejos < (e.tranquilo ? DISTRAIDO.angulo : VISTA.angulo)) return false;
    return (agachado ? AGACHADO : DE_PIE).some((alto) => this.despejado({ x, y: y + OJOS, z }, { x: jugador.x, y: jugador.y + alto, z: jugador.z }));
  }

  private despejado(o: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }) {
    const d = Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z);
    if (d < 0.3) return true;
    return distanciaLibre(this.bloques, o, { x: (q.x - o.x) / d, y: (q.y - o.y) / d, z: (q.z - o.z) / d }, d, 0) > d - 0.05;
  }

  private mirar(e: Enemigo, jugador: Vector3, presa: Presa, dt: number) {
    const idea = this.idea(e);
    const loVe = this.alaVista(e, jugador, presa);
    const lejos = e.grupo.position.distanceTo(jugador);
    const tarda = (RECONOCE.minimo + RECONOCE.metro * lejos) * (presa.agachado ? RECONOCE.agachado : 1);
    idea.visto = loVe ? (e.sabe ? 1 : Math.min(1, idea.visto + dt / tarda)) : e.sabe ? 0 : Math.max(0, idea.visto - dt);
    e.ve = loVe && idea.visto === 1;
    if (!e.ve) return;
    if (!e.sabe) this.alDescubrir?.(e);
    this.saber(e, 0);
  }

  private enterarse(e: Enemigo, gritan: readonly Enemigo[], jugador: Vector3, presa: Presa, dt: number) {
    const idea = this.idea(e);
    if (!e.ve) {
      const avisan = gritan.some((g) => g !== e && g.grupo.position.distanceTo(e.grupo.position) < GRITO.metros);
      idea.oido = avisan ? idea.oido + dt : 0;
      if (idea.oido > (e.sabe ? 0 : GRITO.tarda)) this.saber(e, 0);
      // En el suelo o por los aires no se le va el santo al cielo: cuenta desde que se levanta.
      else if (e.despierto) idea.sinNoticia += dt;
    }
    // Si uno de los suyos se pone en guardia, los que van con él también.
    if (e.tranquilo) {
      const alarmado = this.enemigos.find((o) => o !== e && o.vida > 0 && !o.tranquilo && o.grupo.position.distanceTo(e.grupo.position) < GRITO.metros);
      if (alarmado) this.oir(e, alarmado.pista, Infinity);
    }
    if (e.sabe && idea.sinNoticia >= MEMORIA) this.perder(e);
    if (e.sabe && !presa.invisible) e.pista.copy(jugador);
    else if (!e.sabe && presa.ruido > 0) this.oir(e, jugador, presa.ruido);
  }

  private oir(e: Enemigo, sitio: Vector3, metros: number) {
    // Tras una pared se oye la mitad.
    if (e.grupo.position.distanceTo(sitio) > metros * (seVen(e.grupo.position, sitio) ? 1 : 0.5)) return;
    const idea = this.idea(e);
    this.alarmar(e);
    e.pista.copy(sitio);
    // Si ya iba a ver qué era, no vuelve a pararse.
    if (idea.registra || !e.rastro) idea.duda = DUDA;
    idea.registra = false;
    idea.parado = idea.edad = 0;
    e.rastro = undefined;
  }

  private saber(e: Enemigo, sinNoticia: number) {
    Object.assign(this.idea(e), { sinNoticia, buscando: 0, registra: false, parado: 0, edad: 0 });
    this.idea(e).mirados.clear();
    if (!e.sabe) this.comun.clear();
    this.alarmar(e);
    e.sabe = true;
    e.rastro = undefined;
  }

  private alarmar(e: Enemigo) {
    if (!e.tranquilo) return;
    e.tranquilo = false;
    e.rastro = undefined;
    this.alAlarmarse?.();
  }

  private perder(e: Enemigo) {
    const idea = this.idea(e);
    Object.assign(idea, { visto: 0, oido: 0, buscando: 0, duda: DUDA, registra: false, parado: 0, edad: 0 });
    e.sabe = e.ve = false;
    e.orden = e.rastro = undefined;
  }

  /** Le deja una idea aproximada de por dónde anda. */
  private despistar(e: Enemigo, jugador: Vector3, desde: number, hasta: number) {
    const { x, z } = sitioCerca(jugador, desde + Math.random() * (hasta - desde), Math.random() < 0.5 ? 1 : -1);
    e.pista.set(x, 0, z);
  }

  private vistos(e: Enemigo, mandan: boolean) {
    return mandan ? this.comun : this.idea(e).mirados;
  }

  /** Apunta los escondites que tiene a la vista: en esos no está. */
  private registrar(e: Enemigo, mandan: boolean) {
    if (!e.despierto) return;
    const { x, y, z } = e.grupo.position;
    const giro = e.grupo.rotation.y;
    const vistos = this.vistos(e, mandan);
    for (const s of escondites(this.bloques)) {
      const [dx, dz] = [s.x - x, s.z - z];
      const lejos = Math.hypot(dx, dz);
      if (lejos > MIRA || (lejos > 0.8 && (dx * Math.sin(giro) + dz * Math.cos(giro)) / lejos < VISTA.angulo)) continue;
      if (this.despejado({ x, y: y + OJOS, z }, { x: s.x, y: AGACHADO[1], z: s.z })) vistos.set(s, this.reloj);
    }
  }

  private buscar(e: Enemigo, vivos: readonly Enemigo[], jugador: Vector3, mandan: boolean, dt: number) {
    const idea = this.idea(e);
    if (!e.despierto) return;
    idea.buscando += dt;
    e.nervios = Math.min(1, idea.buscando / NERVIOS);
    if (idea.duda > 0) {
      idea.duda -= dt;
      e.rastro = { sitio: e.pista, quieto: true, vuelta: 0 };
      return;
    }
    // Si se ha largado, le siguen el rastro: si no, la oleada no acabaría nunca.
    if (idea.buscando > HUIDO.segundos && camino(e.grupo.position, jugador).queda > HUIDO.metros) {
      this.despistar(e, jugador, 0, 6);
      idea.buscando = 0;
      idea.registra = false;
      idea.parado = idea.edad = 0;
      e.rastro = undefined;
    }
    if (!e.rastro || e.rastro.quieto) {
      e.rastro = { sitio: idea.registra ? this.siguiente(e, vivos, mandan) : { x: e.pista.x, z: e.pista.z }, deprisa: !idea.registra };
      idea.edad = idea.parado = 0;
    }
    idea.edad += dt;
    if (!e.rastro.llegado && idea.edad < TOPE + (idea.registra ? 0 : 5)) return;
    // Ha llegado: mira a un lado y a otro, cada vez con menos paciencia, y a por el siguiente.
    e.rastro.llegado = true;
    idea.parado += dt;
    const mira = 1.5 - 0.8 * e.nervios;
    e.rastro.vuelta = Math.sin((Math.PI * 2 * idea.parado) / mira) * 1.3;
    if (idea.parado < mira) return;
    idea.registra = true;
    e.rastro = undefined;
  }

  /** El escondite que toca mirar: cerca de él y de donde lo vieron, y que no lleve otro. Si están todos vistos, da una vuelta. */
  private siguiente(e: Enemigo, vivos: readonly Enemigo[], mandan: boolean) {
    const vistos = this.vistos(e, mandan);
    const aqui = e.grupo.position;
    const lejos = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    const cogidos = mandan ? vivos.filter((o) => o !== e && !o.sabe && o.rastro).map((o) => o.rastro!.sitio) : [];
    let elegido: Escondite | undefined;
    let menor = Infinity;
    for (const s of escondites(this.bloques)) {
      const alCentro = lejos(s, e.pista);
      if (alCentro > ALREDEDOR || this.reloj - (vistos.get(s) ?? -Infinity) < OLVIDA || cogidos.some((c) => lejos(c, s) < REPARTO)) continue;
      const nota = lejos(s, aqui) + alCentro * 0.7 + Math.random() * 2;
      if (nota < menor) [menor, elegido] = [nota, s];
    }
    if (elegido) {
      vistos.set(elegido, this.reloj); // Aunque no llegue a verlo, que no se empeñe.
      return { x: elegido.x, z: elegido.z };
    }
    const hacia = (vivos.indexOf(e) % 2 ? 1 : -1) * (Math.random() < 0.75 ? 1 : -1);
    return sitioCerca(e.pista, 3 + Math.random() * 11, hacia);
  }
}
