/**
 * Lo que deja la hoja al cortar (lo eligió el usuario el 30-12-2026, entre seis): cristal, que dobla lo que hay detrás, como en Tekken, con un canto
 * fino de luz; y en el golpe que cierra el combo, fuego, con lenguas que suben desde el corte, el aire temblando y brasas.
 */
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cameraViewMatrix, exp, float, mix, mx_noise_float, normalize, positionGeometry, screenUV, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { ligera, SIN_REFLEJO } from './ciudad/calidad';
import { REMATE_DE_COMBO } from './tajos';

type F = Node<'float'>;
type V2 = Node<'vec2'>;
type V3 = Node<'vec3'>;

/** Para que ardan y ondulen: los segundos de verdad, aunque el golpe congele a los personajes. */
export const reloj = uniform(0);

/** Trozos a lo largo y a lo ancho de la cinta, y a lo alto de las llamas. */
const LARGO = 84;
const ANCHO = 8;
const ALTO = 7;
/** Metros por segundo de la punta a los que empieza a verse y a los que se ve del todo. */
const VELOZ = [5, 15] as const;
/** Segundos que dura cada una, y lo que se sale por la punta, en largos de hoja. */
const CRISTAL = { dura: 0.32, sale: 0.02 };
const FUEGO = { dura: 0.62, sale: 0.26 };
/** Dónde queda la punta de la espada en la cinta de fuego: lo de más allá son lenguas sueltas. */
const PUNTA = 0.8;
const COMUN = { transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide } as const;

/** Edad (0 a 1), de la guarda a la punta (o del corte a lo alto de la llama), fuerza y metros recorridos por la punta. */
const dato = attribute<'vec4'>('dato', 'vec4');
const [edad, v, va, s] = [dato.x, dato.y, dato.z, dato.w] as F[];
/** La media luna: ancha donde está la hoja y afilada hacia atrás. */
const luna = (borde: number, curva: number): F => smoothstep(edad.pow(curva), edad.pow(curva).add(borde), v) as F;
const nace = smoothstep(0, 0.05, edad) as F;
/** Una línea de luz pegada al filo, en `donde`. */
const canto = (fino: number, donde = 1): F => exp(abs(v.sub(donde)).mul(-fino)) as F;
/** Hacia dónde iba la hoja, en la pantalla. */
const rumbo = Fn(() => {
  const d = cameraViewMatrix.mul(vec4(normalize(attribute<'vec3'>('rumbo', 'vec3').add(vec3(1e-6, 0, 0))), 0)).xy.toVarying();
  return vec2(d.x, d.y.negate());
})() as unknown as V2;

/**
 * Lo que hay dibujado cuando le toca al primero que lo dobla. Se copia una sola vez por fotograma y solo si hace falta: `viewportSharedTexture` lo hacía ocho,
 * y en el iPhone la pelea bajaba de 60 a 30-49 fotogramas (30-12-2026). En el móvil, solo
 * el cristal; en el PC, también el aire que tiembla con el fuego y lo que corre por el suelo.
 */
const pantalla = new THREE.FramebufferTexture(1, 1);
const tamano = new THREE.Vector2();
let copiada = -1;
export function copiarPantalla(de: unknown) {
  const renderer = de as THREE.WebGPURenderer;
  // Al preparar los programas aún no hay nada que copiar.
  if ((renderer as unknown as { _precompilationState: unknown })._precompilationState || copiada === renderer.info.calls) return;
  copiada = renderer.info.calls;
  renderer.getDrawingBufferSize(tamano);
  if (pantalla.image.width !== tamano.x || pantalla.image.height !== tamano.y) {
    Object.assign(pantalla.image, { width: tamano.x, height: tamano.y });
    pantalla.needsUpdate = true;
  }
  renderer.copyFramebufferToTexture(pantalla);
}

/** Lo de detrás, corrido por el calor o el agua, para sumarle la luz encima; en el móvil, solo la luz. Quien lo use, que copie antes la pantalla. */
export const temblando = (mueve: V2, luz: V3): V3 => (ligera ? luz : (doblado(mueve, 0).add(luz) as unknown as V3));
/** Y cómo se mezcla. */
export const MEZCLA = ligera ? THREE.AdditiveBlending : THREE.NormalBlending;

/** Lo que hay detrás, corrido `mueve` de pantalla; los colores se separan un poco (`irisa`), como en un cristal. */
function doblado(mueve: V2, irisa: number): V3 {
  const abre = (k: number) => texture(pantalla, screenUV.add(mueve.mul(k)).clamp(0.001, 0.999) as never);
  return (irisa ? vec3(abre(1 - irisa).r, abre(1).g, abre(1 + irisa).b) : abre(1).rgb) as unknown as V3;
}

function cristal() {
  const m = new THREE.MeshBasicNodeMaterial(COMUN);
  m.name = 'estela-cristal';
  m.colorNode = Fn(() => {
    const hay = luna(0.35, 0.75).mul(nace).mul(smoothstep(1, 0.45, edad)).mul(va).mul(smoothstep(1, 0.93, v)).toVar();
    const onda = sin(s.mul(9).sub(v.mul(5))).mul(0.35).sub(0.9).mul(v.mul(0.7).add(0.5));
    const tiembla = mx_noise_float(vec3(v.mul(5), s.mul(1.6), 0)).mul(0.55);
    const mueve = rumbo.mul(onda).add(vec2(rumbo.y.negate(), rumbo.x).mul(tiembla)).mul(hay).mul(0.045);
    const vetas = smoothstep(0.55, 0.95, mx_noise_float(vec3(v.mul(14), s.mul(0.35), 0)).mul(0.5).add(0.5)).mul(0.24);
    const brillo = mix(vec3(0.25, 0.6, 1), vec3(0.9, 0.45, 1), v).mul(vetas).mul(hay);
    const filo = mix(vec3(0.5, 0.8, 1.3), vec3(2.6, 2.9, 3.4), canto(90)).mul(canto(30)).mul(smoothstep(1, 0.985, v)).mul(edad.oneMinus().pow(1.7)).mul(va).mul(nace).mul(1.9);
    return doblado(mueve as unknown as V2, 0.3).mul(hay.mul(0.12).add(1)).add(brillo).add(filo);
  })();
  return m;
}

/** Del rojo de la brasa al naranja, y a casi blanco donde más quema. */
export const calor = (q: F): V3 => mix(mix(vec3(0.2, 0.01, 0), vec3(1.05, 0.17, 0.008), smoothstep(0.06, 0.42, q)), vec3(3, 1.15, 0.17), smoothstep(0.45, 1, q)) as unknown as V3;

function fuego() {
  const m = new THREE.MeshBasicNodeMaterial({ ...COMUN, blending: MEZCLA });
  m.name = 'estela-fuego';
  // Lo que ya ha ardido sube.
  m.positionNode = positionGeometry.add(vec3(0, 1, 0).mul(edad.pow(1.4).mul(mx_noise_float(vec3(s.mul(1.3), v.mul(2), reloj)).mul(0.16).add(0.2))));
  m.colorNode = Fn(() => {
    const r = reloj;
    const lame = mx_noise_float(vec3(v.mul(3.2).sub(r.mul(2.2)), s.mul(1.5).add(r.mul(1.5)), r.mul(2.4)))
      .add(mx_noise_float(vec3(v.mul(8).sub(r.mul(5)), s.mul(4), r.mul(4))).mul(0.55))
      .add(mx_noise_float(vec3(v.mul(20).sub(r.mul(9)), s.mul(9), r.mul(6))).mul(0.26)).toVar();
    const dentro = v.div(PUNTA).min(1);
    // Más allá de la punta solo llegan algunas lenguas, y crecen con la edad.
    const fuera = v.sub(PUNTA).max(0).div(1 - PUNTA);
    const q = dentro.pow(1.5).mul(1.02).add(lame.mul(0.66)).sub(edad.mul(1.02)).sub(fuera.mul(mix(float(2.1), float(1.05), smoothstep(0, 0.4, edad)))).toVar();
    const hay = luna(0.4, 1.15).mul(va).mul(smoothstep(1, 0.9, v)).toVar();
    const llama = calor(q as unknown as F).mul(smoothstep(0.03, 0.26, q)).mul(edad.oneMinus().pow(0.7)).mul(0.74);
    const vena = exp(abs(mx_noise_float(vec3(v.mul(5), s.mul(0.8).add(r), 7))).mul(-22)).mul(smoothstep(0.35, 0.8, q)).mul(0.9);
    const filo = vec3(4.6, 2.9, 1.25).mul(canto(44, PUNTA)).mul(edad.oneMinus().pow(2.4)).mul(nace);
    return temblando(vec2(lame.mul(0.5), lame).mul(hay).mul(0.022) as unknown as V2, llama.add(vec3(2.4, 1, 0.2).mul(vena)).add(filo).mul(hay) as unknown as V3);
  })();
  return m;
}

/** Las lenguas que se levantan desde por donde ha pasado la punta. */
function llamas() {
  const m = new THREE.MeshBasicNodeMaterial({ ...COMUN, blending: THREE.AdditiveBlending });
  m.name = 'estela-llamas';
  const sube = smoothstep(0, 0.32, edad).mul(mx_noise_float(vec3(s.mul(1.9), reloj.mul(2.5), 3)).mul(0.75).add(0.8)).mul(0.78);
  const mece = mx_noise_float(vec3(s.mul(1.2), v.mul(1.8).sub(reloj.mul(3)), 11)).mul(v).mul(0.24);
  m.positionNode = positionGeometry.add(vec3(mece, v.mul(sube), mece));
  m.colorNode = Fn(() => {
    const lame = mx_noise_float(vec3(s.mul(3.4), v.mul(2.4).sub(reloj.mul(4.2)), reloj.mul(1.3)))
      .add(mx_noise_float(vec3(s.mul(8.5), v.mul(5).sub(reloj.mul(7.5)), reloj.mul(2))).mul(0.5))
      .add(mx_noise_float(vec3(s.mul(19), v.mul(9).sub(reloj.mul(11)), 5)).mul(0.22));
    const q = lame.mul(0.85).add(0.62).sub(v.mul(0.95)).sub(edad.sub(0.25).max(0).mul(0.95)).toVar();
    return calor(q as unknown as F).mul(smoothstep(0.04, 0.34, q)).mul(smoothstep(0, 0.07, v)).mul(smoothstep(1, 0.7, v)).mul(smoothstep(0, 0.12, edad)).mul(edad.oneMinus()).mul(va).mul(0.62);
  })();
  return m;
}

interface Muestra {
  base: THREE.Vector3;
  punta: THREE.Vector3;
  edad: number;
  va: number;
  recorrido: number;
}

/** Una malla de filas y columnas, con lo que piden los materiales de arriba. */
function rejilla(columnas: number) {
  const g = new THREE.BufferGeometry();
  const n = (LARGO + 1) * (columnas + 1);
  for (const [nombre, tamano] of [['position', 3], ['dato', 4], ['rumbo', 3]] as const) g.setAttribute(nombre, new THREE.BufferAttribute(new Float32Array(n * tamano), tamano).setUsage(THREE.DynamicDrawUsage));
  const caras: number[] = [];
  for (let i = 0; i < LARGO; i++)
    for (let j = 0; j < columnas; j++) {
      const a = i * (columnas + 1) + j;
      const b = a + columnas + 1;
      caras.push(a, b, a + 1, b, b + 1, a + 1);
    }
  g.setIndex(caras);
  return g;
}

const EJES = ['x', 'y', 'z'] as const;

/** El rastro de un golpe. */
class Cinta extends THREE.Group {
  private muestras: Muestra[] = [];
  private arde = false;
  private nace = 0.12;
  private fuerza = 1;
  private recorrido = 0;
  private readonly banda = rejilla(ANCHO);
  private readonly alta = rejilla(ALTO);
  private readonly mallas: { cristal: THREE.Mesh; fuego: THREE.Mesh; llamas: THREE.Mesh };

  constructor(materiales: Record<'cristal' | 'fuego' | 'llamas', THREE.Material>) {
    super();
    this.mallas = { cristal: new THREE.Mesh(this.banda, materiales.cristal), fuego: new THREE.Mesh(this.banda, materiales.fuego), llamas: new THREE.Mesh(this.alta, materiales.llamas) };
    Object.values(this.mallas).forEach((m, i) => {
      m.frustumCulled = false;
      m.renderOrder = 50 + i;
      if (i < 2) m.layers.set(SIN_REFLEJO);
      this.add(m);
    });
    this.mallas.cristal.onBeforeRender = copiarPantalla;
    if (!ligera) this.mallas.fuego.onBeforeRender = copiarPantalla;
    this.visible = false;
  }

  empezar(arde: boolean, nace: number, fuerza: number) {
    Object.assign(this, { arde, nace, fuerza });
    this.muestras = [];
    this.recorrido = 0;
  }

  borrar() {
    this.muestras = [];
  }

  /** Devuelve lo que acaba de correr la punta, si arde. */
  actualizar(corta: boolean, base: THREE.Vector3, punta: THREE.Vector3, dt: number) {
    const { dura, sale } = this.arde ? FUEGO : CRISTAL;
    let nueva: [Muestra, Muestra] | undefined;
    if (dt > 0) {
      // Al acabar el corte se va antes, que si no queda un trozo suelto en el aire.
      for (const m of this.muestras) m.edad += dt * (corta || this.arde ? 1 : 1.7);
      this.muestras = this.muestras.filter((m) => m.edad < dura);
      if (corta) {
        const antes = this.muestras.at(-1);
        const p = base.clone().lerp(punta, 1 + sale);
        const corre = antes ? antes.punta.distanceTo(p) : 0;
        const muestra = { base: base.clone().lerp(punta, this.nace), punta: p, edad: 0, va: antes ? THREE.MathUtils.smoothstep(corre / dt, ...VELOZ) * this.fuerza : 0, recorrido: (this.recorrido += corre) };
        this.muestras.push(muestra);
        if (antes && this.arde && muestra.va > 0.3) nueva = [antes, muestra];
      }
    }
    this.visible = this.muestras.length > 1;
    if (!this.visible) return undefined;
    this.mallas.cristal.visible = !this.arde;
    this.mallas.fuego.visible = this.mallas.llamas.visible = this.arde;
    this.tender(dura);
    return nueva;
  }

  /** Curva por las muestras, para que el arco salga redondo. */
  private tender(dura: number) {
    const n = this.muestras.length;
    const m = (i: number) => this.muestras[THREE.MathUtils.clamp(i, 0, n - 1)];
    const [P, Q] = [[0, 0, 0], [0, 0, 0]];
    const { position, dato: datos, rumbo: rumbos } = this.banda.attributes as Record<string, THREE.BufferAttribute>;
    const { position: suben, dato: suyos } = this.alta.attributes as Record<string, THREE.BufferAttribute>;
    for (let i = 0; i <= LARGO; i++) {
      const u = (i / LARGO) * (n - 1);
      const k = Math.min(Math.floor(u), n - 2);
      const f = u - k;
      const [a, b, c, d] = [m(k - 1), m(k), m(k + 1), m(k + 2)];
      const en = (cual: 'base' | 'punta', x: (typeof EJES)[number]) => {
        const [A, B, C, D] = [a[cual][x], b[cual][x], c[cual][x], d[cual][x]];
        return 0.5 * (2 * B + (C - A) * f + (2 * A - 5 * B + 4 * C - D) * f * f + (3 * B - A - 3 * C + D) * f ** 3);
      };
      EJES.forEach((x, e) => {
        P[e] = en('base', x);
        Q[e] = en('punta', x);
      });
      const entre = (x: 'edad' | 'va' | 'recorrido') => b[x] + (c[x] - b[x]) * f;
      const [viejo, fuerza, metros] = [entre('edad') / dura, entre('va'), entre('recorrido')];
      for (let j = 0; j <= ANCHO; j++) {
        const w = j / ANCHO;
        const o = i * (ANCHO + 1) + j;
        position.setXYZ(o, P[0] + (Q[0] - P[0]) * w, P[1] + (Q[1] - P[1]) * w, P[2] + (Q[2] - P[2]) * w);
        datos.setXYZW(o, viejo, w, fuerza, metros);
        const va = (x: (typeof EJES)[number]) => (c.base[x] - b.base[x]) * (1 - w) + (c.punta[x] - b.punta[x]) * w;
        rumbos.setXYZ(o, va('x'), va('y'), va('z'));
      }
      if (!this.arde) continue;
      for (let j = 0; j <= ALTO; j++) {
        const o = i * (ALTO + 1) + j;
        suben.setXYZ(o, P[0] + (Q[0] - P[0]) * PUNTA, P[1] + (Q[1] - P[1]) * PUNTA, P[2] + (Q[2] - P[2]) * PUNTA);
        suyos.setXYZW(o, viejo, j / ALTO, fuerza, metros);
      }
    }
    for (const g of this.arde ? [this.banda, this.alta] : [this.banda]) for (const dato of Object.values(g.attributes)) (dato as THREE.BufferAttribute).needsUpdate = true;
  }
}

let materiales: Record<'cristal' | 'fuego' | 'llamas', THREE.Material> | undefined;

/** La de una espada. Cada golpe tiene la suya: la del anterior se acaba de apagar mientras empieza la siguiente. */
export class Estela extends THREE.Group {
  private readonly cintas: Cinta[];
  private turno = 0;
  /** Por dónde va ardiendo la punta, para que suelte brasas: de dónde a dónde, y en cuánto tiempo. */
  alArder?: (de: THREE.Vector3, a: THREE.Vector3, base: THREE.Vector3, dt: number) => void;

  constructor() {
    super();
    materiales ??= { cristal: cristal(), fuego: fuego(), llamas: llamas() };
    this.cintas = [new Cinta(materiales), new Cinta(materiales), new Cinta(materiales)];
    this.add(...this.cintas);
  }

  /** `gala`, de 0 a 1, lo vistoso del golpe: los que cierran un combo arden. `desde`, en qué parte de la hoja empieza. */
  lucir(gala: number, desde = 0.12) {
    this.turno = (this.turno + 1) % this.cintas.length;
    this.cintas[this.turno].empezar(gala >= REMATE_DE_COMBO, desde, 0.8 + 0.4 * gala);
  }

  /** Lo borra todo de golpe. */
  borrar() {
    for (const c of this.cintas) c.borrar();
  }

  actualizar(corta: boolean, base: THREE.Vector3, punta: THREE.Vector3, dt: number) {
    this.cintas.forEach((c, i) => {
      const nueva = c.actualizar(corta && i === this.turno, base, punta, dt);
      if (nueva) this.alArder?.(nueva[0].punta, nueva[1].punta, nueva[1].base, dt);
    });
  }
}
