import * as THREE from 'three/webgpu';
import type { Bloque } from './colisiones';

/** Medio lado del ruedo de prueba, en metros. */
const LADO = 20;
const MURO = { alto: 1.2, grueso: 0.5 };

/** Lo que frena el paso: los muros y unas cajas para probar las colisiones. */
export const bloques: Bloque[] = [
  { x0: -LADO, x1: LADO, y0: 0, y1: MURO.alto, z0: -LADO - MURO.grueso, z1: -LADO },
  { x0: -LADO, x1: LADO, y0: 0, y1: MURO.alto, z0: LADO, z1: LADO + MURO.grueso },
  { x0: -LADO - MURO.grueso, x1: -LADO, y0: 0, y1: MURO.alto, z0: -LADO, z1: LADO },
  { x0: LADO, x1: LADO + MURO.grueso, y0: 0, y1: MURO.alto, z0: -LADO, z1: LADO },
  { x0: -7, x1: -5, y0: 0, y1: 1, z0: -6, z1: -4 },
  { x0: 5, x1: 8, y0: 0, y1: 0.3, z0: -3, z1: 0 },
];

/** Los muros se podrían saltar: por encima siguen, sin verse y sin estorbar a la cámara. */
export const limites: Bloque[] = bloques.slice(0, 4).map((muro) => ({ ...muro, y1: 50, dejaVer: true }));

/** Ruedo provisional, solo para moverse mientras se decide el escenario de verdad. */
export function crearEscena() {
  const escena = new THREE.Scene();
  escena.background = new THREE.Color(0x20242c);
  escena.fog = new THREE.Fog(0x20242c, 28, 60);

  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.9 }));
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  const cuadricula = new THREE.GridHelper(LADO * 2, LADO * 2, 0x8a8f99, 0x5d616a);
  cuadricula.position.y = 0.005;
  escena.add(suelo, cuadricula);

  const piedra = new THREE.MeshStandardMaterial({ color: 0x7a6f63, roughness: 0.85 });
  for (const b of bloques) {
    const caja = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0), piedra);
    caja.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
    caja.castShadow = caja.receiveShadow = true;
    escena.add(caja);
  }

  const sol = new THREE.DirectionalLight(0xfff0dc, 3);
  sol.position.set(8, 14, 6);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  const s = sol.shadow.camera;
  s.left = s.bottom = -29;
  s.right = s.top = 29;
  s.near = -25;
  s.far = 60;
  escena.add(sol, new THREE.HemisphereLight(0xaebfd8, 0x4a4038, 1.2));
  return escena;
}
