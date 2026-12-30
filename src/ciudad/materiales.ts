/** Los materiales de la ciudad: muy pocos, y para toda la calle. Lo macizo (metal, oro, luces) es uno solo: lo que cambia va en cada punto. */
import * as THREE from 'three/webgpu';
import { BRILLO, LUZ_TOPE } from './obra';
import { attribute, cameraPosition, color, float, floor, fract, fwidth, hash, lights, mix, mx_noise_float, positionLocal, positionWorld, sin, smoothstep, step, texture, time, uv, vec2, vec3 } from 'three/tsl';

/** Dónde está cada cosa en vistas.webp y plantas.webp, de 0 a 1. Los pone blender/texturas_ciudad.py. */
const de = (x: number, y: number, w: number, h: number) => [x / 1024, y / 1024, w / 1024, h / 1024] as const;
export const VISTAS = { vidriera: de(8, 8, 464, 1008), pantalla: de(488, 8, 480, 720), hoja: de(488, 744, 200, 272), flor: de(712, 744, 200, 272) };
export const PLANTAS = {
  verde: [0, 1, 2, 3].map((i) => de(8 + i * 256, 8, 240, 240)),
  rosa: [0, 1, 2, 3].map((i) => de(8 + i * 256, 264, 240, 240)),
  flores: de(8, 520, 496, 416),
  mata: de(520, 520, 384, 254),
  hojas: de(520, 792, 448, 150),
};

const cargador = new THREE.TextureLoader().setPath(`${import.meta.env.BASE_URL}ciudad/`);
export async function abrirTextura(nombre: string, repite = false, esColor = true) {
  const t = await cargador.loadAsync(nombre);
  if (esColor) t.colorSpace = THREE.SRGBColorSpace;
  if (repite) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Van apretados en bytes (obra.ts): el color y el brillo, en raíz.
const crudo = attribute<'vec3'>('tono', 'vec3');
const tono = crudo.mul(crudo);
const suyo = attribute<'vec3'>('acabado', 'vec3');
const acabado = vec3(suyo.x, suyo.y, suyo.z.mul(suyo.z).mul(BRILLO));
/** La del suelo y los brotes, tal cual; la de lo demás va apretada. */
export const luzCruda = attribute<'vec3'>('luz', 'vec3');
const luz = luzCruda.mul(luzCruda).mul(LUZ_TOPE);
/** Las luces de los personajes no tocan la calle: la suya ya va apuntada en cada punto. */
export const sinLuces = () => lights([]);

export async function crearMateriales() {
  const [vistas, plantas, piedra] = await Promise.all([abrirTextura('vistas.webp'), abrirTextura('plantas.webp'), abrirTextura('piedra.webp', true)]);

  const macizo = new THREE.MeshStandardNodeMaterial();
  macizo.colorNode = tono.mul(mx_noise_float(positionWorld.mul(5)).mul(0.13).add(1));
  macizo.metalnessNode = acabado.x;
  // Mojado: el agua escurre a tiras, unas más pulidas que otras, y quedan gotas.
  const p = positionWorld;
  const tiras = mx_noise_float(vec3(p.x.mul(9), p.y.mul(0.7), p.z.mul(9)));
  const manchas = mx_noise_float(p.mul(2.3));
  macizo.roughnessNode = acabado.y.add(tiras.mul(0.13)).add(manchas.mul(0.07)).clamp(0.06, 1);
  // El metal casi no se aclara: lo suyo es reflejar.
  macizo.emissiveNode = tono.mul(luz.mul(acabado.x.mul(-0.86).add(1)).mul(tiras.mul(0.25).add(1)).add(acabado.z));

  const pared = new THREE.MeshStandardNodeMaterial();
  const grano = texture(piedra, uv().mul(vec2(1, 0.25)));
  // Las juntas de los sillares.
  const sillar = vec2(uv().x.div(1.25), uv().y.div(1.1));
  const junta = fract(sillar).sub(0.5).abs().mul(vec2(1.25, 1.1));
  const ancho = fwidth(uv().y).add(0.012);
  const hueco = smoothstep(float(0.55).sub(ancho), float(0.55), junta.y).max(smoothstep(float(0.625).sub(ancho), float(0.625), junta.x));
  const suya = grano.rgb.mul(hash(floor(sillar.x).add(floor(sillar.y).mul(17)).add(400)).mul(0.25).add(0.95)).mul(hueco.mul(-0.6).add(1));
  pared.colorNode = suya;
  pared.roughnessNode = float(0.42).add(hueco.mul(0.4));
  pared.metalnessNode = float(0);
  pared.emissiveNode = suya.mul(luz);

  const vista = new THREE.MeshBasicNodeMaterial();
  vista.colorNode = texture(vistas).rgb.mul(tono).mul(acabado.z);

  const cristalina = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  cristalina.colorNode = texture(vistas).rgb.mul(acabado.z);

  // Cristal mojado: apenas se ve de frente y refleja de lado; las gotas brillan.
  const cristal = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, metalness: 0.95, roughness: 0.04, side: THREE.DoubleSide });
  const celda = uv().mul(vec2(26, 26));
  const azar = hash(floor(celda.x).add(floor(celda.y).mul(311)).add(9000));
  const sitio = fract(celda).sub(vec2(azar.mul(0.6).add(0.2), fract(azar.mul(7)).mul(0.6).add(0.2)));
  const gota = smoothstep(float(0.16), float(0.04), sitio.length()).mul(step(0.62, azar)).mul(smoothstep(float(0.5), float(0.12), fwidth(celda.y)));
  const mira = cameraPosition.sub(positionWorld).normalize();
  const canto = float(1).sub(mira.dot(attribute<'vec3'>('normal', 'vec3')).abs()).pow(3);
  cristal.colorNode = vec3(0.75, 0.8, 0.88);
  cristal.emissiveNode = luz.mul(0.05).add(vec3(0.62, 0.5, 0.34).mul(acabado.z).mul(0.5)).add(vec3(0.5, 0.42, 0.32).mul(gota).mul(0.55));
  cristal.opacityNode = canto.mul(0.5).add(0.13).add(gota.mul(0.4)).add(acabado.z.mul(0.35));

  const hojas = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.45, metalness: 0, roughness: 0.6 });
  const planta = texture(plantas);
  hojas.colorNode = planta.rgb.mul(tono).mul(0.9);
  hojas.opacityNode = planta.a;
  hojas.emissiveNode = planta.rgb.mul(tono).mul(luz.mul(1.1).add(0.05));

  // Torres: ventanas encendidas al azar. De lejos se funden, para que no parpadeen.
  const torre = new THREE.MeshStandardNodeMaterial({ metalness: 0.75, roughness: 0.3 });
  const v = uv().div(vec2(0.55, 1.25));
  const suerte = hash(floor(v.x).add(floor(v.y).mul(131)).add(acabado.y.mul(7919)).add(20000));
  const columna = hash(floor(v.x.div(3)).add(acabado.y.mul(4111)).add(800));
  const planta2 = hash(floor(v.y).add(acabado.y.mul(977)).add(5000));
  const dentro = fract(v);
  const marco = smoothstep(0.06, 0.12, dentro.x).mul(smoothstep(0.94, 0.88, dentro.x)).mul(smoothstep(0.12, 0.2, dentro.y)).mul(smoothstep(0.86, 0.78, dentro.y));
  const lejos = smoothstep(0.3, 1.1, fwidth(v.y).max(fwidth(v.x)));
  const encendida = step(float(0.93).sub(step(0.86, planta2).mul(0.45)).sub(step(0.8, columna).mul(0.3)), suerte);
  const calor = mix(color(0xffb765), color(0xbfdcff), step(0.93, fract(suerte.mul(53))));
  // Costillas de arriba abajo, cada pocas ventanas.
  const costilla = smoothstep(0.14, 0.08, fract(v.x.div(3)).sub(0.5).abs());
  torre.colorNode = tono.mul(costilla.mul(0.9).add(0.75));
  torre.emissiveNode = calor.mul(mix(encendida.mul(marco).mul(fract(suerte.mul(17)).pow(2).mul(1.1).add(0.12)), float(0.045), lejos)).mul(acabado.z).add(tono.mul(luz));

  // Las hojas y las flores del PC, que el aire mueve un poco.
  const verde = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, metalness: 0, roughness: 0.22 });
  // Nervio claro, base en sombra (ahí se tapan unas a otras) y punta más viva.
  const nervio = smoothstep(0.09, 0.02, uv().x.sub(0.5).abs()).mul(0.5);
  const costillas = smoothstep(0.35, 0.5, fract(uv().y.mul(7).sub(uv().x.sub(0.5).abs().mul(5))).sub(0.5).abs()).mul(0.22);
  const hoja = crudo.mul(uv().y.mul(1.05).add(0.12)).mul(nervio.sub(costillas).add(1));
  verde.colorNode = hoja;
  verde.emissiveNode = hoja.mul(luzCruda.mul(0.42).add(0.03));
  const aire = sin(time.mul(1.7).add(positionLocal.x.mul(1.3)).add(positionLocal.z.mul(1.9))).add(sin(time.mul(4.1).add(positionLocal.z.mul(7)))).mul(0.006);
  verde.positionNode = positionLocal.add(vec3(aire, aire.mul(0.4), aire));

  const todos = { macizo, verde, piedra: pared, vista, cristalina, cristal, hojas, torre };
  const copia = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-reflejo', side: THREE.DoubleSide });
  copia.colorNode = tono.mul(BRILLO);
  for (const [nombre, m] of Object.entries(todos)) {
    m.name = `ciudad-${nombre}`;
    if (m instanceof THREE.MeshStandardNodeMaterial) m.lightsNode = sinLuces();
  }
  return { ...todos, copia };
}
