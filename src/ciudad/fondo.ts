/** Lo de lejos: el cielo, la bruma, las torres, el viaducto con su tren y la lluvia. */
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, color, exp, float, fog, fract, mix, mx_noise_float, normalWorldGeometry, positionLocal, positionWorld, smoothstep, time, vec2, vec3 } from 'three/tsl';
import { enCalle, LARGO } from '../calle';
import { CALIDAD } from './calidad';
import { bloque, CELESTE, METAL } from './fachadas';
import { dado, v, type Acabado, type Foco, type Obra } from './obra';
import { BASTO, trozos } from './rico';
import { gotasQuietas, relampago, relojLluvia } from './tormenta';

/** De noche, con la luz de la ciudad en las nubes bajas. */
const [ABAJO, ARRIBA] = [color(0x5f7289), color(0x2e3844)];
const cielo = (alto: THREE.Node<'float'>) => mix(ABAJO, ARRIBA, smoothstep(-0.02, 0.75, alto)).add(vec3(0.5, 0.6, 0.85).mul(relampago));

export function abrirCielo(escena: THREE.Scene) {
  // Nubes bajas que pasan despacio, encendidas por debajo por la ciudad.
  const mira = normalWorldGeometry;
  const plano = mira.xz.div(mira.y.max(0).add(0.22)).mul(1.5).add(vec2(time.mul(0.012), time.mul(0.005)));
  const nubes = mx_noise_float(vec3(plano.x, plano.y, 1)).add(mx_noise_float(vec3(plano.x.mul(2.7), plano.y.mul(2.7), time.mul(0.02))).mul(0.45));
  escena.backgroundNode = cielo(mira.y as THREE.Node<'float'>).mul(nubes.mul(smoothstep(0.02, 0.35, mira.y)).mul(0.95).add(1).max(0.35));
  const rayo = positionWorld.sub(cameraPosition);
  const lejos = rayo.length();
  // Más espesa abajo; cerca, casi nada: que la pelea se vea limpia.
  const densa = lejos.sub(9).max(0).mul(0.019).mul(exp(positionWorld.y.max(0).mul(-0.012)));
  // Las puntas de las torres se pierden en las nubes; lo que está cerca de la cámara, no (la entrada empieza ahí arriba).
  const techo = smoothstep(55, 150, positionWorld.y).mul(lejos.sub(20).max(0)).mul(0.013);
  escena.fogNode = fog(cielo(rayo.normalize().y as THREE.Node<'float'>), float(1).sub(exp(densa.add(techo).negate())));
}

const SEPARA = 17;
const VIA = { z: -94, alto: 31, de: -120, a: 200 };

const HELADA: Acabado = { tono: 0x8cc4ea, brillo: 1.5 };
const DORADA: Acabado = { tono: 0xffc684, brillo: 1.1 };
/** Si la torre que se está haciendo está cerca: de lejos no se ven ni costillas ni árboles. */
let deCerca = true;
/** Una caja de una pieza: aquí nada se dobla con la calle, y `Obra.caja` la partiría cada 2,5 m. */
const pieza = (o: Obra, [u0, u1]: readonly number[], [y0, y1]: readonly number[], [d0, d1]: readonly number[], acabado: Acabado) => o.poner('macizo', new THREE.BoxGeometry(u1 - u0, y1 - y0, d1 - d0).translate((u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2), acabado);
const vuelta = (n: number, minimo: number) => (deCerca ? trozos(n, minimo) : minimo);

/** Cuerpo redondo con ventanas: la imagen se mide en metros, igual que en los rectos. */
function fuste(o: Obra, x: number, z: number, [abajo, arriba]: readonly [number, number], [y0, y1]: readonly [number, number], semilla: number, brillo: number) {
  const forma = new THREE.CylinderGeometry(arriba, abajo, y1 - y0, vuelta(40, 24), 1, true);
  const { uv } = forma.attributes;
  const contorno = Math.round((2 * Math.PI * abajo) / 1.65) * 1.65;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * contorno, uv.getY(i) * (y1 - y0));
  o.poner('torre', forma.translate(x, (y0 + y1) / 2, z), { tono: 0x252b34, aspero: (semilla % 97) / 97, brillo });
}
const anillo = (o: Obra, x: number, y: number, z: number, r: number, grueso: number, acabado: Acabado) => o.poner('macizo', new THREE.TorusGeometry(r, grueso, 4, vuelta(72, 40)).rotateX(Math.PI / 2).translate(x, y, z), acabado);
const disco = (o: Obra, x: number, y: number, z: number, perfil: readonly (readonly [number, number])[], acabado: Acabado = METAL) => o.poner('macizo', new THREE.LatheGeometry([...perfil].reverse().map(([r, h]) => new THREE.Vector2(r, h)), vuelta(48, 28)).translate(x, y, z), acabado);

/** Antena con sus aros y la luz roja de aviso. */
function antena(o: Obra, x: number, y: number, z: number, alto: number) {
  disco(o, x, y, z, [[0.02, alto], [0.09, alto * 0.62], [0.16, alto * 0.6], [0.16, alto * 0.56], [0.13, alto * 0.54], [0.28, alto * 0.1], [0.6, 0]]);
  if (deCerca && !BASTO) for (const f of [0.34, 0.46]) anillo(o, x, y + alto * f, z, 0.55 - f * 0.5, 0.07, METAL);
  o.poner('macizo', new THREE.OctahedronGeometry(0.22).translate(x, y + alto, z), { tono: 0xff4030, brillo: 4 });
}

/** Terraza en un retranqueo: pretil y copas de árboles. */
function terraza(o: Obra, x: number, y: number, z: number, w: number, f: number) {
  // Con su propia suerte: si no, las torres saldrían distintas en el PC y en el móvil.
  const azar = dado(Math.round(Math.abs(x * 7 + z * 13 + y)));
  for (const [a, b, c, d] of [[-w / 2, w / 2, f / 2 - 0.3, f / 2], [-w / 2, w / 2, -f / 2, -f / 2 + 0.3], [-w / 2, -w / 2 + 0.3, -f / 2, f / 2], [w / 2 - 0.3, w / 2, -f / 2, f / 2]]) {
    pieza(o, [x + a, x + b], [y, y + 1.1], [z + c, z + d], METAL);
  }
  for (let i = 0; i < (!deCerca ? 0 : BASTO ? 5 : 14); i++) {
    const g = azar() * 2 * Math.PI;
    const k = Math.max(Math.abs(Math.cos(g)), Math.abs(Math.sin(g)));
    const r = 0.9 + azar() * 0.9;
    o.poner('macizo', new THREE.IcosahedronGeometry(r, BASTO ? 0 : 1).scale(1, 0.85, 1).translate(x + (Math.cos(g) / k) * (w / 2 - 1.3), y + 1 + r * 0.6, z + (Math.sin(g) / k) * (f / 2 - 1.3)), { tono: [0x24452a, 0x35582e, 0x1c3a28][i % 3], aspero: 0.9, brillo: 0.12 });
  }
}

/** Escalonada, Art Déco: cada cuerpo más estrecho, costillas, terrazas y una corona de lamas con la luz por dentro. */
function escalonada(o: Obra, x: number, z: number, w: number, f: number, alto: number, semilla: number, azar: () => number) {
  let [y, a, b] = [0, w, f];
  const cuerpos = [0.5, 0.26, 0.16, 0.08];
  cuerpos.forEach((parte, i) => {
    const sube = y + alto * parte;
    bloque(o, [x - a / 2, x + a / 2], [y, sube], [z - b / 2, z + b / 2], semilla + i * 5, 1.5);
    for (const s of [-1, 1]) for (const k of deCerca ? [-1, 0, 1] : [-1, 1]) {
      const g = k ? 0.3 : 0.5;
      pieza(o, [x + k * (a / 2 - 0.3) - g, x + k * (a / 2 - 0.3) + g], [y, sube + 1.6], [z + (s * b) / 2 - 0.35, z + (s * b) / 2 + 0.35], METAL);
      pieza(o, [x + (s * a) / 2 - 0.35, x + (s * a) / 2 + 0.35], [y, sube + 1.6], [z + k * (b / 2 - 0.3) - g, z + k * (b / 2 - 0.3) + g], METAL);
    }
    if (i < 2) terraza(o, x, sube, z, a, b);
    else pieza(o, [x - a / 2 - 0.45, x + a / 2 + 0.45], [sube - 0.5, sube - 0.1], [z - b / 2 - 0.45, z + b / 2 + 0.45], METAL);
    y = sube;
    a *= 0.72;
    b *= 0.72;
  });
  // La corona: abanicos de lamas, cada una más alta hacia el centro.
  pieza(o, [x - a * 0.3, x + a * 0.3], [y, y + 5], [z - b * 0.3, z + b * 0.3], { ...DORADA, brillo: 1.5 });
  for (let i = -2; i <= 2; i += deCerca ? 1 : 2) for (const s of [-1, 1]) {
    const h = 6.4 - Math.abs(i) * 1.3;
    pieza(o, [x + i * a * 0.17 - 0.16, x + i * a * 0.17 + 0.16], [y, y + h], [z + s * b * 0.36 - 0.2, z + s * b * 0.36 + 0.2], METAL);
    pieza(o, [x + s * a * 0.36 - 0.2, x + s * a * 0.36 + 0.2], [y, y + h], [z + i * b * 0.17 - 0.16, z + i * b * 0.17 + 0.16], METAL);
  }
  antena(o, x, y + 5, z, 10 + azar() * 9);
}

/** Redonda, con aros de luz, a veces un platillo con mirador y, arriba, una cúpula o un capullo. */
function redonda(o: Obra, x: number, z: number, r: number, alto: number, semilla: number, azar: () => number) {
  const corte = alto * (0.55 + azar() * 0.2);
  fuste(o, x, z, [r, r], [0, corte], semilla, 1.5);
  fuste(o, x, z, [r * 0.78, r * 0.7], [corte, alto], semilla + 7, 1.4);
  disco(o, x, corte, z, [[r * 0.7, 1.6], [r * 1.04, 1.2], [r * 1.1, 0.7], [r * 1.1, 0.1], [r, -0.6]]);
  anillo(o, x, corte - 0.75, z, r * 1.04, 0.14, HELADA);
  const costillas = deCerca ? 8 : 4;
  for (let i = 0; i < costillas; i++) {
    const g = (i / costillas) * 2 * Math.PI;
    o.tubo([v(x + Math.cos(g) * r * 1.02, 0, z + Math.sin(g) * r * 1.02), v(x + Math.cos(g) * r * 1.02, corte, z + Math.sin(g) * r * 1.02)], 0.24, METAL, { lados: 3, pasos: 1, recto: true });
  }
  const k = r * 0.7;
  if (azar() < 0.5) {
    // El platillo de la lámina: cuello, mirador con ventanas y borde de luz.
    disco(o, x, alto, z, [[k * 0.4, 9.6], [k * 1.3, 8.9], [k * 2.05, 7.7], [k * 2.2, 7], [k * 2.12, 6.5], [k * 1.2, 5.2], [k * 0.7, 3.4], [k * 0.62, 1.4], [k, 0]]);
    anillo(o, x, alto + 7, z, k * 2.2, 0.2, HELADA);
    anillo(o, x, alto + 5.7, z, k * 1.55, 0.13, DORADA);
    fuste(o, x, z, [k * 1.32, k * 1.24], [alto + 8.8, alto + 10.6], semilla + 3, 2);
    disco(o, x, alto + 10.6, z, [[0, 2.2], [k * 0.5, 1.8], [k, 1], [k * 1.36, 0.1], [k * 1.3, 0]]);
    antena(o, x, alto + 12.6, z, 9 + azar() * 8);
    return;
  }
  // El capullo: pétalos de metal que se cierran sobre una luz.
  disco(o, x, alto, z, [[0, 8.6], [k * 0.3, 6.6], [k * 0.62, 3.4], [k * 0.7, 1.2], [k * 0.6, 0]], { tono: 0xffcf98, brillo: 1.3 });
  for (let i = 0; i < 6; i++) {
    const g = (i / 6) * 2 * Math.PI;
    o.tubo([[1, -0.5], [1.12, 2], [0.86, 5.6], [0.36, 8.6], [0.05, 11.4]].map(([a, h]) => v(x + Math.cos(g) * k * a, alto + h, z + Math.sin(g) * k * a)), (t) => 0.75 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) + 0.12, METAL, { lados: vuelta(6, 4), pasos: vuelta(12, 6) });
  }
  anillo(o, x, alto, z, k * 1.06, 0.18, HELADA);
  antena(o, x, alto + 10.6, z, 7 + azar() * 6);
}

/** Recta con el arco azul de la lámina: un tubo de luz que sube por la esquina, se curva arriba y cruza la fachada. */
function conArco(o: Obra, x: number, z: number, w: number, f: number, alto: number, semilla: number, azar: () => number) {
  bloque(o, [x - w / 2, x + w / 2], [0, alto], [z - f / 2, z + f / 2], semilla, 1.6);
  const h = alto + 8 + azar() * 10;
  bloque(o, [x - w * 0.34, x + w * 0.34], [alto, h], [z - f * 0.34, z + f * 0.34], semilla + 3, 1.2);
  terraza(o, x, alto, z, w, f);
  const s = azar() < 0.5 ? -1 : 1;
  for (const c of [-1, 1]) {
    const d = z + c * (f / 2 + 0.2);
    const [a, r] = [x + s * (w / 2 - 0.8), Math.min(4, w * 0.35)];
    o.tubo([v(a, alto * 0.3, d), v(a, alto * 0.7, d), v(a, alto - r - 1.5, d), v(a - s * r * 0.3, alto - r * 0.3 - 1.5, d), v(a - s * r, alto - 1.5, d), v(x - s * (w / 2 - 0.4), alto - 1.5, d)], 0.14, CELESTE, { lados: vuelta(5, 3), pasos: vuelta(24, 10) });
  }
  for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) pieza(o, [x + (a * w) / 2 - 0.4, x + (a * w) / 2 + 0.4], [0, alto + 1.4], [z + (b * f) / 2 - 0.4, z + (b * f) / 2 + 0.4], METAL);
  antena(o, x, h, z, 8 + azar() * 8);
}

/** Las torres, por fuera del circuito y también en medio. */
export function torres(o: Obra) {
  const azar = dado(77);
  const calle = Array.from({ length: 140 }, (_, i) => enCalle((i * LARGO) / 140));
  for (let x = -90; x <= 200; x += 21) {
    for (let z = -165; z <= 150; z += 21) {
      const [cx, cz] = [x + (azar() - 0.5) * 12, z + (azar() - 0.5) * 12];
      const cerca = Math.min(...calle.map((q) => Math.hypot(q.x - cx, q.z - cz)));
      if (cerca < SEPARA + 14 || cerca > 95 || Math.abs(cz - VIA.z) < 13) continue;
      deCerca = cerca < 48;
      const [w, f] = [8 + azar() * 7, 8 + azar() * 7];
      const alto = 45 + azar() ** 2 * 95 + Math.min(70, cerca) * 0.8;
      const [cual, suerte] = [Math.floor(azar() * 97), azar()];
      if (suerte < 0.36) escalonada(o, cx, cz, w * 1.1, f * 1.1, alto, cual, azar);
      else if (suerte < 0.7) redonda(o, cx, cz, (w + f) / 4, alto * 0.9, cual, azar);
      else conArco(o, cx, cz, w, f, alto, cual, azar);
    }
  }
}

/** El viaducto de arcos, al fondo de la primera recta, y su tren. */
export function viaducto(o: Obra) {
  const { z, alto, de, a } = VIA;
  o.caja('macizo', [de, a], [alto, alto + 1.2], [z - 2.4, z + 2.4], METAL);
  o.caja('macizo', [de, a], [alto + 1.25, alto + 1.4], [z + 2.3, z + 2.45], { tono: 0x9fdcff, brillo: 2 });
  const cada = 13;
  for (let x = de; x < a; x += cada) {
    const s = new THREE.Shape();
    const [m, r] = [x + cada / 2, cada / 2 - 1];
    s.moveTo(x, 0).lineTo(x + 1, 0).lineTo(x + 1, alto - 8).absellipse(m, alto - 8, r, 7, Math.PI, 0, true).lineTo(x + cada - 1, 0).lineTo(x + cada, 0).lineTo(x + cada, alto).lineTo(x, alto).lineTo(x, 0);
    o.alzado('macizo', s, [z - 1.2, z + 1.2], METAL, 10);
  }
}

export function crearTren(material: THREE.Material) {
  const tren = new THREE.Group();
  const [w, h] = [15, 3];
  for (let i = 0; i < 5; i++) {
    const vagon = new THREE.Mesh(new THREE.CapsuleGeometry(1.5, w - 3, 5, 12).rotateZ(Math.PI / 2).scale(1, h / 3, 0.9), material);
    vagon.position.x = i * (w + 0.4);
    tren.add(vagon);
  }
  tren.position.set(0, VIA.alto + 2.9, VIA.z);
  tren.name = 'ciudad-tren';
  return tren;
}
export function materialTren() {
  const m = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-tren' });
  const banda = smoothstep(0.55, 0.45, positionLocal.y.sub(0.25).abs());
  const ventana = smoothstep(0.42, 0.36, fract(positionLocal.x.div(1.5)).sub(0.5).abs());
  m.colorNode = mix(vec3(0.05, 0.07, 0.1), vec3(1.9, 2.1, 2.3), banda.mul(ventana)).add(vec3(0.1, 0.9, 1.4).mul(smoothstep(0.1, 0.03, positionLocal.y.add(0.8).abs())));
  return m;
}
/** Pasa cada tanto. */
export function moverTren(tren: THREE.Group, ahora: number) {
  tren.position.x = VIA.a + 20 - ((ahora * 22 + 210) % 560);
}

/** Lluvia ligera: rayas finas que caen alrededor de la cámara, movidas por la gráfica. */
export function crearLluvia() {
  const azar = dado(5);
  const [sitios, puntas] = [[] as number[], [] as number[]];
  for (let i = 0; i < CALIDAD.gotas; i++) {
    const [x, y, z, k] = [azar(), azar(), azar(), azar()];
    for (const [lado, punta] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) {
      sitios.push(x, y, z);
      puntas.push(lado, punta, k);
    }
  }
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.Float32BufferAttribute(sitios, 3));
  forma.setAttribute('punta', new THREE.Float32BufferAttribute(puntas, 3));
  const punta = attribute<'vec3'>('punta', 'vec3');
  const caja = vec3(22, 12, 22);
  const m = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-lluvia', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const cae = vec3(0.6, -9.5, 0.3).mul(relojLluvia.mul(punta.z.mul(0.35).add(0.85)));
  const semilla = attribute<'vec3'>('position', 'vec3');
  const sitio = fract(semilla.add(cae.sub(cameraPosition).div(caja))).sub(0.5).mul(caja).add(cameraPosition);
  const hacia = sitio.sub(cameraPosition);
  const canto = vec3(hacia.z.negate(), 0, hacia.x).normalize();
  const lejos = hacia.length();
  m.positionNode = sitio.add(canto.mul(punta.x).mul(lejos.mul(0.0004).add(0.0016)).mul(gotasQuietas.mul(1.4).add(1))).add(vec3(-0.02, 0.32, -0.01).mul(punta.y).mul(gotasQuietas.mul(-0.86).add(1)));
  m.colorNode = vec3(0.62, 0.72, 0.85);
  m.opacityNode = smoothstep(1.2, 3, lejos).mul(smoothstep(11, 7, lejos)).mul(gotasQuietas.mul(0.4).add(0.17)).mul(float(1).sub(punta.y.mul(0.7)));
  m.fog = false;
  const malla = new THREE.Mesh(forma, m);
  malla.frustumCulled = false;
  malla.name = 'ciudad-lluvia';
  return malla;
}

/** Vapor que sale de las rejillas. */
export function crearVapor(sitios: readonly THREE.Vector3[]) {
  const [pos, dat] = [[] as number[], [] as number[]];
  const azar = dado(9);
  for (const s of sitios) for (let i = 0; i < 9; i++) {
    const k = [azar(), azar()];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(s.x, s.y, s.z);
      dat.push(x, y, i / 9 + k[0] * 0.05, k[1]);
    }
  }
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  forma.setAttribute('soplo', new THREE.Float32BufferAttribute(dat, 4));
  const d = attribute<'vec4'>('soplo', 'vec4');
  const t = fract(d.z.add(time.mul(0.16)));
  const base = attribute<'vec3'>('position', 'vec3');
  const hacia = base.sub(cameraPosition);
  const canto = vec3(hacia.z.negate(), 0, hacia.x).normalize();
  const tam = t.mul(0.75).add(0.16);
  const m = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-vapor', transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.positionNode = base.add(vec3(t.mul(0.35).add(d.w.sub(0.5).mul(t).mul(0.8)), t.mul(1.7), d.w.sub(0.5).mul(0.4))).add(canto.mul(d.x.mul(tam))).add(vec3(0, 1, 0).mul(d.y.mul(tam)));
  m.colorNode = vec3(0.36, 0.38, 0.42);
  m.opacityNode = smoothstep(1, 0, d.xy.length()).pow(1.6).mul(smoothstep(0, 0.15, t)).mul(t.oneMinus()).mul(0.34);
  const malla = new THREE.Mesh(forma, m);
  malla.frustumCulled = false;
  malla.name = 'ciudad-vapor';
  return malla;
}

/** El halo de las luces en la lluvia: una mancha suave que siempre mira a la cámara. */
export function crearHalos(focos: readonly Foco[]) {
  const [pos, dat, tonos] = [[] as number[], [] as number[], [] as number[]];
  for (const { sitio, tono, fuerza, halo } of focos) {
    if (!halo) continue;
    const tam = 0.35 + Math.sqrt(fuerza) * 0.42;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(sitio.x, sitio.y + (fuerza > 20 ? 0.7 : 0), sitio.z);
      dat.push(x, y, tam);
      tonos.push(tono.r, tono.g, tono.b);
    }
  }
  const forma = new THREE.BufferGeometry();
  forma.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  forma.setAttribute('halo', new THREE.Float32BufferAttribute(dat, 3));
  forma.setAttribute('tono', new THREE.Float32BufferAttribute(tonos, 3));
  const m = new THREE.MeshBasicNodeMaterial({ name: 'ciudad-halo', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const h = attribute<'vec3'>('halo', 'vec3');
  const base = attribute<'vec3'>('position', 'vec3');
  const hacia = cameraPosition.sub(base);
  const frente = hacia.normalize();
  const derecha = vec3(frente.z, 0, frente.x.negate()).normalize();
  const subida = frente.cross(derecha);
  // Un poco hacia la cámara, para que no lo corte la pared.
  m.positionNode = base.add(frente.mul(0.35)).add(derecha.mul(h.x.mul(h.z))).add(subida.mul(h.y.mul(h.z)));
  const r = h.xy.length();
  m.colorNode = attribute<'vec3'>('tono', 'vec3').mul(smoothstep(1, 0, r).pow(2.6)).mul(0.2).mul(smoothstep(1, 5, hacia.length())).mul(smoothstep(70, 25, hacia.length()));
  m.fog = false;
  const malla = new THREE.Mesh(forma, m);
  malla.frustumCulled = false;
  malla.name = 'ciudad-halos';
  return malla;
}
