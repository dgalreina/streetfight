/**
 * Lo que van a decir los enemigos, inventado sobre la marcha: se encarga unos segundos antes, y cada frase espera aquí, ya con voz,
 * a que llegue su momento. En desarrollo lo atiende servidor/local.ts.
 */
import type { Aprendido } from './aprender';
import { Archivo } from './archivo';
import { LATIGADORA, BOCAS, OLFATOS, PRIMO, RISAS } from './caracteres';
import { apuntar, type Cuenta } from './gasto';

/** Los momentos para los que se inventan frases, de más a menos urgentes. */
export const MOMENTOS = [
  'visto', 'rodear', 'falla', 'ahora', 'voy', 'empieza', 'duele', 'emboscada', 'fuego', 'muro', 'acierta', 'altura',
  'compi', 'fallafuego', 'solo', 'magia', 'pierden', 'animado', 'combo', 'repite', 'esquiva', 'caido', 'relevo', 'victoria',
  'charla', 'pulla', 'busca', 'finge', 'disimula', 'distrae', 'pillado', 'aprende', 'falta', 'miedo', 'cubrir', 'consigna', 'salta', 'socorro', 'mordido',
] as const;
export type DeBanda = (typeof MOMENTOS)[number];
/** Los de la chica del látigo (solista.ts). */
export const DE_ELLA = ['llega', 'reta', 'esquivo', 'tocado', 'atrapa', 'suelta', 'apurada', 'gana'] as const;
export type DeElla = (typeof DE_ELLA)[number];
export type Momento = DeBanda | DeElla;
/** Los que se encargan sin esperar, y cuántas frases se juntan antes de encargar los demás. */
const URGENTES: readonly Momento[] = ['falla'];
const JUNTAS = 5;
/** Los que solo le tocan al cabecilla. */
const DEL_JEFE: readonly Momento[] = ['empieza', 'rodear', 'emboscada', 'muro', 'altura', 'ahora', 'fuego', 'cubrir'];
/** De estos conviene que cada uno tenga el suyo: salen a menudo. */
const DE_CADA_UNO: readonly Momento[] = ['visto', 'falla', 'acierta', 'duele'];

/**
 * Lo que depende de cuántos son y de quiénes: solo vale mientras estén en pie los mismos. Se pide con la voz rápida, para tenerlo
 * enseguida si cae alguno.
 */
/** Peleando nadie contesta a nadie: solo en estos momentos hay tiempo. */
export const CON_REPLICA: readonly Momento[] = ['charla', 'busca', 'finge', 'disimula', 'falta', 'miedo', 'victoria'];

export const DE_GRUPO: readonly Momento[] = ['visto', 'empieza', 'rodear', 'ahora', 'fuego', 'emboscada', 'muro', 'altura', 'relevo', 'voy', 'cubrir'];
const POR_GRUPO = 6;

/**
 * El palique: lo que hablan de camino, peleando o buscando al jugador. Va por su cuenta, con la voz rápida, y siempre hay
 * de sobra: charlas para los que vienen y para los que vendrán, consignas para la pelea y alguna pulla suelta.
 */
const PALIQUE: readonly Momento[] = ['charla', 'pulla', 'consigna', 'busca', 'finge', 'disimula', 'distrae', 'pillado', 'aprende', 'falta', 'miedo', 'mordido'];
/** Lo que solo hace uno al buscar: que lo tenga pensado. */
const TEATRO: readonly { quien: number; momento: Momento }[] = [{ quien: RISAS, momento: 'finge' }, { quien: PRIMO, momento: 'disimula' }];
const QUIERE = { charlas: 3, luego: 2, pullas: 1, consignas: 4, buscan: 5, porSi: 2, miedo: 4, mordidos: 3 };
/** Encargos a la vez, y segundos que vale una pulla: hablan de lo que acaba de pasar. */
const A_LA_VEZ = 3;
const VALE = 50;

export interface Encargo {
  /** `quien` es el carácter: su número en voces/personalidades.json. */
  pide: { quien: number; momento: Momento; /** Con quiénes, si es una charla. */ con?: number[]; /** El que ya se sabe, si es para avisar de eso. */ golpe?: Aprendido; /** El que falta, si es para llamarlo. */ de?: number }[];
  presentes: number[];
  /** Cómo va la pelea y lo último que ha pasado, en palabras. */
  situacion: string;
  pasado: string[];
  dichas: string[];
  /** Con la voz que menos tarda, aunque no actúe. */
  rapida?: boolean;
}

interface Dicha {
  quien: number;
  texto: string;
  /** WAV o MP3, en base64. */
  audio: string;
  /** Lo que le contesta otro, y así hasta que acaben. */
  replica?: Dicha;
}

export interface Ocurrencia extends Dicha {
  momento: Momento;
  con?: number[];
  golpe?: Aprendido;
  de?: number;
  /** Dicha con la voz de reserva, que no es la suya. */
  prestada?: boolean;
}

export interface Lista {
  quien: number;
  audio: ArrayBuffer;
  prestada?: boolean;
  replica?: Lista;
}

/** Quiénes hay ahora y quién manda, y quién mandará en la oleada siguiente. */
export interface Reparto {
  jefe?: number;
  /** Si no hay quien mande, quién va a tomar el mando; nada, si no queda ninguno que pueda. */
  heredero?: number;
  demas: number[];
  siguiente: number;
  /** Quién irá seguro con él. */
  acompana: number;
  /** Los que van juntos de camino, si van varios. */
  juntos: number[];
  /** Lo han perdido de vista y lo buscan. */
  buscan: boolean;
  /** Vienen de camino, sin haber visto al jugador. */
  calma: boolean;
  /** Los que harían una pinza. */
  cebo?: number;
  punal?: number;
  /** El golpe que el jefe está a punto de aprenderse. */
  aprende?: Aprendido;
  /** Al que van a echar en falta, y quién lo llamará; y si tienen miedo. */
  falta?: { de: number; quien: number };
  miedo?: boolean;
}

const servidor = (): string => import.meta.env.VITE_FRASES ?? (import.meta.env.DEV ? '/api/frases' : '');
/** Frases por encargo, la primera vez y las demás: se piden de pocos caracteres, porque Google cuenta uno a uno a los que hablan. */
const POR_ENCARGO = [6, 12];
const CARAS = { actuando: 2, reserva: 5 };
/** Segundos que se junta trabajo antes de encargarlo, y lo que se espera a que esté todo. */
const JUNTAR = 2.5;
const ESPERA = 30;
/** Tras un fallo se deja en paz un rato, cada vez más largo, en segundos. */
const PAUSA = 8;
/** Lo de quien pelea solo: cuántas se juntan antes de encargarlas, y los segundos entre un encargo y otro, también si falla. */
const ENSAYA = { juntas: 3, cada: 4, fallo: 15 };
/** Lo dicho, también en otras partidas: lo que se guarda, lo que se le recuerda a Haiku, y de eso, cuánto de cada momento que se pide. */
const DICHO = { guarda: 400, cuenta: 60, porMomento: 6 };
const GUARDADO = 'streetfight-dichas';

function recordar(): [momento: string, texto: string][] {
  try {
    const guardado = JSON.parse(localStorage.getItem(GUARDADO) ?? '[]');
    return Array.isArray(guardado) ? guardado.filter((d) => Array.isArray(d) && typeof d[1] === 'string') : [];
  } catch {
    return []; // Navegación privada o dato estropeado.
  }
}

/** Quiénes están, en una palabra. */
const firmar = (estan: readonly number[]) => [...estan].sort().join('');
/** La voz de la chica del látigo: lo guardado con otra no vuelve a sonar. Se cambia a la vez que `eleven`, en voces/latigadora.json, o que su manera de hablar. */
const VOZ = 'sira mala';
const claveDe = (quien: number, momento: Momento, firma: string) => (DE_GRUPO.includes(momento) ? `${quien} ${momento} ${firma}` : `${quien} ${momento}${quien === LATIGADORA ? ` ${VOZ}` : ''}`);
const barajar = <T>(cosas: readonly T[]) => cosas.map((c) => [Math.random(), c] as const).sort((a, b) => a[0] - b[0]).map(([, c]) => c);

const binario = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer;

export class Guion {
  private activo = servidor() !== '';
  private readonly listas = new Map<string, Lista>();
  private readonly archivo = new Archivo();
  /** Lo que está encargado y aún no ha llegado. */
  private readonly pedidas = new Set<string>();
  private paliques: { momento: Momento; quienes: number[]; lista: Lista; desde: number; golpe?: Aprendido; de?: number }[] = [];
  /** Encargos de palique en marcha. */
  private enMarcha: Encargo['pide'][] = [];
  /** Los que hay en pie. */
  private firma = '';
  private readonly deGrupo = new Set<string>();
  private calla = 0;
  private tropiezos = 0;
  private readonly pasado: string[] = [];
  private readonly dichas = recordar();
  private caras = CARAS.actuando;
  private espera = 0;
  /** Aún no ha encargado nada. */
  sinEstrenar = true;
  private fallos = 0;
  private ensaya = false;
  private sinEnsayar = 0;
  /** Para el letrero de medidas: qué voz ha hablado la última vez y cuánto ha tardado el encargo, en segundos. */
  ultima?: { voz: string; tarda: number };

  get preparadas() {
    return this.listas.size + this.paliques.length;
  }

  tiene(quien: number, momento: Momento) {
    if (PALIQUE.includes(momento)) return this.paliques.some((p) => p.momento === momento && p.quienes[0] === quien);
    const clave = claveDe(quien, momento, this.firma);
    return this.listas.has(clave) || this.archivo.tiene(clave);
  }

  /** La entrega para decirla ya: una nueva si la hay, y si no, de las de otras veces. */
  sacar(quien: number, momento: Momento): Lista | undefined {
    if (PALIQUE.includes(momento)) return this.gastar(this.paliques.find((p) => p.momento === momento && p.quienes[0] === quien));
    const clave = claveDe(quien, momento, this.firma);
    const lista = this.listas.get(clave);
    if (!lista) return this.archivo.sacar(clave);
    this.listas.delete(clave);
    if (!lista.prestada) this.archivo.guardar(clave, lista);
    return lista;
  }

  /** Una charla en la que solo hablen de estos. */
  sacarCharla(estan: readonly number[]) {
    return this.gastar(this.paliques.find((p) => p.momento === 'charla' && p.quienes.every((q) => estan.includes(q))));
  }

  private gastar(palique?: (typeof this.paliques)[number]): Lista | undefined {
    if (!palique) return;
    this.paliques.splice(this.paliques.indexOf(palique), 1);
    return palique.lista;
  }

  /** Apunta algo que ha pasado, por si da para una pulla. */
  contar(que: string) {
    if (this.pasado.at(-1) === que) return;
    this.pasado.push(que);
    if (this.pasado.length > 12) this.pasado.shift();
  }

  /** Repone lo que falta. Con el tiempo real; no se llama con el juego parado. */
  actualizar(reparto: Reparto, situacion: () => string, dt: number) {
    if (!this.activo) return;
    this.firma = firmar(this.presentes(reparto));
    const todo = this.faltan(reparto);
    this.agrupar(todo.filter((f) => DE_GRUPO.includes(f.momento)), reparto, situacion);
    this.platicar(reparto, situacion, dt);
    if (this.pedidas.size) return;
    this.espera -= dt;
    if (this.espera > 0) return;
    const faltan = todo.filter((f) => !DE_GRUPO.includes(f.momento));
    const caras = [...new Set(faltan.map((f) => f.quien))].slice(0, this.caras);
    const pide = faltan.filter((f) => caras.includes(f.quien)).slice(0, POR_ENCARGO[this.sinEstrenar ? 0 : 1]);
    // Se junta trabajo, salvo que falte algo de lo que más se usa.
    if (!pide.length || (pide.length < JUNTAS && !URGENTES.includes(pide[0].momento))) return;
    this.espera = JUNTAR;
    this.sinEstrenar = false;
    void this.encargar({
      pide,
      presentes: this.presentes(reparto),
      situacion: situacion(),
      pasado: this.pasado,
      dichas: this.gastadas(pide.map((p) => p.momento)),
    });
  }

  /** Repone lo de quien pelea solo: con la voz rápida, y todo junto, que son frases sueltas. */
  ensayar(quien: number, momentos: readonly DeElla[], situacion: () => string, dt: number) {
    this.sinEnsayar -= dt;
    if (!this.activo || this.ensaya || this.sinEnsayar > 0) return;
    const faltan = momentos.filter((momento) => !this.listas.has(claveDe(quien, momento, '')));
    if (!faltan.length || (faltan.length < ENSAYA.juntas && !faltan.includes('reta'))) return;
    this.ensaya = true;
    void this.pedir({ pide: faltan.map((momento) => ({ quien, momento })), presentes: [quien], situacion: situacion(), pasado: this.pasado, dichas: this.gastadas(faltan), rapida: true })
      .then(() => (this.sinEnsayar = ENSAYA.cada))
      .catch((error) => {
        this.sinEnsayar = ENSAYA.fallo;
        console.warn('Sin frases de ella:', error);
      })
      .finally(() => (this.ensaya = false));
  }

  /** Lo que no conviene repetir: lo dicho en momentos como esos y, además, lo último. */
  private gastadas(momentos: Momento[]) {
    const suyas = [...new Set(momentos)].flatMap((m) => this.dichas.filter(([momento]) => momento === m).slice(-DICHO.porMomento));
    const ultimas = this.dichas.filter((d) => !suyas.includes(d)).slice(-Math.max(1, DICHO.cuenta - suyas.length));
    return [...ultimas, ...suyas].slice(-DICHO.cuenta).map(([, texto]) => texto);
  }

  /** Encarga lo que depende de los que hay, en dos tandas a la vez para que tarde menos. */
  private agrupar(faltan: Encargo['pide'], reparto: Reparto, situacion: () => string) {
    const { firma } = this;
    const clave = (p: Encargo['pide'][number]) => claveDe(p.quien, p.momento, firma);
    const nuevas = faltan.filter((p) => !this.deGrupo.has(clave(p))).sort((a, b) => DE_GRUPO.indexOf(a.momento) - DE_GRUPO.indexOf(b.momento));
    if (!nuevas.length || this.calla > 0) return;
    for (let i = 0; i < nuevas.length && this.deGrupo.size < 4 * POR_GRUPO; i += POR_GRUPO) {
      const pide = nuevas.slice(i, i + POR_GRUPO);
      for (const p of pide) this.deGrupo.add(clave(p));
      void this.pedir({ pide, presentes: this.presentes(reparto), situacion: situacion(), pasado: this.pasado, dichas: this.gastadas(pide.map((p) => p.momento)), rapida: true })
        .then(() => (this.tropiezos = 0))
        .catch((error) => {
          this.calla = PAUSA * 2 ** Math.min(4, this.tropiezos++);
          console.warn('Sin órdenes nuevas:', error);
        })
        .finally(() => pide.forEach((p) => this.deGrupo.delete(clave(p))));
    }
  }

  /** Repone el palique que falte: cada charla en un encargo, para que llegue cuanto antes. */
  private platicar(reparto: Reparto, situacion: () => string, dt: number) {
    const hora = performance.now();
    this.paliques = this.paliques.filter((p) => (!['pulla', 'consigna'].includes(p.momento) || hora - p.desde < VALE * 1000) && (p.momento !== 'aprende' || p.golpe === reparto.aprende) && (p.momento !== 'falta' || p.de === reparto.falta?.de));
    this.calla -= dt;
    if (this.calla > 0 || this.enMarcha.length >= A_LA_VEZ) return;
    const pide = this.palique(reparto);
    if (!pide.length) return;
    this.enMarcha.push(pide);
    const presentes = [...new Set([...pide.flatMap(({ quien, con = [] }) => [quien, ...con]), ...(pide[0].con ? [] : this.presentes(reparto))])];
    void this.pedir({ pide, presentes, situacion: situacion(), pasado: this.pasado, dichas: this.gastadas(pide.map((p) => p.momento)), rapida: true })
      .then(() => (this.tropiezos = 0))
      .catch((error) => {
        this.calla = PAUSA * 2 ** Math.min(4, this.tropiezos++);
        console.warn('Sin palique:', error);
      })
      .finally(() => this.enMarcha.splice(this.enMarcha.indexOf(pide), 1));
  }

  /** Lo siguiente que conviene encargar, contando lo que ya viene de camino. */
  private palique({ jefe, demas, siguiente, acompana, juntos, calma, buscan, cebo, punal, aprende, falta, miedo }: Reparto): Encargo['pide'] {
    const vienen = this.enMarcha.flat().map(({ quien, con = [], momento, golpe, de }) => ({ momento, quienes: [quien, ...con], golpe, de }));
    const hay = [...this.paliques, ...vienen];
    const charlas = (estan: number[]) => hay.filter((p) => p.momento === 'charla' && p.quienes.every((q) => estan.includes(q))).length;
    const charla = (estan: number[]): Encargo['pide'] => {
      const [quien, ...otros] = barajar(estan);
      return [{ quien, momento: 'charla', con: otros.slice(0, otros.length > 1 && Math.random() < 0.4 ? 2 : 1) }];
    };
    // De cada cosa, quienes menos tengan preparado.
    const todos = jefe === undefined ? demas : [jefe, ...demas];
    const sueltas = (momento: Momento, quiere: number): Encargo['pide'] => {
      const hablan = todos.filter((q) => momento !== 'busca' || !OLFATOS[q].callado);
      const suyas = (q: number) => hay.filter((p) => p.momento === momento && p.quienes[0] === q).length;
      const faltan = quiere - hablan.reduce((s, q) => s + suyas(q), 0);
      // No de una en una.
      if (faltan < Math.min(3, quiere)) return [];
      return barajar(hablan).sort((a, b) => suyas(a) - suyas(b) - (momento === 'busca' ? 2 * (Number(a === BOCAS) - Number(b === BOCAS)) : 0)).slice(0, faltan).map((quien) => ({ quien, momento }));
    };
    if (falta && !hay.some((p) => p.momento === 'falta' && p.de === falta.de)) return [{ quien: falta.quien, momento: 'falta', de: falta.de }];
    if ((falta || miedo) && !hay.some((p) => p.momento === 'miedo')) return sueltas('miedo', QUIERE.miedo);
    if (aprende && jefe !== undefined && !hay.some((p) => p.momento === 'aprende' && p.golpe === aprende)) return [{ quien: jefe, momento: 'aprende', golpe: aprende }];
    if (calma && juntos.length > 1 && charlas(juntos) < QUIERE.charlas) return charla(juntos);
    const hablan = buscan ? sueltas(miedo ? 'miedo' : 'busca', miedo ? QUIERE.miedo : QUIERE.buscan) : calma ? [] : [...(todos.length > 1 ? sueltas('consigna', QUIERE.consignas) : []), ...sueltas('mordido', QUIERE.mordidos), ...sueltas('pulla', QUIERE.pullas)];
    const papeles: Encargo['pide'] = [...TEATRO, ...(cebo === undefined || punal === undefined ? [] : [{ quien: cebo, momento: 'distrae' as const }, { quien: punal, momento: 'pillado' as const }])];
    const teatro = calma ? [] : papeles.filter((t) => todos.includes(t.quien) && !hay.some((p) => p.momento === t.momento && p.quienes[0] === t.quien));
    if (teatro.length) return [...teatro, ...hablan];
    if (hablan.length) return hablan;
    if (charlas([siguiente, acompana]) < QUIERE.luego) return charla([siguiente, acompana]);
    return calma ? [...sueltas('busca', QUIERE.porSi), ...(todos.length > 1 ? sueltas('consigna', QUIERE.porSi) : [])] : buscan ? [] : sueltas('busca', QUIERE.porSi);
  }

  private presentes({ jefe, demas }: Reparto) {
    return [...new Set([...(jefe === undefined ? [] : [jefe]), ...demas])];
  }

  /** Lo que podría hacer falta y no está, primero lo más urgente. */
    private faltan(reparto: Reparto) {
    const { jefe, heredero, demas } = reparto;
    const todos = jefe === undefined ? demas : [jefe, ...demas];
    const manda = demas.length ? jefe ?? heredero : undefined;
    const quieren = MOMENTOS.flatMap((momento): Encargo['pide'] => {
      const a = (quienes: number[]) => quienes.filter((quien) => !this.listas.has(claveDe(quien, momento, this.firma))).map((quien) => ({ quien, momento }));
      if (PALIQUE.includes(momento)) return [];
      // Lo dice al dar con el jugador: hasta entonces hace falta el de esta oleada.
      if (momento === 'empieza') return a(reparto.calma && jefe !== undefined ? [jefe] : []);
      if (DEL_JEFE.includes(momento)) return a(manda === undefined ? [] : [manda]);
      if (momento === 'relevo') return a(heredero === undefined ? [] : [heredero]);
      if (momento === 'socorro') return todos.length > 1 ? a(todos.filter((q) => !OLFATOS[q].callado)) : [];
      if (momento === 'solo') return todos.length < 3 ? a(todos) : [];
      if (DE_CADA_UNO.includes(momento)) return a(todos);
      // De lo demás basta con que haya uno que tenga algo que decir.
      const pueden = momento === 'caido' || momento === 'voy' ? demas : todos;
      const sin = a(pueden);
      return sin.length && sin.length === pueden.length ? [sin[Math.floor(Math.random() * sin.length)]] : [];
    });
    return quieren;
  }

  private async encargar(encargo: Encargo) {
    for (const p of encargo.pide) this.pedidas.add(claveDe(p.quien, p.momento, ''));
    try {
      await this.pedir(encargo);
      this.fallos = 0;
    } catch (error) {
      this.fallos++;
      this.espera = PAUSA * 2 ** Math.min(4, this.fallos - 1);
      console.warn('Sin frases nuevas:', error);
    } finally {
      this.pedidas.clear();
    }
  }

  private async pedir(encargo: Encargo) {
    const desde = performance.now();
    const respuesta = await fetch(servidor(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(encargo),
      signal: AbortSignal.timeout(ESPERA * 1000),
    });
    // Sin clave o sin saldo: no se insiste.
    if (respuesta.status === 503) this.activo = false;
    if (!respuesta.ok || !respuesta.body) throw new Error(String(respuesta.status));
    // Llega una frase por línea, según van teniendo voz.
    const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader();
    let resto = '';
    let alguna = false;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      const lineas = (resto + value).split('\n');
      resto = lineas.pop()!;
      for (const linea of lineas) if (this.recibir(JSON.parse(linea), desde, encargo)) alguna = true;
    }
    if (!alguna) throw new Error('Ninguna frase');
  }

  /** Dice si ha ido bien: ha llegado una frase, o hay que esperar turno. */
  private recibir(entrega: Ocurrencia | { gasto: Partial<Cuenta>; espera?: number }, desde: number, { rapida, presentes }: Encargo) {
    if ('gasto' in entrega) {
      apuntar(entrega.gasto);
      const { voz, buena, chirp, eleven } = entrega.gasto;
      const usadas = [voz && 'Gemini barata', buena && 'Gemini buena', chirp && 'Chirp (reserva)', eleven && 'ElevenLabs'].filter(Boolean);
      if (usadas.length) this.ultima = { voz: usadas.join(' + '), tarda: (performance.now() - desde) / 1000 };
      if (rapida) return false;
      // Google cuenta a los que hablan solo con la voz que actúa: con la de reserva se puede pedir de todos a la vez.
      this.caras = entrega.gasto.chirp ? CARAS.reserva : CARAS.actuando;
      if (entrega.espera) this.espera = entrega.espera;
      return entrega.espera !== undefined;
    }
    const { momento, texto, replica } = entrega;
    const montar = (d: Dicha): Lista => ({ quien: d.quien, audio: binario(d.audio), ...(d.replica && { replica: montar(d.replica) }) });
    const lista = { ...montar(entrega), ...(entrega.prestada && { prestada: true }) };
    if (PALIQUE.includes(momento)) {
      const quienes = [entrega.quien];
      for (let d = entrega.replica; d; d = d.replica) if (momento === 'charla' && !quienes.includes(d.quien)) quienes.push(d.quien);
      this.paliques.push({ momento, quienes, lista, desde, golpe: entrega.golpe, de: entrega.de });
    } else this.listas.set(claveDe(entrega.quien, momento, firmar(presentes)), lista);
    this.dichas.push([momento, texto], ...(replica ? [['respuesta', replica.texto] as [string, string]] : []));
    this.dichas.splice(0, Math.max(0, this.dichas.length - DICHO.guarda));
    try {
      localStorage.setItem(GUARDADO, JSON.stringify(this.dichas));
    } catch {
      // Sin sitio: se recuerda mientras dure la página.
    }
    return true;
  }
}
