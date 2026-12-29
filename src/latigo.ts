/**
 * El látigo de la chica: segmentos de acero en punta de flecha, ensartados en un cordón de luz azul. Cerrado es una espada rígida;
 * suelto, se estira a casi el triple y va por donde pasó la mano, con retraso: la curva corre hacia la punta, como en uno de verdad.
 */
import * as THREE from 'three/webgpu';
import type { Plano } from './topes';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { clamp, lerp } = THREE.MathUtils;

const SEGMENTOS = 24;
/** Lo que mide cada segmento, y cada cuánto va uno, cerrado y suelto. Metros. */
const LARGO = 0.056;
const PASO = { cerrado: 0.0435, suelto: 0.112 };
const PUNTA = 0.085;
/** El mango: del pomo a la guarda. La mano lo coge por el origen. */
const MANGO = { pomo: -0.105, guarda: 0.085 };
/** Lo que tarda cada segmento, suelto, en hacer lo que hizo el de antes (segundos). */
const RETRASO = 0.0085;
const PASO_FISICA = 1 / 120;
/** Al agarrar, los radianes que da alrededor del otro y lo que sube en ese rato. */
const ENROSCA = { giro: 8.2, sube: 0.13 };
const GRUESO = 0.02;
/** Hacia atrás en el tiempo, lo que dura la estela. */
const ESTELA = 9;
/** Tramos entre dos posiciones: en un giro rápido, sin ellos la estela sale a trozos rectos. */
const TRAMOS = 4;
const FILAS = (ESTELA - 1) * TRAMOS + 1;
const AZUL = new THREE.Color(0.1, 0.38, 1);
/** Cuando va a pegar. */
const ROJO = new THREE.Color(3.2, 0.4, 0.25);
const ROJIZO = new THREE.Color(1, 0.1, 0.06);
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

/** Una placa con lomo por las dos caras: `borde`, de medio ancho y largo, desde la punta de atrás; el lomo va por el centro. */
function placa(atras: [number, number], delante: [number, number], ancho: number, lomo: number) {
  // Cada canto lateral, de z a z; y el centro, corrido hacia delante: así hace punta de flecha.
  const filo = 0.0012;
  const v = (x: number, y: number, z: number) => [x, y, z];
  const caras: number[][] = [];
  const cuatro = (a: number[], b: number[], c: number[], d: number[]) => caras.push(a, b, c, a, c, d);
  for (const y of [1, -1])
    for (const x of [1, -1]) {
      const [a, b, c, d] = [v(0, y * lomo, atras[1]), v(x * ancho, y * filo, atras[0]), v(x * ancho * (delante[0] === delante[1] ? 0 : 1), y * filo, delante[0]), v(0, y * lomo * (delante[0] === delante[1] ? 0 : 1), delante[1])];
      if (x * y > 0) cuatro(a, d, c, b);
      else cuatro(a, b, c, d);
    }
  for (const x of [1, -1])
    for (const [de, a] of [[v(x * ancho, filo, atras[0]), v(x * ancho, -filo, atras[0])]]) {
      const [c, d] = [v(x * ancho, -filo, delante[0]), v(x * ancho, filo, delante[0])];
      if (x > 0) cuatro(de, d, c, a);
      else cuatro(de, a, c, d);
      // Las tapas de delante y de atrás.
      const [fd, fa] = [[v(0, lomo, delante[1]), v(0, -lomo, delante[1])], [v(0, lomo, atras[1]), v(0, -lomo, atras[1])]];
      if (x > 0) {
        cuatro(d, fd[0], fd[1], c);
        cuatro(de, a, fa[1], fa[0]);
      } else {
        cuatro(d, c, fd[1], fd[0]);
        cuatro(de, fa[0], fa[1], a);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(caras.flat(), 3));
  g.computeVertexNormals();
  return g;
}

function agujero(x: number, z: number, y: number, inclina: number, radio = 0.0036) {
  return [1, -1].map((lado) => new THREE.CircleGeometry(radio, 10).rotateX((-lado * Math.PI) / 2).rotateZ(-lado * inclina).translate(x, lado * y, z));
}

function segmento() {
  const [ancho, lomo] = [0.0205, 0.0062];
  const cae = Math.atan2(lomo - 0.0012, ancho);
  const piezas: [THREE.BufferGeometry, number][] = [[placa([0, 0.013], [LARGO - 0.014, LARGO], ancho, lomo), 0xb9bcc0]];
  for (const x of [1, -1]) for (const g of agujero(x * 0.0098, 0.03, lomo - 0.0098 * Math.tan(cae) + 0.0005, x * cae)) piezas.push([g, 0x050506]);
  return juntar(piezas);
}

function punta() {
  return juntar([[placa([0, 0.013], [PUNTA, PUNTA], 0.0205, 0.0062), 0xc4c7ca], ...agujero(0, 0.03, 0.0066, 0, 0.0034).map((g): [THREE.BufferGeometry, number] => [g, 0x050506])]);
}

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
  /** De 0, azul, a 1, rojo: va a pegar. */
  alarma = 0;
  private readonly encendido = new THREE.MeshBasicMaterial();
  private readonly brillo = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
  readonly nudos = Array.from({ length: SEGMENTOS + 1 }, () => new THREE.Vector3());

  private readonly asa: THREE.Mesh;
  private readonly placas: THREE.InstancedMesh;
  private readonly remate: THREE.Mesh;
  private readonly luz: THREE.InstancedMesh;
  private readonly halo: THREE.InstancedMesh;
  private readonly estela: THREE.Mesh;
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
    const acero = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.82, roughness: 0.34 });
    this.alarmar(0);
    this.asa = new THREE.Mesh(mango(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.42 }));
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
    this.estela = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    for (const m of [this.asa, this.placas, this.remate]) m.castShadow = true;
    for (const m of [this.asa, this.remate]) m.matrixAutoUpdate = false;
    this.add(this.asa, this.placas, this.remate, this.luz, this.halo, this.estela);
    this.traverse((o) => (o.frustumCulled = false));
  }

  alarmar(cuanto: number) {
    this.alarma = cuanto;
    this.encendido.color.setRGB(0.85, 1.4, 1.7).lerp(ROJO, cuanto);
    this.brillo.color.copy(AZUL).lerp(ROJIZO, cuanto);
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
      marco.makeBasis(canto, y, z).setPosition(nudos[i]);
      this.placas.setMatrixAt(i, marco);
      if (i === SEGMENTOS - 1) this.remate.matrix.makeBasis(canto, y, z).setPosition(nudos[i + 1]);
      // El cordón, del final de este al principio del siguiente.
      const abre = clamp((largo - PASO.cerrado) / (PASO.suelto - PASO.cerrado), 0, 1);
      const [de, a] = [LARGO - 0.012, Math.max(largo + 0.012, LARGO - 0.004)];
      va.copy(nudos[i]).addScaledVector(z, (de + a) / 2);
      this.luz.setMatrixAt(i, marco.makeBasis(canto, y, z).scale(escala.set(0.0056, 0.0056, a - de)).setPosition(va));
      this.halo.setMatrixAt(i, marco.makeBasis(canto, y, z).scale(escala.set(0.013 + 0.006 * abre, 0.013 + 0.006 * abre, (a - de) * 0.62)).setPosition(va));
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
        const brillo = THREE.MathUtils.smoothstep(rapidez, 5, 22) * (1 - k / (FILAS - 1)) ** 1.6 * (0.12 + 0.5 * (i / SEGMENTOS) ** 2);
        color.setXYZ(j, AZUL.r * brillo, AZUL.g * brillo, AZUL.b * brillo);
      }
    }
    position.needsUpdate = color.needsUpdate = true;
  }
}
