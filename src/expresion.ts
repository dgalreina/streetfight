/**
 * La cara y la respiración del protagonista. Cada gesto viene de Blender (GESTOS, en blender/cara.py): lo que se mueve cada vértice
 * (`_gesto0`…). En calma, la cara es la suya, sin tocar.
 */
import * as THREE from 'three/webgpu';
import { materialColor, materialRoughness, mix, smoothstep, texture, uniform, uv, vec2, vec4 } from 'three/tsl';
import { juntar, normales } from './arrugas';

/** Lo que se mueve cada malla del tronco, en el orden de MUSCULOS, en blender/luchador.py; delante de todo, el aire. */
const CADA_BRAZO = ['dobla_i', 'dobla_d', 'estira_i', 'estira_d', 'hombro_i', 'hombro_d'] as const;
const CADA_PECHO = ['pecho_i', 'pecho_d', 'vientre'] as const;
/** Lo que alisa los pliegues con el codo doblado y con el brazo en alto (blender/esculpir_dobleces.py). */
const CADA_PLIEGUE = ['codo_i', 'codo_d', 'axila_i', 'axila_d'] as const;
export type Pliegue = (typeof CADA_PLIEGUE)[number];
export type Musculo = (typeof CADA_BRAZO)[number] | (typeof CADA_PECHO)[number];
/** Detrás de los músculos va la postura de victoria: primero el brazo del pulgar, si la malla lo tiene, y al final lo demás, con el derecho en alto. */
const MUSCULOS = (malla: string): readonly Musculo[] => (malla.startsWith('vello-pecho') ? CADA_PECHO : malla.startsWith('vello-brazos') ? CADA_BRAZO : [...CADA_BRAZO, ...CADA_PECHO]);
/** Lo rápido que se tensa y se afloja un músculo (por segundo). */
const TENSA = 16;
const AFLOJA = 5;
/** Lo que se exagera el bulto que trae el modelo, para que se vea desde la cámara de juego. */
const ABULTA = 1.4;
/** El pecho, vestido, casi no abulta: con la camiseta ajustada parecía un globo. */
const PECHO_VESTIDO = 0.2;

/** En el mismo orden que en Blender. */
const GESTOS = ['parpadea', 'ceño', 'aprieta', 'grita', 'duele', 'jadea', 'sonrie', 'guiña', 'lengua'] as const;
type Gesto = (typeof GESTOS)[number];

/** Lo que le pasa, y lo que se le ve en la cara: cuánto de cada gesto. */
const ANIMOS = {
  calma: {},
  alerta: { ceño: 1 },
  aprieta: { aprieta: 0.95 },
  grita: { grita: 1 },
  duele: { duele: 1 },
  contento: { sonrie: 0.9 },
  guiño: { sonrie: 0.85, guiña: 1 },
  pícaro: { lengua: 1, guiña: 1 },
} satisfies Record<string, Partial<Record<Gesto, number>>>;
export type Animo = keyof typeof ANIMOS;

/** Lo rápido que llega cada gesto y lo que tarda en irse (por segundo). */
const LLEGA = 26;
const SE_VA = 7;
/** Lo más que se le van los ojos, en radianes (MIRA, en blender/cara.py). */
const MIRA = THREE.MathUtils.degToRad(18);
/** Segundos que dura un parpadeo, y respiraciones por segundo descansado y agotado. */
const PARPADEO = 0.17;
const AIRE = [0.24, 0.95] as const;
/** Al guiñar, lo que tarda en cerrar el ojo desde que sonríe y hasta cuándo lo tiene cerrado, en segundos. */
const GUIÑO = [0.18, 1.6] as const;

/** Cuánto se marcan el entrecejo, la frente y, a cada lado, las patas de gallo: su lado derecho y el izquierdo. */
const pliegues = uniform(new THREE.Vector4());
/** Lo que marca cada gesto, en ese orden. */
const MARCA: Partial<Record<Gesto, readonly [number, number, number, number]>> = {
  ceño: [1, 0, 0, 0],
  aprieta: [1, 0, 0.6, 0.6],
  grita: [1, 0, 0.6, 0.6],
  duele: [0.55, 1, 1, 1],
  sonrie: [0, 0, 0.1, 0.5],
  guiña: [0, 0.15, 0, 0.8],
  lengua: [0, 0.2, 0.25, 0.3],
};
/** Lo que oscurece un pliegue hondo. */
const HONDO = 0.62;

/** Dibuja los pliegues de la piel sobre el mapa de la cara (blender/cabeza/cara.jpg, de 0 a 1): en rojo el entrecejo, en verde la frente y en azul las patas de gallo. */
function dibujarPliegues() {
  const n = 1024;
  const lienzo = Object.assign(document.createElement('canvas'), { width: n, height: n });
  const c = lienzo.getContext('2d')!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, n, n);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  /** Una raya que se afina en las puntas: a trozos, y cada uno en varias pasadas, de ancha y tenue a fina y fuerte. */
  const raya = (color: string, fuerza: number, [ax, ay]: number[], [bx, by]: number[], [cx, cy]: number[], grueso = 5) => {
    c.strokeStyle = color;
    const en = (t: number, a: number, b: number, d: number) => ((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * d) * n;
    for (const [ancho, tinta] of [[3.4, 0.05], [2, 0.1], [1, 0.2], [0.45, 0.35]])
      for (let k = 0; k < 24; k++) {
        const [t, u] = [k / 24, (k + 1) / 24];
        const punta = Math.sin(Math.PI * (t + u) / 2) ** 0.7;
        c.globalAlpha = tinta * fuerza * punta * 0.75;
        c.lineWidth = Math.max(0.6, grueso * ancho * punta);
        c.beginPath();
        c.moveTo(en(t, ax, bx, cx), en(t, ay, by, cy));
        c.lineTo(en(u, ax, bx, cx), en(u, ay, by, cy));
        c.stroke();
      }
  };
  for (const l of [-1, 1]) {
    const x = (v: number) => 0.5 + l * v;
    raya('#f00', 0.85, [x(0.024), 0.178], [x(0.017), 0.205], [x(0.026), 0.245], 9);
    raya('#f00', 0.3, [x(0.043), 0.176], [x(0.036), 0.187], [x(0.037), 0.199], 7);
    raya('#f00', 0.6, [x(0.004), 0.262], [x(0.02), 0.258], [x(0.034), 0.27], 4);
    // Las patas de gallo salen del rabillo del ojo.
    raya('#00f', 0.8, [x(0.217), 0.272], [x(0.24), 0.262], [x(0.265), 0.25], 3.5);
    raya('#00f', 0.9, [x(0.222), 0.283], [x(0.247), 0.281], [x(0.275), 0.279], 3.5);
    raya('#00f', 0.7, [x(0.217), 0.294], [x(0.24), 0.303], [x(0.262), 0.315], 3.5);
    // Y del lado de la nariz a la boca.
    raya('#00f', 0.8, [x(0.108), 0.4], [x(0.13), 0.425], [x(0.15), 0.475], 7);
  }
  // En la frente, más hondas en el medio y algo torcidas, que nadie las tiene a regla.
  for (const [alto, fuerza, ancho, tuerce] of [[0.158, 0.9, 0.12, 0.006], [0.131, 1, 0.16, -0.005], [0.104, 0.75, 0.13, 0.004]]) {
    raya('#0f0', fuerza, [0.5 - ancho, alto + 0.004], [0.49, alto - 0.012 + tuerce], [0.5 + ancho * 0.94, alto + 0.005 - tuerce], 5.5);
    raya('#0f0', fuerza * 0.4, [0.46, alto + 0.012], [0.5, alto + 0.006], [0.55, alto + 0.011 + tuerce], 3);
  }
  const mapa = new THREE.CanvasTexture(lienzo);
  mapa.flipY = false;
  mapa.anisotropy = 4;
  return mapa;
}

/** Cuánto levanta cada brazo, el izquierdo y el derecho: con él bajado, el vello de la axila queda dentro del pliegue. */
const alzados = uniform(new THREE.Vector2(1, 1));
/** Dónde está el de la derecha en el dibujo de la piel y lo que ocupa, el eje del medio, y a qué distancia hay piel lisa. */
const VELLO_AXILA = { x: 0.104, y: 0.262, ancho: 0.046, alto: 0.028, medio: 0.2847, lisa: [0.012, 0.078] } as const;

/** Con el brazo bajado, el vello de la axila asomaba en el costado como una mancha: ahí se pone la piel lisa de al lado. */
export function esconderAxila(material: THREE.MeshStandardNodeMaterial) {
  const { x, y, ancho, alto, medio, lisa } = VELLO_AXILA;
  const lado = uv().x.sub(medio);
  const lejos = vec2(lado.abs().sub(medio - x).div(ancho), uv().y.sub(y).div(alto)).length();
  const tapa = smoothstep(1.4, 0.7, lejos).mul(lado.greaterThan(0).select(alzados.x, alzados.y).oneMinus());
  const tinte = uniform(material.color);
  const piel = texture(material.map!, uv().add(vec2(lado.sign().mul(-lisa[0]), lisa[1])));
  material.colorNode = vec4(mix(materialColor.rgb, piel.rgb.mul(tinte), tapa), 1);
}

/** Le pone los pliegues a la piel de la cara, que con el gesto brilla menos: tirante, parecía mojada. */
export function arrugar(material: THREE.MeshStandardNodeMaterial) {
  const hondo = texture(dibujarPliegues());
  const marca = hondo.r.mul(pliegues.x).add(hondo.g.mul(pliegues.y)).add(hondo.b.mul(uv().x.greaterThan(0.5).select(pliegues.w, pliegues.z))).clamp(0, 1).mul(HONDO);
  material.colorNode = vec4(materialColor.rgb.mul(marca.mul(vec4(0.8, 1, 1.05, 0).rgb).oneMinus()), 1);
  return mix(materialRoughness, 0.8, pliegues.x.max(pliegues.y).clamp(0, 1).mul(0.75));
}

const donde = new THREE.Vector3();
const alReves = new THREE.Matrix4();

/** Prepara la malla si trae gestos. Las normales, solo en la piel de la cabeza: es donde se ven los pliegues. */
export function gesticular(malla: THREE.SkinnedMesh) {
  const g = malla.geometry;
  if (!g.getAttribute('_gesto0') && !g.morphAttributes.position) return false;
  if (!g.morphAttributes.position) {
    const gestos: THREE.BufferAttribute[] = [];
    for (let k = 0; g.getAttribute(`_gesto${k}`); k++) {
      gestos.push(g.getAttribute(`_gesto${k}`) as THREE.BufferAttribute);
      g.deleteAttribute(`_gesto${k}`);
    }
    // La camiseta lleva los de la piel y, detrás, sus arrugas (arrugas.ts).
    g.userData.gestos = gestos.length;
    for (let k = 0; g.getAttribute(`_caida${k}`); k++) {
      gestos.push(g.getAttribute(`_caida${k}`) as THREE.BufferAttribute);
      g.deleteAttribute(`_caida${k}`);
    }
    if (/^cabeza|body|camiseta|correa|munequera/.test(malla.name)) {
      const reposo = g.getAttribute('position') as THREE.BufferAttribute;
      const iguales = juntar(reposo);
      const recta = normales(reposo.array, undefined, g.index!.array, iguales);
      g.morphAttributes.normal = gestos.map((d) => new THREE.BufferAttribute(normales(reposo.array, d.array, g.index!.array, iguales).map((v, i) => v - recta[i]), 3));
    }
    // En la postura de victoria el brazo se tuerce tanto que la luz de la piel ya viene calculada (`_luz`; blender/esculpir_victoria.py).
    const luz = g.getAttribute('_luz') as THREE.BufferAttribute | undefined;
    if (luz && g.morphAttributes.normal) {
      const suya = g.morphAttributes.normal[(g.userData.gestos as number) - 1];
      for (let i = 0; i < luz.count; i++) if (luz.getX(i) || luz.getY(i) || luz.getZ(i)) suya.setXYZ(i, luz.getX(i), luz.getY(i), luz.getZ(i));
    }
    if (luz) g.deleteAttribute('_luz');
    g.morphAttributes.position = gestos;
    g.morphTargetsRelative = true;
  }
  malla.morphTargetInfluences = new Array<number>(g.morphAttributes.position.length).fill(0);
  return true;
}

export class Expresion {
  private readonly pesos = GESTOS.map(() => 0);
  private readonly cara: THREE.SkinnedMesh[];
  private readonly ojos: THREE.SkinnedMesh[];
  private readonly tronco: THREE.SkinnedMesh[];
  /** Lo que lleva con la misma cara. */
  private animo: Animo = 'calma';
  private lleva = 0;
  private hastaParpadear = 2;
  private parpadeo = Infinity;
  /** Hacia dónde mira, de -1 a 1: a su izquierda y arriba. Y, sin nadie a quien mirar, a dónde se le va la vista y hasta cuándo. */
  private readonly vista = new THREE.Vector2();
  private readonly ida = new THREE.Vector2();
  private hastaMirar = 0;
  private aire = 0;
  private readonly tension: Partial<Record<Musculo, number>> = {};

  constructor(mallas: THREE.SkinnedMesh[]) {
    this.ojos = mallas.filter((m) => m.name === 'ojos');
    this.cara = mallas.filter((m) => m.morphTargetInfluences?.length === GESTOS.length && !/body|^vello|camiseta|correa|munequera/.test(m.name));
    this.tronco = mallas.filter((m) => m.morphTargetInfluences && /body|^vello|camiseta|correa|munequera/.test(m.name));
  }

  /** Lo que hace fuerza cada músculo, de 0 a 1. */
  tensar(dt: number, fuerza: Record<Musculo, number>, pliegues: Record<Pliegue, number>, deLaPiel = 0, pulgar = 0, deLaTela = 0, quieta = 0) {
    for (const k of [...CADA_BRAZO, ...CADA_PECHO]) {
      const antes = this.tension[k] ?? 0;
      this.tension[k] = THREE.MathUtils.damp(antes, fuerza[k], fuerza[k] > antes ? TENSA : AFLOJA, dt);
    }
    const vestido = this.tronco.some((m) => m.name === 'camiseta' && m.visible);
    for (const m of this.tronco) {
      const suyos = MUSCULOS(m.name);
      // La camiseta y la correa pueden ir por su cuenta, con su forma quieta (`aquietar`, en cuerpo.ts): entonces nada del brazo derecho las mueve.
      const esTela = m.geometry.userData.quieta as number | undefined;
      const suelta = esTela === undefined ? 1 : 1 - quieta;
      const victoria = esTela === undefined ? deLaPiel : deLaTela * suelta;
      if (esTela !== undefined) m.morphTargetInfluences![esTela] = quieta;
      // Celebrando, todos van ya esculpidos en la postura, menos los del brazo izquierdo y el vientre.
      suyos.forEach((k, i) => (m.morphTargetInfluences![i + 1] = ABULTA * (vestido && k.startsWith('pecho') ? PECHO_VESTIDO : 1) * this.tension[k]! * (/^(dobla|estira|hombro)_i|vientre/.test(k) ? 1 : (1 - victoria) * suelta)));
      // Las dos posturas de victoria ya traen los suyos.
      CADA_PLIEGUE.forEach((k, i) => (m.morphTargetInfluences![suyos.length + 1 + i] = pliegues[k] * (k.endsWith('_i') ? 1 - pulgar : (1 - victoria) * suelta)));
      if (/body/.test(m.name)) alzados.value.set(Math.max(pliegues.axila_i, 0), Math.max(pliegues.axila_d, victoria));
      const [primera, ultima] = [suyos.length + CADA_PLIEGUE.length + 1, (m.geometry.userData.gestos as number) - 1];
      if (primera < ultima) m.morphTargetInfluences![primera] = pulgar;
      if (primera <= ultima) m.morphTargetInfluences![ultima] = victoria;
    }
  }

  /** `cansa`, de 0 a 1; `mira`, el sitio al que mira, si hay alguien; `cabeza`, para saber hacia dónde le cae. */
  actualizar(dt: number, animo: Animo, cansa: number, cabeza: THREE.Matrix4, mira?: THREE.Vector3) {
    this.aire = (this.aire + dt * THREE.MathUtils.lerp(AIRE[0], AIRE[1], cansa)) % 1;
    // Coge el aire más deprisa de lo que lo suelta.
    const lleno = this.aire < 0.4 ? 0.5 - 0.5 * Math.cos((Math.PI * this.aire) / 0.4) : 0.5 + 0.5 * Math.cos((Math.PI * (this.aire - 0.4)) / 0.6);
    for (const m of this.tronco) m.morphTargetInfluences![0] = lleno * THREE.MathUtils.lerp(0.6, 1.7, cansa);

    this.lleva = animo === this.animo ? this.lleva + dt : 0;
    this.animo = animo;
    const quiere: Partial<Record<Gesto, number>> = ANIMOS[animo];
    if (quiere.guiña) this.hastaParpadear = Math.max(this.hastaParpadear, 0.8); // Si parpadea a la vez, no se nota el guiño.
    GESTOS.forEach((g, k) => {
      let v = quiere[g] ?? 0;
      if (g === 'jadea' && (animo === 'calma' || animo === 'alerta')) v = THREE.MathUtils.smoothstep(cansa, 0.25, 0.8) * (0.55 + 0.45 * (1 - lleno));
      if (g === 'guiña' && (this.lleva < GUIÑO[0] || this.lleva > GUIÑO[1])) v = 0;
      // Las sonrisas llegan sin prisa, y el ojo guiñado se abre de golpe.
      const llega = g === 'sonrie' || g === 'lengua' ? 11 : LLEGA;
      this.pesos[k] = THREE.MathUtils.damp(this.pesos[k], v, v > this.pesos[k] ? llega : g === 'guiña' ? 14 : SE_VA, dt);
    });
    pliegues.value.set(0, 0, 0, 0);
    GESTOS.forEach((g, k) => {
      const [x, y, z, w] = MARCA[g] ?? [0, 0, 0, 0];
      const p = this.pesos[k];
      pliegues.value.set(Math.max(pliegues.value.x, x * p), Math.max(pliegues.value.y, y * p), Math.max(pliegues.value.z, z * p), Math.max(pliegues.value.w, w * p));
    });

    if ((this.hastaParpadear -= dt) < 0) {
      this.parpadeo = 0;
      this.hastaParpadear = Math.random() < 0.15 ? 0.3 : 1.8 + 3.4 * Math.random();
    }
    this.parpadeo += dt;
    // Baja de golpe y sube más despacio.
    const t = this.parpadeo / PARPADEO;
    const cierra = t < 0.35 ? t / 0.35 : Math.max(0, 1 - (t - 0.35) / 0.65);
    // Si ya tiene los ojos entornados, le queda menos para cerrarlos.
    const entornado = 0.8 * this.pesos[4] + 0.35 * this.pesos[2] + 0.2 * this.pesos[3] + this.pesos[7];
    for (const m of this.cara) this.pesos.forEach((v, k) => (m.morphTargetInfluences![k] = k ? v : cierra * (1 - Math.min(entornado, 1))));

    if (mira) {
      donde.copy(mira).applyMatrix4(alReves.copy(cabeza).invert());
      donde.y -= 0.11; // De donde nace el cuello a los ojos.
      const lejos = Math.hypot(donde.x, donde.z);
      this.ida.set(Math.atan2(donde.x, Math.max(donde.z, 0.05)) / MIRA, Math.atan2(donde.y, lejos) / MIRA);
      if (donde.z < 0) this.ida.set(0, 0); // Lo tiene detrás.
    } else if ((this.hastaMirar -= dt) < 0) {
      this.hastaMirar = 0.8 + 2.6 * Math.random();
      this.ida.set(Math.random() < 0.45 ? 0 : 1.2 * (Math.random() - 0.5), 0.3 * (Math.random() - 0.6));
    }
    this.vista.x = THREE.MathUtils.damp(this.vista.x, THREE.MathUtils.clamp(this.ida.x, -1, 1), 24, dt);
    this.vista.y = THREE.MathUtils.damp(this.vista.y, THREE.MathUtils.clamp(this.ida.y, -0.7, 0.6), 24, dt);
    for (const m of this.ojos) [m.morphTargetInfluences![0], m.morphTargetInfluences![1]] = this.vista.toArray();
  }
}
