/** Lo de lejos: el cielo, la bruma, las torres, el viaducto con su tren y la lluvia. */
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, color, exp, float, fog, fract, mix, mx_noise_float, normalWorldGeometry, positionLocal, positionWorld, smoothstep, step, time, vec2, vec3 } from 'three/tsl';
import { enCalle, LARGO } from '../calle';
import { CALIDAD } from './calidad';
import { METAL, pasarela, rascacielos, type Corona } from './torres';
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
const vuelta = (n: number, minimo: number) => (deCerca ? trozos(n, minimo) : minimo);

/** Cuerpo redondo con ventanas: la imagen se mide en metros, igual que en los rectos. */
function fuste(o: Obra, x: number, z: number, [abajo, arriba]: readonly [number, number], [y0, y1]: readonly [number, number], semilla: number, brillo: number, bano = 0) {
  const forma = new THREE.CylinderGeometry(arriba, abajo, y1 - y0, vuelta(40, 24), 1, true);
  const { uv } = forma.attributes;
  const contorno = Math.round((2 * Math.PI * abajo) / 1.65) * 1.65;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * contorno, uv.getY(i) * (y1 - y0));
  o.poner('torre', forma.translate(x, (y0 + y1) / 2, z), { tono: 0x252b34, aspero: (semilla % 97) / 97, brillo, metal: bano });
}
const anillo = (o: Obra, x: number, y: number, z: number, r: number, grueso: number, acabado: Acabado) => o.poner('macizo', new THREE.TorusGeometry(r, grueso, 4, vuelta(72, 40)).rotateX(Math.PI / 2).translate(x, y, z), acabado);
const disco = (o: Obra, x: number, y: number, z: number, perfil: readonly (readonly [number, number])[], acabado: Acabado = METAL) => o.poner('macizo', new THREE.LatheGeometry([...perfil].reverse().map(([r, h]) => new THREE.Vector2(r, h)), vuelta(48, 28)).translate(x, y, z), acabado);

/** Antena con sus aros y la luz roja de aviso. */
function antena(o: Obra, x: number, y: number, z: number, alto: number) {
  disco(o, x, y, z, [[0.02, alto], [0.09, alto * 0.62], [0.16, alto * 0.6], [0.16, alto * 0.56], [0.13, alto * 0.54], [0.28, alto * 0.1], [0.6, 0]]);
  if (deCerca && !BASTO) for (const f of [0.34, 0.46]) anillo(o, x, y + alto * f, z, 0.55 - f * 0.5, 0.07, METAL);
  o.poner('macizo', new THREE.OctahedronGeometry(0.22).translate(x, y + alto, z), { tono: 0xff4030, brillo: 4 });
}

/** Redonda, con aros de luz y, arriba, el platillo con mirador de la lámina: cuello, ventanas y borde de luz. */
function platillo(o: Obra, x: number, z: number, r: number, alto: number, corte: number, aguja: number, semilla: number) {
  fuste(o, x, z, [r, r], [0, corte], semilla, 1.5);
  fuste(o, x, z, [r * 0.78, r * 0.7], [corte, alto], semilla + 7, 1.4, 0.45);
  disco(o, x, corte, z, [[r * 0.7, 1.6], [r * 1.04, 1.2], [r * 1.1, 0.7], [r * 1.1, 0.1], [r, -0.6]]);
  anillo(o, x, corte - 0.75, z, r * 1.04, 0.14, HELADA);
  const costillas = deCerca ? 12 : 8;
  for (let i = 0; i < costillas; i++) {
    const g = (i / costillas) * 2 * Math.PI;
    const en = (k: number, y: number) => v(x + Math.cos(g) * r * k, y, z + Math.sin(g) * r * k);
    o.tubo([en(1.02, 0), en(1.02, corte)], 0.24, METAL, { lados: 3, pasos: 1, recto: true });
    o.tubo([en(0.8, corte), en(0.72, alto)], 0.2, METAL, { lados: 3, pasos: 1, recto: true });
  }
  const k = r * 0.7;
  disco(o, x, alto, z, [[k * 0.4, 9.6], [k * 1.3, 8.9], [k * 2.05, 7.7], [k * 2.2, 7], [k * 2.12, 6.5], [k * 1.2, 5.2], [k * 0.7, 3.4], [k * 0.62, 1.4], [k, 0]]);
  // Nervios por debajo, que lo sujetan como un cáliz.
  for (let i = 0; i < costillas; i++) {
    const g = (i / costillas) * 2 * Math.PI;
    o.tubo([[1.04, -3], [0.78, 1.4], [0.9, 3.4], [1.35, 5], [2.16, 6.5]].map(([a, h]) => v(x + Math.cos(g) * k * a, alto + h, z + Math.sin(g) * k * a)), 0.17, METAL, { lados: 3, pasos: vuelta(10, 6) });
  }
  anillo(o, x, alto + 7, z, k * 2.2, 0.2, HELADA);
  anillo(o, x, alto + 5.7, z, k * 1.55, 0.13, DORADA);
  fuste(o, x, z, [k * 1.32, k * 1.24], [alto + 8.8, alto + 10.6], semilla + 3, 2, 0.9);
  disco(o, x, alto + 10.6, z, [[0, 2.2], [k * 0.5, 1.8], [k, 1], [k * 1.36, 0.1], [k * 1.3, 0]]);
  antena(o, x, alto + 12.6, z, 9 + aguja * 8);
}

/** Las torres, por fuera del circuito y también en medio. */
export function torres(o: Obra) {
  const azar = dado(77);
  const calle = Array.from({ length: 140 }, (_, i) => enCalle((i * LARGO) / 140));
  const altas: { c: readonly [number, number]; alto: number; cual: number }[] = [];
  let turno = 0;
  for (let x = -90; x <= 200; x += 21) {
    for (let z = -165; z <= 150; z += 21) {
      const [cx, cz] = [x + (azar() - 0.5) * 12, z + (azar() - 0.5) * 12];
      const cerca = Math.min(...calle.map((q) => Math.hypot(q.x - cx, q.z - cz)));
      if (cerca < SEPARA + 14 || cerca > 95 || Math.abs(cz - VIA.z) < 13) continue;
      deCerca = cerca < 48;
      const [w, f] = [8 + azar() * 7, 8 + azar() * 7];
      const alto = 45 + azar() ** 2 * 95 + Math.min(70, cerca) * 0.8;
      const [cual, suerte] = [Math.floor(azar() * 97), azar()];
      // Tres tiradas o una, según la torre: así las demás se quedan donde estaban.
      const [a, b, c] = suerte < 0.36 ? [azar(), 0, 0] : [azar(), azar(), azar()];
      if (suerte >= 0.36 && suerte < 0.7 && b < 0.4) platillo(o, cx, cz, (w + f) / 4, alto * 0.9, alto * 0.9 * (0.55 + a * 0.2), c, cual);
      else {
        // Por turno, que dos vecinas no lleven la misma corona. Miden lo de antes, con corona y todo.
        const corona = (['abanico', 'lirio', 'aguja', 'cupula', 'hombro', 'aguja', 'lirio'] as Corona[])[turno++ % 7];
        rascacielos(o, { c: [cx, cz], r: [w * 0.55, f * 0.55], y: [0, alto * 0.9], corona, semilla: cual, cerca: deCerca, azul: cual % 4 === 0 });
      }
      altas.push({ c: [cx, cz], alto: alto * 0.9, cual });
    }
  }
  // Pasarelas entre vecinas: primero, las de las torres más altas, que asoman por encima de los tejados.
  const parejas = altas.flatMap((p, i) => altas.slice(i + 1).map((q) => ({ p, q, alto: Math.min(p.alto, q.alto), l: Math.hypot(p.c[0] - q.c[0], p.c[1] - q.c[1]) }))).filter(({ l }) => l < 26);
  for (const { p, q, alto } of parejas.sort((a, b) => b.alto - a.alto).slice(0, PASARELAS)) pasarela(o, p.c, q.c, alto * (0.36 + (p.cual % 5) * 0.05), p.cual);
}
const PASARELAS = 12;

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

/** El halo de las luces en la lluvia: una mancha suave que siempre mira a la cámara. Las `brumas` son lo mismo, enormes y lejos. */
export function crearHalos(focos: readonly Foco[], brumas: readonly { sitio: THREE.Vector3; tam: number; tono: THREE.Color }[] = []) {
  const [pos, dat, tonos] = [[] as number[], [] as number[], [] as number[]];
  const luces = focos.filter((f) => f.halo).map(({ sitio, tono, fuerza }) => ({ sitio, tono, tam: 0.35 + Math.sqrt(fuerza) * 0.42, sube: fuerza > 20 ? 0.7 : 0 }));
  for (const { sitio, tono, tam, sube } of [...luces, ...brumas.map((b) => ({ ...b, sube: 0 }))]) {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(sitio.x, sitio.y + sube, sitio.z);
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
  m.colorNode = attribute<'vec3'>('tono', 'vec3').mul(smoothstep(1, 0, r).pow(2.6)).mul(0.2).mul(smoothstep(1, 5, hacia.length())).mul(smoothstep(70, 25, hacia.length()).max(step(10, h.z)));
  m.fog = false;
  const malla = new THREE.Mesh(forma, m);
  malla.frustumCulled = false;
  malla.name = 'ciudad-halos';
  return malla;
}
