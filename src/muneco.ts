import * as THREE from 'three/webgpu';

/** Muñeco provisional de 1,80 m, con los pies en el origen y mirando hacia +Z. */
export function crearMuneco(color: number) {
  const grupo = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const pieza = (forma: THREE.BufferGeometry, x: number, y: number, z = 0) => {
    const malla = new THREE.Mesh(forma, material);
    malla.position.set(x, y, z);
    malla.castShadow = malla.receiveShadow = true;
    grupo.add(malla);
  };
  pieza(new THREE.SphereGeometry(0.12, 24, 16), 0, 1.66);
  pieza(new THREE.BoxGeometry(0.06, 0.05, 0.08), 0, 1.65, 0.13); // La nariz: se ve hacia dónde mira.
  pieza(new THREE.CapsuleGeometry(0.17, 0.4, 6, 20), 0, 1.2);
  for (const lado of [-1, 1]) {
    pieza(new THREE.CapsuleGeometry(0.055, 0.55, 4, 12), lado * 0.26, 1.13);
    pieza(new THREE.CapsuleGeometry(0.08, 0.72, 4, 12), lado * 0.1, 0.44);
  }
  return grupo;
}
