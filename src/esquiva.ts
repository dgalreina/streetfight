/**
 * La esquiva perfecta (la eligió entre cuatro el 30-12-2026): sale un aro que dobla el aire y, por donde pasa, el mundo se queda sin color;
 * solo lo conservan lo que rodea a quien se ha quedado con la guardia baja y el protagonista, al que el aro no toca (le deformaba la cara;
 * lo señaló el revisor el 30-12-2026). Dura lo que se le puede pegar, y al volver el color, se acabó.
 */
import * as THREE from 'three/webgpu';
import { exp, float, length, max, mix, mx_noise_float, positionGeometry, screenUV, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { SIN_REFLEJO } from './ciudad/calidad';

type F = Node<'float'>;
type V2 = Node<'vec2'>;

/** Segundos reales que tarda en entrar y en irse, y a qué altura de él queda el centro. */
const ENTRA = 0.07;
const SALE = 0.3;
const ALTO = 1.1;

const pantalla = new THREE.FramebufferTexture(1, 1);
const tamano = new THREE.Vector2();
/** Copia aparte de la de las estelas: esta tiene que llevarlas ya dibujadas, que si no las borra. */
function copiar(de: unknown) {
  const renderer = de as THREE.WebGPURenderer;
  if ((renderer as unknown as { _precompilationState: unknown })._precompilationState) return;
  renderer.getDrawingBufferSize(tamano);
  if (pantalla.image.width !== tamano.x || pantalla.image.height !== tamano.y) {
    Object.assign(pantalla.image, { width: tamano.x, height: tamano.y });
    pantalla.needsUpdate = true;
  }
  renderer.copyFramebufferToTexture(pantalla);
}

export class Esquiva {
  private hace = Infinity;
  private dura = 0;
  private sigue?: THREE.Vector3;
  private readonly fuerza = uniform(0);
  private readonly reloj = uniform(0);
  private readonly centro = uniform(new THREE.Vector2(0.5, 0.5));
  private readonly ancho = uniform(1.78);
  private readonly punto = new THREE.Vector3();
  /** Los pies y la cabeza de él en la pantalla, y lo ancho que es: ahí no entra el efecto. */
  private readonly pies = uniform(new THREE.Vector2());
  private readonly cabeza = uniform(new THREE.Vector2());
  private readonly grueso = uniform(0.1);
  private readonly malla: THREE.Mesh;

  constructor(escena: THREE.Scene) {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false });
    material.vertexNode = vec4(positionGeometry.xy, 0, 1);
    material.colorNode = this.onda();
    this.malla = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.malla.frustumCulled = false;
    this.malla.renderOrder = 1000;
    this.malla.visible = false;
    this.malla.layers.set(SIN_REFLEJO);
    this.malla.onBeforeRender = copiar;
    escena.add(this.malla);
  }

  /** `sigue` son los pies de quien se queda con el color; `dura`, los segundos reales. */
  empezar(sigue: THREE.Vector3, dura: number) {
    this.sigue = sigue;
    this.dura = dura;
    this.hace = 0;
  }

  /** La corta: ya no hay a quién pegar. */
  cortar() {
    this.dura = Math.min(this.dura, this.hace);
  }

  actualizar(camara: THREE.PerspectiveCamera, dt: number, el: THREE.Vector3) {
    this.hace += dt;
    const { smoothstep: suave } = THREE.MathUtils;
    const k = this.hace >= this.dura + SALE ? 0 : suave(this.hace, 0, ENTRA) * (1 - suave(this.hace, this.dura, this.dura + SALE));
    this.malla.visible = k > 0;
    if (k === 0 || !this.sigue) return;
    this.fuerza.value = k;
    this.reloj.value = this.hace;
    this.ancho.value = camara.aspect;
    this.punto.copy(this.sigue);
    this.punto.y += ALTO;
    this.punto.project(camara);
    this.centro.value.set(this.punto.x * 0.5 + 0.5, 0.5 - this.punto.y * 0.5);
    for (const [u, alto] of [[this.pies, 0.1], [this.cabeza, 1.75]] as const) {
      this.punto.copy(el);
      this.punto.y += alto;
      this.punto.project(camara);
      u.value.set(this.punto.x * 0.5 + 0.5, 0.5 - this.punto.y * 0.5);
    }
    this.grueso.value = Math.max(0.03, this.cabeza.value.distanceTo(this.pies.value) * 0.24);
  }

  private onda() {
    const ver = (uv: V2) => texture(pantalla, uv.clamp(0.001, 0.999) as never).rgb;
    const d = screenUV.sub(this.centro).mul(vec2(this.ancho, 1)) as unknown as V2;
    const lejos = length(d) as unknown as F;
    const hacia = d.div(max(lejos, 0.001)) as unknown as V2;
    // El aro no es redondo del todo: tiembla como el aire.
    const t = this.reloj;
    const radio = lejos.add(mx_noise_float(vec3(hacia.mul(3), t.mul(3))).mul(0.035)) as unknown as F;
    const frente = float(1).sub(exp(t.mul(-2.4))).mul(1.6) as unknown as F;
    const forma = vec2(this.ancho, 1);
    const eje = this.cabeza.sub(this.pies).mul(forma) as unknown as V2;
    const desde = screenUV.sub(this.pies).mul(forma) as unknown as V2;
    const sobre = desde.dot(eje).div(max(eje.dot(eje), 0.0001)).clamp(0, 1) as unknown as F;
    const libre = smoothstep(this.grueso, this.grueso.mul(2), length(desde.sub(eje.mul(sobre)))) as unknown as F;
    const aro = exp(radio.sub(frente).mul(22).pow(2).negate()).add(exp(radio.sub(frente.mul(0.6)).mul(34).pow(2).negate()).mul(0.5)).mul(this.fuerza).mul(exp(t.mul(-1.2))).mul(libre) as unknown as F;
    // Lo de detrás del aro, corrido hacia fuera, con los colores separados.
    const corre = hacia.mul(aro.mul(-0.16)).div(vec2(this.ancho, 1)) as unknown as V2;
    const de = (k: F) => ver(screenUV.add(corre.mul(k)) as unknown as V2);
    const abre = aro.mul(0.9);
    const visto = vec3(de(float(1).sub(abre) as F).x, de(float(1) as F).y, de(float(1).add(abre) as F).z);
    // Por donde ya ha pasado, sin color y frío; alrededor de ella, no.
    const gris = visto.dot(vec3(0.3, 0.55, 0.15));
    const pasado = smoothstep(frente.sub(0.02), frente.sub(0.2), radio).mul(smoothstep(0.26, 0.6, radio)).mul(this.fuerza).mul(libre) as unknown as F;
    const mundo = mix(visto, vec3(gris, gris, gris).mul(vec3(0.82, 0.9, 1.12)), pasado.mul(0.9));
    return mundo.add(vec3(0.75, 0.85, 1).mul(aro.mul(0.06)));
  }
}
