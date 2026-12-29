/** Abre los modelos, de uno en uno, y deja sus texturas en la gráfica, comprimidas y sin copia: así caben en un móvil. */
import * as THREE from 'three/webgpu';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cerrarCompresor, comprimir, prepararCompresor, type Uso } from './comprimir';

/** Uno para todos: cada descompresor abre sus propios hilos y gasta memoria. */
const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
const cargador = new GLTFLoader().setDRACOLoader(draco);

let grafica: THREE.WebGPURenderer | undefined;
/** Quién se queda con las texturas. Hay que decirlo antes de abrir nada; si no, se quedan como vienen. */
export function abrirCon(renderer: THREE.WebGPURenderer) {
  grafica = renderer;
  prepararCompresor(renderer);
}

let turno: Promise<unknown> = Promise.resolve();
/** Se bajan a la vez, pero se abren de uno en uno: así la memoria no se llena de golpe. `empieza` avisa de que le ha tocado. */
export function abrirModelo(datos: ArrayBuffer, empieza?: () => void): Promise<THREE.Group> {
  const este = turno.then(async () => {
    empieza?.();
    const { scene } = await cargador.parseAsync(datos, '');
    if (grafica) await entregar(scene, grafica);
    return scene;
  });
  turno = este.catch(() => {});
  return este;
}

/** Pasa las texturas a la gráfica y suelta las imágenes. Desde aquí ya no se pueden volver a subir. */
async function entregar(modelo: THREE.Object3D, renderer: THREE.WebGPURenderer) {
  /** Una misma imagen puede estar en varias texturas. */
  const imagenes = new Map<THREE.Texture['source'], { uso: Uso; texturas: Set<THREE.Texture> }>();
  modelo.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const material = o.material as THREE.MeshStandardMaterial;
    for (const [papel, valor] of Object.entries(material)) {
      if (!(valor instanceof THREE.Texture)) continue;
      const uso = papel !== 'map' ? 'datos' : material.transparent || material.alphaTest > 0 ? 'color-transparente' : 'color';
      const imagen = imagenes.get(valor.source) ?? { uso, texturas: new Set() };
      if (uso === 'color-transparente') imagen.uso = uso;
      imagen.texturas.add(valor);
      imagenes.set(valor.source, imagen);
    }
  });
  // De una en una: mientras se comprime, la grande también ocupa.
  for (const [source, { uso, texturas }] of imagenes) {
    await comprimir([...texturas], uso);
    for (const t of texturas) renderer.initTexture(t);
    if (!(source.data instanceof ImageBitmap)) continue;
    const { width, height } = source.data;
    source.data.close();
    source.data = { width, height };
  }
}

/** Cuando ya está todo abierto, los hilos sobran. */
export function cerrarModelos() {
  draco.dispose();
  void cerrarCompresor();
}
