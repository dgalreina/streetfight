import * as THREE from 'three/webgpu';
import { ACERA, cortes, enCalle, LARGO } from './calle';
import { bloques } from './obstaculos';

/** Cada edificio de cartón: cuántos planos seguidos ocupa, su altura y su tono. Se repiten en este orden. */
const EDIFICIOS = [
  [2, 7, 0xb9b2a6], [1, 10, 0x9aa3ad], [2, 5.5, 0xc7bda9], [1, 8, 0xa79d92], [3, 6.5, 0x8f9aa6],
  [1, 11, 0xbfb6a8], [2, 8.5, 0xa9aeb2], [1, 5, 0x9c8f84], [2, 9.5, 0xb3a898],
] as const;
const CALZADA = [0x5a5f66, 0x555a61];
const BALDOSA = [0x8b8d8e, 0x838586];
const BORDILLO = 0xb4b4b0;
/** Rayas del centro: cada cuántos metros, su largo y su ancho. */
const RAYA = { cada: 6, largo: 2.4, ancho: 0.16, tono: 0xc9c7bd };
/** La luz acompaña al jugador a pasos cortos, para que las sombras no tiemblen. */
const PASO_SOL = 4;

/** Junta planos de cuatro esquinas, cada uno de un color liso y mirando hacia `hacia`. */
class Planos {
  private readonly sitios: number[] = [];
  private readonly colores: number[] = [];
  private readonly tono = new THREE.Color();

  poner(esquinas: readonly THREE.Vector3[], tono: number, hacia: THREE.Vector3) {
    const [a, b, c, d] = esquinas;
    const cara = b.clone().sub(a).cross(c.clone().sub(a));
    const orden = cara.dot(hacia) >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    this.tono.set(tono);
    for (const p of orden) {
      this.sitios.push(p.x, p.y, p.z);
      this.colores.push(this.tono.r, this.tono.g, this.tono.b);
    }
  }

  malla() {
    const forma = new THREE.BufferGeometry();
    forma.setAttribute('position', new THREE.Float32BufferAttribute(this.sitios, 3));
    forma.setAttribute('color', new THREE.Float32BufferAttribute(this.colores, 3));
    forma.computeVertexNormals();
    const malla = new THREE.Mesh(forma, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    malla.receiveShadow = true;
    return malla;
  }
}

function dibujarCalle() {
  const [suelos, fachadas] = [new Planos(), new Planos()];
  const arriba = new THREE.Vector3(0, 1, 0);
  const punto = ({ x, z }: { x: number; z: number }, y = 0) => new THREE.Vector3(x, y, z);
  // Los dos lados llevan los mismos edificios, pero empezando por otro sitio.
  const turno = [0, 4].map((primero) => ({ cual: primero, quedan: EDIFICIOS[primero][0] as number }));

  cortes.forEach((corte, i) => {
    const otro = cortes[(i + 1) % cortes.length];
    const { alto } = ACERA;
    suelos.poner([punto(corte[1]), punto(otro[1]), punto(otro[2]), punto(corte[2])], CALZADA[i % 2], arriba);
    [[0, 1], [3, 2]].forEach(([pared, borde], lado) => {
      const dentro = punto(corte[borde]).sub(punto(corte[pared]));
      suelos.poner([punto(corte[pared], alto), punto(otro[pared], alto), punto(otro[borde], alto), punto(corte[borde], alto)], BALDOSA[i % 2], arriba);
      suelos.poner([punto(corte[borde]), punto(otro[borde]), punto(otro[borde], alto), punto(corte[borde], alto)], BORDILLO, dentro);
      const t = turno[lado];
      if (t.quedan === 0) {
        t.cual = (t.cual + 1) % EDIFICIOS.length;
        [t.quedan] = EDIFICIOS[t.cual];
      }
      t.quedan--;
      const [, altura, tono] = EDIFICIOS[t.cual];
      // Un par de centímetros sobre la acera: si solo se tocaran, se colaría luz por la junta.
      const pie = (c: typeof corte, y: number) => punto(c[pared], y).lerp(punto(c[borde], y), 0.012);
      fachadas.poner([pie(corte, 0), pie(otro, 0), pie(otro, altura), pie(corte, altura)], tono, dentro);
    });
  });

  const rayas = Math.round(LARGO / RAYA.cada);
  for (let i = 0; i < rayas; i++) {
    const s = (i * LARGO) / rayas;
    const [a, b] = [-RAYA.ancho / 2, RAYA.ancho / 2];
    suelos.poner([enCalle(s, a), enCalle(s, b), enCalle(s + RAYA.largo, b), enCalle(s + RAYA.largo, a)].map((p) => punto(p, 0.006)), RAYA.tono, arriba);
  }

  const paredes = fachadas.malla();
  paredes.castShadow = true;
  return [suelos.malla(), paredes];
}

/** Los obstáculos, a planos lisos. */
function dibujarObstaculos() {
  const planos = new Planos();
  for (const b of bloques) {
    const centro = new THREE.Vector3((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
    const esquina = (x: number, y: number, z: number) => new THREE.Vector3(x - centro.x, y, z - centro.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), b.giro ?? 0).add(centro);
    const planta = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]];
    planos.poner(planta.map(([x, z]) => esquina(x, b.y1, z)), b.tono, new THREE.Vector3(0, 1, 0));
    planta.forEach(([x, z], i) => {
      const [x2, z2] = planta[(i + 1) % 4];
      const lado = [esquina(x, b.y0, z), esquina(x2, b.y0, z2), esquina(x2, b.y1, z2), esquina(x, b.y1, z)];
      planos.poner(lado, b.tono, lado[0].clone().add(lado[1]).multiplyScalar(0.5).sub(centro).setY(0));
    });
  }
  const malla = planos.malla();
  malla.castShadow = true;
  return malla;
}

/** La calle de maqueta y su luz. */
export function crearEscena() {
  const escena = new THREE.Scene();
  escena.background = new THREE.Color(0x3a4656);
  escena.fog = new THREE.Fog(0x3a4656, 25, 95);
  escena.add(...dibujarCalle(), dibujarObstaculos());

  const sol = new THREE.DirectionalLight(0xfff0dc, 3);
  const desde = new THREE.Vector3(8, 18, 6);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  sol.shadow.normalBias = 0.04; // Sin esto salen rayas en las paredes que la luz roza.
  const s = sol.shadow.camera;
  s.left = s.bottom = -29;
  s.right = s.top = 29;
  s.near = -25;
  s.far = 60;
  escena.add(sol, sol.target, new THREE.HemisphereLight(0xaebfd8, 0x5a5048, 2.1));

  const cerca = (v: number) => Math.round(v / PASO_SOL) * PASO_SOL;
  /** La luz va con el jugador, para que las sombras tengan detalle donde se mira. */
  const seguir = ({ x, z }: THREE.Vector3, _camara?: THREE.Camera) => {
    sol.target.position.set(cerca(x), 0, cerca(z));
    sol.position.copy(sol.target.position).add(desde);
  };
  return { escena, seguir, rompibles: undefined };
}
