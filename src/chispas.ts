/**
 * Las chispas (lo pidió el usuario el 30-12-2026: realistas, de dos metales chocando). Cada una sale blanca, se frena, cae, rebota en el suelo y se
 * enfría hasta el rojo; algunas revientan en otras más pequeñas, como las del acero. Al chocar, un estallido con humo y brasas; al empujar, un chorro.
 */
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cameraPosition, cameraViewMatrix, cameraWorldMatrix, cross, exp, length, max, mix, mx_noise_float, normalize, positionGeometry, select, sin, smoothstep, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { ligera, SIN_REFLEJO } from './ciudad/calidad';
import { destellar } from './destello';
import { calor, copiarPantalla, MEZCLA, reloj, temblando } from './estelas';

type F = Node<'float'>;
type V3 = Node<'vec3'>;

const COMUN = { transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide } as const;
const SUMA = { ...COMUN, blending: THREE.AdditiveBlending } as const;
/** En el móvil, menos. */
const CUANTAS = ligera ? 0.6 : 1;
/** Segundos que está abierto el obturador: lo que mide la raya de cada chispa. */
const OBTURADOR = 0.022;

/** Los reflejos de la lente: dónde va cada uno en la fila (1, el choque; 0, el centro de la pantalla; menos, al otro lado) y lo que mide. */
const REFLEJOS = [[0.62, 0.028], [0.3, 0.05], [-0.35, 0.036], [-0.8, 0.085], [-1.25, 0.05]] as const;

interface Mota {
  sitio: THREE.Vector3;
  velocidad: THREE.Vector3;
  vida: number;
  dura: number;
  /** Lo que tira de ella hacia abajo (o hacia arriba, si es menos que 0), lo que la frena el aire, y sus metros de ancho. */
  cae: number;
  frena: number;
  ancho: number;
  /** Cuando le quede esto, revienta. */
  parte: number;
  calor: number;
  tipo: number;
}

/** Dónde está y lo que le queda (1 a 0); hacia dónde va y su ancho; y tipo, calor, cuál es y los segundos que lleva. */
const donde = attribute<'vec4'>('donde', 'vec4');
const iba = attribute<'vec4'>('iba', 'vec4');
const como = attribute<'vec4'>('como', 'vec4');

/** Un puñado de motas que se dibujan de una vez. */
class Vuelo {
  readonly malla: THREE.Mesh;
  suelo = 0;
  private readonly motas: Mota[];
  private turno = 0;
  private readonly atributos: THREE.InstancedBufferAttribute[];

  constructor(cuantas: number, material: THREE.Material, orden = 60) {
    const g = new THREE.InstancedBufferGeometry();
    const forma = new THREE.PlaneGeometry(2, 1, 1, 6).translate(0, 0.5, 0);
    g.index = forma.index;
    g.setAttribute('position', forma.attributes.position);
    this.atributos = ['donde', 'iba', 'como'].map((nombre) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cuantas * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      g.setAttribute(nombre, a);
      return a;
    });
    g.instanceCount = cuantas;
    this.motas = Array.from({ length: cuantas }, () => ({ sitio: new THREE.Vector3(), velocidad: new THREE.Vector3(), vida: 0, dura: 1, cae: 0, frena: 0, ancho: 0, parte: 0, calor: 1, tipo: 0 }));
    this.malla = new THREE.Mesh(g, material);
    this.malla.frustumCulled = false;
    this.malla.renderOrder = orden;
    this.malla.visible = false;
  }

  nacer(sitio: THREE.Vector3, velocidad: THREE.Vector3, como: Partial<Omit<Mota, 'sitio' | 'velocidad' | 'vida'>>) {
    const m = this.motas[this.turno++ % this.motas.length];
    m.sitio.copy(sitio);
    m.velocidad.copy(velocidad);
    Object.assign(m, { dura: 1, cae: 0, frena: 0, parte: 0, calor: 1, tipo: 0 }, como);
    m.vida = m.dura;
    this.malla.visible = true;
  }

  actualizar(dt: number) {
    if (!this.malla.visible) return;
    let quedan = false;
    const [a, b, c] = this.atributos;
    this.motas.forEach((m, i) => {
      if (m.vida > 0) this.mover(m, dt);
      quedan ||= m.vida > 0;
      a.setXYZW(i, m.sitio.x, m.sitio.y, m.sitio.z, Math.max(0, m.vida / m.dura));
      b.setXYZW(i, m.velocidad.x, m.velocidad.y, m.velocidad.z, m.ancho);
      c.setXYZW(i, m.tipo, m.calor, i, m.dura - m.vida);
    });
    this.malla.visible = quedan;
    for (const x of this.atributos) x.needsUpdate = true;
  }

  private mover(m: Mota, dt: number) {
    const { sitio, velocidad: va } = m;
    m.vida -= dt;
    va.multiplyScalar(Math.exp(-m.frena * dt));
    va.y -= m.cae * dt;
    sitio.addScaledVector(va, dt);
    if (m.cae > 0 && sitio.y < this.suelo + 0.012 && va.y < 0) {
      sitio.y = this.suelo + 0.012;
      va.set(va.x * 0.6 + azar(0.45), va.y * -(0.25 + 0.25 * Math.random()), va.z * 0.6 + azar(0.45));
    }
    if (m.parte && m.vida < m.parte) {
      m.parte = 0;
      m.vida = Math.min(m.vida, 0.05);
      const trozos = 3 + Math.floor(Math.random() * 4);
      for (let k = 0; k < trozos; k++) this.nacer(sitio, alAzar(1.2 + Math.random() * 1.8).addScaledVector(va, 0.55), { cae: m.cae, frena: 5, dura: 0.07 + Math.random() * 0.13, ancho: m.ancho * 0.65, calor: 1.15 });
    }
  }
}

const azar = (cuanto: number) => (Math.random() * 2 - 1) * cuanto;
const alAzar = (largo: number) => new THREE.Vector3().randomDirection().multiplyScalar(largo);

const ESCONDIDA = vec3(0, -90, 0);
const x = positionGeometry.x.toVarying() as F;
/** De -1 a 1, en los cuadrados; y de la cola (0) a la cabeza (1), en las rayas. */
const y = positionGeometry.y.sub(0.5).mul(2).toVarying() as F;
const cabeza = positionGeometry.y.toVarying() as F;
const lejos = length(vec2(x, y)) as F;
const queda = donde.w.toVarying() as F;
const cual = como.z.toVarying() as F;

/** Una raya de cara a la cámara, tan larga como lo que corre mientras está abierto el obturador. */
const raya = Fn(() => {
  const rapidez = length(iba.xyz);
  const rumbo = iba.xyz.div(max(rapidez, 0.001));
  const mira = cameraPosition.sub(donde.xyz);
  const ancho = max(iba.w, length(mira).mul(0.0009));
  const largo = max(rapidez.mul(como.w.min(OBTURADOR)), ancho.mul(2)).max(0.004);
  const lado = normalize(cross(rumbo, mira).add(vec3(0, 1e-6, 0)));
  const p = donde.xyz.sub(rumbo.mul(positionGeometry.y.oneMinus()).mul(largo)).add(lado.mul(positionGeometry.x).mul(ancho));
  return select(donde.w.greaterThan(0), p, ESCONDIDA);
})() as unknown as V3;
/** Un cuadrado de cara a la cámara. */
const cartel = (mide: F) =>
  Fn(() => {
    const p = donde.xyz.add(cameraWorldMatrix.mul(vec4(positionGeometry.x.mul(mide), positionGeometry.y.sub(0.5).mul(2).mul(mide), 0, 0)).xyz);
    return select(donde.w.greaterThan(0), p, ESCONDIDA);
  })() as unknown as V3;
/** El color del hierro según lo caliente: rojo, naranja, amarillo y blanco. */
const hierro = (k: F) =>
  mix(mix(mix(vec3(0.35, 0.02, 0), vec3(1.6, 0.26, 0.015), smoothstep(0, 0.3, k)), vec3(4.2, 1.75, 0.32), smoothstep(0.25, 0.62, k)), vec3(8, 6.3, 4), smoothstep(0.6, 1, k)) as unknown as V3;
const bola = (cae: number) => exp(lejos.mul(lejos).mul(-cae)) as F;

function material(nombre: string, posicion: V3, color: V3, suma = true) {
  const m = new THREE.MeshBasicNodeMaterial(suma ? SUMA : COMUN);
  m.name = nombre;
  m.positionNode = posicion;
  m.colorNode = color;
  return m;
}

function deChispa() {
  const k = donde.w.mul(como.y).toVarying() as F;
  const perfil = exp(x.mul(x).mul(-4)).sub(0.018).max(0).mul(smoothstep(0, 0.75, cabeza)).mul(smoothstep(1, 0.93, cabeza));
  return material('chispas', raya, hierro(k.mul(cabeza.mul(0.25).add(0.75)) as F).mul(perfil).mul(smoothstep(0, 0.18, k)) as unknown as V3);
}

function deBrasa() {
  // Pegada a la cámara saldría enorme.
  const cercaNo = smoothstep(0.7, 2.6, length(cameraPosition.sub(donde.xyz))).toVarying();
  const late = sin(como.w.mul(23).add(como.z)).mul(0.35).add(0.75).toVarying();
  return material('brasas', cartel(iba.w as F), hierro(queda.mul(0.75) as F).mul(bola(14).add(bola(3.2).sub(0.04).max(0).mul(0.09))).mul(late).mul(cercaNo).mul(smoothstep(0, 0.3, queda)) as unknown as V3);
}

function deHumo() {
  const m = material('humo', cartel(iba.w.mul(donde.w.oneMinus().max(0).sqrt().mul(2.2).add(0.5)) as F), mix(vec3(0.1, 0.11, 0.13), vec3(1.1, 0.45, 0.14), smoothstep(0.72, 1, queda)) as unknown as V3, false);
  const revuelve = mx_noise_float(vec3(x.mul(1.6), y.mul(1.6), cual.mul(7).add(queda.mul(1.5)))).mul(0.5).add(0.6);
  m.opacityNode = bola(3.4).sub(0.034).max(0).mul(revuelve).mul(queda.pow(1.4)).mul(0.24);
  return m;
}

/** Un resplandor sin puntas (con ellas parecía una estrellita: lo vio el usuario el 30-12-2026), un par de fotogramas; y la raya azul de una lente de cine, en los grandes (`tipo`). */
function deFogonazo() {
  const nucleo = bola(220).mul(5).add(exp(lejos.mul(-11)).mul(0.6));
  const banda = exp(y.mul(y).mul(-2600)).mul(exp(abs(x).mul(-3.6))).mul(1.7).mul(como.x.toVarying());
  const m = material('fogonazo', cartel(iba.w as F), vec3(1.5, 1, 0.55).mul(nucleo).add(vec3(0.5, 0.8, 1.6).mul(banda)).mul(smoothstep(1, 0.6, lejos)).mul(queda.pow(1.5)) as unknown as V3);
  m.depthTest = false;
  return m;
}

/**
 * La lente de una cámara de cine cuando le da la luz del choque (lo pidió el usuario el 30-12-2026): alrededor, un halo ancho y roto, con los colores
 * separados; y por la pantalla, unos reflejos en fila que pasan por el centro. `tipo` es en qué punto de esa fila va cada uno: 1, en el propio choque.
 */
function deLente() {
  const enCamara = cameraViewMatrix.mul(vec4(donde.xyz, 1)).xyz;
  // Lo que mide va con la distancia: es de la lente, no de la calle.
  const mide = iba.w.mul(enCamara.z.negate()).mul(donde.w.oneMinus().mul(0.18).add(0.9));
  const p = cameraWorldMatrix.mul(vec4(enCamara.xy.mul(como.x).add(vec2(positionGeometry.x, positionGeometry.y.sub(0.5).mul(2)).mul(mide)), enCamara.z, 1)).xyz;
  const m = material('lente', select(donde.w.greaterThan(0), p, ESCONDIDA) as unknown as V3, Fn(() => {
    const esHalo = smoothstep(0.98, 0.99, como.x.toVarying());
    const a = vec2(x, y).div(lejos.max(0.01));
    const roto = smoothstep(-0.25, 0.5, mx_noise_float(vec3(a.x.mul(1.7), a.y.mul(1.7), cual.mul(3.7)))).mul(mx_noise_float(vec3(a.x.mul(24), a.y.mul(24), cual)).mul(0.5).add(0.75));
    const arco = (r: number) => exp(lejos.sub(r).mul(26).pow(2).negate());
    const halo = vec3(arco(0.8), arco(0.75), arco(0.7)).mul(roto).mul(0.34).add(vec3(1, 0.72, 0.45).mul(bola(5).sub(0.007).max(0)).mul(0.16));
    const raya = vec3(0.35, 0.6, 1.3).mul(exp(y.mul(y).mul(-9000))).mul(exp(abs(x).mul(-3))).mul(smoothstep(1, 0.7, abs(x))).mul(1.1);
    // Los reflejos, discos muy tenues con el borde algo más claro, cada uno de un color.
    const disco = smoothstep(0.86, 0.78, lejos).mul(smoothstep(0.2, 0.82, lejos).mul(0.75).add(0.25));
    const tono = sin(vec3(0, 2.1, 4.2).add(cual.mul(1.9))).mul(0.35).add(0.6).mul(vec3(1, 0.8, 1.15));
    return mix(tono.mul(disco).mul(0.075), halo.add(raya), esHalo).mul(queda.pow(1.6)).mul(como.y.toVarying());
  })() as unknown as V3);
  m.depthTest = false;
  return m;
}

/** Agua que salta del suelo mojado. */
function deGota() {
  const perfil = exp(x.mul(x).mul(-3)).sub(0.05).max(0).mul(smoothstep(0, 0.5, cabeza)).mul(smoothstep(1, 0.8, cabeza));
  return material('gotas', raya, vec3(0.5, 0.58, 0.68).mul(perfil).mul(smoothstep(0, 0.5, queda)).mul(0.8) as unknown as V3);
}

/** Lo que corre por el suelo al reventarlo, roto y sin borde: el agua que se levanta, o fuego (`tipo` 1). */
function deOnda() {
  const mide = iba.w.mul(donde.w.pow(3).oneMinus()).max(0.01) as F;
  const tendida = select(donde.w.greaterThan(0), donde.xyz.add(vec3(positionGeometry.x.mul(mide), 0, positionGeometry.y.sub(0.5).mul(2).mul(mide))), ESCONDIDA) as unknown as V3;
  const roto = mx_noise_float(vec3(x.mul(3.4), y.mul(3.4), cual.add(queda))).add(mx_noise_float(vec3(x.mul(9), y.mul(9), queda.mul(3))).mul(0.5));
  const aro = exp(lejos.add(roto.mul(0.13)).sub(0.72).mul(7).pow(2).negate()).mul(smoothstep(1, 0.86, lejos)).mul(queda).toVar();
  const crestas = smoothstep(0.35, 0.9, roto.add(0.4)).mul(aro).mul(0.09);
  const lenguas = mx_noise_float(vec3(x.mul(7), y.mul(7), reloj.mul(4))).add(mx_noise_float(vec3(x.mul(17), y.mul(17), reloj.mul(6))).mul(0.5));
  const q = aro.mul(1.15).add(lenguas.mul(0.5)).sub(queda.oneMinus().mul(0.35)) as F;
  const fuego = calor(q).mul(smoothstep(0.12, 0.45, q)).mul(aro.min(1)).mul(0.8);
  const luz = mix(vec3(0.55, 0.65, 0.8).mul(crestas), fuego, como.x.toVarying());
  const fuera = vec2(x, y.negate()).div(lejos.max(0.01));
  const m = material('onda', tendida, Fn(() => temblando(fuera.mul(aro).mul(roto.add(0.7)).mul(-0.022) as never, luz as unknown as V3))() as unknown as V3);
  m.blending = MEZCLA;
  return m;
}

export class Chisporroteo extends THREE.Group {
  private readonly chispas = new Vuelo(Math.round(760 * CUANTAS), deChispa());
  private readonly brasas = new Vuelo(Math.round(420 * CUANTAS), deBrasa());
  private readonly humo = new Vuelo(16, deHumo(), 40);
  private readonly fogonazos = new Vuelo(5, deFogonazo(), 62);
  private readonly ondas = new Vuelo(6, deOnda(), 45);
  private readonly lente = new Vuelo(12, deLente(), 63);
  private readonly gotas = new Vuelo(Math.round(260 * CUANTAS), deGota());
  private readonly todos = [this.chispas, this.brasas, this.humo, this.fogonazos, this.ondas, this.gotas, this.lente];
  /** La derecha de la cámara. */
  private readonly derecha = new THREE.Vector3(1, 0, 0);

  constructor() {
    super();
    if (!ligera) this.ondas.malla.onBeforeRender = copiarPantalla;
    for (const v of [this.ondas, this.lente]) v.malla.layers.set(SIN_REFLEJO);
    this.add(...this.todos.map((v) => v.malla));
  }

  private saltar(sitio: THREE.Vector3, rumbo: THREE.Vector3, cuantas: number, fuerza: number, abre: number) {
    const eje = rumbo.clone().normalize();
    for (let i = 0; i < cuantas * CUANTAS; i++) {
      const va = eje.clone().add(alAzar(abre)).addScaledVector(this.derecha, azar(abre * 0.75)).normalize().multiplyScalar(fuerza * (0.25 + 1.1 * Math.random() ** 1.8));
      const dura = 0.16 + 0.55 * Math.random() ** 2;
      this.chispas.nacer(sitio, va, { dura, cae: 9.8, frena: 1.6 + 2.6 * Math.random(), ancho: 0.0016 + 0.0032 * Math.random() ** 3, parte: Math.random() < 0.16 ? dura * (0.3 + 0.4 * Math.random()) : 0, calor: 0.75 + 0.45 * Math.random() });
    }
  }

  private relucir(sitio: THREE.Vector3, k: number, mide: number) {
    this.fogonazos.nacer(sitio, new THREE.Vector3(0, 0, 0.001), { dura: 0.055 + 0.05 * k, ancho: mide, tipo: k });
    destellar(sitio, 0xffb060, 3 + 9 * k, 0.09 + 0.1 * k);
  }

  private soltarBrasas(sitio: THREE.Vector3, rumbo: THREE.Vector3, cuantas: number, fuerza: number) {
    for (let i = 0; i < cuantas * CUANTAS; i++) this.brasas.nacer(sitio, alAzar(0.6 + fuerza * Math.random()).add(rumbo), { dura: 0.6 + 1.3 * Math.random(), cae: -0.25, frena: 3.2, ancho: 0.01 + 0.028 * Math.random() ** 4 });
  }

  /** Un golpe de metal. `k`, de 0 a 1, lo gordo que es. */
  estallar(sitio: THREE.Vector3, rumbo: THREE.Vector3, k: number) {
    this.saltar(sitio, rumbo, 26 + 150 * k, 4.2 + 3.6 * k, 0.95);
    this.saltar(sitio, rumbo, 10 + 40 * k, 2.2, 1.6);
    this.relucir(sitio, k, 0.85 * (0.4 + 0.75 * k));
    this.soltarBrasas(sitio, rumbo, 4 + 38 * k, 2.2);
    if (k > 0.5) for (let i = 0; i < 4; i++) this.humo.nacer(sitio, alAzar(0.35).setY(0.35 + azar(0.2)), { dura: 0.8 + 0.5 * Math.random(), cae: -0.15, frena: 2, ancho: 0.2 });
  }

  /** El halo de la lente y sus reflejos: solo cuando se cruzan dos espadas. */
  deslumbrar(sitio: THREE.Vector3) {
    const quieta = new THREE.Vector3(0, 0, 0.001);
    this.lente.nacer(sitio, quieta, { dura: 0.42, ancho: 0.34, tipo: 1 });
    for (const [enFila, ancho] of REFLEJOS) this.lente.nacer(sitio, quieta, { dura: 0.34, ancho, tipo: enFila });
  }

  /** Dos hojas que se rozan apretando: un chorro casi recto hacia un lado (1, la derecha de la pantalla; -1, la izquierda), y unas pocas hacia el otro. */
  raspar(sitio: THREE.Vector3, k: number, lado: number) {
    const chorro = this.derecha.clone().multiplyScalar(0.85 * lado).setY(0.55);
    this.saltar(sitio, chorro, 34 + 60 * k, 7 + 3 * k, 0.24);
    this.saltar(sitio, chorro.negate().setY(0.3), 6 + 10 * k, 4, 0.5);
    this.relucir(sitio, 0.25 * k, 0.3 + 0.2 * k);
    this.lente.nacer(sitio, new THREE.Vector3(0, 0, 0.001), { dura: 0.2, ancho: 0.2, tipo: 1, calor: 0.45 });
  }

  /** El golpe que cierra el combo, el de fuego. */
  arder(sitio: THREE.Vector3, rumbo: THREE.Vector3) {
    this.soltarBrasas(sitio, rumbo, 110, 4.6);
    this.saltar(sitio, rumbo, 60, 8, 0.8);
    destellar(sitio, 0xff7a28, 16, 0.4);
  }

  /** Las brasas que se le caen a la hoja ardiendo, entre dos sitios por los que ha pasado. */
  desprender(de: THREE.Vector3, a: THREE.Vector3, base: THREE.Vector3, dt: number) {
    const va = a.clone().sub(de).divideScalar(dt);
    const p = new THREE.Vector3();
    for (let i = 0; i < Math.min(26, 760 * dt) * CUANTAS; i++) {
      const w = Math.sqrt(Math.random());
      p.lerpVectors(de, a, Math.random()).lerp(base, (1 - w) * 0.7);
      const suelta = va.clone().multiplyScalar(0.02 + 0.16 * Math.random() ** 2 * w).add(alAzar(0.5));
      this.brasas.nacer(p, suelta, { dura: 0.4 + 1.1 * Math.random() ** 2, cae: -1.1, frena: 2.4, ancho: 0.01 + 0.034 * Math.random() ** 4 });
    }
    destellar(p.lerpVectors(a, base, 0.25), 0xff7a28, 9, 0.22);
  }

  /** Un golpe contra el suelo, que alcanza `radio`: salta el agua de la calle o, si arde, corre el fuego. */
  reventar(sitio: THREE.Vector3, radio: number, arde: boolean) {
    this.ondas.nacer(sitio.clone().setY(sitio.y + 0.06), new THREE.Vector3(0, 0, 0.001), { dura: arde ? 0.6 : 0.45, ancho: radio * 1.2, tipo: arde ? 1 : 0 });
    const p = new THREE.Vector3();
    for (let i = 0; i < (50 + 45 * radio) * CUANTAS; i++) {
      const a = Math.random() * Math.PI * 2;
      const fuera = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      p.copy(sitio).addScaledVector(fuera, 0.35 * radio * Math.random()).y += 0.03;
      const fuerza = 0.5 + Math.random() ** 2;
      this.gotas.nacer(p, fuera.multiplyScalar(1.5 * radio * fuerza).setY((1.3 + 0.9 * radio) * (0.4 + Math.random())), { dura: 0.35 + 0.35 * Math.random(), cae: 9.8, frena: 1.2, ancho: 0.0025 + 0.004 * Math.random() ** 2 });
    }
    if (arde) this.soltarBrasas(sitio, new THREE.Vector3(0, 1.2, 0), 50, 2.6 * radio);
  }

  /** El golpe le arranca de encima el agua de la lluvia, por el lado al que va. `sitio`, su pecho. */
  sacudir(sitio: THREE.Vector3, rumbo: THREE.Vector3, cuanta = 1) {
    const p = new THREE.Vector3();
    for (let i = 0; i < 230 * CUANTAS * cuanta; i++) {
      p.copy(sitio).add(alAzar(0.22));
      p.y += azar(0.5);
      const fuera = alAzar(1.5).addScaledVector(rumbo, 1 + 4 * Math.random() ** 2);
      fuera.y += 0.8;
      this.gotas.nacer(p, fuera, { dura: 0.5 + 0.4 * Math.random(), cae: 9.8, frena: 1.4, ancho: 0.003 + 0.006 * Math.random() ** 3 });
    }
  }

  /** Las brasas sueltas de un fuego. */
  humear(sitio: THREE.Vector3, rumbo: THREE.Vector3, cuantas: number) {
    this.soltarBrasas(sitio, rumbo, cuantas, 1.2);
  }

  /** Con el tiempo de verdad: siguen volando durante la pausa del golpe. */
  actualizar(camara: THREE.Camera, dt: number, suelo: number) {
    this.derecha.setFromMatrixColumn(camara.matrixWorld, 0);
    for (const v of this.todos) {
      v.suelo = suelo;
      v.actualizar(dt);
    }
  }
}
