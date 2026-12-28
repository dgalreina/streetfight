/**
 * La cara y la respiración del protagonista. Cada gesto viene de Blender (GESTOS, en blender/cara.py): lo que se mueve cada vértice
 * (`_gesto0`…). En calma, la cara es la suya, sin tocar.
 */
import * as THREE from 'three/webgpu';
import { juntar, normales } from './arrugas';

/** Lo que se mueve cada malla del tronco, en el orden de MUSCULOS, en blender/luchador.py; delante de todo, el aire. */
const CADA_BRAZO = ['dobla_i', 'dobla_d', 'estira_i', 'estira_d', 'hombro_i', 'hombro_d'] as const;
const CADA_PECHO = ['pecho_i', 'pecho_d', 'vientre'] as const;
export type Musculo = (typeof CADA_BRAZO)[number] | (typeof CADA_PECHO)[number];
const MUSCULOS = (malla: string): readonly Musculo[] => (malla.startsWith('vello-pecho') ? CADA_PECHO : malla.startsWith('vello-brazos') ? CADA_BRAZO : [...CADA_BRAZO, ...CADA_PECHO]);
/** Lo rápido que se tensa y se afloja un músculo (por segundo). */
const TENSA = 16;
const AFLOJA = 5;
/** Lo que se exagera el bulto que trae el modelo, para que se vea desde la cámara de juego. */
const ABULTA = 1.4;

/** En el mismo orden que en Blender. */
const GESTOS = ['parpadea', 'ceño', 'aprieta', 'grita', 'duele', 'jadea', 'sonrie'] as const;
type Gesto = (typeof GESTOS)[number];

/** Lo que le pasa, y lo que se le ve en la cara: cuánto de cada gesto. */
const ANIMOS = {
  calma: {},
  alerta: { ceño: 1 },
  aprieta: { aprieta: 0.95 },
  grita: { grita: 1 },
  duele: { duele: 1 },
  contento: { sonrie: 0.9 },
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
    if (/^cabeza|body/.test(malla.name)) {
      const reposo = g.getAttribute('position') as THREE.BufferAttribute;
      const iguales = juntar(reposo);
      const recta = normales(reposo.array, undefined, g.index!.array, iguales);
      g.morphAttributes.normal = gestos.map((d) => new THREE.BufferAttribute(normales(reposo.array, d.array, g.index!.array, iguales).map((v, i) => v - recta[i]), 3));
    }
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
    this.cara = mallas.filter((m) => m.morphTargetInfluences?.length === GESTOS.length);
    this.tronco = mallas.filter((m) => m.morphTargetInfluences && /body|^vello/.test(m.name));
  }

  /** Lo que hace fuerza cada músculo, de 0 a 1. */
  tensar(dt: number, fuerza: Record<Musculo, number>) {
    for (const k of [...CADA_BRAZO, ...CADA_PECHO]) {
      const antes = this.tension[k] ?? 0;
      this.tension[k] = THREE.MathUtils.damp(antes, fuerza[k], fuerza[k] > antes ? TENSA : AFLOJA, dt);
    }
    for (const m of this.tronco) MUSCULOS(m.name).forEach((k, i) => (m.morphTargetInfluences![i + 1] = ABULTA * this.tension[k]!));
  }

  /** `cansa`, de 0 a 1; `mira`, el sitio al que mira, si hay alguien; `cabeza`, para saber hacia dónde le cae. */
  actualizar(dt: number, animo: Animo, cansa: number, cabeza: THREE.Matrix4, mira?: THREE.Vector3) {
    this.aire = (this.aire + dt * THREE.MathUtils.lerp(AIRE[0], AIRE[1], cansa)) % 1;
    // Coge el aire más deprisa de lo que lo suelta.
    const lleno = this.aire < 0.4 ? 0.5 - 0.5 * Math.cos((Math.PI * this.aire) / 0.4) : 0.5 + 0.5 * Math.cos((Math.PI * (this.aire - 0.4)) / 0.6);
    for (const m of this.tronco) m.morphTargetInfluences![0] = lleno * THREE.MathUtils.lerp(0.6, 1.7, cansa);

    const quiere: Partial<Record<Gesto, number>> = ANIMOS[animo];
    GESTOS.forEach((g, k) => {
      let v = quiere[g] ?? 0;
      if (g === 'jadea' && (animo === 'calma' || animo === 'alerta')) v = THREE.MathUtils.smoothstep(cansa, 0.25, 0.8) * (0.55 + 0.45 * (1 - lleno));
      this.pesos[k] = THREE.MathUtils.damp(this.pesos[k], v, v > this.pesos[k] ? LLEGA : SE_VA, dt);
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
    const entornado = 0.8 * this.pesos[4] + 0.35 * this.pesos[2] + 0.2 * this.pesos[3];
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
