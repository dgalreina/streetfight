/** El cabecilla: reparte órdenes de viva voz para que los demás rodeen al jugador, le tiendan emboscadas o busquen un alto. */
import type { Object3D, Vector3 } from 'three/webgpu';
import { alturaCalle, seVen, tocaPared } from './calle';
import { escondites } from './escondites';
import { alturaSuelo, dentroDeBloque, distanciaLibre, type Bloque } from './colisiones';
import { Costumbres } from './aprender';
import { CARACTERES, CEBOS, JEFES, MECHA, PRIMO, PUNALES } from './caracteres';
import { Consejero, type Consejo, type Hecho, type Parte } from './consejo';
import type { Enemigo } from './enemigo';
import type { Reparto } from './guion';
import type { Voces } from './voces';

export type Tactica = 'rodear' | 'emboscada' | 'altura' | 'muro' | 'pinza';

/** A dónde tiene que ir un enemigo y qué hace al llegar. */
export interface Orden {
  sitio: { x: number; z: number };
  /** Altura a la que está ese sitio, si es un alto. */
  alto?: number;
  /** Se queda agachado. */
  agacha?: boolean;
  /** Puede disparar desde ahí. */
  tira?: boolean;
  /** Al llegar clava la rodilla y se recupera. */
  cura?: boolean;
  /** Protege a otro: solo ataca si el jugador se le pone a tiro. */
  guarda?: boolean;
  /** Va callado, para que no lo oigan. */
  calla?: boolean;
  llegado?: boolean;
}

/** Segundos hasta la primera orden de la oleada, y entre una y otra: lo mínimo y lo que se le suma al azar. */
const PRIMERA = 2.6;
const DESCANSO = [4, 3.5];
/** Lo que se espera, como mucho, a que se coloquen o a que el jugador caiga en la trampa. */
const TOPE: Record<Tactica, number> = { rodear: 4.5, emboscada: 7, altura: 13, muro: 6, pinza: 9 };
/** A qué distancia lo rodean. */
const CERCO = 4;
/**
 * La pinza: por dónde da la vuelta el que va por la espalda, dónde espera y desde dónde ataca; a qué ángulo de la cara del jugador (en radianes)
 * cuenta como detrás y como a la vista; cuánto tiene que mirarlo para pillarlo; y los segundos que da, como poco, para oír al que distrae.
 */
const PINZA = { vuelta: 5.2, espera: 3.6, ataca: 2.3, detras: 2.3, vista: 0.9, pilla: 0.2, frente: 4.6, avisa: 2.6 };
/** Desde esta oleada el cabecilla se fija en los golpes que repite el jugador; y lo que espera a tener pensado cómo decirlo. */
const SE_FIJA = 2;
const LO_PIENSA = 3.5;
/**
 * El jefe malherido se aparta y los suyos lo tapan: con qué parte de su vida lo pide y con cuánta vuelve, lo que recupera por segundo,
 * lo que dura como mucho, cuántas veces lo intenta y los segundos entre una y otra. A qué distancia del jugador se va, y a cuánto de él y entre sí se ponen los demás.
 */
const AMPARO = { pide: 0.35, vuelve: 0.7, porSegundo: 0.05, tope: 13, veces: 2, entre: 8, metros: 9, delante: 1.9, hueco: 1.05 };
/** Con el jugador así de cerca, los escondidos saltan. */
const TRAMPA = 3.4;
/** Hasta dónde se busca dónde esconderse o subirse. */
const ALCANCE = 13;
/** Más lejos que esto no se esconden: tardarían demasiado en salir. */
const LEJOS = 9;
/** Altura de los ojos del jugador y de la cabeza de uno agachado. */
const OJOS = 1.5;
const AGACHADO = 0.9;
/** Sin cabecilla andan perdidos estos segundos, hasta que otro toma el mando. */
const DESORDEN = 5;
/** A qué altura cuenta como salto, a cuántos metros lo avisan y cada cuántos segundos como mucho. */
const SALTO = { alto: 0.9, cerca: 7, cada: 14 };
/** Lo que corren para apartarse del fuego, y cada cuánto se avisa. */
const APARTARSE = { dura: 1.1, metros: 3, cada: 7 };
/** Cuánto antes de tener que dar la orden se le pregunta a Haiku, y cuántas se le recuerdan. */
const ANTELACION = 2.5;
const RECUERDA = 6;
const CUENTA: Record<Tactica, string> = { rodear: 'rodear al guerrero', emboscada: 'esconderse para una emboscada', altura: 'al tirador subirse a un alto', muro: 'avanzar detrás del escudo', pinza: 'una pinza' };
/** A cuántos metros del cabecilla se puede charlar con él. */
const JUNTOS = 8;
/** Milisegundos entre un «¡ahí está!» y otro. */
const GRITA_CADA = 5000;
/** Los que no mandan. */
const TROPA = [...CARACTERES.keys()].filter((voz) => !JEFES.includes(voz));
const MANDAN = { soldado: 0, escudo: 1, rapido: 2, tirador: 3, patron: 4, latigo: 5 };

type Planes = Partial<Record<Tactica, (cebo?: number) => void>>;

const barajar = <T>(cosas: readonly T[]) => cosas.map((c) => [Math.random(), c] as const).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
const alAzar = <T>(cosas: readonly T[]) => cosas[Math.floor(Math.random() * cosas.length)];

export class Mando {
  cabecilla?: Enemigo;
  tactica?: Tactica;
  /** Segundos que les queda de andar desorganizados. */
  desorden = 0;
  private reloj = 0;
  private falta = PRIMERA;
  private anterior?: Tactica;
  private aparta = 0;
  private sinAvisar = 0;
  private desconcierto = 0;
  private dicho = false;
  /** Cuándo gritaron por última vez que lo habían visto. */
  private gritado = -Infinity;
  private celebrado = false;
  private readonly consejero = new Consejero();
  /** El jugador, para contarle a Haiku cómo pelea y cómo va. */
  rival?: { apartar(dx: number, dz: number): void; readonly grupo: Object3D; readonly vida: number; readonly vidaMaxima: number; readonly estado: string };
  private oleada = 1;
  /** Con cuántos empezó la oleada. */
  private vinieron = 1;
  /** Quién mandará en la próxima oleada. */
  private siguiente = alAzar(JEFES);
  /** Quién irá seguro con él: así pueden traer pensada una charla entre los dos. */
  private acompana = alAzar(TROPA);
  private hechos: Parte['hechos'] = {};
  private pasadas: Parte['pasadas'] = [];
  /** La última orden y la vida que tenía cada bando al darla. */
  private balance?: { tactica: Tactica; rival: number; nuestra: number };
  private esquivaba = false;
  /** Cuándo han sido las últimas. */
  private volteretas: number[] = [];
  private subido = false;
  /** Lo que se ha acercado el muro de escudos. */
  private muro = 0;
  /** El que distrae, el que va por la espalda, si ya ha llegado a estar detrás y lo que lleva a la vista. */
  private pinza?: { cebo: Enemigo; punal: Enemigo; detras: boolean; visto: number };
  /** El jefe se recupera: dónde, quién sigue peleando mientras, y si ya ha llegado. */
  private amparo?: { jefe: Enemigo; suelto?: Enemigo; reloj: number; llego: boolean };
  private amparos = 0;
  private sinAmparo = 0;
  /** Los golpes que repite el jugador; y se los acaban de aprender. */
  readonly costumbres = new Costumbres();
  alAprender?: () => void;
  private pensando = 0;

  constructor(
    private readonly enemigos: readonly Enemigo[],
    private readonly bloques: readonly Bloque[],
    readonly voces: Voces,
  ) {}

  private get vivos() {
    return this.enemigos.filter((e) => e.vida > 0);
  }

  /** Empieza una oleada: decide quién es quién, sin que haya dos iguales. Manda uno de los dos jefes, y el escudo lo lleva el otro. */
  empezar(oleada: number, noticia = `el guerrero ha acabado con toda la oleada ${oleada - 1} y llegan refuerzos`) {
    this.voces.callar();
    this.consejero.olvidar();
    this.balance = undefined;
    this.oleada = oleada;
    this.vinieron = this.vivos.length;
    for (const e of this.enemigos) e.orden = undefined;
    this.tactica = undefined;
    this.desorden = this.aparta = this.sinAvisar = 0;
    this.dicho = this.celebrado = false;
    this.costumbres.olvidar();
    this.pinza = this.amparo = undefined;
    this.amparos = this.sinAmparo = 0;
    this.falta = PRIMERA;
    const [primero, ...resto] = this.porRango;
    const escudo = resto.find((e) => e.clase === 'escudo');
    // Al que manda le toca ser el que ya se sabía, para que traiga pensado qué decir; a los demás, al azar.
    const voces = barajar([...CARACTERES.keys()].filter((voz) => voz !== this.siguiente && voz !== this.acompana));
    voces.push(this.acompana);
    const quitar = (voz: number) => voces.splice(voces.indexOf(voz), 1)[0];
    if (primero) primero.voz = this.siguiente;
    if (escudo) escudo.voz = quitar(JEFES.find((voz) => voz !== this.siguiente)!);
    for (const e of this.enemigos) if (e !== primero && e !== escudo) e.voz = voces.pop() ?? this.siguiente; // Con el Patrón no viene ninguno, y sobra un nombre.
    this.nombrar();
    this.siguiente = alAzar(JEFES);
    this.acompana = alAzar(TROPA);
    this.cabecilla?.ascender();
    if (oleada > 1) this.voces.guion.contar(noticia);
  }

  /** Acaban de dar con el jugador. */
  saludar() {
    this.falta = PRIMERA;
    this.avistar();
    if (this.cabecilla?.vida) this.voces.decir(this.cabecilla, 'empieza', 0.05);
  }

  /** `quien` acaba de descubrir al jugador: lo grita al momento o, si no tiene nada pensado, lo grita otro. */
  avistar(quien?: Enemigo) {
    const hora = performance.now();
    if (hora - this.gritado < GRITA_CADA) return;
    const pueden = this.vivos.filter((e) => this.voces.tiene(e, 'visto'));
    const grita = quien && pueden.includes(quien) ? quien : pueden.find((e) => e.sabe) ?? pueden[0];
    if (!grita) return;
    this.gritado = hora;
    this.voces.decir(grita, 'visto', 0, true);
  }

  /** Quiénes hablan ahora, para tenerles frases preparadas. */
  get reparto(): Reparto {
    const { cabecilla } = this;
    const demas = this.porRango.filter((e) => e !== cabecilla).map((e) => e.voz);
    return { jefe: cabecilla?.vida ? cabecilla.voz : undefined, heredero: demas.find((voz) => JEFES.includes(voz)), demas, siguiente: this.siguiente, acompana: this.acompana, juntos: this.juntos, buscan: this.vivos.length > 0 && this.vivos.every((e) => !e.sabe && !e.tranquilo), calma: this.vivos.length > 0 && this.vivos.every((e) => e.tranquilo), cebo: this.pareja()?.cebo.voz, punal: this.pareja()?.punal.voz, aprende: cabecilla?.vida && this.oleada >= SE_FIJA ? this.costumbres.sospecha : undefined, miedo: this.vivos.some((e) => e.miedo > 0) };
  }

  /** Los que van de camino con el cabecilla: al que viene por el otro lado no lo oirían. */
  private get juntos() {
    const jefe = this.cabecilla;
    return jefe ? this.vivos.filter((e) => e.tranquilo && e.grupo.position.distanceTo(jefe.grupo.position) < JUNTOS).map((e) => e.voz) : [];
  }

  /** Quiénes harían la pinza: el tirador no vale, ni el del escudo para ir por la espalda. */
  private pareja(pedido?: Enemigo) {
    const pueden = this.vivos.filter((e) => e.clase !== 'tirador');
    const primero = (orden: readonly number[], entre: Enemigo[]) => [...entre].sort((a, b) => orden.indexOf(a.voz) - orden.indexOf(b.voz))[0];
    const cebo = pedido && pueden.includes(pedido) ? pedido : primero(CEBOS, pueden);
    const punal = primero(PUNALES, pueden.filter((e) => e !== cebo && e.clase !== 'escudo'));
    return cebo && punal ? { cebo, punal } : undefined;
  }

  /** Si el jugador abusa de un golpe, el cabecilla lo dice, y desde entonces se lo saben. */
  private aprender(dt: number) {
    const { cabecilla, costumbres } = this;
    if (!cabecilla?.vida || !cabecilla.sabe || this.oleada < SE_FIJA || !costumbres.claro) return void (this.pensando = 0);
    this.pensando += dt;
    if (!this.voces.tiene(cabecilla, 'aprende') && this.pensando < LO_PIENSA) return;
    costumbres.aprender();
    this.voces.decir(cabecilla, 'aprende', 0, true);
    this.alAprender?.();
  }

  /** Quiénes quedan y qué hace cada uno. */
  private get lista() {
    const { vivos } = this;
    const papel = { soldado: '', escudo: ' (lleva el escudo)', rapido: '', tirador: ' (dispara de lejos)', patron: '', latigo: '' };
    const caidos = this.vinieron - vivos.length;
    return `En pie: ${vivos.map((e) => `${CARACTERES[e.voz]}${papel[e.clase]}`).join(', ')}.${caidos ? ` Han caído ${caidos}.` : ''} `;
  }

  /** Cómo va la pelea, en palabras. */
  get situacion() {
    const { suya, nuestra } = this.fuerzas;
    const nivel = (v: number) => (v > 75 ? 'casi toda la' : v > 45 ? 'más o menos la mitad de la' : v > 20 ? 'poca' : 'poquísima');
    const mandan = this.cabecilla?.vida ? `Manda el ${CARACTERES[this.cabecilla.voz]}.` : 'Ahora mismo no manda nadie.';
    const furia = this.vivos.find((e) => e.voz === MECHA)?.furia;
    const mecha = furia === undefined ? '' : ` El Mecha está ${furia < 0.25 ? 'tranquilo, de momento' : furia < 0.6 ? 'calentándose' : 'a punto de explotar'}.`;
    return `Oleada ${this.oleada}. Al guerrero le queda ${nivel(suya)} vida; a la banda, ${nivel(nuestra)} vida. ${this.lista}${mandan}${mecha}`;
  }

  private get porRango() {
    return this.vivos.sort((a, b) => MANDAN[a.clase] - MANDAN[b.clase]);
  }

  /** Solo pueden mandar los jefes: si no queda ninguno, no manda nadie. */
  private nombrar() {
    this.cabecilla = this.porRango.find((e) => JEFES.includes(e.voz));
    for (const e of this.enemigos) e.manda = e === this.cabecilla;
  }

  /** Cuando da la señal de atacar todos a la vez, devuelve quiénes van los primeros. */
  actualizar(jugador: Vector3, pelea: boolean, dt: number): Enemigo[] | undefined {
    this.sinAvisar -= dt;
    this.desconcierto -= dt;
    this.sinAmparo -= dt;
    this.fijarse(jugador, dt);
    const { vivos } = this;
    if (!pelea) {
      if (!this.celebrado && vivos.length) this.voces.decir(this.voces.alguno(vivos, 'victoria'), 'victoria', 0.9, true);
      this.celebrado = true;
      this.soltar();
      return;
    }
    if (!vivos.length) return;
    if (this.cabecilla?.vida === 0) this.perder(jugador);
    this.aprender(dt);
    if (vivos.length === 1 && vivos[0].sabe && !this.dicho && this.enemigos.some((e) => e.vida === 0 && e.estado !== 'fuera')) {
      this.dicho = true;
      this.soltar();
      this.voces.decir(vivos[0], 'solo', 0.5, true);
    }
    if (this.desorden > 0) {
      this.desorden -= dt;
      if (this.desorden < DESORDEN - 2) this.soltar(); // Se les pasa el susto, pero cada uno va por su lado.
      if (this.desorden > 0) return;
      this.nombrar();
      if (vivos.length > 1 && this.cabecilla?.sabe) this.voces.decir(this.cabecilla, 'relevo', 0, true);
      this.falta = DESCANSO[0] / 2;
    }
    if (this.aparta > 0) {
      this.aparta -= dt;
      if (this.aparta <= 0) this.soltar();
      return;
    }
    // Si le han perdido la pista, no hay táctica que valga: a buscarlo (sigilo.ts).
    if (!vivos.some((e) => e.sabe)) {
      this.soltar();
      this.falta = Math.max(this.falta, 1.5);
      return;
    }
    if (this.amparo) return this.amparar(this.amparo, jugador, dt);
    if (this.pedirAmparo(jugador)) return;
    if (this.tactica) return this.seguir(this.tactica, jugador, dt);
    this.falta -= dt;
    if (this.falta <= ANTELACION && vivos.length > 1 && this.consejero.libre) this.consultar(jugador);
    if (this.falta <= 0 && vivos.length > 1) this.ordenar(jugador);
  }

  /** El jugador tiene el fuego a punto. */
  avisarFuego(jugador: Vector3) {
    const { vivos, cabecilla } = this;
    if (this.sinAvisar > 0 || this.amparo || this.desorden > 0 || vivos.length < 2 || !cabecilla?.vida || !cabecilla.sabe) return;
    this.sinAvisar = APARTARSE.cada;
    this.soltar();
    this.aparta = APARTARSE.dura;
    this.voces.decir(cabecilla, 'fuego', 0, true);
    // Cada uno a un lado, de través al jugador.
    vivos.forEach((e, i) => {
      if (!e.sabe) return;
      const { x, z } = e.grupo.position;
      const [dx, dz] = [x - jugador.x, z - jugador.z];
      const d = Math.hypot(dx, dz) || 1;
      const k = ((i % 2 ? 1 : -1) * APARTARSE.metros) / d;
      e.orden = { sitio: { x: x + dz * k, z: z - dx * k } };
    });
  }

  /** El jugador se ha teletransportado. */
  desconcertar() {
    const vivos = this.vivos.filter((e) => e.sabe);
    if (this.desconcierto > 0 || !vivos.length || Math.random() < 0.4) return;
    this.desconcierto = 9;
    this.voces.decir(this.voces.alguno(vivos, 'magia'), 'magia', 0.25);
  }

  private sinSalto = 0;

  /** El jugador no para de esquivar. */
  alEsquivarMucho?: () => void;

  /** Apunta lo que hace el jugador. */
  anotar(hecho: Hecho) {
    if (hecho === 'sube') this.voces.guion.contar('el guerrero se ha subido a un sitio alto');
    if (hecho === 'teletransporte') this.voces.guion.contar('el guerrero se ha teletransportado con magia');
    this.hechos[hecho] = (this.hechos[hecho] ?? 0) + 1;
  }

  /** Salta encima de ellos: uno que lo tenga cerca avisa a los demás. */
  private avisarSalto(jugador: Vector3) {
    this.sinSalto = SALTO.cada;
    const cerca = this.vivos.filter((e) => e.sabe && !e.orden?.calla && !e.orden?.agacha && e.grupo.position.distanceTo(jugador) < SALTO.cerca && this.voces.tiene(e, 'salta'));
    if (this.vivos.length > 1 && cerca.length && this.voces.interrumpible) this.voces.decir(this.voces.alguno(cerca, 'salta'), 'salta', 0, true);
  }

  private fijarse(jugador: Vector3, dt: number) {
    const esquiva = this.rival?.estado === 'esquiva';
    if (esquiva && !this.esquivaba) {
      this.anotar('esquiva');
      const hora = performance.now();
      this.volteretas = [...this.volteretas.filter((v) => hora - v < 5000), hora];
      if (this.volteretas.length >= 3) this.alEsquivarMucho?.();
    }
    this.esquivaba = esquiva;
    this.sinSalto -= dt;
    if (!esquiva && jugador.y - alturaSuelo(this.bloques, jugador) > SALTO.alto && this.sinSalto <= 0) this.avisarSalto(jugador);
    // Con el pie en algo alto, no en mitad de un salto.
    const subido = jugador.y > 0.9 && jugador.y - alturaSuelo(this.bloques, jugador) < 0.05;
    if (subido && !this.subido) this.anotar('sube');
    this.subido = subido;
  }

  /** Vida que le queda a cada bando, en tanto por ciento. */
  get fuerzas() {
    return { suya: this.suya, nuestra: this.nuestra / this.vinieron };
  }

  private get nuestra() {
    return this.enemigos.reduce((suma, e) => suma + (e.vidaMaxima ? (100 * e.vida) / e.vidaMaxima : 0), 0);
  }

  private get suya() {
    return this.rival ? (100 * this.rival.vida) / this.rival.vidaMaxima : 100;
  }

  /** Cierra las cuentas de la última orden. */
  private saldar() {
    const { balance } = this;
    if (!balance) return;
    this.pasadas.push({ tactica: balance.tactica, hizo: Math.max(0, balance.rival - this.suya), costo: Math.max(0, balance.nuestra - this.nuestra) });
    this.pasadas = this.pasadas.slice(-RECUERDA);
    this.balance = undefined;
  }

  /** Le pregunta a Haiku qué mandar, con tiempo para que conteste antes de que haga falta. */
  private consultar(jugador: Vector3) {
    const planes = this.planear(jugador);
    const { cabecilla } = this;
    if (!planes || !cabecilla) return;
    this.saldar();
    this.consejero.pedir({
      oleada: this.oleada,
      enemigos: [cabecilla, ...this.vivos.filter((e) => e !== cabecilla)].map((e) => ({
        id: this.enemigos.indexOf(e),
        clase: e.clase,
        vida: (100 * e.vida) / e.vidaMaxima,
        lejos: e.grupo.position.distanceTo(jugador),
      })),
      vida: this.suya,
      posibles: Object.keys(planes) as Tactica[],
      hechos: this.hechos,
      pasadas: this.pasadas,
    });
    this.hechos = {};
  }

  private soltar() {
    this.tactica = this.pinza = this.amparo = undefined;
    for (const e of this.enemigos) {
      e.orden = undefined;
      e.distrae = false;
    }
  }

  /** Al jefe le queda poca vida y tiene quien lo tape: se retira. */
  private pedirAmparo(jugador: Vector3) {
    const { cabecilla: jefe } = this;
    if (!jefe?.vida || !jefe.sabe || jefe.estado !== 'pie' || this.oleada < SE_FIJA || this.sinAmparo > 0 || this.amparos >= AMPARO.veces || jefe.vida > jefe.vidaMaxima * AMPARO.pide) return false;
    const guardias = this.vivos.filter((e) => e !== jefe && e.sabe && e.clase !== 'tirador');
    const sitio = guardias.length ? this.retirada(jefe, jugador) : undefined;
    if (!sitio) return false;
    this.soltar();
    this.amparos++;
    const cerca = (e: Enemigo) => e.grupo.position.distanceTo(jugador);
    // Si hay bastantes, uno sigue peleando; el del escudo, no.
    const suelto = guardias.length > 2 ? guardias.filter((e) => e.clase !== 'escudo').sort((a, b) => cerca(a) - cerca(b))[0] : undefined;
    this.amparo = { jefe, suelto, reloj: 0, llego: false };
    jefe.orden = { sitio, cura: true };
    this.voces.decir(jefe, 'cubrir', 0, true);
    this.voces.guion.contar(`el ${CARACTERES[jefe.voz]}, malherido, se ha apartado a recuperarse mientras los suyos lo cubren`);
    return true;
  }

  /** Lo más lejos del jugador que pueda, por el lado en el que ya está. */
  private retirada(jefe: Enemigo, jugador: Vector3) {
    const { x, z } = jefe.grupo.position;
    const rumbo = Math.atan2(x - jugador.x, z - jugador.z);
    const lejos = (p: { x: number; z: number }) => Math.hypot(p.x - jugador.x, p.z - jugador.z);
    const [mejor] = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]
      .map((giro) => ({ giro, sitio: this.alrededor(jugador, rumbo + giro, AMPARO.metros) }))
      .sort((a, b) => lejos(b.sitio) - Math.abs(b.giro) - (lejos(a.sitio) - Math.abs(a.giro)));
    return lejos(mejor.sitio) > 4 ? { x: mejor.sitio.x, z: mejor.sitio.z } : undefined;
  }

  /** Los demás se ponen entre el jefe y el jugador, y giran con él. Se acaba si le dan, si se quedan sin nadie o si ya está mejor. */
  private amparar(amparo: NonNullable<Mando['amparo']>, jugador: Vector3, dt: number) {
    const { jefe, suelto } = amparo;
    amparo.reloj += dt;
    const demas = this.vivos.filter((e) => e !== jefe);
    const guardias = demas.filter((e) => e !== suelto && e.sabe && e.clase !== 'tirador');
    const bien = jefe.vida >= jefe.vidaMaxima * AMPARO.vuelve;
    if (!jefe.orden || !guardias.length || bien || amparo.reloj > AMPARO.tope) {
      if (!jefe.orden && amparo.llego) this.voces.guion.contar(`el guerrero ha llegado hasta el ${CARACTERES[jefe.voz]} y no lo ha dejado recuperarse`);
      this.soltar();
      this.sinAmparo = AMPARO.entre;
      this.falta = DESCANSO[0] / 2;
      if (!bien) return;
      this.voces.decir(jefe, 'ahora', 0, true);
      this.voces.guion.contar(`el ${CARACTERES[jefe.voz]} se ha recuperado y vuelve a la pelea`);
      return demas;
    }
    if (jefe.curando) {
      amparo.llego = true;
      jefe.vida = Math.min(jefe.vidaMaxima, jefe.vida + jefe.vidaMaxima * AMPARO.porSegundo * dt);
    }
    const { x, z } = jefe.grupo.position;
    const [dx, dz] = [jugador.x - x, jugador.z - z];
    const d = Math.hypot(dx, dz) || 1;
    const [ax, az] = [dx / d, dz / d];
    const delante = Math.min(AMPARO.delante, d * 0.5);
    // De un lado a otro, según están; el del escudo, en el centro.
    const deLado = (e: Enemigo) => (e.grupo.position.x - x) * az - (e.grupo.position.z - z) * ax;
    const fila = guardias.filter((e) => e.clase !== 'escudo').sort((a, b) => deLado(a) - deLado(b));
    const escudo = guardias.find((e) => e.clase === 'escudo');
    if (escudo) fila.splice(Math.round(fila.length / 2), 0, escudo);
    fila.forEach((e, i) => {
      const lado = (i - (fila.length - 1) / 2) * AMPARO.hueco;
      e.orden = { sitio: { x: x + ax * delante + az * lado, z: z + az * delante - ax * lado }, guarda: true, llegado: e.orden?.llegado };
    });
  }

  /** Cae el cabecilla: se asustan y se echan atrás. */
  private perder(jugador: Vector3) {
    this.soltar();
    this.costumbres.olvidar(); // Era el que se fijaba.
    this.aparta = 0;
    this.cabecilla = undefined;
    this.desorden = DESORDEN;
    const { vivos } = this;
    // Si nadie lo ha visto caer, tampoco lo dicen.
    if (vivos.length < 2 || !vivos.some((e) => e.sabe)) return;
    this.voces.decir(this.voces.alguno(vivos, 'caido'), 'caido', 0.4, true);
    for (const e of vivos) {
      if (!e.sabe) continue;
      const { x, z } = e.grupo.position;
      const rumbo = Math.atan2(x - jugador.x, z - jugador.z) + (Math.random() - 0.5) * 1.6;
      e.orden = { sitio: this.alrededor(jugador, rumbo, 6.5) };
    }
  }

  private ordenar(jugador: Vector3) {
    const consejo = this.consejero.recoger();
    if (consejo === 'espera') return;
    const planes = this.planear(jugador);
    if (!planes) {
      this.falta = 1;
      return;
    }
    this.falta = DESCANSO[0] + Math.random() * DESCANSO[1];
    // Mientras lo pensaba puede haber dejado de poderse: entonces, su segunda opción.
    const elige = consejo && [consejo.tactica, consejo.otra].find((t) => t && planes[t]);
    if (consejo && elige) {
      this.falta = DESCANSO[0] + (consejo.prisa ? 0 : DESCANSO[1]);
      return this.mandar(elige, planes, consejo);
    }
    // Sin Haiku, al azar, sin repetir.
    const posibles = Object.keys(planes) as Tactica[];
    const nuevas = posibles.filter((t) => t !== this.anterior);
    this.mandar(alAzar(nuevas.length ? nuevas : posibles), planes);
  }

  /** Lo que se puede hacer ahora mismo; nada, si aún no están cerca. */
  private planear(jugador: Vector3): Planes | undefined {
    const { vivos, cabecilla } = this;
    if (!cabecilla || vivos.some((e) => !e.sabe || !seVen(e.grupo.position, jugador)) || cabecilla.grupo.position.distanceTo(jugador) > ALCANCE) return;
    const demas = vivos.filter((e) => e !== cabecilla);
    const planes: Planes = { rodear: () => demas.forEach((e) => (e.orden = { sitio: e.grupo.position })) };

    const huecos = this.escondites(jugador);
    if (huecos.length) {
      planes.emboscada = (elegido) => {
        // Uno se queda peleando; si son más de dos, no es el cabecilla. Se esconden primero los más heridos.
        const pedido = vivos.find((e) => this.enemigos.indexOf(e) === elegido);
        const cebo = pedido ? pedido : demas.length > 1 ? (demas.find((e) => e.voz === PRIMO) ?? demas.find((e) => e.clase === 'escudo' || e.clase === 'soldado') ?? demas[0]) : cabecilla;
        const heridos = vivos.filter((e) => e !== cebo).sort((a, b) => a.vida / a.vidaMaxima - b.vida / b.vidaMaxima);
        for (const e of heridos) {
          const sitio = huecos.shift();
          if (!sitio) break;
          e.orden = { sitio, agacha: true };
        }
      };
    }
    const tirador = demas.find((e) => e.clase === 'tirador');
    const alto = tirador && this.altos(jugador, tirador.grupo.position)[0];
    if (alto) planes.altura = () => (tirador.orden = { ...alto, tira: true });
    const escudo = vivos.find((e) => e.clase === 'escudo');
    if (escudo && vivos.length > 2) {
      planes.muro = () => {
        this.muro = Math.min(6, Math.max(4, escudo.grupo.position.distanceTo(jugador)));
        for (const e of vivos) if (e.clase !== 'tirador') e.orden = { sitio: e.grupo.position };
      };
    }
    // Sin que el cebo tenga qué decir no hay pista de que viene la pinza: no sería justo.
    const pareja = this.pareja();
    if (pareja && this.voces.tiene(pareja.cebo, 'distrae')) {
      planes.pinza = () => {
        this.pinza = { ...pareja, detras: false, visto: 0 };
        pareja.cebo.distrae = true;
        for (const e of vivos) if (e !== pareja.cebo && e.clase !== 'tirador') e.orden = { sitio: e.grupo.position, calla: e === pareja.punal };
      };
    }
    return planes;
  }

  private mandar(tactica: Tactica, planes: Planes, consejo?: Consejo) {
    this.soltar();
    this.saldar();
    planes[tactica]!(consejo?.cebo);
    this.balance = { tactica, rival: this.suya, nuestra: this.nuestra };
    this.tactica = this.anterior = tactica;
    this.reloj = 0;
    for (const e of this.enemigos) e.avisado = false;
    // La pinza no se canta: el que distrae le habla al jugador, y esa es la pista.
    if (tactica === 'pinza') return this.voces.decir(this.pinza!.cebo, 'distrae', 0, true);
    this.voces.decir(this.cabecilla!, tactica, 0, true);
    this.voces.guion.contar(`el cabecilla ha mandado ${CUENTA[tactica]}`);
    const mandados = this.vivos.filter((e) => e.orden && e !== this.cabecilla);
    if (mandados.length) this.voces.decir(this.voces.alguno(mandados, 'voy'), 'voy', 0.3);
  }

  /** Los lleva a su sitio y ve si ya es el momento. */
  private seguir(tactica: Tactica, jugador: Vector3, dt: number) {
    const antes = this.reloj;
    this.reloj += dt;
    if (tactica === 'pinza') return this.cerrarPinza(jugador, dt);
    const mandados = this.vivos.filter((e) => e.orden);
    const colocados = mandados.length > 0 && mandados.every((e) => e.orden!.llegado);
    if (tactica === 'rodear') this.cercar(mandados, jugador);
    if (tactica === 'muro') this.avanzarMuro(mandados, jugador, dt);
    const cerca = (e: Enemigo, metros: number) => Math.hypot(e.grupo.position.x - jugador.x, e.grupo.position.z - jugador.z) < metros;

    if (tactica === 'altura') {
      const [arriba] = mandados;
      if (arriba?.orden!.llegado && !arriba.avisado) {
        arriba.avisado = true;
        this.voces.decir(arriba, 'voy');
      }
      // Si el jugador llega hasta él, o lo tira abajo, se acabó el plan.
      if (!arriba || this.reloj > TOPE.altura || (arriba.orden!.llegado && cerca(arriba, 1.8))) this.soltar();
      return;
    }
    let ya = !mandados.length || this.reloj > TOPE[tactica];
    // Antes de dar la señal acaba de decir la orden.
    const callado = !this.cabecilla?.habla;
    if (tactica === 'rodear') ya ||= colocados && callado && this.reloj > 1.6;
    if (tactica === 'muro') ya ||= callado && this.muro <= 2.5;
    if (tactica === 'emboscada') ya ||= this.reloj > 1.2 && mandados.some((e) => e.orden!.llegado && cerca(e, TRAMPA));
    if (!ya) return;
    this.soltar();
    // Si no ha dado tiempo ni a oír la orden, no hay señal que dar.
    if (antes < 0.8 || !this.cabecilla) return;
    this.voces.decir(this.cabecilla, 'ahora', 0, true);
    return mandados;
  }

  /** Uno da la vuelta por fuera, callado, mientras el otro entretiene al jugador de frente. Si el jugador lo ve venir, se acabó. */
  private cerrarPinza(jugador: Vector3, dt: number) {
    const { pinza } = this;
    if (!pinza || !pinza.cebo.vida || !pinza.punal.vida || !pinza.punal.orden || !this.rival || this.reloj > TOPE.pinza) return void this.soltar();
    const { cebo, punal } = pinza;
    const giro = this.rival.grupo.rotation.y;
    const rumbo = ({ grupo: { position: p } }: Enemigo) => Math.atan2(p.x - jugador.x, p.z - jugador.z);
    const suyo = rumbo(punal) - giro;
    const angulo = Math.atan2(Math.sin(suyo), Math.cos(suyo));
    const [aparte, lado] = [Math.abs(angulo), angulo < 0 ? -1 : 1];
    const lejos = Math.hypot(punal.grupo.position.x - jugador.x, punal.grupo.position.z - jugador.z);
    pinza.detras ||= aparte > PINZA.detras;
    pinza.visto = pinza.detras && aparte < PINZA.vista ? pinza.visto + dt : 0;
    if (pinza.visto > PINZA.pilla) {
      this.soltar();
      punal.cortarse();
      this.voces.decir(punal, 'pillado', 0, true);
      this.voces.guion.contar(`el guerrero se ha girado a tiempo y ha pillado al ${CARACTERES[punal.voz]}, que le iba por la espalda`);
      return;
    }
    const ya = this.reloj > PINZA.avisa;
    if (ya && aparte > PINZA.detras && lejos < PINZA.ataca) {
      this.soltar();
      return [punal];
    }
    const paso = Math.min(0.8, Math.PI - aparte) * lado;
    punal.orden = { sitio: this.alrededor(jugador, giro + angulo + paso, aparte < PINZA.detras ? PINZA.vuelta : ya ? 1.8 : PINZA.espera), calla: true };
    // Los demás, con el que distrae, para que el jugador mire hacia allí.
    const frente = rumbo(cebo);
    this.vivos.filter((e) => e.orden && e !== punal).forEach((e, i) => (e.orden = { sitio: this.alrededor(jugador, frente + (i % 2 ? -0.7 : 0.7), PINZA.frente) }));
  }

  /** Se abren en círculo; el cabecilla, si no lleva orden, queda de frente. */
  private cercar(mandados: Enemigo[], jugador: Vector3) {
    const { x, z } = this.cabecilla!.grupo.position;
    const frente = Math.atan2(x - jugador.x, z - jugador.z);
    const vuelta = 2 * Math.PI;
    mandados
      .map((e) => {
        const p = e.grupo.position;
        const angulo = Math.atan2(p.x - jugador.x, p.z - jugador.z) - frente;
        return { e, angulo: ((angulo % vuelta) + vuelta) % vuelta };
      })
      .sort((a, b) => a.angulo - b.angulo)
      .forEach(({ e, angulo }, i) => {
        // Van dando la vuelta por fuera, no a través de él.
        const falta = (vuelta * (i + 1)) / (mandados.length + 1) - angulo;
        const paso = Math.min(0.8, Math.max(-0.8, falta));
        const { llegado } = e.orden!;
        e.orden = { sitio: this.alrededor(jugador, frente + angulo + paso, CERCO), llegado: llegado && Math.abs(falta) < 0.5 };
      });
  }

  private avanzarMuro(mandados: Enemigo[], jugador: Vector3, dt: number) {
    const escudo = mandados.find((e) => e.clase === 'escudo');
    if (!escudo) return this.soltar();
    const { x, z } = escudo.grupo.position;
    const rumbo = Math.atan2(x - jugador.x, z - jugador.z);
    const detras = mandados.filter((e) => e !== escudo);
    // Avanza cuando ya están todos detrás.
    if (this.reloj > 1.8) this.muro -= 1.3 * dt;
    escudo.orden = { sitio: this.alrededor(jugador, rumbo, this.muro) };
    detras.forEach((e, i) => {
      const fila = this.muro + 1.15 + 0.85 * Math.floor(i / 2);
      const lado = detras.length === 1 ? 0 : i % 2 ? 0.45 : -0.45;
      e.orden = { sitio: this.alrededor(jugador, rumbo + lado / fila, fila) };
    });
  }

  /** Un sitio despejado a esos metros del jugador, o a menos si no cabe. */
  private alrededor(jugador: Vector3, rumbo: number, metros: number) {
    for (let r = metros; r > 1.8; r -= 0.6) {
      const p = { x: jugador.x + Math.sin(rumbo) * r, y: 0.5, z: jugador.z + Math.cos(rumbo) * r };
      if (seVen(jugador, p) && !tocaPared(p, 0.5) && !dentroDeBloque(this.bloques, p, 0.35)) return p;
    }
    return { x: jugador.x + Math.sin(rumbo) * 1.8, z: jugador.z + Math.cos(rumbo) * 1.8 };
  }

  /** Sitios detrás de muretes y cajas donde el jugador no los vería, del más cercano al más lejano. */
  private escondites(jugador: Vector3) {
    const ojos = { x: jugador.x, y: jugador.y + OJOS, z: jugador.z };
    const sitios: { x: number; z: number; lejos: number }[] = [];
    for (const { x, z, bloque } of escondites(this.bloques)) {
      if (bloque.y1 > 1.5) continue;
      const lejos = Math.hypot(x - jugador.x, z - jugador.z);
      if (lejos < 3 || lejos > LEJOS || !seVen(jugador, { x, z })) continue;
      const y = alturaCalle({ x, z }) + AGACHADO;
      const d = Math.hypot(lejos, y - ojos.y);
      const hacia = { x: (x - ojos.x) / d, y: (y - ojos.y) / d, z: (z - ojos.z) / d };
      if (distanciaLibre(this.bloques, ojos, hacia, d, 0) > d - 0.2) continue;
      if (sitios.every((s) => Math.hypot(s.x - x, s.z - z) > 0.9)) sitios.push({ x, z, lejos });
    }
    return sitios.sort((a, b) => a.lejos - b.lejos);
  }

  /** Sitios altos donde cabe uno de pie, y al alcance de un salto: primero, el que más cerca le queda. */
  private altos(jugador: Vector3, desde: Vector3) {
    return this.cercanos(jugador)
      .filter((b) => b.y1 >= 1 && Math.min(b.x1 - b.x0, b.z1 - b.z0) > 1)
      .map((b) => ({ sitio: { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }, alto: b.y1 }))
      .filter(({ sitio, alto }) => alto < 2.3 && alturaSuelo(this.bloques, { ...sitio, y: 9 }) === alto && Math.hypot(sitio.x - jugador.x, sitio.z - jugador.z) > 4)
      .sort((a, b) => Math.hypot(a.sitio.x - desde.x, a.sitio.z - desde.z) - Math.hypot(b.sitio.x - desde.x, b.sitio.z - desde.z));
  }

  private cercanos(jugador: Vector3) {
    return this.bloques.filter((b) => !b.mueble && Math.hypot((b.x0 + b.x1) / 2 - jugador.x, (b.z0 + b.z1) / 2 - jugador.z) < ALCANCE);
  }
}
