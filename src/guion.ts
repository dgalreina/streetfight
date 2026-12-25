/**
 * Lo que van a decir los enemigos, inventado sobre la marcha: se encarga unos segundos antes, y cada frase espera aquí, ya con voz,
 * a que llegue su momento. En desarrollo lo atiende servidor/local.ts.
 */
import { Archivo } from './archivo';
import { apuntar, type Cuenta } from './gasto';

/** Los momentos para los que se inventan frases, de más a menos urgentes. */
export const MOMENTOS = [
  'charla', 'visto', 'rodear', 'falla', 'ahora', 'pulla', 'voy', 'empieza', 'duele', 'emboscada', 'fuego', 'muro', 'acierta', 'altura',
  'compi', 'fallafuego', 'solo', 'magia', 'pierden', 'animado', 'combo', 'repite', 'esquiva', 'caido', 'relevo', 'victoria',
] as const;
export type Momento = (typeof MOMENTOS)[number];
/** Los que se encargan sin esperar, y cuántas frases se juntan antes de encargar los demás. */
const URGENTES: readonly Momento[] = MOMENTOS.slice(0, 7);
const JUNTAS = 5;
/** Los que solo le tocan al cabecilla. */
const DEL_JEFE: readonly Momento[] = ['empieza', 'rodear', 'emboscada', 'muro', 'altura', 'ahora', 'fuego'];

/** De estos conviene que cada uno tenga el suyo: salen a menudo. */
const DE_CADA_UNO: readonly Momento[] = ['visto', 'falla', 'pulla', 'acierta', 'duele'];

/** Las que hablan de lo que acaba de pasar: en segundos, cuándo conviene ir pidiendo otra y cuándo ya no se pueden decir. */
const CADUCAN: Partial<Record<Momento, [renueva: number, tira: number]>> = { pulla: [30, 50] };

export interface Encargo {
  /** `quien` es el carácter: su número en voces/personalidades.json. */
  pide: { quien: number; momento: Momento; /** Con quién, si es una charla. */ con?: number }[];
  presentes: number[];
  /** Cómo va la pelea y lo último que ha pasado, en palabras. */
  situacion: string;
  pasado: string[];
  dichas: string[];
}

interface Dicha {
  quien: number;
  texto: string;
  /** WAV en base64. */
  audio: string;
  /** Lo que le contesta otro, y así hasta que acaben. */
  replica?: Dicha;
}

export interface Ocurrencia extends Dicha {
  momento: Momento;
  con?: number;
}

export interface Lista {
  quien: number;
  audio: ArrayBuffer;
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
  /** Vienen de camino, sin haber visto al jugador. */
  calma: boolean;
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

/** Bajo qué nombre se guarda una charla: hace falta que estén los dos. */
const claveCharla = (a: number, b: number) => `${a}+${b} charla`;
const claveDe = ({ quien, momento, con }: Encargo['pide'][number]) => (con === undefined ? `${quien} ${momento}` : claveCharla(quien, con));

const binario = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer;

export class Guion {
  private activo = servidor() !== '';
  private readonly listas = new Map<string, Lista & { desde: number }>();
  private readonly archivo = new Archivo();
  /** Lo que está encargado y aún no ha llegado. */
  private readonly pedidas = new Set<string>();
  private readonly pasado: string[] = [];
  private readonly dichas = recordar();
  private caras = CARAS.actuando;
  private espera = 0;
  /** Aún no ha encargado nada. */
  sinEstrenar = true;
  private fallos = 0;
  /** Para el letrero de medidas: qué voz ha hablado la última vez y cuánto ha tardado el encargo, en segundos. */
  ultima?: { voz: string; tarda: number };

  get preparadas() {
    return this.listas.size;
  }

  tiene(quien: number, momento: Momento) {
    const clave = `${quien} ${momento}`;
    return this.fresca(clave, momento, 1) || (!CADUCAN[momento] && this.archivo.tiene(clave));
  }

  /** Si hay una nueva y aún viene a cuento. */
  private fresca(clave: string, momento: Momento, plazo: 0 | 1) {
    const lista = this.listas.get(clave);
    return lista !== undefined && performance.now() - lista.desde < (CADUCAN[momento]?.[plazo] ?? Infinity) * 1000;
  }

  /** La entrega para decirla ya: una nueva si la hay, y si no, de las de otras veces. */
  sacar(quien: number, momento: Momento): Lista | undefined {
    const clave = `${quien} ${momento}`;
    if (!this.fresca(clave, momento, 1)) return CADUCAN[momento] ? undefined : this.archivo.sacar(clave);
    const { desde: _, ...lista } = this.listas.get(clave)!;
    this.listas.delete(clave);
    if (!CADUCAN[momento]) this.archivo.guardar(clave, lista);
    return lista;
  }

  tieneCharla(a: number, b: number) {
    return this.listas.has(claveCharla(a, b)) || this.archivo.tiene(claveCharla(a, b));
  }

  sacarCharla(a: number, b: number): Lista | undefined {
    const clave = claveCharla(a, b);
    const nueva = this.listas.get(clave);
    if (!nueva) return this.archivo.sacar(clave);
    const { desde: _, ...lista } = nueva;
    this.listas.delete(clave);
    this.archivo.guardar(clave, lista);
    return lista;
  }

  /** Apunta algo que ha pasado, por si da para una pulla. */
  contar(que: string) {
    if (this.pasado.at(-1) === que) return;
    this.pasado.push(que);
    if (this.pasado.length > 12) this.pasado.shift();
  }

  /** Repone lo que falta. Con el tiempo real; no se llama con el juego parado. */
  actualizar(reparto: Reparto, situacion: () => string, dt: number) {
    if (!this.activo || this.pedidas.size) return;
    this.espera -= dt;
    if (this.espera > 0) return;
    const faltan = this.faltan(reparto);
    const quienes = ({ quien, con }: Encargo['pide'][number]) => (con === undefined ? [quien] : [quien, con]);
    const caras = [...new Set(faltan.flatMap(quienes))].slice(0, this.caras);
    const pide = faltan.filter((f) => quienes(f).every((q) => caras.includes(q))).slice(0, POR_ENCARGO[this.sinEstrenar ? 0 : 1]);
    // Se junta trabajo, salvo que falte algo de lo que más se usa.
    if (!pide.length || (pide.length < JUNTAS && !URGENTES.includes(pide[0].momento))) return;
    this.espera = JUNTAR;
    this.sinEstrenar = false;
    void this.encargar({
      pide,
      presentes: [...new Set([...(reparto.jefe === undefined ? [] : [reparto.jefe]), ...reparto.demas])],
      situacion: situacion(),
      pasado: this.pasado,
      dichas: this.gastadas(pide.map((p) => p.momento)),
    });
  }

  /** Lo que no conviene repetir: lo dicho en momentos como esos y, además, lo último. */
  private gastadas(momentos: Momento[]) {
    const suyas = [...new Set(momentos)].flatMap((m) => this.dichas.filter(([momento]) => momento === m).slice(-DICHO.porMomento));
    const ultimas = this.dichas.filter((d) => !suyas.includes(d)).slice(-Math.max(1, DICHO.cuenta - suyas.length));
    return [...ultimas, ...suyas].slice(-DICHO.cuenta).map(([, texto]) => texto);
  }

  /** Lo que podría hacer falta y no está, primero lo más urgente. */
  /** Una charla para los que vienen de camino, si no traen ninguna, y otra para los de la oleada siguiente. */
  private charlas(todos: number[], { siguiente, acompana, calma }: Reparto): Encargo['pide'] {
    const lista = (a: number, b: number) => this.tieneCharla(a, b) || this.tieneCharla(b, a);
    const quieren: [number, number][] = [];
    if (calma && todos.length > 1 && !todos.some((a) => todos.some((b) => a < b && lista(a, b)))) {
      const a = Math.floor(Math.random() * todos.length);
      const b = (a + 1 + Math.floor(Math.random() * (todos.length - 1))) % todos.length;
      quieren.push([todos[a], todos[b]]);
    } else if (!lista(siguiente, acompana)) quieren.push(Math.random() < 0.5 ? [siguiente, acompana] : [acompana, siguiente]);
    return quieren.map(([quien, con]) => ({ quien, con, momento: 'charla' }));
  }

  private faltan(reparto: Reparto) {
    const { jefe, heredero, demas, siguiente } = reparto;
    const todos = jefe === undefined ? demas : [jefe, ...demas];
    const manda = (demas.length ? jefe ?? heredero : undefined) ?? siguiente;
    const quieren = MOMENTOS.flatMap((momento): Encargo['pide'] => {
      const a = (quienes: number[]) => quienes.filter((quien) => !this.fresca(`${quien} ${momento}`, momento, 0)).map((quien) => ({ quien, momento }));
      if (momento === 'charla') return this.charlas(todos, reparto);
      // Lo dice al dar con el jugador: hasta entonces hace falta el de esta oleada.
      if (momento === 'empieza') return a([reparto.calma && jefe !== undefined ? jefe : siguiente]);
      if (DEL_JEFE.includes(momento)) return a([manda]);
      if (momento === 'relevo') return a(heredero === undefined ? [] : [heredero]);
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
    for (const p of encargo.pide) this.pedidas.add(claveDe(p));
    const desde = performance.now();
    try {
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
        for (const linea of lineas) if (this.recibir(JSON.parse(linea), desde)) alguna = true;
      }
      if (!alguna) throw new Error('Ninguna frase');
      this.fallos = 0;
    } catch (error) {
      this.fallos++;
      this.espera = PAUSA * 2 ** Math.min(4, this.fallos - 1);
      console.warn('Sin frases nuevas:', error);
    } finally {
      this.pedidas.clear();
    }
  }

  /** Dice si ha ido bien: ha llegado una frase, o hay que esperar turno. */
  private recibir(entrega: Ocurrencia | { gasto: Partial<Cuenta>; espera?: number }, desde: number) {
    if ('gasto' in entrega) {
      apuntar(entrega.gasto);
      const { voz, buena, chirp } = entrega.gasto;
      const usadas = [voz && 'Gemini barata', buena && 'Gemini buena', chirp && 'Chirp (reserva)'].filter(Boolean);
      if (usadas.length) this.ultima = { voz: usadas.join(' + '), tarda: (performance.now() - desde) / 1000 };
      // Google cuenta a los que hablan solo con la voz que actúa: con la de reserva se puede pedir de todos a la vez.
      this.caras = entrega.gasto.chirp ? CARAS.reserva : CARAS.actuando;
      if (entrega.espera) this.espera = entrega.espera;
      return entrega.espera !== undefined;
    }
    const { momento, texto, replica } = entrega;
    const montar = (d: Dicha): Lista => ({ quien: d.quien, audio: binario(d.audio), ...(d.replica && { replica: montar(d.replica) }) });
    this.listas.set(claveDe(entrega), { desde, ...montar(entrega) });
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
