/**
 * La muerte de Xemini (lo pidió el usuario el 29-12-2026): la luz le sube por el cuerpo, corre por él en líneas y la va deshaciendo de
 * abajo arriba en motas que se despegan de la piel, giran en remolino alrededor de ella y suben dejando estela. Todo el vuelo lo calcula
 * la gráfica a partir de dónde y cuándo nace cada mota: aquí solo se apunta eso. Cuándo pasa, en latigadora.ts.
 */
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, attribute, cameraPosition, cameraWorldMatrix, cross, exp, float, fract, fwidth, length, materialEmissive, max, mix, mx_noise_float, normalView, normalize,
  positionGeometry, positionViewDirection, positionWorld, select, sin, smoothstep, time, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

/** Segundos que tarda la luz en subirle, lo que tarda en deshacerse, y en total. */
const ENCIENDE = 0.5;
const DESHACE = 1.5;
export const DURA = ENCIENDE + DESHACE + 0.05;

/** El suelo que pisa, lo que mide, y de 0 a 1 lo deshecha y lo encendida que está. */
const datos = uniform(new THREE.Vector4(0, 1, 0, 0));
const ahora = uniform(0);
/** El eje del remolino. */
const eje = uniform(new THREE.Vector2());
const AZUL = vec3(0.03, 0.34, 1.5);
const CLARO = vec3(0.45, 0.95, 1.6);

/** Cuánto manda la altura, y cuánto el dibujo irregular por el que se rompe. */
const [ALTURA, AZAR] = [0.7, 0.3];

/** `sitio`: un punto fijo del cuerpo, para que el dibujo vaya pegado a él al moverse. */
const falta = (sitio: Node<'vec3'>, de: Node<'vec4'>) => {
  const grano = mx_noise_float(sitio.mul(11)).mul(0.55).add(mx_noise_float(sitio.mul(37)).mul(0.45)).mul(0.62).add(0.5);
  return positionWorld.y.sub(de.x).div(de.y).mul(ALTURA).add(grano.mul(AZAR)).sub(de.z.mul(1.12).sub(0.06));
};

/** Cómo va a los `t` segundos de empezar a encenderse: lo que llevan esos `datos` (el suelo, el alto, lo deshecho y lo encendido). */
export function avance(de: THREE.Vector4, t: number, suelo: number, mide: number) {
  const { clamp } = THREE.MathUtils;
  return de.set(suelo, mide, clamp((t - ENCIENDE) / DESHACE, 0, 1), clamp(t / ENCIENDE, 0.001, 1));
}

/**
 * Que ese material se pueda deshacer. Mientras no se enciende, no cuesta nada: se salta la cuenta entera. `de`, quién dice cómo va (el de
 * Xemini, si no se da); lo que el material ya brillara, se queda.
 */
export function deshacible<T extends THREE.Material>(material: T, sitio: Node<'vec3'> = positionGeometry, de: Node<'vec4'> = datos) {
  const alto = positionWorld.y.sub(de.x).div(de.y);
  const brilla = (material as T & { emissiveNode?: Node<'vec3'> | null }).emissiveNode ?? materialEmissive;
  const maskNode = Fn(() => {
    const queda = float(1).toVar();
    If(de.z.greaterThan(0), () => {
      queda.assign(falta(sitio, de));
    });
    return queda.greaterThan(0);
  })();
  const emissiveNode = Fn(() => {
    const luz = vec3(brilla).toVar();
    If(de.w.greaterThan(0), () => {
      // La luz sube desde el suelo, con un frente más vivo.
      const frente = de.w.mul(1.5).sub(alto);
      const llega = smoothstep(0, 0.16, frente);
      const ola = smoothstep(0, 0.03, frente).mul(smoothstep(0.2, 0.02, frente).pow(2));
      // Líneas finas que se curvan como las de un mapa, por las que corren pulsos hacia arriba.
      const onda = sitio.y.mul(20).add(mx_noise_float(sitio.mul(4.2)).mul(5.5)).toVar();
      const raya = abs(fract(onda).sub(0.5));
      const ancho = max(fwidth(onda).mul(0.8), 0.02).toVar();
      // De lejos no se juntan en una mancha: se apagan.
      const linea = smoothstep(ancho.mul(1.3), ancho.mul(0.1), raya).mul(smoothstep(0.42, 0.12, ancho));
      const pulso = smoothstep(0.1, 1, sin(sitio.y.mul(6).sub(time.mul(7)).add(mx_noise_float(sitio.mul(3.2)).mul(5))));
      const borde = float(1).sub(abs(normalView.dot(positionViewDirection))).clamp(0, 1).pow(2.4);
      luz.addAssign(AZUL.mul(linea.mul(pulso.mul(2.6).add(0.4)).add(borde.mul(0.95)).add(0.01)).mul(llega));
      luz.addAssign(CLARO.mul(linea.mul(pulso).mul(llega).mul(0.7).add(ola.mul(linea.mul(1.2).add(0.14)))));
      // Por donde se rompe, al rojo blanco pero en azul: primero un resplandor ancho y luego un filo.
      If(de.z.greaterThan(0), () => {
        const queda = falta(sitio, de).toVar();
        luz.addAssign(AZUL.mul(smoothstep(0.26, 0, queda).pow(2).mul(1.6)));
        luz.addAssign(CLARO.mul(smoothstep(0.05, 0, queda).pow(1.5).mul(4.5)));
      });
    });
    return luz;
  })();
  return Object.assign(material, { maskNode, emissiveNode });
}

/** Cuántas motas hay, y cada cuántas llevan estela; y los tramos de la estela. */
const MOTAS = 1300;
const CADA = 3;
const TRAMOS = 12;
/** Motas por segundo, las que saltan al final, y cada cuántas sale un jirón de niebla. */
const POR_SEGUNDO = 430;
const ULTIMAS = 130;
const NIEBLA = 14;

/** Por dónde va una mota a los `t` segundos: se despega despacio, gira alrededor del cuerpo y sube cada vez más deprisa. */
const vuelo = Fn(([nace, azar, t]: [Node<'vec3'>, Node<'vec4'>, Node<'float'>]) => {
  const s = t.mul(azar.x.mul(0.5).add(0.75));
  const sale = s.mul(s).div(s.add(0.55)).toVar();
  const lejos = nace.xz.sub(eje);
  // Las de lejos giran menos: si no, salen como latigazos.
  const gira = sale.mul(azar.y.mul(0.9).add(1.15)).div(length(lejos).mul(1.4).add(0.8));
  const [c, d] = [gira.cos(), gira.sin()];
  const abre = sale.mul(azar.z.mul(0.55)).add(1);
  const giro = vec2(lejos.x.mul(c).sub(lejos.y.mul(d)), lejos.x.mul(d).add(lejos.y.mul(c))).mul(abre);
  const y = nace.y.add(sale.mul(azar.w.mul(0.6).add(0.42))).add(sale.mul(sale).mul(0.07));
  // Las que van cerca ondulan juntas: así hacen cintas y no un enjambre.
  const mece = sale.min(1.3).mul(0.1);
  const x = sin(y.mul(3.4).add(t.mul(1.5)).add(nace.x.mul(6))).mul(mece);
  const z = sin(y.mul(2.9).add(t.mul(1.2)).add(nace.z.mul(6)).add(1.7)).mul(mece);
  return vec3(eje.x.add(giro.x).add(x), y, eje.y.add(giro.y).add(z));
});

const COMUN = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false } as const;
const [NACE, SUERTE, CLASE] = [attribute<'vec4'>('nace', 'vec4'), attribute<'vec4'>('azar', 'vec4'), attribute<'vec4'>('clase', 'vec4')];
const edad = ahora.sub(NACE.w);
const parte = edad.div(CLASE.z).clamp(0, 1);
/** Aparece de golpe y se va despacio. */
const vive = select(edad.greaterThanEqual(0).and(edad.lessThan(CLASE.z)), smoothstep(0, 0.07, parte).mul(smoothstep(1, 0.45, parte)), 0);

function repetida(forma: THREE.BufferGeometry, cuantas: number) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = forma.index;
  g.setAttribute('position', forma.attributes.position);
  for (const k of ['nace', 'azar', 'clase']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cuantas * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = cuantas;
  return g;
}

/** Un cuadrado que mira a la cámara, con un punto vivo en medio y un halo que se desvanece. */
function materialMota() {
  const m = new THREE.MeshBasicNodeMaterial(COMUN);
  const [derecha, arriba] = [cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz];
  const esquina = positionGeometry.xy;
  const mide = CLASE.x.mul(select(vive.greaterThan(0), 1, 0)).mul(parte.mul(-0.35).add(1));
  m.positionNode = vuelo(NACE.xyz, SUERTE, edad.max(0)).add(derecha.mul(esquina.x).add(arriba.mul(esquina.y)).mul(mide));
  const r = length(esquina.toVarying());
  const cae = smoothstep(1, 0.55, r);
  const titila = sin(ahora.mul(SUERTE.y.mul(9).add(5)).add(SUERTE.x.mul(40))).mul(0.28).add(0.78);
  const luz = vive.mul(CLASE.y).mul(mix(titila, 1, CLASE.w)).toVarying();
  // La niebla (clase.w = 1) no tiene punto en medio.
  const punto = exp(r.mul(r).mul(-95)).mul(float(1).sub(CLASE.w));
  const halo = exp(r.mul(r).mul(-6.5)).mul(0.16);
  m.colorNode = CLARO.mul(punto.mul(5)).add(AZUL.mul(halo.add(punto))).mul(luz).mul(cae);
  return m;
}

/** La estela: una cinta por donde acaba de pasar, cada vez más fina y más apagada. */
function materialEstela() {
  const m = new THREE.MeshBasicNodeMaterial({ ...COMUN, side: THREE.DoubleSide });
  const atras = positionGeometry.y;
  const hace = edad.sub(atras.mul(SUERTE.y.mul(0.45).add(0.3))).max(0);
  const p = vuelo(NACE.xyz, SUERTE, hace).toVar();
  const va = vuelo(NACE.xyz, SUERTE, hace.add(0.03)).sub(p);
  const mira = cameraPosition.sub(p);
  const lado = normalize(cross(va, mira).add(vec3(1e-6, 0, 0)));
  const grueso = max(CLASE.x.mul(0.085), length(mira).mul(0.0011)).mul(atras.oneMinus().mul(0.8).add(0.2));
  m.positionNode = p.add(lado.mul(positionGeometry.x).mul(grueso).mul(select(vive.greaterThan(0), 1, 0)));
  const canto = abs(positionGeometry.x.toVarying());
  m.colorNode = mix(AZUL, CLARO, atras.toVarying().oneMinus().pow(3)).mul(canto.oneMinus()).mul(atras.toVarying().oneMinus().pow(1.6)).mul(vive.mul(CLASE.y).toVarying()).mul(1.5);
  return m;
}

function cinta() {
  const g = new THREE.BufferGeometry();
  const sitios: number[] = [];
  const caras: number[] = [];
  for (let k = 0; k <= TRAMOS; k++) {
    for (const x of [-1, 0, 1]) sitios.push(x, k / TRAMOS, 0);
    if (k < TRAMOS) for (const i of [0, 1]) caras.push(k * 3 + i, k * 3 + i + 1, k * 3 + i + 4, k * 3 + i, k * 3 + i + 4, k * 3 + i + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(sitios, 3));
  g.setIndex(caras);
  return g;
}

const va = new THREE.Vector3();
const { random } = Math;

/** Lo que vuela, y el resplandor que deja en el suelo. */
export class Deshacer extends THREE.Group {
  private readonly motas = new THREE.Mesh(repetida(new THREE.PlaneGeometry(2, 2), MOTAS), materialMota());
  private readonly estelas = new THREE.Mesh(repetida(cinta(), Math.ceil(MOTAS / CADA)), materialEstela());
  private readonly charco: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicNodeMaterial>;
  private readonly brillo = uniform(0);
  private siguiente = 0;
  private sobra = 0;
  private hasta = 0;
  private acabada = false;

  constructor() {
    super();
    const m = new THREE.MeshBasicNodeMaterial(COMUN);
    const r = length(positionGeometry.xz.toVarying());
    m.colorNode = AZUL.mul(exp(r.mul(r).mul(-5)).sub(0.0067).max(0)).mul(this.brillo);
    this.charco = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m);
    this.charco.scale.setScalar(1.7);
    for (const o of [this.motas, this.estelas, this.charco]) {
      o.frustumCulled = false;
      this.add(o);
    }
    for (const o of [this.motas, this.estelas]) o.geometry.attributes.clase.array.fill(0);
    this.visible = false;
  }

  /** De 0 a 1, cuánto falta de ella. */
  get cuanto() {
    return datos.value.z;
  }

  /** `t`, segundos desde que empieza a encenderse; `mide`, su alto tal como está. */
  poner(t: number, sitio: THREE.Vector3, mide: number) {
    const { smoothstep: suave } = THREE.MathUtils;
    if (datos.value.w === 0) this.acabada = false;
    avance(datos.value, t, sitio.y, mide);
    eje.value.set(sitio.x, sitio.z);
    this.charco.position.copy(sitio).y += 0.03;
    this.brillo.value = suave(t, 0, ENCIENDE) * (1 - suave(t, ENCIENDE + DESHACE * 0.45, DURA)) * (0.42 + 0.06 * Math.sin(t * 21));
  }

  /** Ya no está, o vuelve entera. Lo que vuela sigue volando. */
  olvidar() {
    datos.value.set(0, 1, 0, 0);
    this.brillo.value = 0;
  }

  /** `mide` y `luz`, de la mota; `vida`, segundos; `niebla`, un jirón sin punto en medio. */
  private soltar(sitio: THREE.Vector3, mide: number, luz: number, vida: number, niebla = 0, sube = random()) {
    const i = this.siguiente++ % MOTAS;
    const suerte = [random(), random(), random(), sube];
    for (const [malla, j] of [[this.motas, i], ...(i % CADA === 0 ? [[this.estelas, i / CADA]] : [])] as [THREE.Mesh, number][]) {
      const { nace, azar, clase } = malla.geometry.attributes as Record<string, THREE.InstancedBufferAttribute>;
      nace.setXYZW(j, sitio.x, sitio.y, sitio.z, ahora.value);
      azar.setXYZW(j, suerte[0], suerte[1], suerte[2], suerte[3]);
      clase.setXYZW(j, mide, malla === this.estelas && niebla ? 0 : luz, vida, niebla);
      nace.needsUpdate = azar.needsUpdate = clase.needsUpdate = true;
    }
    this.hasta = Math.max(this.hasta, ahora.value + vida);
  }

  /** Un punto de su piel, o de la espada, a la altura por la que se está rompiendo. */
  private borde(cuerpo: THREE.Mesh, espada: readonly THREE.Vector3[], sitio: THREE.Vector3) {
    const { x: suelo, y: mide, z } = datos.value;
    for (let i = 0; i < 26; i++) {
      if (random() < 0.06) sitio.copy(espada[Math.floor(random() * espada.length)]);
      else cuerpo.getVertexPosition(Math.floor(random() * cuerpo.geometry.attributes.position.count), sitio).applyMatrix4(cuerpo.matrixWorld);
      if (Math.abs(((sitio.y - suelo) / mide) * ALTURA + AZAR / 2 - (z * 1.12 - 0.06)) < 0.11) return true;
    }
    return false;
  }

  actualizar(dt: number, cuerpo: THREE.Mesh, espada: readonly THREE.Vector3[]) {
    ahora.value += dt;
    const { z } = datos.value;
    if (dt > 0 && z > 0 && !this.acabada) {
      this.sobra += POR_SEGUNDO * dt;
      for (; this.sobra >= 1; this.sobra--) {
        if (!this.borde(cuerpo, espada, va)) continue;
        if (this.siguiente % NIEBLA === 1) this.soltar(va, 0.28 + random() * 0.3, 0.34, 1.5 + random(), 1, 0.2 * random());
        else this.soltar(va, 0.026 + 0.075 * random() ** 4, 0.75 + random() * 0.6, 1.5 + random() * 1.7);
      }
      if (z >= 1) {
        // Lo último, la cabeza: un fogonazo suave y el puñado que faltaba.
        this.acabada = true;
        va.set(eje.value.x, datos.value.x + datos.value.y * 0.86, eje.value.y);
        this.soltar(va, 1.15, 1.5, 0.75, 1, 0);
        const centro = va.clone();
        for (let i = 0; i < ULTIMAS; i++) this.soltar(va.randomDirection().multiplyScalar(0.05 + 0.17 * random()).add(centro), 0.03 + 0.085 * random() ** 3, 0.9 + random() * 0.6, 1.4 + random() * 1.9);
      }
    }
    this.visible = this.brillo.value > 0 || ahora.value < this.hasta;
  }
}
