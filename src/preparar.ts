/**
 * Prepara la gráfica antes de empezar. Cada material y cada sombra es un programa que el aparato tiene que montar: la primera vez, un móvil puede tardar mucho.
 * Se los pide de uno en uno, y no todos de golpe, y la pantalla de carga dice por cuál va.
 */
import * as THREE from 'three/webgpu';
import { anotar, avanzar, empezarA, fallar, paso, tardanza } from './carga';

/** Entre qué partes de la barra van los materiales y las sombras. */
const MATERIALES = [0.5, 0.85] as const;
const SOMBRAS = [0.85, 0.99] as const;
/** Los programas que suele haber, para que la barra no corra al principio. */
const SUELE = 31;

/** «renderPipeline_piel-cuerpo_344» es «piel-cuerpo». */
const corto = (nombre = '') => nombre.replace(/^renderPipeline_/, '').replace(/_\d+$/, '') || 'sin nombre';

/** Copia la receta entera, por dentro también, salvo lo que ya es de la gráfica. */
function copiar<T>(cosa: T): T {
  if (Array.isArray(cosa)) return cosa.map(copiar) as T;
  if (typeof cosa !== 'object' || cosa === null || cosa instanceof GPUShaderModule || cosa instanceof GPUPipelineLayout) return cosa;
  return Object.fromEntries(Object.entries(cosa).map(([k, v]) => [k, copiar(v)])) as T;
}

/** Pone en fila lo que Three.js encarga a la vez. Devuelve cómo dejarlo como estaba. */
function enFila(grafica: GPUDevice) {
  const crear = grafica.createRenderPipelineAsync;
  let fila: Promise<unknown> = Promise.resolve();
  let pedidos = 0;
  let hechos = 0;
  grafica.createRenderPipelineAsync = (receta) => {
    // Three.js vacía la receta y la reutiliza: hay que quedarse una copia, porque esta espera su turno.
    const mia = copiar(receta);
    const nombre = corto(receta.label);
    pedidos++;
    const turno = fila.then(async () => {
      empezarA(`Material ${hechos + 1}: ${nombre}`);
      const desde = performance.now();
      try {
        return await crear.call(grafica, mia);
      } finally {
        const s = (performance.now() - desde) / 1000;
        tardanza.programas.push([nombre, s]);
        hechos++;
        const [de, a] = MATERIALES;
        avanzar(de + ((a - de) * hechos) / Math.max(pedidos, SUELE), `${hechos} materiales`);
        anotar(`Material ${hechos}: ${nombre}`, s);
      }
    });
    fila = turno.catch(() => {});
    return turno;
  };
  return () => {
    grafica.createRenderPipelineAsync = crear;
  };
}

/** Las sombras se preparan al dibujar: primero la calle y los demás, y luego el protagonista, pieza a pieza. */
async function sombras(renderer: THREE.WebGPURenderer, escena: THREE.Scene, camara: THREE.Camera, grafica?: GPUDevice) {
  const piezas: THREE.SkinnedMesh[] = [];
  escena.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh && o.castShadow) piezas.push(o);
  });
  for (const pieza of piezas) pieza.castShadow = false;
  const tandas: [string, THREE.SkinnedMesh?][] = [['calle y muñecos'], ...piezas.map((p): [string, THREE.SkinnedMesh] => [p.name || 'pieza', p])];
  try {
    for (const [i, [nombre, pieza]] of tandas.entries()) {
      empezarA(`Sombra ${i + 1} de ${tandas.length}: ${nombre}`);
      const desde = performance.now();
      if (pieza) pieza.castShadow = true;
      renderer.render(escena, camara);
      await grafica?.queue.onSubmittedWorkDone();
      const s = (performance.now() - desde) / 1000;
      tardanza.programas.push([`sombra de ${nombre}`, s]);
      const [de, a] = SOMBRAS;
      avanzar(de + ((a - de) * (i + 1)) / tandas.length, `${i + 1} de ${tandas.length} sombras`);
      anotar(`Sombra ${i + 1}: ${nombre}`, s);
    }
  } finally {
    for (const pieza of piezas) pieza.castShadow = true;
  }
}

export async function preparar(renderer: THREE.WebGPURenderer, escena: THREE.Scene, camara: THREE.Camera) {
  const grafica = (renderer.backend as { device?: GPUDevice }).device;
  avanzar(MATERIALES[0], 'Preparando los materiales');
  const soltar = grafica && enFila(grafica);
  try {
    await renderer.compileAsync(escena, camara);
  } finally {
    soltar?.();
  }
  paso('materiales');
  await sombras(renderer, escena, camara, grafica);
  paso('sombras');
}

/** Si el aparato se queda sin memoria, suele echar al juego de la gráfica: que se vea. */
export function vigilar(renderer: THREE.WebGPURenderer) {
  const antes = renderer.onDeviceLost.bind(renderer);
  renderer.onDeviceLost = (info) => {
    antes(info);
    void fallar(`La gráfica se ha caído: ${info.message || info.reason || 'sin motivo'}`);
  };
}
