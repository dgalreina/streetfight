/**
 * Las arrugas de la ropa cambian con la postura. En Blender la tela se dejó caer en varias (POSTURAS, en blender/sastre.py) y cada
 * vértice trae lo que se mueve en cada una (`_caida0`…); aquí se mezclan según cómo están las piernas y el tronco.
 */
import * as THREE from 'three/webgpu';

/** En grados: cuánto sube el muslo y cuánto se dobla la rodilla, en el orden de blender/sastre.py. La primera, de pie, no lleva arrugas de más. */
const PIERNAS = [[0, 0], [45, 50], [85, 95], [5, 100], [-28, 20], [80, 12]] as const;

/** Prepara la malla: los vaqueros, con cada pierna por su lado. */
export function plegar(malla: THREE.SkinnedMesh) {
  const g = malla.geometry;
  const caidas: THREE.BufferAttribute[] = [];
  for (let k = 0; g.getAttribute(`_caida${k}`); k++) caidas.push(g.getAttribute(`_caida${k}`) as THREE.BufferAttribute);
  if (!caidas.length) return;
  const partida = malla.name === 'vaqueros';
  if (!g.morphAttributes.position) {
    const reposo = g.getAttribute('position') as THREE.BufferAttribute;
    const iguales = juntar(reposo);
    const recta = normales(reposo.array, undefined, g.index!.array, iguales);
    const sitios: THREE.BufferAttribute[] = [];
    const luces: THREE.BufferAttribute[] = [];
    for (const c of caidas) {
      const torcida = normales(reposo.array, c.array, g.index!.array, iguales);
      for (let i = 0; i < torcida.length; i++) torcida[i] -= recta[i];
      for (const lado of partida ? [1, -1] : [0]) {
        const parte = (v: ArrayLike<number>) => {
          const sale = new Float32Array(v.length);
          for (let i = 0; i < v.length; i++) sale[i] = v[i] * (lado ? THREE.MathUtils.smoothstep(reposo.getX(Math.floor(i / 3)) * lado, -0.025, 0.025) : 1);
          return new THREE.BufferAttribute(sale, 3);
        };
        sitios.push(parte(c.array));
        luces.push(parte(torcida));
      }
    }
    g.morphAttributes.position = sitios;
    g.morphAttributes.normal = luces;
    g.morphTargetsRelative = true;
    caidas.forEach((_, k) => g.deleteAttribute(`_caida${k}`));
  }
  malla.morphTargetInfluences = new Array<number>(g.morphAttributes.position.length).fill(0);
}

/** A cada vértice, el primero que está en su mismo sitio: el dibujo los parte en las costuras. */
export function juntar(p: THREE.BufferAttribute) {
  const vistos = new Map<string, number>();
  return Uint32Array.from({ length: p.count }, (_, i) => {
    const clave = `${Math.round(p.getX(i) * 8e3)},${Math.round(p.getY(i) * 8e3)},${Math.round(p.getZ(i) * 8e3)}`;
    const otro = vistos.get(clave);
    if (otro === undefined) vistos.set(clave, i);
    return otro ?? i;
  });
}

export function normales(p: ArrayLike<number>, mas: ArrayLike<number> | undefined, caras: ArrayLike<number>, iguales: Uint32Array) {
  const n = new Float32Array(p.length);
  const v = (i: number) => p[i] + (mas ? mas[i] : 0);
  for (let f = 0; f < caras.length; f += 3) {
    const [a, b, c] = [caras[f] * 3, caras[f + 1] * 3, caras[f + 2] * 3];
    const [x, y, z, ux, uy, uz] = [v(b) - v(a), v(b + 1) - v(a + 1), v(b + 2) - v(a + 2), v(c) - v(a), v(c + 1) - v(a + 1), v(c + 2) - v(a + 2)];
    for (const i of [a, b, c]) {
      const j = iguales[i / 3] * 3;
      n[j] += y * uz - z * uy;
      n[j + 1] += z * ux - x * uz;
      n[j + 2] += x * uy - y * ux;
    }
  }
  for (let i = 0; i < iguales.length; i++) {
    const j = iguales[i] * 3;
    if (j === i * 3) {
      const largo = Math.hypot(n[j], n[j + 1], n[j + 2]) || 1;
      for (let k = 0; k < 3; k++) n[j + k] /= largo;
    } else for (let k = 0; k < 3; k++) n[i * 3 + k] = n[j + k];
  }
  return n;
}

const baja = new THREE.Vector3();
const giro = new THREE.Matrix4();
const pesos = PIERNAS.map(() => 0);

/** Los dos ángulos de una pierna, en grados: lo que sube el muslo por delante y lo que se dobla la rodilla. */
function angulos(pelvis: THREE.Matrix4, muslo: THREE.Matrix4, pierna: THREE.Matrix4) {
  const cuelga = (padre: THREE.Matrix4, hijo: THREE.Matrix4) => baja.set(0, -1, 0).transformDirection(giro.copy(padre).invert().multiply(hijo));
  const m = cuelga(pelvis, muslo);
  const sube = Math.atan2(m.z, Math.max(-m.y, 0.02)) * THREE.MathUtils.RAD2DEG;
  const p = cuelga(muslo, pierna);
  return [sube, Math.max(Math.atan2(-p.z, -p.y) * THREE.MathUtils.RAD2DEG, 0)];
}

export function doblarPierna(malla: THREE.SkinnedMesh, lado: 0 | 1, pelvis: THREE.Matrix4, muslo: THREE.Matrix4, pierna: THREE.Matrix4) {
  const cuanto = malla.morphTargetInfluences;
  if (!cuanto) return;
  const [sube, dobla] = angulos(pelvis, muslo, pierna);
  let suma = 0;
  // Cada postura pesa más cuanto más cerca; en la suya, solo ella.
  PIERNAS.forEach(([s, d], k) => (suma += pesos[k] = 1 / (((sube - s) ** 2 + (dobla - d) ** 2) ** 1.25 + 1)));
  for (let k = 1; k < PIERNAS.length; k++) cuanto[(k - 1) * 2 + lado] = pesos[k] / suma;
}

const mira = new THREE.Vector3();

/** El tronco: girado a un lado u otro, encorvado, echado atrás y con los brazos en alto. */
export function doblarTorso(malla: THREE.SkinnedMesh, pelvis: THREE.Matrix4, pecho: THREE.Matrix4, brazos: readonly THREE.Matrix4[]) {
  const cuanto = malla.morphTargetInfluences;
  if (!cuanto) return;
  mira.set(0, 0, 1).transformDirection(giro.copy(pelvis).invert().multiply(pecho));
  const vuelve = Math.atan2(mira.x, mira.z) * THREE.MathUtils.RAD2DEG;
  const cae = Math.asin(THREE.MathUtils.clamp(-mira.y, -1, 1)) * THREE.MathUtils.RAD2DEG;
  const entre = (v: number) => THREE.MathUtils.clamp(v, 0, 1.15);
  let alto = 0;
  for (const b of brazos) {
    baja.set(0, -1, 0).transformDirection(giro.copy(pecho).invert().multiply(b));
    alto += entre((Math.acos(THREE.MathUtils.clamp(-baja.y, -1, 1)) * THREE.MathUtils.RAD2DEG - 45) / 85) / 2;
  }
  [entre(vuelve / 38), entre(-vuelve / 38), entre(cae / 45), entre(-cae / 22), alto].forEach((v, k) => (cuanto[k] = v));
}
