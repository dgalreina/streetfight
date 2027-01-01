/** Lo que dicen los enemigos, escrito pequeño encima de quien habla (lo pidió el 1-1-2027: con la lluvia y los golpes se pierde). */
import * as THREE from 'three/webgpu';

interface Letrero {
  caja: HTMLDivElement;
  sitio: () => THREE.Vector3;
  queda: number;
}

const punto = new THREE.Vector3();

export class Subtitulos {
  private readonly puestos = new Map<object, Letrero>();

  /** `quien` identifica al que habla: lo nuevo que diga borra lo anterior. `sitio`, encima de su cabeza. */
  poner(quien: object, nombre: string, texto: string, segundos: number, sitio: () => THREE.Vector3) {
    this.quitar(quien);
    const caja = document.createElement('div');
    caja.className = 'subtitulo';
    const suyo = document.createElement('b');
    suyo.textContent = nombre;
    caja.append(suyo, ` ${texto}`);
    document.body.append(caja);
    // Un poco más de lo que suena, para que dé tiempo a leerlo.
    this.puestos.set(quien, { caja, sitio, queda: Math.max(segundos + 0.5, 1.5) });
  }

  quitar(quien: object) {
    this.puestos.get(quien)?.caja.remove();
    this.puestos.delete(quien);
  }

  olvidar() {
    for (const quien of [...this.puestos.keys()]) this.quitar(quien);
  }

  /** `abajo`: en un plano corto de alguien, no se le escribe en la cara. */
  dibujar(camara: THREE.Camera, dt: number, abajo: boolean) {
    const [ancho, alto] = [window.innerWidth, window.innerHeight];
    let pie = 0;
    for (const [quien, { caja, sitio, queda }] of this.puestos) {
      const l = this.puestos.get(quien)!;
      l.queda = queda - dt;
      if (l.queda <= 0) {
        this.quitar(quien);
        continue;
      }
      punto.copy(sitio()).project(camara);
      const [x, y] = [((punto.x + 1) / 2) * ancho, ((1 - punto.y) / 2) * alto];
      // Fuera de la pantalla o a su espalda, abajo, sobre los botones.
      const fuera = abajo || punto.z > 1 || x < 0 || x > ancho || y < 0 || y > alto;
      const medio = caja.offsetWidth / 2 + 8;
      const px = fuera ? ancho / 2 : THREE.MathUtils.clamp(x, medio, ancho - medio);
      const py = fuera ? alto * (alto > ancho ? 0.68 : 0.84) - pie++ * (caja.offsetHeight + 6) : Math.max(y - 22, 56);
      caja.style.transform = `translate(-50%, -100%) translate(${px.toFixed(0)}px, ${py.toFixed(0)}px)`;
    }
  }
}
