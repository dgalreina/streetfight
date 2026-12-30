import * as THREE from 'three/webgpu';

/** La luz de un golpe o del fuego sobre los personajes. No es una luz más, que costaría en cada punto: se la presta la farola que menos alumbra (ciudad.ts). */
const luz = { sitio: new THREE.Vector3(), color: new THREE.Color(), fuerza: 0, dura: 1, queda: 0 };

export function destellar(sitio: THREE.Vector3, color: THREE.ColorRepresentation, fuerza: number, dura: number) {
  // Una floja no apaga a una fuerte.
  if (luz.queda > 0 && (luz.fuerza * luz.queda) / luz.dura > fuerza) return;
  luz.sitio.copy(sitio);
  luz.color.set(color);
  Object.assign(luz, { fuerza, dura, queda: dura });
}

export function apagarDestello(dt: number) {
  luz.queda = Math.max(0, luz.queda - dt);
}

const suyo = new THREE.Color();

/** Se la pone a esa farola, o se la devuelve. */
export function prestar(farola: THREE.PointLight) {
  farola.userData.color ??= farola.color.getHex();
  if (luz.queda <= 0) return void farola.color.copy(suyo.setHex(farola.userData.color as number));
  farola.position.copy(luz.sitio);
  farola.color.copy(luz.color);
  farola.intensity = luz.fuerza * (luz.queda / luz.dura) ** 1.5;
}
