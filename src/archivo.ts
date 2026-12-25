/** Lo que ya han dicho los enemigos, guardado en este aparato: sirve de repertorio mientras llegan frases nuevas. */
import type { Lista } from './guion';

const BASE = 'streetfight-frases';
/** Cuántas se guardan de cada carácter y momento; al pasarse, se olvida la más antigua. */
const POR_CLAVE = 5;

interface Ficha {
  id?: number;
  clave: string;
  lista: Lista;
}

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
    const peticion = indexedDB.open(BASE, 1);
    peticion.onupgradeneeded = () => peticion.result.createObjectStore('frases', { keyPath: 'id', autoIncrement: true });
    this.base = await cumplir(peticion);
    const guardadas = (await cumplir(this.base.transaction('frases').objectStore('frases').getAll())) as Ficha[];
    for (const ficha of guardadas) this.fichas.set(ficha.clave, [...(this.fichas.get(ficha.clave) ?? []), ficha]);
  }

  tiene(clave: string) {
    return this.fichas.has(clave);
  }

  /** La que hace más que no se oye. */
  sacar(clave: string): Lista | undefined {
    const fichas = this.fichas.get(clave);
    const ficha = fichas?.shift();
    if (!ficha) return;
    fichas!.push(ficha);
    return copiar(ficha.lista);
  }

  guardar(clave: string, lista: Lista) {
    const ficha: Ficha = { clave, lista: copiar(lista) };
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
