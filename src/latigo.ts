/**
 * El látigo de la chica: segmentos de acero en punta de flecha, ensartados en un cordón de luz azul. Cerrado es una espada rígida;
 * suelto, los segmentos se alargan y se separan hasta seis veces más, y va por donde pasó la mano, con retraso: la curva corre hacia la punta, como en uno de verdad.
 */
import { deshacible } from './deshacer';
import * as THREE from 'three/webgpu';
import { normalView, positionViewDirection, positionWorld } from 'three/tsl';
import { SIN_REFLEJO } from './ciudad/calidad';
import { relampagos, tinta } from './estelas-latigo';
import type { Plano } from './topes';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { clamp, lerp } = THREE.MathUtils;

const SEGMENTOS = 26;
/** Cada cuánto va un segmento, cerrado y suelto, y lo que ocupa él de ese paso: lo demás es luz. Metros. */
const PASO = { cerrado: 0.023, suelto: 0.165 };
const LLENA = { cerrado: 0.72, suelto: 0.54 };
/** Medio ancho y medio grueso de la hoja junto a la guarda, lo que queda de ellos en la punta, y lo que mide la punta. */
const HOJA = { ancho: 0.0235, grueso: 0.0068, afina: 0.62, punta: 0.1 };
/** El mango: del pomo a la guarda. La mano lo coge por el origen. */
const MANGO = { pomo: -0.105, guarda: 0.085 };
/** Lo que tarda cada segmento, suelto, en hacer lo que hizo el de antes (segundos). */
const RETRASO = 0.0085;
const PASO_FISICA = 1 / 120;
/** Al agarrar, los radianes que da alrededor del otro y lo que sube en ese rato. */
const ENROSCA = { giro: 8.2, sube: 0.13 };
const GRUESO = 0.02;
/** Hacia atrás en el tiempo, lo que dura la estela. */
const ESTELA = 14;
/** Tramos entre dos posiciones: en un giro rápido, sin ellos la estela sale a trozos rectos. */
const TRAMOS = 4;
const FILAS = (ESTELA - 1) * TRAMOS + 1;
const AZUL = new THREE.Color(0.1, 0.38, 1);
/** Cuando va a pegar. */
const VIVO = new THREE.Color(2, 0.32, 3.4);
/** Y lo que deja en el aire, siempre (lo eligió el usuario el 30-12-2026: espada azul y estela morada). */
const MORADO = new THREE.Color(0.5, 0.1, 1);
/** Lo que se aparta del centro de un cuerpo. */
const CUERPO = 0.2;

/** Junta piezas de un solo color cada una. */
function juntar(piezas: [THREE.BufferGeometry, number][]) {
  const tono = new THREE.Color();
  return mergeGeometries(
    piezas.map(([g, color]) => {
      const suelta = g.index ? g.toNonIndexed() : g;
      suelta.deleteAttribute('uv');
      tono.set(color);
      const n = suelta.attributes.position.count;
      suelta.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [tono.r, tono.g, tono.b]).flat(), 3));
      return suelta;
    }),
  );
}

/** Los tonos del acero: el canto pulido, la cara cepillada, el corte oscuro de los extremos y los agujeros. */
const ACERO = { canto: 0xe6ebf0, cara: 0x8f98a3, corte: 0x15181d, agujero: 0x050607 };
/** De un canto al otro: a qué parte del ancho, y del grueso. */
const PERFIL = [[-1, 0.12], [-0.64, 0.86], [0, 1], [0.64, 0.86], [1, 0.12]] as const;

/** Un trozo de hoja de largo 1, con los extremos en punta de flecha. `delante` dice dónde acaba, según lo lejos del centro que esté. */
function placa(pico: number, delante: (x: number) => number): [THREE.BufferGeometry, number][] {
  const { ancho, grueso } = HOJA;
  const tonos = new Map<number, number[][]>();
  const cara = (tono: number, ...v: number[][]) => {
    const suyas = tonos.get(tono) ?? [];
    tonos.set(tono, suyas);
    suyas.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  };
  const atras = (x: number) => -pico * Math.abs(x) + pico;
  for (const y of [1, -1])
    for (let i = 0; i < PERFIL.length - 1; i++) {
      const [[a, ga], [b, gb]] = [PERFIL[i], PERFIL[i + 1]];
      const v = [[a, ga, atras(a)], [a, ga, delante(a)], [b, gb, delante(b)], [b, gb, atras(b)]].map(([x, g, z]) => [x * ancho, y * g * grueso, z]);
      cara(i % 3 === 0 ? ACERO.canto : ACERO.cara, ...(y > 0 ? v : v.reverse()));
    }
  for (const [fin, hacia] of [[delante, 1], [atras, -1]] as const)
    for (let i = 0; i < PERFIL.length - 1; i++) {
      const [[a, ga], [b, gb]] = [PERFIL[i], PERFIL[i + 1]];
      const v = [[a, ga, fin(a)], [a, -ga, fin(a)], [b, -gb, fin(b)], [b, gb, fin(b)]].map(([x, g, z]) => [x * ancho, g * grueso, z]);
      cara(ACERO.corte, ...(hacia > 0 ? v : v.reverse()));
    }
  for (const [x, z] of [[1, 0], [-1, 0]]) {
    const v = [[x, 0.12, atras(x)], [x, -0.12, atras(x)], [x, -0.12, delante(x)], [x, 0.12, delante(x)]].map(([u, g, w]) => [u * ancho, g * grueso, w + z]);
    cara(ACERO.canto, ...(x > 0 ? v : v.reverse()));
  }
  return [...tonos].map(([tono, v]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
    g.computeVertexNormals();
    return [g, tono];
  });
}

/** Un agujero a cada lado de la hoja, con su aro pulido. `estira`, para que suelto, con el segmento alargado, salga redondo. */
function agujero(x: number, z: number, radio: number, estira: number) {
  const { ancho, grueso } = HOJA;
  const cae = (0.14 * grueso) / (0.64 * ancho);
  return [1, -1].flatMap((y) =>
    ([[radio * 1.35, ACERO.canto, 0.0003], [radio, ACERO.agujero, 0.0006]] as const).map(([r, tono, sale]): [THREE.BufferGeometry, number] => [
      new THREE.CircleGeometry(r, 12).rotateX((-y * Math.PI) / 2).rotateZ(-y * Math.sign(x) * cae).scale(1, 1, estira).translate(x, y * (grueso - Math.abs(x) * cae + sale), z),
      tono,
    ]),
  );
}

/** De largo 1: cada uno se estira a lo suyo. */
const segmento = () => juntar([...placa(0.3, (x) => 1 + 0.3 - 0.3 * Math.abs(x)), ...[-1, 1].flatMap((x) => agujero(x * 0.0082, 0.72, 0.0034, 14))]);
const punta = () => juntar(placa(0.0065, (x) => 0.02 + (HOJA.punta - 0.02) * (1 - Math.abs(x))));

/** El mango, de cuero negro en tiras, con sus remaches; la guarda, un aro de acero con agujeros. */
function mango() {
  const torno = (perfil: [number, number][], lados = 28) => new THREE.LatheGeometry(perfil.map(([r, z]) => new THREE.Vector2(r, z)), lados).rotateX(Math.PI / 2);
  const { pomo, guarda } = MANGO;
  const cuero: [number, number][] = [];
  const vueltas = 9;
  for (let i = 0; i <= vueltas * 4; i++) {
    const [t, f] = [i / (vueltas * 4), (i % 4) / 4];
    cuero.push([0.0124 + 0.0012 * Math.abs(t - 0.45) * 2 + (i % 4 === 0 ? -0.0011 : 0.0005 * Math.sin(Math.PI * f)), lerp(pomo + 0.018, guarda - 0.02, t)]);
  }
  const piezas: [THREE.BufferGeometry, number][] = [
    [torno(cuero), 0x0b0b0d],
    [torno([[0, pomo - 0.004], [0.0145, pomo - 0.004], [0.0165, pomo - 0.002], [0.0165, pomo + 0.004], [0.0142, pomo + 0.006], [0.0142, pomo + 0.01], [0.0165, pomo + 0.012], [0.0165, pomo + 0.017], [0.013, pomo + 0.019]]), 0xa9adb2],
    [torno([[0.013, guarda - 0.022], [0.0168, guarda - 0.02], [0.0168, guarda - 0.012], [0.015, guarda - 0.01], [0.0185, guarda - 0.008], [0.0185, guarda - 0.003]]), 0x101013],
    [torno([[0.012, guarda - 0.003], [0.0365, guarda - 0.003], [0.0378, guarda - 0.0018], [0.0378, guarda + 0.0018], [0.0365, guarda + 0.003], [0, guarda + 0.003]], 36), 0xb4b7bb],
    [new THREE.BoxGeometry(0.03, 0.013, 0.026).translate(0, 0, guarda + 0.014), 0xa9adb2],
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    for (const lado of [1, -1]) piezas.push([new THREE.CircleGeometry(0.003, 8).rotateY(lado > 0 ? 0 : Math.PI).translate(0.028 * Math.cos(a), 0.028 * Math.sin(a), guarda + lado * 0.0033), 0x050506]);
  }
  for (const z of [pomo + 0.024, guarda - 0.027]) for (let i = 0; i < 4; i++) piezas.push([new THREE.SphereGeometry(0.0022, 7, 5).translate(0.0135 * Math.cos((i * Math.PI) / 2 + 0.6), 0.0135 * Math.sin((i * Math.PI) / 2 + 0.6), z), 0xc9ccd0]);
  return juntar(piezas);
}

const [va, vb, vc, escala] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const marco = new THREE.Matrix4();

export class Latigo extends THREE.Group {
  /** De 0, una espada, a 1, suelto. */
  suelto = 0;
  /** Lo que da de sí el cordón, suelto: 1, lo normal. */
  estira = 1;
  /** Cuánto manda la mano sobre él (1) y cuánto su peso (0). */
  tensa = 1;
  /** De los pies de quien lo lleva: el látigo rodea su cuerpo y no lo atraviesa. */
  readonly dueño = new THREE.Vector3(0, -99, 0);
  /** A quién se le enrosca (por dónde, y lo gordo que es), y cuánto. */
  readonly presa = { sitio: new THREE.Vector3(), radio: 0.2, coge: 0 };
  /** Lo que lo para: la pared o la caja que haya entre dos puntos; los cuerpos (por los pies) y la altura del suelo. */
  tope?: (de: THREE.Vector3, a: THREE.Vector3) => Plano | undefined;
  readonly cuerpos: THREE.Vector3[] = [];
  suelo = 0;
  /** Dónde está dando contra una pared o una caja. */
  roce?: THREE.Vector3;
  /** De 0, azul, a 1, morado muy vivo: va a pegar. */
  alarma = 0;
  private readonly encendido = new THREE.MeshBasicMaterial();
  private readonly brillo = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  readonly nudos = Array.from({ length: SEGMENTOS + 1 }, () => new THREE.Vector3());

  private readonly asa: THREE.Mesh;
  private readonly placas: THREE.InstancedMesh;
  private readonly remate: THREE.Mesh;
  private readonly luz: THREE.InstancedMesh;
  private readonly halo: THREE.InstancedMesh;
  /** Las dos sobre la misma cinta: relámpagos y, en lo más fuerte, tinta (`negra`). */
  private readonly estela: THREE.Mesh;
  private readonly estelaNegra: THREE.Mesh;
  negra = false;
  private readonly antes = this.nudos.map((p) => p.clone());
  private readonly quiere = this.nudos.map((p) => p.clone());
  /** Hacia dónde apuntaba el mango, y cuánto estaba suelto: lo último, primero. */
  private readonly memoria: { va: THREE.Vector3; suelto: number }[] = [];
  private readonly rastro: Float32Array[] = [];
  private readonly nace = new THREE.Vector3();
  private readonly nacia = new THREE.Vector3();
  private readonly rumbo = new THREE.Vector3(0, 0, 1);
  private readonly plano = new THREE.Vector3(1, 0, 0);
  private sobra = 0;
  private parado = true;

  constructor() {
    super();
    const acero = deshacible(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.3, emissive: 0x050d1c }), positionWorld);
    // Se desvanece hacia el borde: si no, parecen burbujas.
    this.brillo.opacityNode = normalView.dot(positionViewDirection).clamp(0, 1).pow(2.6).mul(0.85);
    this.alarmar(0);
    this.asa = new THREE.Mesh(mango(), deshacible(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.42 }), positionWorld));
    this.placas = new THREE.InstancedMesh(segmento(), acero, SEGMENTOS);
    this.remate = new THREE.Mesh(punta(), acero);
    const cordon = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2);
    this.luz = new THREE.InstancedMesh(cordon, this.encendido, SEGMENTOS);
    this.halo = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), this.brillo, SEGMENTOS);
    // La estela: una cinta con las últimas posiciones de todo el látigo.
    const g = new THREE.BufferGeometry();
    const n = (SEGMENTOS + 1) * FILAS;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const caras: number[] = [];
    for (let k = 0; k < FILAS - 1; k++)
      for (let i = 0; i < SEGMENTOS; i++) {
        const a = k * (SEGMENTOS + 1) + i;
        caras.push(a, a + 1, a + SEGMENTOS + 2, a, a + SEGMENTOS + 2, a + SEGMENTOS + 1);
      }
    g.setIndex(caras);
    // Lo viejo que es cada punto y por qué parte del látigo va.
    const datos = Array.from({ length: n }, (_, j) => [Math.floor(j / (SEGMENTOS + 1)) / (FILAS - 1), (j % (SEGMENTOS + 1)) / SEGMENTOS]);
    g.setAttribute('dato', new THREE.Float32BufferAttribute(datos.flat(), 2));
    [this.estela, this.estelaNegra] = [relampagos(), tinta()].map((m) => new THREE.Mesh(g, m));
    for (const m of [this.estela, this.estelaNegra]) {
      m.renderOrder = 49;
      m.layers.set(SIN_REFLEJO);
    }
    for (const m of [this.asa, this.placas, this.remate]) m.castShadow = true;
    for (const m of [this.asa, this.remate]) m.matrixAutoUpdate = false;
    this.add(this.asa, this.placas, this.remate, this.luz, this.halo, this.estela, this.estelaNegra);
    this.traverse((o) => (o.frustumCulled = false));
  }

  alarmar(cuanto: number) {
    this.alarma = cuanto;
    this.encendido.color.setRGB(0.12, 0.62, 2.1).lerp(VIVO, cuanto);
    this.brillo.color.copy(AZUL).lerp(MORADO, cuanto);
  }

  /** La luz de dentro, que se va cuando ella se deshace. */
  apagar(apagada: boolean) {
    this.luz.visible = this.halo.visible = !apagada;
    if (apagada) this.estela.visible = this.estelaNegra.visible = false;
  }

  /** De golpe donde esté la mano, sin arrastrar lo de antes. */
  parar() {
    this.parado = true;
  }

  /** `mano`: el mango en el mundo, con la hoja hacia +Z y su canto hacia +X. */
  mover(dt: number, mano: THREE.Matrix4) {
    this.asa.matrix.copy(mano);
    this.nacia.copy(this.nace);
    this.nace.set(0, 0, MANGO.guarda + 0.02).applyMatrix4(mano);
    const deAntes = va.copy(this.rumbo).clone();
    this.rumbo.setFromMatrixColumn(mano, 2).normalize();
    this.plano.setFromMatrixColumn(mano, 0).normalize();
    if (this.parado) {
      this.memoria.length = this.rastro.length = 0;
      this.nacia.copy(this.nace);
      deAntes.copy(this.rumbo);
    }
    this.sobra += dt;
    const pasos = this.parado ? 1 : Math.floor(this.sobra / PASO_FISICA + 1e-6);
    this.sobra = this.parado ? 0 : this.sobra - pasos * PASO_FISICA;
    for (let p = 1; p <= pasos; p++) this.paso(vb.lerpVectors(this.nacia, this.nace, p / pasos).clone(), vc.copy(deAntes).lerp(this.rumbo, p / pasos).normalize().clone());
    this.parado = false;
    if (this.presa.coge > 0.001) this.enroscar();
    else this.topar();
    this.pintar(dt);
  }

  private paso(nace: THREE.Vector3, rumbo: THREE.Vector3) {
    this.memoria.unshift({ va: rumbo, suelto: this.suelto });
    if (this.memoria.length > 80) this.memoria.pop();
    const { nudos, antes, quiere } = this;
    const largos: number[] = [];
    quiere[0].copy(nace);
    for (let i = 0; i < SEGMENTOS; i++) {
      // Más allá de lo recordado, lo último; y entre dos recuerdos, a medias.
      const hace = Math.min(this.memoria.length - 1, (i * RETRASO * this.suelto) / PASO_FISICA);
      const [a, b] = [this.memoria[Math.floor(hace)], this.memoria[Math.min(this.memoria.length - 1, Math.floor(hace) + 1)]];
      largos.push(lerp(PASO.cerrado, PASO.suelto * this.estira, lerp(a.suelto, b.suelto, hace % 1)));
      quiere[i + 1].copy(a.va).lerp(b.va, hace % 1).normalize().multiplyScalar(largos[i]).add(quiere[i]);
    }
    const rigido = 1 - THREE.MathUtils.smoothstep(this.suelto, 0, 0.3);
    for (let i = 0; i <= SEGMENTOS; i++) {
      const p = nudos[i];
      if (this.parado || i < 2) {
        p.copy(quiere[i]);
        antes[i].copy(p);
        continue;
      }
      va.copy(p).sub(antes[i]).multiplyScalar(0.985);
      antes[i].copy(p);
      p.add(va);
      p.y -= 9.8 * PASO_FISICA * PASO_FISICA;
      const manda = Math.max(rigido, this.tensa * lerp(0.55, 0.2, i / SEGMENTOS));
      p.lerp(quiere[i], manda);
    }
    for (let vuelta = 0; vuelta < 10; vuelta++)
      for (let i = 1; i < SEGMENTOS; i++) {
        const [a, b] = [nudos[i], nudos[i + 1]];
        va.copy(b).sub(a);
        const sobra = 1 - largos[i] / Math.max(1e-5, va.length());
        if (i > 1) a.addScaledVector(va, sobra * 0.5);
        b.addScaledVector(va, -sobra * (i > 1 ? 0.5 : 1));
      }
    // Los segmentos no doblan en seco: al amontonarse hace curvas, no escalones.
    for (let vuelta = 0; vuelta < 2; vuelta++) for (let i = 2; i < SEGMENTOS; i++) nudos[i].lerp(va.copy(nudos[i - 1]).add(nudos[i + 1]).multiplyScalar(0.5), 0.3 * (1 - this.tensa) + 0.04);
    for (let i = 2; i <= SEGMENTOS; i++) {
      const p = nudos[i];
      if (p.y < this.suelo + GRUESO) {
        p.y = this.suelo + GRUESO;
        antes[i].x = lerp(antes[i].x, p.x, 0.25);
        antes[i].z = lerp(antes[i].z, p.z, 0.25);
      }
      const [x, z] = [p.x - this.dueño.x, p.z - this.dueño.z];
      const lejos = Math.hypot(x, z);
      const cuerpo = 0.27 * this.suelto;
      if (lejos < cuerpo && p.y < this.dueño.y + 1.85) {
        p.x += (x / Math.max(lejos, 1e-3)) * (cuerpo - lejos);
        p.z += (z / Math.max(lejos, 1e-3)) * (cuerpo - lejos);
      }
    }
  }

  /**
   * Agarrado: recto y tenso hasta tocar al otro de refilón, y de ahí, en espiral. A medio enroscar, lo que falta sigue recto y va
   * dando la vuelta, como la cuerda de una peonza. El cordón da de sí lo que haga falta.
   */
  private enroscar() {
    const { sitio, radio, coge } = this.presa;
    const { nudos, antes } = this;
    const manda = THREE.MathUtils.smoothstep(coge, 0, 0.18);
    const [x, z] = [sitio.x - nudos[1].x, sitio.z - nudos[1].z];
    const lejos = Math.max(radio * 1.05, Math.hypot(x, z));
    const recto = Math.sqrt(lejos * lejos - radio * radio);
    const toca = Math.atan2(-z, -x) + Math.acos(radio / lejos);
    const llega = [sitio.x + Math.cos(toca) * radio, sitio.z + Math.sin(toca) * radio];
    const total = recto + ENROSCA.giro * radio;
    const cae = 0.07 * (1 - coge * this.tensa);
    for (let i = 2; i <= SEGMENTOS; i++) {
      const s = ((i - 1) / (SEGMENTOS - 1)) * total;
      if (s < recto) {
        const f = s / recto;
        va.set(lerp(nudos[1].x, llega[0], f), lerp(nudos[1].y, sitio.y, f) - cae * Math.sin(Math.PI * f), lerp(nudos[1].z, llega[1], f));
      } else {
        const gira = (s - recto) / radio;
        const pega = Math.min(gira, ENROSCA.giro * coge);
        const sobra = (gira - pega) * radio;
        // Del otro lado de donde toca, siguiendo la curva.
        const a = toca - pega;
        const r = radio + 0.012 * (pega / ENROSCA.giro);
        va.set(sitio.x + Math.cos(a) * r + Math.sin(a) * sobra, sitio.y + (ENROSCA.sube * gira) / ENROSCA.giro, sitio.z + Math.sin(a) * r - Math.cos(a) * sobra);
      }
      nudos[i].lerp(va, manda);
      antes[i].copy(nudos[i]);
    }
  }

  /** Contra una pared o una caja se queda pegado, sin meterse; y los cuerpos los rodea. */
  private topar() {
    const { nudos, antes, tope, cuerpos } = this;
    this.roce = undefined;
    for (let i = 2; i <= SEGMENTOS; i++) {
      const p = nudos[i];
      for (const c of cuerpos) {
        const [x, z] = [p.x - c.x, p.z - c.z];
        const lejos = Math.hypot(x, z);
        if (lejos >= CUERPO || lejos < 1e-3 || p.y > c.y + 1.75) continue;
        p.x += (x / lejos) * (CUERPO - lejos);
        p.z += (z / lejos) * (CUERPO - lejos);
      }
      for (let vuelta = 0; vuelta < 2; vuelta++) {
        const t = tope?.(nudos[i - 1], p);
        if (!t) break;
        const dentro = t.d - (p.x * t.nx + p.y * t.ny + p.z * t.nz);
        if (dentro <= 0) break;
        p.x += t.nx * (dentro + 0.004);
        p.y += t.ny * (dentro + 0.004);
        p.z += t.nz * (dentro + 0.004);
        antes[i].lerp(p, 0.8);
        this.roce ??= p.clone();
      }
    }
  }

  private pintar(dt: number) {
    const { nudos } = this;
    // El canto de cada segmento sigue al del anterior, sin retorcerse.
    const canto = this.plano.clone();
    const [z, y] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < SEGMENTOS; i++) {
      z.copy(nudos[i + 1]).sub(nudos[i]);
      const largo = z.length();
      z.divideScalar(largo);
      canto.addScaledVector(z, -canto.dot(z)).normalize();
      y.crossVectors(z, canto);
      const abre = clamp((largo - PASO.cerrado) / (PASO.suelto - PASO.cerrado), 0, 1);
      // Cerrada, solo se ve una junta de cada tres: con todas parece una cuerda.
      const junta = i % 3 === 2;
      const mide = largo * lerp(junta ? LLENA.cerrado : 1.02, LLENA.suelto, Math.min(1, abre * 2));
      const afina = lerp(1, HOJA.afina, i / SEGMENTOS);
      this.placas.setMatrixAt(i, marco.makeBasis(canto, y, z).scale(escala.set(afina, afina, mide)).setPosition(nudos[i]));
      if (i === SEGMENTOS - 1) this.remate.matrix.makeBasis(canto, y, z).scale(escala.set(HOJA.afina, HOJA.afina, 1)).setPosition(nudos[i + 1]);
      // El cordón, del final de este al principio del siguiente.
      const [de, a] = [mide * 0.95, largo + mide * 0.3];
      va.copy(nudos[i]).addScaledVector(z, (de + a) / 2);
      const [nucleo, aura] = [lerp(0.0062, 0.0085, abre) * afina, lerp(junta ? 0.02 : 0, 0.05, abre) * lerp(1, afina, 0.5)];
      this.luz.setMatrixAt(i, marco.makeBasis(canto, y, z).scale(escala.set(lerp(HOJA.ancho * 0.8 * afina, nucleo, Math.min(1, abre * 4)), lerp(HOJA.grueso * 0.7 * afina, nucleo, Math.min(1, abre * 4)), a - de)).setPosition(va));
      this.halo.setMatrixAt(i, marco.makeBasis(canto, y, z).scale(escala.set(aura, aura, Math.max(aura, (a - de) * 0.95))).setPosition(va));
    }
    for (const m of [this.placas, this.luz, this.halo]) m.instanceMatrix.needsUpdate = true;
    if (dt > 0) this.dejarEstela(dt);
  }

  private dejarEstela(dt: number) {
    const ahora = new Float32Array((SEGMENTOS + 1) * 3);
    this.nudos.forEach((p, i) => p.toArray(ahora, i * 3));
    this.rastro.unshift(ahora);
    this.rastro.length = Math.min(this.rastro.length, ESTELA);
    const { position, color } = this.estela.geometry.attributes;
    let hay = false;
    // Cerrada, es una espada y no deja nada (lo pidió el usuario el 30-12-2026).
    const suelta = THREE.MathUtils.smoothstep(this.suelto, 0.15, 0.45);
    const fila = (k: number) => this.rastro[clamp(k, 0, this.rastro.length - 1)];
    for (let k = 0; k < FILAS; k++) {
      const [n, f] = [Math.floor(k / TRAMOS), (k % TRAMOS) / TRAMOS];
      const [a, b, c, d] = [fila(n - 1), fila(n), fila(n + 1), fila(n + 2)];
      // Una curva que pasa por las cuatro (Catmull-Rom).
      const pesos = [f * (f * (2 - f) - 1), f * f * (3 * f - 5) + 2, f * (f * (4 - 3 * f) + 1), f * f * (f - 1)].map((x) => x / 2);
      for (let i = 0; i <= SEGMENTOS; i++) {
        const j = k * (SEGMENTOS + 1) + i;
        const en = (e: number) => a[i * 3 + e] * pesos[0] + b[i * 3 + e] * pesos[1] + c[i * 3 + e] * pesos[2] + d[i * 3 + e] * pesos[3];
        position.setXYZ(j, en(0), en(1), en(2));
        const rapidez = Math.hypot(b[i * 3] - c[i * 3], b[i * 3 + 1] - c[i * 3 + 1], b[i * 3 + 2] - c[i * 3 + 2]) / dt;
        const brillo = suelta * THREE.MathUtils.smoothstep(rapidez, 9, 24) * (1 - k / (FILAS - 1)) ** 1.6 * (0.14 + 0.62 * (i / SEGMENTOS) ** 2);
        hay ||= brillo > 0.02;
        color.setXYZ(j, MORADO.r * brillo, MORADO.g * brillo, MORADO.b * brillo);
      }
    }
    position.needsUpdate = color.needsUpdate = true;
    // Quieto no se dibuja.
    this.estela.visible = hay && this.luz.visible && !this.negra;
    this.estelaNegra.visible = hay && this.luz.visible && this.negra;
  }
}
