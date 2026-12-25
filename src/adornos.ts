/** Lo que lleva cada uno de la banda para reconocerlo de un vistazo. Medidas en metros, desde la base del cuello. */
import * as THREE from 'three/webgpu';
import { BOCAS, MUDO, PRIMO, RISAS } from './caracteres';

const pintura = (color: number, metal = 0, brillo = 0) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: metal ? 0.3 : 0.7, emissive: color, emissiveIntensity: brillo, side: THREE.DoubleSide });

/** Centro de la cabeza y sus tres radios. */
const [ALTO, FONDO] = [0.175, 0.01];
const CABEZA = [0.085, 0.118, 0.1] as const;

/** Trozo de cáscara alrededor de la cabeza, entre dos ángulos desde la coronilla. */
function cascara(holgura: number, de: number, a: number, material: THREE.Material) {
  const [x, y, z] = CABEZA.map((r) => r + holgura);
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, de, a - de).scale(x, y, z), material);
  m.position.set(0, ALTO, FONDO);
  return m;
}

/** Gorro de tres picos con cascabeles, cada pico de un color. */
function gorro() {
  const g = new THREE.Group();
  const [morado, amarillo, laton] = [pintura(0x7a2fb0, 0, 0.12), pintura(0xf2b51d, 0, 0.12), pintura(0xffd75e, 0.5, 0.25)];
  g.add(cascara(0.012, 0, 1.45, morado));
  for (const [rumbo, material] of [[Math.PI / 2, amarillo], [-Math.PI / 2, morado], [Math.PI, amarillo]] as const) {
    const [sx, sz] = [Math.sin(rumbo), Math.cos(rumbo)];
    const punto = (lejos: number, alto: number) => new THREE.Vector3(sx * lejos, alto, FONDO + sz * lejos);
    const curva = new THREE.QuadraticBezierCurve3(punto(0.03, 0.25), punto(0.13, 0.41), punto(0.215, 0.24));
    // Más gordo por abajo: cuatro tramos que se van estrechando.
    for (let i = 0; i < 6; i++) {
      const [a, b] = [curva.getPoint(i / 6), curva.getPoint((i + 1) / 6)];
      const tramo = new THREE.Mesh(new THREE.CylinderGeometry(0.052 - 0.0075 * (i + 1), 0.052 - 0.0075 * i, a.distanceTo(b) * 1.15, 12), material);
      tramo.position.copy(a).lerp(b, 0.5);
      tramo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      g.add(tramo);
    }
    const cascabel = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), laton);
    cascabel.position.copy(curva.getPoint(1));
    g.add(cascabel);
  }
  return g;
}

/** Cadena gorda con medallón. Cuelga del pecho, no del cuello: por eso va más abajo. */
function cadena() {
  const g = new THREE.Group();
  const oro = pintura(0xffc93a, 0.55, 0.22);
  const eslabon = new THREE.TorusGeometry(0.019, 0.0075, 8, 14);
  const cuantos = 26;
  for (let i = 0; i < cuantos; i++) {
    const a = (i / cuantos) * Math.PI * 2;
    const delante = (1 + Math.cos(a)) / 2;
    const m = new THREE.Mesh(eslabon, oro);
    m.position.set(Math.sin(a) * 0.105, THREE.MathUtils.lerp(0.0, -0.17, delante ** 1.6), THREE.MathUtils.lerp(-0.085, 0.135, delante));
    m.rotation.set(delante * 0.4, a, i % 2 ? Math.PI / 2 : 0);
    g.add(m);
  }
  const medallon = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.016, 24).rotateX(Math.PI / 2), oro);
  medallon.position.set(0, -0.215, 0.14);
  g.add(medallon);
  return g;
}

/** Pañuelo de bandolero, de la nariz para abajo, con el nudo detrás. */
function panuelo() {
  const g = new THREE.Group();
  const tela = pintura(0x15171c);
  g.add(cascara(0.014, 1.42, 2.55, tela));
  // Tapa también la nariz.
  const frente = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12).scale(0.05, 0.042, 0.032), tela);
  frente.position.set(0, 0.155, 0.112);
  const pico = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.15, 3, 1, true).rotateX(Math.PI).rotateY(Math.PI).scale(1, 1, 0.35), tela);
  pico.position.set(0, 0.045, 0.092);
  g.add(frente, pico);
  for (const lado of [1, -1]) {
    const punta = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.13, 8).rotateX(Math.PI).scale(1, 1, 0.35), tela);
    punta.position.set(lado * 0.028, 0.1, -0.115);
    punta.rotation.z = lado * 0.45;
    g.add(punta);
  }
  return g;
}

/** Un casco dos tallas más grande, que se le cae sobre los ojos. */
function casco() {
  const g = new THREE.Group();
  const [hierro, oscuro] = [pintura(0xaeb6bf, 0.45), pintura(0x5d656e, 0.45)];
  const copa = new THREE.Mesh(new THREE.SphereGeometry(0.17, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), hierro);
  const ala = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.018, 10, 36).rotateX(Math.PI / 2), oscuro);
  const cresta = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 8, 24, Math.PI).rotateY(Math.PI / 2), oscuro);
  g.add(copa, ala, cresta);
  g.position.set(0, 0.168, FONDO + 0.012);
  g.rotation.set(0.3, 0, 0.13);
  const entero = new THREE.Group();
  entero.add(g);
  return entero;
}

const HACER: Record<number, () => THREE.Group> = { [RISAS]: gorro, [BOCAS]: cadena, [MUDO]: panuelo, [PRIMO]: casco };

/** El adorno de ese personaje; el Mecha no lleva: se le enciende la cabeza (muneco.ts). */
export function adornar(quien: number) {
  const adorno = HACER[quien]?.();
  adorno?.traverse((o) => (o.castShadow = o.receiveShadow = true));
  return adorno;
}
