/**
 * Lo que deja el látigo de Xemini (lo eligió el usuario el 30-12-2026, entre cuatro; el cristal y el fuego son solo del protagonista): relámpagos en
 * todo, y en el restallido, su golpe más fuerte, tinta negra. Las dos, moradas (`MORADO`, en latigo.ts).
 */
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, exp, floor, hash, mix, mx_noise_float, normalize, pow, smoothstep, vec2, vec3, vertexColor } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { ligera } from './ciudad/calidad';
import { reloj } from './estelas';

type F = Node<'float'>;
type V3 = Node<'vec3'>;

const COMUN = { transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide } as const;
/** Descargas distintas por segundo. */
const SALTA = 26;

/** Lo viejo que es cada punto (0 a 1) y por qué parte del látigo va, de la mano a la punta. */
const dato = attribute<'vec2'>('dato', 'vec2');
const [edad, v] = [dato.x, dato.y] as F[];
// Sin `.rgb` cuenta también la opacidad, que es 1, y se quedan sin color.
const luz = (vertexColor() as unknown as Node<'vec4'>).rgb as unknown as V3;
const cuanto = luz.length() as unknown as F;
const tinte = normalize(luz.add(vec3(1e-4, 2e-4, 5e-4))) as unknown as V3;
const linea = (x: Node, fino: number): F => exp(abs(x as F).mul(-fino)) as F;
const ruido = (a: Node, b: Node, c: Node | number): F => mx_noise_float(vec3(a as F, b as F, c as F)) as unknown as F;

/** Descargas que saltan de un sitio a otro de por donde ha pasado. */
export function relampagos() {
  const m = new THREE.MeshBasicNodeMaterial({ ...COMUN, blending: THREE.AdditiveBlending });
  m.name = 'latigo-relampagos';
  m.colorNode = Fn(() => {
    // Los hilos aguantan encendidos hasta el final de la cinta; el velo se va con ella.
    const viva = smoothstep(0.002, 0.05, cuanto).mul(smoothstep(0, 0.1, v)).mul(smoothstep(1, 0.8, edad));
    const t = floor(reloj.mul(SALTA));
    // En zigzag: a saltos, no en curva.
    const quiebra = (k: number, trozos: number) => {
      const x = v.mul(trozos);
      const [i, f] = [floor(x), x.fract()];
      return mix(hash(i.add(t.mul(17)).add(k * 101)), hash(i.add(1).add(t.mul(17)).add(k * 101)), f).sub(0.5);
    };
    const arco = (k: number, ancho: number) => {
      const x = edad.sub(hash(t.add(k * 7)).mul(0.6).add(0.08)).add(quiebra(k, 6).mul(0.34)).add(quiebra(k + 4, 17).mul(0.16)).add(quiebra(k + 8, 41).mul(0.05));
      return vec2(linea(x, ancho), linea(x, ancho / 6));
    };
    const todo = arco(1, 60).add(arco(2, 75)).add(arco(3, 100).mul(0.8)).toVar();
    const hilo = (ligera ? todo.x : todo.x.add(linea(v.sub(hash(t.add(3))).add(ruido(edad.mul(9), t, 5).mul(0.16)).add(ruido(edad.mul(30), t, 8).mul(0.05)), 70).mul(0.7))).toVar();
    return tinte.mul(hilo.mul(2.2).add(todo.y.mul(0.26))).add(hilo.pow(2).mul(2.6)).mul(viva).add(tinte.mul(edad.oneMinus().pow(4).mul(0.07)).mul(smoothstep(0.015, 0.3, cuanto)));
  })();
  return m;
}

/** Una tela negra que tapa lo de detrás y se deshilacha, con los bordes encendidos. */
export function tinta() {
  const m = new THREE.MeshBasicNodeMaterial(COMUN);
  m.name = 'latigo-tinta';
  const hilos = ruido(v.mul(9), edad.mul(2.6).sub(reloj.mul(0.8)), 2).add(ruido(v.mul(26), edad.mul(6), 6).mul(0.5));
  const queda = hilos.mul(0.55).add(0.95).sub(edad.mul(1.25)) as F;
  m.colorNode = Fn(() => {
    const borde = linea(queda.sub(0.12), 17).mul(2.6);
    const vetas = pow(ruido(v.mul(18), edad.mul(1.2), 3).mul(0.5).add(0.5), 6).mul(0.7);
    const filo = linea(edad, 60).mul(0.8).add(linea(v.sub(0.985), 70));
    return vec3(0.004, 0.005, 0.009).add(tinte.mul(borde.add(vetas))).add(mix(tinte, vec3(1), 0.3).mul(filo).mul(2));
  })();
  m.opacityNode = smoothstep(0.05, 0.16, queda).mul(smoothstep(0.01, 0.12, cuanto)).mul(smoothstep(0, 0.12, v)).mul(0.94);
  return m;
}
