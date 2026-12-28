import * as THREE from 'three/webgpu';

const { damp } = THREE.MathUtils;

/**
 * Cada gesto: de índice a meñique, cuánto dobla el nudillo y cuánto el resto del dedo; cuánto se separan; y el pulgar: cuánto se abre
 * hacia delante, cuánto se cruza sobre la palma y cuánto se doblan sus dos últimos tramos. En radianes.
 */
export const GESTOS = {
  relajada: [0.3, 0.5, 0.42, 0.62, 0.54, 0.72, 0.66, 0.8, 0.05, 0.5, 0.25, 0.1, 0.15],
  empuna: [1.0, 1.35, 1.12, 1.4, 1.18, 1.42, 1.22, 1.45, 0, 0.28, 0.86, -0.1, -1.15],
  abierta: [-0.05, 0.12, 0.0, 0.16, 0.02, 0.18, 0.05, 0.2, 0.17, 0.85, 0.1, -0.05, -0.1],
  garra: [0.1, 0.75, 0.16, 0.8, 0.2, 0.82, 0.24, 0.85, 0.16, 0.75, 0.55, 0.2, 0.3],
  suelta: [0.55, 0.75, 0.72, 0.88, 0.85, 0.95, 0.95, 1.0, 0.02, 0.35, 0.6, 0, -0.5],
  /** La empuñadura, a la espalda: asoman las cuatro yemas y el pulgar queda detrás. */
  espalda: [1.08, 1.28, 1.12, 1.3, 1.15, 1.32, 1.18, 1.32, 0, 0.15, -0.2, 0.35, 0.6],
  pulgar: [1.35, 1.6, 1.4, 1.6, 1.42, 1.6, 1.45, 1.6, 0, 1.2, -0.1, -0.1, -0.15],
} as const;
export type Gesto = keyof typeof GESTOS;

/** Los cuatro dedos: altura y sitio del nudillo, largo de cada tramo y grosor. Metros; el índice, delante. */
const DEDOS = [
  [-0.098, 0.031, 0.043, 0.027, 0.022, 0.0102],
  [-0.102, 0.0105, 0.047, 0.031, 0.023, 0.0106],
  [-0.099, -0.0105, 0.043, 0.029, 0.022, 0.01],
  [-0.091, -0.0305, 0.034, 0.022, 0.019, 0.0088],
];
const PULGAR = [-0.034, 0.03, 0.04, 0.032, 0.026, 0.0125];
/** Por dónde pasa lo que empuña, desde la muñeca: hacia la palma y hacia los dedos. */
export const PUNO = { palma: 0.031, baja: -0.092 };

/** Una mano que cuelga hacia -Y, con el pulgar hacia +Z y la palma hacia el cuerpo. Es una sola pieza: los dedos se doblan moviendo sus vértices. */
export class Mano {
  readonly malla: THREE.Mesh;
  private readonly ahora: number[] = [...GESTOS.relajada];
  private readonly puesto: number[] = [];
  private readonly tramos: { desde: number; hasta: number }[] = [];
  private readonly reposo: Float32Array;
  private readonly normales: Float32Array;

  constructor(private readonly lado: 1 | -1, material: THREE.Material) {
    const [puntos, normales, caras]: number[][] = [[], [], []];
    const pieza = (g: THREE.BufferGeometry) => {
      const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
      const desde = puntos.length / 3;
      puntos.push(...p.array);
      normales.push(...n.array);
      caras.push(...Array.from(g.index!.array, (i) => i + desde));
      this.tramos.push({ desde, hasta: desde + p.count });
    };
    // La palma, algo cuadrada y más estrecha en la muñeca.
    const palma = new THREE.SphereGeometry(1, 16, 12);
    const p = palma.getAttribute('position');
    const cuadrar = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
    for (let i = 0; i < p.count; i++) {
      const y = cuadrar(p.getY(i), 0.7);
      p.setXYZ(i, 0.0175 * cuadrar(p.getX(i), 0.8), -0.052 + 0.054 * y, cuadrar(p.getZ(i), 0.65) * (0.036 - 0.0085 * y));
    }
    palma.computeVertexNormals();
    pieza(palma);
    for (const [, , a, b, c, grueso] of [...DEDOS, PULGAR])
      [a, b, c].forEach((largo, i) => pieza(new THREE.CapsuleGeometry(grueso * (1 - 0.1 * i), largo, 3, 8).translate(0, -largo / 2, 0)));

    this.reposo = new Float32Array(puntos);
    this.normales = new Float32Array(normales);
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.BufferAttribute(this.reposo.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    geometria.setAttribute('normal', new THREE.BufferAttribute(this.normales.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    geometria.setIndex(caras);
    geometria.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.08, 0), 0.16);
    this.malla = new THREE.Mesh(geometria, material);
    this.malla.castShadow = this.malla.receiveShadow = true;
    this.colocar();
  }

  /** Va cerrándola o abriéndola hacia ese gesto. */
  poner(gesto: Gesto, dt: number, prisa = 16) {
    const destino = GESTOS[gesto];
    // El meñique llega un poco después que el índice.
    this.ahora.forEach((v, i) => (this.ahora[i] = damp(v, destino[i], prisa * (i < 8 ? 1.15 - 0.12 * Math.floor(i / 2) : 1), dt)));
    if (this.ahora.some((v, i) => Math.abs(v - this.puesto[i]) > 0.004)) this.colocar();
  }

  /** Para mover una mano de verdad: cuánto gira cada tramo (`j`) de cada dedo (`k`, el pulgar el último) desde el anterior. */
  doblar(tramo: (k: number, j: number, giro: THREE.Quaternion) => void) {
    const v = this.ahora;
    for (let k = 0; k < 5; k++) {
      const pulgar = k === 4;
      const dobla = pulgar ? [v[10], v[11], v[12]] : [v[2 * k], v[2 * k + 1], v[2 * k + 1] * 0.65];
      for (let j = 0; j < 3; j++) tramo(k, j, this.tuerce.setFromEuler(this.angulos.set(j ? 0 : pulgar ? -v[9] : -v[8] * (1.5 - k), 0, -this.lado * dobla[j], 'XYZ')));
    }
  }

  private readonly angulos = new THREE.Euler();
  private readonly tuerce = new THREE.Quaternion();

  private readonly base = new THREE.Matrix4();
  private readonly giro = new THREE.Matrix4();
  private readonly punto = new THREE.Vector3();

  private colocar() {
    this.ahora.forEach((v, i) => (this.puesto[i] = v));
    const v = this.ahora;
    const { lado } = this;
    let tramo = 1;
    [...DEDOS, PULGAR].forEach(([y, z, a, b], k) => {
      const pulgar = k === 4;
      this.base.makeTranslation(pulgar ? -lado * 0.006 : 0, y, z);
      this.base.multiply(this.giro.makeRotationX(pulgar ? -v[9] : -v[8] * (1.5 - k)));
      const dobleces = pulgar ? [v[10], v[11], v[12]] : [v[2 * k], v[2 * k + 1], v[2 * k + 1] * 0.65];
      dobleces.forEach((dobla, i) => {
        if (i) this.base.multiply(this.giro.makeTranslation(0, i === 1 ? -a : -b, 0));
        this.base.multiply(this.giro.makeRotationZ(-lado * dobla));
        this.mover(this.tramos[tramo++]);
      });
    });
    const { position, normal } = this.malla.geometry.attributes;
    position.needsUpdate = normal.needsUpdate = true;
  }

  private mover({ desde, hasta }: { desde: number; hasta: number }) {
    const { position, normal } = this.malla.geometry.attributes;
    for (let i = desde; i < hasta; i++) {
      this.punto.fromArray(this.reposo, i * 3).applyMatrix4(this.base).toArray(position.array, i * 3);
      this.punto.fromArray(this.normales, i * 3).transformDirection(this.base).toArray(normal.array, i * 3);
    }
  }
}
