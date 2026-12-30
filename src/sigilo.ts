/** Lo que sabe cada enemigo de dónde está el jugador: si lo ve, si lo oye, si se lo dicen, y cómo lo buscan cuando lo pierden. */
import type { Vector3 } from 'three/webgpu';
import { camino, seVen, sitioCerca } from './calle';
import { distanciaLibre, type Bloque } from './colisiones';
import { OLFATOS } from './caracteres';
import type { Enemigo, Rastro } from './enemigo';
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
const MEMORIA = 1.5;
/** De eso, lo que le queda como poco al levantarse del suelo; y lo que tarda en dejar de adivinar por dónde va. */
const AL_LEVANTARSE = 0.5;
const ADIVINA = 0.4;
/** Si lo ha visto meterse detrás de algo, sabe que está ahí mientras no se mueva más que esto, en metros. */
const SITIO = 2.5;
/** Peleando de pie, a menos de esto no lo pierde aunque se cruce algo: solo si se agacha se está escondiendo (30-12-2026). */
const A_MANO = 10;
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

/** El que hace como que se va: lo harto que tiene que estar, lo que se aleja, lo que se queda mirando y cuánto tarda en repetirlo. */
const FINGE = { nervios: 0.2, metros: 9, acecha: 5, cada: 25 };
/** El que se hace el loco: desde qué distancia, con qué probabilidad y cuántos segundos. */
const LOCO = { metros: 10, probable: 0.45, dura: 6 };
/** El que adivina: metros que se acerca al jugador cada vez que elige dónde mirar. */
const INTUYE = 5;
/** El que la paga con las cajas: con qué probabilidad, sereno y harto, y cuántos golpes. */
const RABIA = { sereno: 0.35, harto: 1, golpes: [2, 3] };

/** Uno ha caído sin que nadie lo vea: segundos hasta que lo echan en falta, y lo más que se espera a tener pensado cómo llamarlo. */
const FALTA = { minimo: 3, maximo: 6 };
/** Entonces se juntan espalda con espalda: cuánto duran, lo separados que están, y lo que van girando. */
const CORRO = { dura: 9, solo: 5, radio: 0.42, gira: 0.22, giraSolo: 1.7 };

interface Idea {
  /** Segundos desde la última noticia. */
  sinNoticia: number;
  /** Dónde lo vio por última vez con sus propios ojos, si no se ha movido de ahí. */
  donde?: { x: number; z: number };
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
  /** Haciendo como que se va; los segundos que le quedan de acechar, y cuándo puede volver a fingir. */
  finge: boolean;
  acecha: number;
  otraVez: number;
  /** Segundos que le quedan de hacerse el loco, y si ya ha decidido si se lo hace. */
  loco: number;
  decidido: boolean;
  /** Ya la ha pagado con esta caja. */
  pagado: boolean;
}

const nueva = (): Idea => ({ sinNoticia: 0, visto: 0, oido: 0, buscando: 0, duda: 0, parado: 0, edad: 0, mirados: new Map(), registra: false, finge: false, acecha: 0, otraVez: 0, loco: 0, decidido: false, pagado: false });

export class Sigilo {
  /** Uno lo descubre después de haberlo perdido; y lo pierden todos. */
  alDescubrir?: (quien: Enemigo) => void;
  alPerder?: () => void;
  /** Hace como que se va; y lo ha visto, pero se hace el loco. */
  alFingir?: (quien: Enemigo) => void;
  alDisimular?: (quien: Enemigo) => void;
  /** ¿Tienen ya pensado cómo llamar al que falta? Y lo echan en falta. */
  sabeLlamar?: (quien: Enemigo) => boolean;
  alEcharEnFalta?: (quien: Enemigo) => void;
  /** El último que ha caído sin que lo vean, quién lo va a llamar y hace cuánto. */
  falta?: { de: number; quien: Enemigo; hace: number };
  /** Los que han caído así en esta oleada. */
  private perdidos = 0;
  private corro?: { x: number; z: number; giro: number; queda: number };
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
    this.falta = this.corro = undefined;
    this.perdidos = 0;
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
    for (const e of vivos) this.mirar(e, vivos, jugador, presa, dt);
    const gritan = vivos.filter((e) => e.ve || this.idea(e).donde);
    for (const e of vivos) this.enterarse(e, gritan, jugador, presa, dt);
    this.repaso -= dt;
    if (this.repaso <= 0) {
      this.repaso = 0.2;
      for (const e of vivos) if (!e.sabe && !e.tranquilo) this.registrar(e, !!manda);
    }
    this.ronda.avanzar(jugador, dt);
    this.asustarse(vivos, dt);
    for (const e of vivos) if (!e.sabe && !e.tranquilo && !this.corro) this.buscar(e, vivos, jugador, !!manda, dt);
    if (!this.encontrado && this.sabeAlguno) {
      this.encontrado = true;
      this.alEncontrar?.();
    }
    const perdido = vivos.length > 0 && !this.sabeAlguno;
    if (perdido && !this.perdido) this.alPerder?.();
    this.perdido = perdido;
  }

  /** Ha caído uno: si nadie más sabe del jugador, tardarán en darse cuenta. */
  caer(quien: Enemigo) {
    const vivos = this.enemigos.filter((e) => e.vida > 0 && e !== quien);
    if (!vivos.length || vivos.some((e) => e.sabe)) return false;
    this.perdidos++;
    const hablan = vivos.filter((e) => !OLFATOS[e.voz].callado);
    const [llama] = (hablan.length ? hablan : vivos).sort((a, b) => a.grupo.position.distanceTo(quien.grupo.position) - b.grupo.position.distanceTo(quien.grupo.position));
    this.falta = { de: quien.voz, quien: llama, hace: 0 };
    return true;
  }

  /** Echan en falta al que ha caído y se juntan, mirando cada uno a un lado. */
  private asustarse(vivos: readonly Enemigo[], dt: number) {
    if (vivos.some((e) => e.sabe)) this.falta = this.corro = undefined;
    const { falta } = this;
    if (falta) {
      falta.hace += dt;
      if (falta.quien.vida === 0) this.falta = undefined;
      else if (falta.hace > FALTA.minimo && (falta.hace > FALTA.maximo || (this.sabeLlamar?.(falta.quien) ?? true))) {
        this.falta = undefined;
        for (const e of vivos) {
          this.alarmar(e);
          e.miedo = Math.min(1, 0.4 + 0.3 * this.perdidos);
        }
        // Donde esté el que más a mano les queda a todos.
        const lejos = (e: Enemigo) => vivos.reduce((s, o) => s + o.grupo.position.distanceTo(e.grupo.position), 0);
        const { x, z } = [...vivos].sort((a, b) => lejos(a) - lejos(b))[0].grupo.position;
        this.corro = { x, z, giro: Math.random() * 6, queda: vivos.length > 1 ? CORRO.dura : CORRO.solo };
        this.alEcharEnFalta?.(falta.quien);
      }
    }
    const { corro } = this;
    if (!corro) return;
    const n = vivos.length;
    corro.giro += (n > 1 ? CORRO.gira : CORRO.giraSolo) * dt;
    // El rato cuenta desde que están todos.
    if (vivos.every((e) => e.rastro?.mira !== undefined && e.rastro.llegado)) corro.queda -= dt;
    else corro.queda -= dt / 4;
    const radio = n > 1 ? CORRO.radio / Math.sin(Math.PI / n) : 0;
    // A cada uno, el hueco que le queda más cerca según por dónde viene.
    const rumbo = (e: Enemigo) => Math.atan2(e.grupo.position.x - corro.x, e.grupo.position.z - corro.z);
    const enOrden = [...vivos].sort((a, b) => (a.rastro?.mira ?? rumbo(a)) - (b.rastro?.mira ?? rumbo(b)));
    enOrden.forEach((e, i) => {
      const mira = corro.giro + (2 * Math.PI * i) / n;
      e.rastro = { sitio: { x: corro.x + Math.sin(mira) * radio, z: corro.z + Math.cos(mira) * radio }, deprisa: true, mira, llegado: e.rastro?.mira !== undefined && e.rastro.llegado, vuelta: 0.35 * Math.sin(this.reloj * 2.2 + i * 2) };
    });
    if (corro.queda > 0) return;
    this.corro = undefined;
    for (const e of vivos) {
      e.rastro = undefined;
      Object.assign(this.idea(e), { registra: true, duda: 0, acecha: 0, finge: false, edad: 0, parado: 0 });
    }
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

  private mirar(e: Enemigo, vivos: readonly Enemigo[], jugador: Vector3, presa: Presa, dt: number) {
    const idea = this.idea(e);
    idea.loco -= dt;
    e.disimula = idea.loco > 0;
    if (e.disimula) return void (e.ve = false);
    const loVe = this.alaVista(e, jugador, presa);
    const lejos = e.grupo.position.distanceTo(jugador);
    const tarda = (RECONOCE.minimo + RECONOCE.metro * lejos) * (presa.agachado ? RECONOCE.agachado : 1) * (e.sabe || e.tranquilo ? 1 : OLFATOS[e.voz].reconoce);
    idea.visto = loVe ? (e.sabe ? 1 : Math.min(1, idea.visto + dt / tarda)) : e.sabe ? 0 : Math.max(0, idea.visto - dt);
    e.ve = loVe && idea.visto === 1;
    if (!e.ve) {
      // Tirado en el suelo no ve a dónde se va.
      if (idea.donde && (!e.despierto || presa.invisible || Math.hypot(jugador.x - idea.donde.x, jugador.z - idea.donde.z) > SITIO)) idea.donde = undefined;
      return;
    }
    if (!e.sabe && !e.tranquilo && OLFATOS[e.voz].miedica && !idea.decidido && !vivos.some((o) => o !== e && o.ve)) {
      idea.decidido = true;
      if (lejos < LOCO.metros && Math.random() < LOCO.probable) {
        idea.loco = LOCO.dura;
        idea.visto = idea.duda = 0;
        idea.registra = e.disimula = true;
        e.ve = false;
        e.rastro = { sitio: this.alejado(e, jugador, 7), deprisa: true };
        idea.edad = idea.parado = 0;
        return this.alDisimular?.(e);
      }
    }
    if (!e.sabe) this.alDescubrir?.(e);
    idea.donde = { x: jugador.x, z: jugador.z };
    this.saber(e, 0);
  }

  private enterarse(e: Enemigo, gritan: readonly Enemigo[], jugador: Vector3, presa: Presa, dt: number) {
    const idea = this.idea(e);
    if (!e.ve) {
      const avisan = idea.donde !== undefined || gritan.some((g) => g !== e && g.grupo.position.distanceTo(e.grupo.position) < GRITO.metros);
      idea.oido = avisan ? idea.oido + dt : 0;
      if (idea.oido > (e.sabe ? 0 : GRITO.tarda)) this.saber(e, 0);
      // En el suelo o por los aires no lo olvida del todo: al levantarse, si no lo ve, lo pierde enseguida.
      else idea.sinNoticia = e.despierto ? idea.sinNoticia + dt : Math.min(Math.max(idea.sinNoticia, MEMORIA - AL_LEVANTARSE), idea.sinNoticia + dt);
    }
    if (e.sabe && !presa.agachado && !presa.invisible && e.grupo.position.distanceTo(jugador) < A_MANO) this.saber(e, 0);
    // Si uno de los suyos se pone en guardia, los que van con él también.
    if (e.tranquilo) {
      const alarmado = this.enemigos.find((o) => o !== e && o.vida > 0 && !o.tranquilo && o.grupo.position.distanceTo(e.grupo.position) < GRITO.metros);
      if (alarmado) this.oir(e, alarmado.pista, Infinity);
    }
    if (e.sabe && idea.sinNoticia >= MEMORIA) this.perder(e);
    // Sin verlo va a donde estaba, no a donde está; salvo que lo oiga.
    if (e.sabe && !presa.invisible) {
      if (idea.sinNoticia < ADIVINA || e.grupo.position.distanceTo(jugador) < presa.ruido) e.pista.copy(jugador);
    } else if (!e.sabe && presa.ruido > 0) this.oir(e, jugador, presa.ruido);
  }

  private oir(e: Enemigo, sitio: Vector3, metros: number) {
    // Tras una pared se oye la mitad.
    if (e.aporrea || e.disimula) return;
    if (OLFATOS[e.voz].bocazas && e.habla > 0) metros *= 0.5;
    if (e.grupo.position.distanceTo(sitio) > metros * (seVen(e.grupo.position, sitio) ? 1 : 0.5)) return;
    const idea = this.idea(e);
    this.alarmar(e);
    this.corro = undefined; // Han oído algo: a ver qué es.
    e.pista.copy(sitio);
    // Si ya iba a ver qué era, no vuelve a pararse.
    if (idea.registra || !e.rastro) idea.duda = DUDA;
    idea.registra = false;
    idea.parado = idea.edad = 0;
    e.rastro = undefined;
  }

  private saber(e: Enemigo, sinNoticia: number) {
    Object.assign(this.idea(e), { sinNoticia, buscando: 0, registra: false, parado: 0, edad: 0, finge: false, acecha: 0, otraVez: 0, loco: 0, decidido: false });
    this.idea(e).mirados.clear();
    if (!e.sabe) this.comun.clear();
    this.alarmar(e);
    e.sabe = true;
    e.disimula = false;
    e.miedo = 0;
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
    Object.assign(idea, { donde: undefined, visto: 0, oido: 0, buscando: 0, duda: DUDA, registra: false, parado: 0, edad: 0 });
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
    if (!e.despierto || e.aporrea) return;
    idea.buscando += dt;
    e.nervios = Math.min(1, idea.buscando / NERVIOS);
    if (idea.duda > 0) {
      idea.duda -= dt;
      e.rastro = { sitio: e.pista, quieto: true, vuelta: 0 };
      return;
    }
    if (idea.acecha > 0) {
      idea.acecha -= dt;
      e.rastro = { sitio: e.pista, quieto: true };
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
    const { finge, rabia } = OLFATOS[e.voz];
    if (finge && idea.registra && !e.rastro && e.nervios > FINGE.nervios && idea.buscando > idea.otraVez) {
      idea.finge = true;
      idea.otraVez = idea.buscando + FINGE.cada;
      idea.edad = idea.parado = 0;
      e.rastro = { sitio: this.alejado(e, e.pista, FINGE.metros) };
      this.alFingir?.(e);
    }
    if (!e.rastro || e.rastro.quieto) {
      idea.pagado = false;
      e.rastro = { sitio: idea.registra ? this.siguiente(e, vivos, mandan, jugador) : { x: e.pista.x, z: e.pista.z }, deprisa: !idea.registra };
      idea.edad = idea.parado = 0;
    }
    idea.edad += dt;
    if (!e.rastro.llegado && idea.edad < TOPE + (idea.registra ? 0 : 5)) return;
    if (idea.finge) {
      // Ya está lejos: se da la vuelta y espera a que asome.
      idea.finge = false;
      idea.acecha = FINGE.acecha;
      return;
    }
    // Ha llegado: mira a un lado y a otro, cada vez con menos paciencia, y a por el siguiente.
    const { cara } = e.rastro.sitio;
    if (rabia && cara && e.rastro.llegado && !idea.pagado) {
      idea.pagado = true;
      if (Math.random() < RABIA.sereno + (RABIA.harto - RABIA.sereno) * e.nervios) return e.aporrear(cara, RABIA.golpes[Math.floor(Math.random() * RABIA.golpes.length)]);
    }
    e.rastro.llegado = true;
    idea.parado += dt;
    const mira = 1.5 - 0.8 * e.nervios;
    e.rastro.vuelta = Math.sin((Math.PI * 2 * idea.parado) / mira) * 1.3;
    if (idea.parado < mira) return;
    idea.registra = true;
    e.rastro = undefined;
  }

  /** Un sitio de la calle a esos metros de él, hacia el lado que más lo aparta de `deQue`. */
  private alejado(e: Enemigo, deQue: { x: number; z: number }, metros: number) {
    const lejos = ({ x, z }: { x: number; z: number }) => Math.hypot(x - deQue.x, z - deQue.z);
    const [a, b] = [1, -1].map((hacia) => sitioCerca(e.grupo.position, metros, hacia));
    return lejos(a) > lejos(b) ? a : b;
  }

  /** El escondite que toca mirar: cerca de él y de donde lo vieron, y que no lleve otro. Si están todos vistos, da una vuelta. */
  private siguiente(e: Enemigo, vivos: readonly Enemigo[], mandan: boolean, jugador: Vector3): Rastro['sitio'] {
    const vistos = this.vistos(e, mandan);
    const aqui = e.grupo.position;
    const { intuye } = OLFATOS[e.voz];
    const lejos = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    const cogidos = mandan ? vivos.filter((o) => o !== e && !o.sabe && o.rastro).map((o) => o.rastro!.sitio) : [];
    if (intuye) {
      // Va estrechando el cerco: cada vez busca un poco más cerca de donde está.
      const acerca = Math.min(INTUYE, lejos(e.pista, jugador));
      const [a, b] = [1, -1].map((hacia) => sitioCerca(e.pista, acerca, hacia));
      const { x, z } = lejos(a, jugador) < lejos(b, jugador) ? a : b;
      e.pista.set(x, 0, z);
    }
    let elegido: Escondite | undefined;
    let menor = Infinity;
    for (const s of escondites(this.bloques)) {
      const alCentro = lejos(s, e.pista);
      if (alCentro > ALREDEDOR || this.reloj - (vistos.get(s) ?? -Infinity) < OLVIDA || cogidos.some((c) => lejos(c, s) < REPARTO)) continue;
      const nota = lejos(s, aqui) + alCentro * 0.7 + lejos(s, jugador) * intuye + Math.random() * 2;
      if (nota < menor) [menor, elegido] = [nota, s];
    }
    if (elegido) {
      vistos.set(elegido, this.reloj); // Aunque no llegue a verlo, que no se empeñe.
      return { x: elegido.x, z: elegido.z, cara: elegido.cara };
    }
    const hacia = (vivos.indexOf(e) % 2 ? 1 : -1) * (Math.random() < 0.75 ? 1 : -1);
    return sitioCerca(e.pista, 3 + Math.random() * 11, hacia);
  }
}
