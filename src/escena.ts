import * as THREE from 'three/webgpu';
import type { Bloque } from './colisiones';

/** Unas cajas cerca del inicio, para probar las colisiones. El espacio no tiene límites. */
export const bloques: Bloque[] = [
  { x0: -7, x1: -5, y0: 0, y1: 1, z0: -6, z1: -4 },
  { x0: 5, x1: 8, y0: 0, y1: 0.3, z0: -3, z1: 0 },
];

/** Lado del suelo que se dibuja: su borde queda tapado por la niebla. */
const SUELO = 160;
/** El suelo salta de raya gorda en raya gorda, y no se nota que acompaña al jugador. */
const RAYA = 10;
/** La luz lo acompaña a pasos más cortos, para que las sombras no se queden atrás ni tiemblen. */
const PASO_SOL = 4;

/** Llanura provisional, sin fin, solo para moverse mientras se decide el escenario de verdad. */
export function crearEscena() {
  const escena = new THREE.Scene();
  escena.background = new THREE.Color(0x20242c);
  escena.fog = new THREE.Fog(0x20242c, 18, 60);

  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(SUELO, SUELO), new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.9 }));
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  const fina = new THREE.GridHelper(SUELO, SUELO, 0x5d616a, 0x5d616a);
  fina.position.y = 0.005;
  const gorda = new THREE.GridHelper(SUELO, SUELO / RAYA, 0x9aa0ab, 0x9aa0ab);
  gorda.position.y = 0.007;
  const llanura = new THREE.Group().add(suelo, fina, gorda);
  escena.add(llanura);

  const piedra = new THREE.MeshStandardMaterial({ color: 0x7a6f63, roughness: 0.85 });
  for (const b of bloques) {
    const caja = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0), piedra);
    caja.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
    caja.castShadow = caja.receiveShadow = true;
    escena.add(caja);
  }

  const sol = new THREE.DirectionalLight(0xfff0dc, 3);
  const desde = new THREE.Vector3(8, 14, 6);
  sol.position.copy(desde);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  const s = sol.shadow.camera;
  s.left = s.bottom = -29;
  s.right = s.top = 29;
  s.near = -25;
  s.far = 60;
  escena.add(sol, sol.target, new THREE.HemisphereLight(0xaebfd8, 0x4a4038, 1.2));

  const cerca = (v: number, cada: number) => Math.round(v / cada) * cada;
  /** El suelo y la luz van con el jugador. */
  const seguir = ({ x, z }: THREE.Vector3) => {
    llanura.position.set(cerca(x, RAYA), 0, cerca(z, RAYA));
    sol.target.position.set(cerca(x, PASO_SOL), 0, cerca(z, PASO_SOL));
    sol.position.copy(sol.target.position).add(desde);
  };
  return { escena, seguir };
}
