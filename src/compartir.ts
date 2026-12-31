/**
 * Hace que piezas parecidas compartan el programa de la gráfica: el iPhone tarda casi un segundo en preparar cada uno, la primera vez.
 * Three.js escribe dentro del programa cuántos gestos tiene la pieza, lo ancha que es la tabla donde los guarda y si lleva dibujo o color.
 * Aquí se igualan con ceros y con blanco, que no cambian nada de lo que se ve.
 */
import * as THREE from 'three/webgpu';

/** Lo más ancha que hace Three.js la tabla de los gestos: a partir de aquí, todas miden lo mismo. */
const ANCHO = 4096;

interface Grupo {
  es: (pieza: THREE.SkinnedMesh) => boolean;
  /** Lo que alguna del grupo no trae, para dárselo: luz de los gestos, dibujo y color. */
  completa?: boolean;
}

const material = (m: THREE.SkinnedMesh) => m.material as THREE.MeshStandardMaterial;
const GRUPOS: Grupo[] = [
  { es: (m) => /^(boca|encias|dientes|lengua|pestañas|ojo)$/.test(material(m).name), completa: true },
  { es: (m) => material(m).name === 'pelo' && !!m.morphTargetInfluences },
  { es: (m) => material(m).name.startsWith('vello') },
  { es: (m) => m.name === 'camiseta' || m.name === 'vaqueros' },
  { es: (m) => m.name.startsWith('correa') || m.name === 'munequera' },
];

let blanco: THREE.DataTexture | undefined;
function dibujoBlanco() {
  if (!blanco) {
    blanco = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    blanco.colorSpace = THREE.SRGBColorSpace;
    blanco.minFilter = blanco.magFilter = THREE.LinearFilter; // Sin suavizar, Three.js la lee de otra manera.
    blanco.needsUpdate = true;
  }
  return blanco;
}

/** Añade al final vértices que no usa ninguna cara. */
function alargar(a: THREE.BufferAttribute, hasta: number) {
  const array = new (a.array.constructor as Float32ArrayConstructor)(hasta * a.itemSize);
  array.set(a.array);
  return new THREE.BufferAttribute(array, a.itemSize, a.normalized);
}

/** Se llama cuando ya están puestos los gestos de todas: los de relleno van detrás de los suyos y siempre valen cero. */
export function compartir(piezas: THREE.SkinnedMesh[]) {
  for (const { es, completa } of GRUPOS) {
    const suyas = piezas.filter((m) => es(m) && m.morphTargetInfluences);
    const gestos = Math.max(...suyas.map((m) => m.morphTargetInfluences!.length));
    for (const m of suyas) {
      const g = m.geometry;
      const { position = [], normal } = g.morphAttributes;
      if (completa && !g.getAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(4 * g.attributes.position.count).fill(65535), 4, true));
      const falta = Math.floor(ANCHO / (normal || completa ? 2 : 1)) + 1;
      if (g.attributes.position.count < falta) {
        for (const [nombre, a] of Object.entries(g.attributes)) g.setAttribute(nombre, alargar(a as THREE.BufferAttribute, falta));
        for (const lista of [position, normal ?? []]) lista.forEach((a, i) => (lista[i] = alargar(a as THREE.BufferAttribute, falta)));
      }
      const nada = new THREE.BufferAttribute(new Float32Array(3 * g.attributes.position.count), 3);
      if (completa && !normal) g.morphAttributes.normal = position.map(() => nada);
      while (position.length < gestos) {
        position.push(nada);
        g.morphAttributes.normal?.push(nada);
        m.morphTargetInfluences!.push(0);
      }
      if (completa) {
        material(m).vertexColors = true;
        material(m).map ??= dibujoBlanco();
      }
    }
  }
}
