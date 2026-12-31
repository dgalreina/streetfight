/** Los materiales de la ciudad: muy pocos, y para toda la calle. Lo macizo (metal, oro, luces) es uno solo: lo que cambia va en cada punto. */
import * as THREE from 'three/webgpu';
import { BRILLO, LUZ_TOPE } from './obra';
import { attribute, cameraPosition, color, exp, float, floor, fract, fwidth, hash, lights, mix, mx_noise_float, positionLocal, positionWorld, sin, smoothstep, step, texture, time, uv, vec2, vec3 } from 'three/tsl';

/** Dónde está cada cosa en vistas.webp y plantas.webp, de 0 a 1. Los pone blender/texturas_ciudad.py. */
const de = (x: number, y: number, w: number, h: number) => [x / 1024, y / 1024, w / 1024, h / 1024] as const;
export const VISTAS = { vidriera: de(8, 8, 464, 1008), pantalla: de(488, 8, 480, 720), hoja: de(488, 744, 200, 272), flor: de(712, 744, 200, 272) };
/** Las de caratulas.webp: las pone blender/caratulas.mjs. Las carátulas son altas, menos la última, que es cuadrada, como las portadas de los discos. */
const deSeis = (x: number, y: number, w: number, h: number) => [x / 1536, y / 1024, w / 1536, h / 1024] as const;
export const CARATULAS = [...Array.from({ length: 8 }, (_, i) => deSeis(4 + (i % 4) * 256, 4 + Math.floor(i / 4) * 352, 248, 344)), deSeis(1028, 4, 248, 248)];
export const PANTALLAS = [deSeis(4, 712, 504, 284), deSeis(516, 712, 504, 284)];
/** Los discos que van delante: seis de Madonna. */
export const PORTADAS = [[1028, 260], [1028, 516], [1028, 772], [1284, 4], [1284, 260], [1284, 516]].map(([x, y]) => deSeis(x, y, 248, 248));
const CUANTOS_DISCOS = 60;
/** Los demás, en discos.webp, cada uno distinto. */
export const DISCOS = Array.from({ length: CUANTOS_DISCOS }, (_, i) => [(2 + (i % 8) * 160) / 1280, (2 + Math.floor(i / 8) * 160) / 1280, 156 / 1280, 156 / 1280] as const);
/** Las vidrieras del taller, en vitrales.webp: las dibuja blender/vitrales.mjs. La cenefa y las tres pantallas de lámpara se repiten a lo largo. */
export const VITRALES = {
  lago: de(4, 4, 556, 660), cenefa: de(568, 4, 450, 270), glicina: de(568, 282, 450, 176), libelula: de(568, 466, 450, 176), amapola: de(568, 650, 450, 176),
  rotulo: de(4, 676, 336, 340), puerta: de(348, 676, 212, 340), muestras: de(568, 834, 450, 182),
  // Trozos de los de arriba, para los paños pequeños.
  orilla: de(10, 416, 176, 246), otraOrilla: de(378, 404, 178, 256), ginkgo: de(700, 20, 190, 190),
};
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
  // Si no llegan, en su sitio salen trozos de vidriera.
  const [caratulas, discos, vitrales] = await Promise.all(['caratulas.webp', 'discos.webp', 'vitrales.webp'].map((n) => abrirTextura(n).catch(() => vistas)));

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

  const caratula = new THREE.MeshBasicNodeMaterial();
  caratula.colorNode = texture(caratulas).rgb.mul(tono).mul(acabado.z);
  const disco = new THREE.MeshBasicNodeMaterial();
  disco.colorNode = texture(discos).rgb.mul(tono).mul(acabado.z);
  const vitral = new THREE.MeshBasicNodeMaterial();
  vitral.colorNode = texture(vitrales).rgb.mul(tono).mul(acabado.z);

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

  // Torres: muros de cristal mojado, con montantes finos y ventanas estrechas (31-12-2026: eran cuadrados amarillos lisos, como pegatinas).
  // Las habitaciones son de dos ventanas y comparten luz; hay plantas enteras a oscuras. De lejos se funden, para que no parpadeen.
  const torre = new THREE.MeshStandardNodeMaterial({ metalness: 0.85 });
  const v = uv().div(vec2(0.5, 1.7));
  const [suya1, suya2] = [acabado.y.mul(7919), acabado.y.mul(977)];
  const piso = floor(v.y);
  const cuarto = hash(floor(v.x.div(2)).add(piso.mul(131)).add(suya1).add(20000));
  const paño = hash(floor(v.x).add(piso.mul(57)).add(suya1).add(900));
  const planta2 = hash(piso.add(suya2).add(5000));
  const dentro = fract(v);
  const borde = fwidth(v);
  const suave = (a: number, b: number, x: THREE.Node<'float'>, w: THREE.Node<'float'>) => smoothstep(float(a).sub(w), float(a).add(w), x).mul(smoothstep(float(b).add(w), float(b).sub(w), x));
  const marco = suave(0.13, 0.87, dentro.x, borde.x.mul(0.7).add(0.02)).mul(suave(0.2, 0.84, dentro.y, borde.y.mul(0.7).add(0.01)));
  const lejos = smoothstep(0.5, 1.4, borde.y.max(borde.x));
  // Pocas encendidas, y en las plantas de oficinas, casi todas.
  const encendida = step(float(0.8).sub(step(0.88, planta2).mul(0.45)).add(step(planta2, 0.22).mul(0.17)), cuarto).mul(step(0.16, paño));
  const fuerza = fract(cuarto.mul(311)).pow(1.8).mul(1.5).add(0.22).mul(paño.mul(0.5).add(0.6));
  // Por dentro: más luz junto al techo, un estor a media altura y, abajo, los muebles a contraluz.
  const alta = dentro.y.sub(0.2).div(0.64);
  const estor = smoothstep(fract(paño.mul(37)).mul(0.9).add(0.3), fract(paño.mul(37)).mul(0.9).add(0.33), alta).mul(0.55).oneMinus();
  const vida = alta.mul(0.75).add(0.4).mul(estor).mul(step(alta, fract(paño.mul(71)).mul(0.3)).mul(0.6).oneMinus());
  const calor = mix(mix(color(0xff9d4a), color(0xffd9a4), fract(cuarto.mul(97))), color(0xb8d4f0), step(0.88, fract(cuarto.mul(53))));
  // Montante fino entre paños, uno gordo cada seis, y el canto de cada forjado.
  const montante = smoothstep(0.36, 0.48, dentro.x.sub(0.5).abs());
  const costilla = smoothstep(0.42, 0.47, fract(v.x.div(6)).sub(0.5).abs());
  const forjado = smoothstep(0.1, 0.04, dentro.y);
  // El cristal refleja la noche: más cuanto más de lado se mira, y a tiras, por el agua que escurre.
  const cara = attribute<'vec3'>('normal', 'vec3');
  const ladeado = float(1).sub(cameraPosition.sub(positionWorld).normalize().dot(cara).abs());
  const agua = mx_noise_float(vec3(uv().x.mul(2.4), uv().y.mul(0.09), suya2)).mul(0.5).add(0.6);
  const reflejo = vec3(0.075, 0.115, 0.165).mul(ladeado.pow(2.5).mul(1.5).add(0.12)).mul(agua).mul(paño.mul(0.35).add(0.75));
  const vidriada = step(0.01, acabado.z);
  torre.colorNode = tono.mul(montante.mul(0.5).add(costilla.mul(1.1)).add(forjado.mul(0.5)).mul(vidriada).add(0.7));
  torre.roughnessNode = costilla.max(forjado).mul(0.25).add(0.16);
  // Un hilo de luz azul de arriba abajo, en una costilla de cada muchas.
  const hilo = smoothstep(0.47, 0.49, fract(v.x.div(6)).sub(0.5).abs()).mul(step(0.86, hash(floor(v.x.div(6).add(0.5)).add(suya1).add(77)))).mul(lejos.oneMinus());
  const ventanas = calor.mul(mix(encendida.mul(marco).mul(vida).mul(fuerza).mul(1.5), float(0.085), lejos)).mul(acabado.z);
  // La luz que le sube desde el pie de cada cuerpo (31-12-2026): azulada hasta 0,5 y cálida por encima. En la piedra (sin ventanas) se nota más que en el cristal.
  const cual = step(0.505, acabado.x);
  const sube = acabado.x.sub(cual.mul(0.51)).div(0.49).max(0).mul(exp(uv().y.div(-7)).add(exp(uv().y.div(-1.6)).mul(0.8)));
  const bano = mix(vec3(0.13, 0.24, 0.36), vec3(0.5, 0.33, 0.18), cual).mul(sube).mul(mix(float(1), float(0.3), vidriada));
  torre.emissiveNode = ventanas.add(bano).add(reflejo.mul(costilla.mul(0.6).oneMinus())).add(vec3(0.12, 0.42, 0.62).mul(hilo)).add(tono.mul(luz));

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

  const todos = { macizo, verde, piedra: pared, vista, caratula, disco, vitral, cristalina, cristal, hojas, torre };
  const copia = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-reflejo', side: THREE.DoubleSide });
  copia.colorNode = tono.mul(BRILLO);
  for (const [nombre, m] of Object.entries(todos)) {
    m.name = `ciudad-${nombre}`;
    if (m instanceof THREE.MeshStandardNodeMaterial) m.lightsNode = sinLuces();
  }
  return { ...todos, copia };
}
