/** Lo que ya han dicho los enemigos, guardado en este aparato: para cuando no llegan frases nuevas. Nada vuelve a sonar en la misma partida ni el mismo día. */
import type { Lista } from './guion';

const BASE = 'streetfight-en-serio';
/** Las de antes, cuando peleando no paraban de hacer chistes: ya no pegan. */
const VIEJAS = ['streetfight-frases', 'streetfight-banda'];
/** Cuántas se guardan de cada carácter y momento; al pasarse, se olvida la más antigua. */
const POR_CLAVE = 8;
/** Lo que tiene que pasar para que se pueda volver a oír, en milisegundos. */
const REPOSO = 20 * 3600 * 1000;

interface Ficha {
  id?: number;
  clave: string;
  lista: Lista;
  /** Cuándo se oyó por última vez. */
  oida?: number;
}

const reposada = ({ oida = 0 }: Ficha) => Date.now() - oida > REPOSO;

const cumplir = <T>(peticion: IDBRequest<T>) =>
  new Promise<T>((bien, mal) => {
    peticion.onsuccess = () => bien(peticion.result);
    peticion.onerror = () => mal(peticion.error);
  });

export class Archivo {
  private base?: IDBDatabase;
  /** De cada clave, de la que hace más que no se oye a la más reciente. */
  private readonly fichas = new Map<string, Ficha[]>();

  constructor() {
    void this.abrir().catch(() => {}); // Navegación privada: dura lo que dure la página.
  }

  private async abrir() {
    for (const vieja of VIEJAS) indexedDB.deleteDatabase(vieja);
    const peticion = indexedDB.open(BASE, 1);
    peticion.onupgradeneeded = () => peticion.result.createObjectStore('frases', { keyPath: 'id', autoIncrement: true });
    this.base = await cumplir(peticion);
    const guardadas = (await cumplir(this.base.transaction('frases').objectStore('frases').getAll())) as Ficha[];
    for (const ficha of guardadas) this.fichas.set(ficha.clave, [...(this.fichas.get(ficha.clave) ?? []), ficha]);
  }

  tiene(clave: string) {
    return this.fichas.get(clave)?.some(reposada) ?? false;
  }

  /** La que hace más que no se oye, si hace bastante. */
  sacar(clave: string): Lista | undefined {
    const fichas = this.fichas.get(clave);
    const ficha = fichas?.find(reposada);
    if (!ficha) return;
    fichas!.splice(fichas!.indexOf(ficha), 1);
    fichas!.push(ficha);
    ficha.oida = Date.now();
    try {
      if (ficha.id !== undefined) this.base?.transaction('frases', 'readwrite').objectStore('frases').put(ficha);
    } catch {
      // Sin sitio: se recuerda mientras dure la página.
    }
    return copiar(ficha.lista);
  }

  guardar(clave: string, lista: Lista) {
    const ficha: Ficha = { clave, lista: copiar(lista), oida: Date.now() };
    const fichas = [...(this.fichas.get(clave) ?? []), ficha];
    this.fichas.set(clave, fichas);
    const sobra = fichas.length > POR_CLAVE ? fichas.shift() : undefined;
    try {
      const almacen = this.base?.transaction('frases', 'readwrite').objectStore('frases');
      if (!almacen) return;
      const peticion = almacen.add(ficha);
      peticion.onsuccess = () => (ficha.id = Number(peticion.result));
      if (sobra?.id !== undefined) almacen.delete(sobra.id);
    } catch {
      // Sin sitio: se queda solo en memoria.
    }
  }
}

/** Al sonar, el navegador se queda con el sonido: se le da siempre una copia. */
const copiar = (lista: Lista): Lista => ({ ...lista, audio: lista.audio.slice(0), ...(lista.replica && { replica: copiar(lista.replica) }) });
