/** Letrero con lo que rinde el juego, como el de palacio-zhou: se enciende con «Medir», en los ajustes, o abriendo la página con ?medir. */
import type * as THREE from 'three/webgpu';
import { tardanza } from './carga';
import type { Mente } from './mente';

const GUARDADO = 'streetfight-medir';
/** Cada cuánto cambian los números, en segundos: más deprisa no se leen. */
const CADA = 0.5;

/** Qué gráfica está dibujando: en un portátil con dos, Chrome puede coger la floja. */
function grafica(renderer: THREE.WebGPURenderer) {
  const { device, gl } = renderer.backend as { device?: { adapterInfo?: GPUAdapterInfo }; gl?: WebGL2RenderingContext };
  if (gl) {
    const extra = gl.getExtension('WEBGL_debug_renderer_info');
    return `WebGL · ${extra ? gl.getParameter(extra.UNMASKED_RENDERER_WEBGL) : 'sin nombre'}`;
  }
  const { vendor, architecture, description } = device?.adapterInfo ?? {};
  return `WebGPU · ${description || [vendor, architecture].filter(Boolean).join(' ') || 'sin nombre'}`;
}

const segundos = (s: number) => `${s.toFixed(1).replace('.', ',')} s`;

function carga() {
  const { total, descarga, megas, guardado, pasos, programas, fallos } = tardanza;
  if (!total) return 'Carga: aún cargando';
  const bajada = descarga ? ` · ${guardado ? 'ya guardado' : 'descarga'} ${segundos(descarga)} (${Math.round(megas)} MB)` : '';
  const lentos = [...programas].sort((a, b) => b[1] - a[1]).slice(0, 4);
  return `Carga: ${segundos(total)}${bajada}\n  ${pasos.map(([nombre, s]) => `${nombre} ${s.toFixed(1).replace('.', ',')}`).join(' · ')}\n  Lo más lento: ${lentos.map(([nombre, s]) => `${nombre} ${s.toFixed(1).replace('.', ',')}`).join(' · ')}${fallos.length ? `\n  ${fallos.length} fallos al cargar: ${fallos[0]}` : ''}`;
}

export class Medidas {
  private readonly letrero = document.createElement('div');
  private tiempo = 0;
  private imagenes = 0;
  private peor = 0;

  constructor(
    private readonly renderer: THREE.WebGPURenderer,
    private readonly mente: Mente,
  ) {
    this.letrero.className = 'medidas';
    document.body.append(this.letrero);
    let medir = new URLSearchParams(location.search).has('medir');
    try {
      medir ||= localStorage.getItem(GUARDADO) === '1';
    } catch {
      // Sin almacén, empieza apagado.
    }
    this.letrero.hidden = !medir;
  }

  get puestas() {
    return !this.letrero.hidden;
  }

  alternar() {
    this.letrero.hidden = this.puestas;
    this.tiempo = this.imagenes = this.peor = 0;
    try {
      localStorage.setItem(GUARDADO, this.puestas ? '1' : '0');
    } catch {
      // Dura lo que la partida.
    }
  }

  /** En cada fotograma, con lo que ha tardado de verdad. */
  actualizar(dt: number) {
    if (!this.puestas) return;
    this.tiempo += dt;
    this.imagenes++;
    this.peor = Math.max(this.peor, dt);
    if (this.tiempo < CADA) return;
    const { triangles, drawCalls } = this.renderer.info.render;
    const { width, height } = this.renderer.domElement;
    const { ultima } = this.mente;
    this.letrero.textContent = [
      `${Math.round(this.imagenes / this.tiempo)} fps · peor ${Math.round(this.peor * 1000)} ms`,
      carga(),
      `Imagen: ${width}×${height}`,
      `Gráfica: ${grafica(this.renderer)}`,
      `Escena: ${Math.round(triangles / 1000)} mil triángulos · ${drawCalls} piezas`,
      `Xemini: ${ultima ? `lo pensó en ${segundos(ultima.decide)}${ultima.voz ? `, y con voz en ${segundos(ultima.voz)}` : ' y se calló'}` : 'aún no ha pensado'}`,
    ].join('\n');
    this.tiempo = this.imagenes = this.peor = 0;
  }
}
