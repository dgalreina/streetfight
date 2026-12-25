/**
 * Lo que van a decir los enemigos, inventado sobre la marcha: se encarga unos segundos antes, y cada frase espera aquí, ya con voz,
 * a que llegue su momento. En desarrollo lo atiende servidor/local.ts.
 */
import { Archivo } from './archivo';
import { apuntar, type Cuenta } from './gasto';

/** Los momentos para los que se inventan frases, de más a menos urgentes. */
export const MOMENTOS = [
  'rodear', 'falla', 'ahora', 'pulla', 'voy', 'empieza', 'duele', 'emboscada', 'fuego', 'muro', 'acierta', 'altura',
  'compi', 'fallafuego', 'solo', 'magia', 'pierden', 'animado', 'combo', 'repite', 'esquiva', 'caido', 'relevo', 'victoria',
] as const;
export type Momento = (typeof MOMENTOS)[number];
/** Los que se encargan sin esperar, y cuántas frases se juntan antes de encargar los demás. */
const URGENTES: readonly Momento[] = MOMENTOS.slice(0, 5);
const JUNTAS = 5;
/** Los que solo le tocan al cabecilla. */
const DEL_JEFE: readonly Momento[] = ['empieza', 'rodear', 'emboscada', 'muro', 'altura', 'ahora', 'fuego'];

/** De estos conviene que cada uno tenga el suyo: salen a menudo. */
const DE_CADA_UNO: readonly Momento[] = ['pulla', 'acierta', 'duele'];

export interface Encargo {
  /** `quien` es el carácter: su número en voces/personalidades.json. */
  pide: { quien: number; momento: Momento }[];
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
}

export interface Ocurrencia extends Dicha {
  momento: Momento;
  /** Lo que le contesta otro. */
  replica?: Dicha;
}

export interface Lista {
  quien: number;
  audio: ArrayBuffer;
  replica?: Lista;
}

/** Quiénes hay ahora y quién manda, y quién mandará en la oleada siguiente. */
export interface Reparto {
  jefe?: number;
  demas: number[];
  siguiente: number;
}

const servidor = (): string => import.meta.env.VITE_FRASES ?? (import.meta.env.DEV ? '/api/frases' : '');
/** Frases por encargo, la primera vez y las demás: se piden de pocos caracteres, porque Google cuenta uno a uno a los que hablan. */
const POR_ENCARGO = [6, 12];
const CARAS = 2;
/** Segundos que se junta trabajo antes de encargarlo, y lo que se espera a que esté todo. */
const JUNTAR = 2.5;
const ESPERA = 30;
/** Tras un fallo se deja en paz un rato, cada vez más largo, en segundos. */
const PAUSA = 8;
const RECUERDA = 24;

const binario = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer;

export class Guion {
  private activo = servidor() !== '';
  private readonly listas = new Map<string, Lista>();
  private readonly archivo = new Archivo();
  /** Lo que está encargado y aún no ha llegado. */
  private readonly pedidas = new Set<string>();
  private readonly pasado: string[] = [];
  private readonly dichas: string[] = [];
  private espera = 0;
  /** Aún no ha encargado nada. */
  sinEstrenar = true;
  private fallos = 0;

  tiene(quien: number, momento: string) {
    const clave = `${quien} ${momento}`;
    return this.listas.has(clave) || this.archivo.tiene(clave);
  }

  /** La entrega para decirla ya: una nueva si la hay, y si no, de las de otras veces. */
  sacar(quien: number, momento: string) {
    const clave = `${quien} ${momento}`;
    const lista = this.listas.get(clave);
    if (!lista) return this.archivo.sacar(clave);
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
    const caras = [...new Set(faltan.map((f) => f.quien))].slice(0, CARAS);
    const pide = faltan.filter((f) => caras.includes(f.quien)).slice(0, POR_ENCARGO[this.sinEstrenar ? 0 : 1]);
    // Se junta trabajo, salvo que falte algo de lo que más se usa.
    if (!pide.length || (pide.length < JUNTAS && !URGENTES.includes(pide[0].momento))) return;
    this.espera = JUNTAR;
    this.sinEstrenar = false;
    void this.encargar({
      pide,
      presentes: [...new Set([...(reparto.jefe === undefined ? [] : [reparto.jefe]), ...reparto.demas])],
      situacion: situacion(),
      pasado: this.pasado,
      dichas: this.dichas,
    });
  }

  /** Lo que podría hacer falta y no está, primero lo más urgente. */
  private faltan({ jefe, demas, siguiente }: Reparto) {
    const todos = jefe === undefined ? demas : [jefe, ...demas];
    const manda = jefe === undefined || !demas.length ? siguiente : jefe;
    const quieren = MOMENTOS.flatMap((momento): Encargo['pide'] => {
      const a = (quienes: number[]) => quienes.filter((quien) => !this.listas.has(`${quien} ${momento}`)).map((quien) => ({ quien, momento }));
      if (momento === 'empieza') return a([siguiente]);
      if (DEL_JEFE.includes(momento)) return a([manda]);
      if (momento === 'relevo') return a(demas.slice(0, 1));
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
    for (const { quien, momento } of encargo.pide) this.pedidas.add(`${quien} ${momento}`);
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
        for (const linea of lineas) if (this.recibir(JSON.parse(linea))) alguna = true;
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
  private recibir(entrega: Ocurrencia | { gasto: Partial<Cuenta>; espera?: number }) {
    if ('gasto' in entrega) {
      apuntar(entrega.gasto);
      if (entrega.espera) this.espera = entrega.espera;
      return entrega.espera !== undefined;
    }
    const { quien, momento, audio, texto, replica } = entrega;
    this.listas.set(`${quien} ${momento}`, { quien, audio: binario(audio), ...(replica && { replica: { quien: replica.quien, audio: binario(replica.audio) } }) });
    this.dichas.push(texto, ...(replica ? [replica.texto] : []));
    this.dichas.splice(0, this.dichas.length - RECUERDA);
    return true;
  }
}
