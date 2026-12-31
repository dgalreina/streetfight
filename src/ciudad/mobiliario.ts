/** Farolas, bancos, bolardos, maceteros y árboles (láminas d3 y d6). Se construyen alrededor del origen y se colocan con `en`. */
import * as THREE from 'three/webgpu';
import { ligera } from './calidad';
import { CALIDA, ORO, redondo } from './fachadas';
import { PLANTAS } from './materiales';
import { dado, recortar, v, type Acabado, type Obra } from './obra';
import { BASTO, bola, BRONCE, conFinura, curvo, hojaViva, HIERRO, latigo, lirio, NACAR, PAVON, rizo, torno, trozos } from './rico';
import { METAL } from './torres';

const CALOR = 0xffd09e;
const HORMIGON: Acabado = { tono: 0x54565c, metal: 0.25, aspero: 0.3 };
const PULIDO: Acabado = { ...PAVON, tono: 0x6d737c, aspero: 0.15 };
const CORTEZA: Acabado = { tono: 0x35291f, aspero: 0.85 };

/** Construye con el origen en ese sitio y girado. */
export function en(o: Obra, x: number, y: number, z: number, giro: number, hacer: () => void) {
  const antes = o.marco;
  const [s, c] = [Math.sin(giro), Math.cos(giro)];
  o.marco = (u, h, d, sale) => sale.set(x + u * c + d * s, y + h, z - u * s + d * c);
  hacer();
  o.marco = antes;
}

/** Una vaina de metal cortada al bies, con el filo de oro: por delante se abre. */
function vaina(o: Obra, r: number, y0: number, alto: (g: number) => number) {
  const forma = new THREE.CylinderGeometry(1, 1, 1, trozos(32, 14), trozos(6, 3), true);
  const { position } = forma.attributes;
  for (let i = 0; i < position.count; i++) {
    const g = Math.atan2(position.getX(i), position.getZ(i));
    const y = y0 + (alto(g) - y0) * (position.getY(i) + 0.5);
    position.setXYZ(i, Math.sin(g) * r, y, Math.cos(g) * r);
  }
  forma.computeVertexNormals();
  o.poner('macizo', forma, PULIDO);
  o.tubo(Array.from({ length: 24 }, (_, i, g = (i / 24) * 2 * Math.PI) => v(Math.sin(g) * r, alto(g), Math.cos(g) * r)), 0.008, ORO, { lados: 5, pasos: 48, cerrado: true });
}

/** Un ramo de bronce en relieve: tallo, dos látigos, hojas y un lirio. `pone` lo pega a su pared; `alto`, lo que mide. */
function ramo(o: Obra, pone: (a: number, b: number) => THREE.Vector3, alto: number) {
  const cara = pone(0.01, 0).sub(pone(0, 0)).cross(pone(0, 0.01).sub(pone(0, 0))).normalize();
  const rumbo = (a: number, b: number) => pone(a, b).sub(pone(0, 0)).addScaledVector(cara, 0.15 * Math.hypot(a, b));
  o.tubo([pone(0, 0), pone(0.01, alto * 0.35), pone(0, alto * 0.7)], 0.01, BRONCE, { lados: 5, pasos: 6 });
  for (const s of [-1, 1]) {
    rizo(o, latigo([0, 0], 1.1, alto * 0.95, -1.2 / alto, -8 / alto, 12).map(([a, b]) => [s * a, b] as const), 0.01, BRONCE, pone, 5);
    if (!BASTO) rizo(o, latigo([0, alto * 0.1], 0.3, alto * 0.62, 1.5 / alto, 13 / alto, 10).map(([a, b]) => [s * a, b] as const), 0.008, ORO, pone, 4);
    hojaViva(o, pone(s * 0.01, alto * 0.3), rumbo(s * 0.8, 1), cara, alto * 0.42, alto * 0.15, s > 0 ? NACAR : BRONCE, 0.6);
  }
  lirio(o, pone(0, alto * 0.72).addScaledVector(cara, 0.015), cara.clone().add(v(0, 0.3, 0)), alto * 0.22);
}

export const bolardo = (o: Obra) => conFinura(o, () => {
  torno(o, [[0, 0.1], [0.17, 0.1], [0.185, 0.085], [0.185, 0.06], [0.21, 0.05], [0.215, 0.03], [0.21, 0]], PULIDO, v(0, 0, 0), 32);
  torno(o, [[0.187, 0.088], [0.194, 0.078], [0.187, 0.066]], ORO, v(0, 0, 0), 32);
  vaina(o, 0.132, 0.1, (g) => 0.5 - 0.13 * Math.cos(g - 0.6));
  torno(o, [[0.1, 1.02], [0.1, 0.32]], { ...CALIDA, brillo: 4.4 }, v(0, 0, 0), 20);
  for (let i = 0; i < 4; i++) {
    const g = 0.4 + (i / 4) * 2 * Math.PI;
    o.tubo([v(Math.cos(g) * 0.115, 0.4, Math.sin(g) * 0.115), v(Math.cos(g) * 0.115, 1.04, Math.sin(g) * 0.115)], 0.013, i % 2 ? PULIDO : ORO, { lados: 6, pasos: 1, recto: true });
  }
  torno(o, [[0, 1.2], [0.012, 1.18], [0.025, 1.155], [0.012, 1.135], ...curvo([0.03, 1.13], [0.115, 1.09], 0.014, 4), [0.135, 1.08], [0.135, 1.04], [0.128, 1.03], [0.128, 1.0], [0.1, 0.99]], PULIDO, v(0, 0, 0), 28);
  for (const y of [1.06, 1.0]) torno(o, [[0.137, y + 0.008], [0.143, y], [0.137, y - 0.008]], ORO, v(0, 0, 0), 28);
  o.foco(0, 0.75, 0, CALOR, 3.4, true);
  o.tope(0, 0, 0.17, 1.13);
});

export const banco = (o: Obra) => conFinura(o, () => {
  const curva = new THREE.CatmullRomCurve3([v(0, 0.44, 0.37), v(0, 0.462, 0.3), v(0, 0.445, 0.08), v(0, 0.47, -0.12), v(0, 0.64, -0.25), v(0, 0.86, -0.34), v(0, 0.93, -0.4)]);
  const listones = BASTO ? 13 : 19;
  for (let i = 0; i < listones; i++) {
    const [q, t] = [curva.getPoint(i / (listones - 1)), curva.getTangent(i / (listones - 1))];
    const forma = new THREE.BoxGeometry(2.12, 0.02, BASTO ? 0.056 : 0.042).rotateX(-Math.atan2(t.y, t.z)).translate(0, q.y, q.z);
    o.poner('macizo', forma, i === 0 || i === listones - 1 ? BRONCE : { tono: i % 2 ? 0x3d291b : 0x483222, aspero: 0.24 });
  }
  // Por debajo, dos pletinas que siguen la curva y un pie de hierro en medio.
  for (const x of [-0.52, 0.52]) o.tubo(curva.getPoints(8).map((q) => v(x, q.y - 0.022, q.z - 0.012)), 0.014, HIERRO, { lados: 5, pasos: 16 });
  const lado = (a: number, b: number) => v(0, b, a);
  for (const s of [-1, 1]) rizo(o, latigo([0, 0.02], Math.PI / 2 - s * 0.75, 0.62, s * 0.6, -s * 6, 12), 0.02, HIERRO, lado, 6);
  hojaViva(o, v(0, 0.12, 0.03), v(0, 1, 0.5), v(0, 0, 1), 0.28, 0.1, BRONCE, 0.8);
  for (const s of [-1, 1]) {
    // El costado: una cinta gruesa de metal que sube, hace el brazo y se enrosca arriba; dentro, hormigón con su luz.
    const contorno = new THREE.CatmullRomCurve3([[0.3, 0], [0.41, 0.3], [0.45, 0.55], [0.38, 0.66], [0.16, 0.665], [-0.06, 0.7], [-0.2, 0.84], [-0.3, 0.98], [-0.4, 0.99], [-0.42, 0.9], [-0.3, 0.6], [-0.2, 0.3], [-0.14, 0]].map(([z, y]) => v(0, y, z)));
    const borde = contorno.getPoints(trozos(56, 26));
    const dibujo = (k: number) => new THREE.Shape(borde.map((q) => new THREE.Vector2(0.06 + (q.z - 0.06) * k, 0.4 + (q.y - 0.4) * k)));
    const deLado = (x: number) => new THREE.Matrix4().makeBasis(v(0, 0, 1), v(0, 1, 0), v(1, 0, 0)).setPosition(x, 0, 0);
    const cinta = new THREE.Shape(borde.map((q) => new THREE.Vector2(q.z, q.y)));
    cinta.holes.push(new THREE.Path(dibujo(0.86).getPoints().reverse()));
    o.poner('macizo', new THREE.ExtrudeGeometry(cinta, { depth: 0.13, bevelEnabled: !BASTO, bevelSize: 0.01, bevelThickness: 0.012, bevelSegments: 2 }), PULIDO, deLado(s * 1.12 - 0.065));
    o.poner('macizo', new THREE.ExtrudeGeometry(dibujo(0.88), { depth: 0.07, bevelEnabled: false }), HORMIGON, deLado(s * 1.12 - 0.035));
    for (const x of [-0.079, 0.079]) o.tubo(borde.map((q) => v(s * 1.12 + x, q.y, q.z)), 0.009, ORO, { lados: 5, pasos: 70 });
    const x = s * 1.12 + s * 0.045;
    o.caja('macizo', [x - 0.014, x + 0.014], [0.04, 0.6], [0.0, 0.028], { ...CALIDA, brillo: 3.8 });
    ramo(o, (a, b) => v(x, 0.1 + b, 0.24 + a * s * -0.6), 0.36);
    bola(o, v(s * 1.12, 0.6, 0.42), 0.03, ORO, 'macizo', 8);
  }
  o.foco(0, 0.25, 0.5, CALOR, 0.8);
  // Al asiento se sube uno; el respaldo, aparte.
  o.topeCaja([-1.2, 1.2], [-0.42, 0.42], 0.47);
  o.topeCaja([-1.2, 1.2], [-0.42, -0.24], 0.95);
});

/** Una planta recortada, siempre derecha y mirando a `giro`. */
export function recorte(o: Obra, trozo: readonly number[], ancho: number, alto: number, sitio: THREE.Vector3, giro: number, tumba = 0, tono = 0xffffff) {
  const forma = new THREE.PlaneGeometry(ancho, alto);
  recortar(forma, trozo);
  forma.translate(0, alto / 2, 0);
  o.poner('hojas', forma, { tono }, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tumba, giro, 0, 'YXZ')).setPosition(sitio));
}

/** Una hoja con volumen, de un metro: se dobla por el nervio y se vence en la punta. Solo en el PC. */
function formaHoja(cae = 1.1) {
  const [L, A] = [5, 2];
  const forma = new THREE.PlaneGeometry(1, 1, A, L);
  const { position } = forma.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, t] = [position.getX(i), position.getY(i) + 0.5];
    const w = Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.03) ** 0.8);
    position.setXYZ(i, x * w, Math.sin(t * cae) / cae, (1 - Math.cos(t * cae)) / cae + Math.abs(x) * w * 0.22);
  }
  forma.computeVertexNormals();
  return forma;
}
export const formasBrotes = () => ({
  hoja: formaHoja(),
  petalo: new THREE.CircleGeometry(0.5, 6).translate(0, 0.5, 0) as THREE.BufferGeometry,
  boton: new THREE.SphereGeometry(1, 5, 4) as THREE.BufferGeometry,
});

const VERDES = [0x2a5524, 0x3c6b2c, 0x1f4522, 0x55803a];
const girar = (x: number, y: number, z: number) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const hojita = (o: Obra, giro: THREE.Matrix4, sitio: THREE.Vector3, largo: number, ancho: number, tono: number) => o.brote('hoja', giro.scale(v(ancho, largo, largo)).setPosition(sitio), tono);

function mataReal(o: Obra, r: number, alto: number, y: number, cuantas: number, azar: () => number, grande = 1) {
  for (let i = 0; i < cuantas; i++) {
    const [g, k] = [azar() * 2 * Math.PI, Math.sqrt(azar())];
    const largo = (0.24 + azar() * 0.22) * grande * (1.15 - k * 0.3);
    const sitio = v(Math.sin(g) * k * r * 0.72, y + (1 - k * k) * alto * 0.5 * azar(), Math.cos(g) * k * r * 0.72);
    hojita(o, girar(0.25 + k * 0.95 + azar() * 0.3, g, (azar() - 0.5) * 0.5), sitio, largo, largo * (0.36 + azar() * 0.14), VERDES[Math.floor(azar() * 4)]);
  }
}

function florReal(o: Obra, x: number, y: number, z: number, r: number, tono: number, azar: () => number, mira = v(x, 0.7 * Math.hypot(x, z) + 0.2, z)) {
  const base = new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), mira.clone().normalize()), v(1, 1, 1));
  const vuelta = azar() * 6;
  for (let i = 0; i < 5; i++) o.brote('petalo', base.clone().multiply(girar(1.15, vuelta + (i / 5) * 2 * Math.PI, 0).scale(v(r * 0.62, r, r))), tono);
  o.brote('boton', base.scale(v(r * 0.16, r * 0.16, r * 0.16)), 0xe0b040);
}

/** Macetero redondo de hormigón pulido: duelas, molduras, sus rayas de luz y, entre ellas, un ramo de bronce. */
export function macetero(o: Obra, r: number, alto: number, semilla: number, planta: 'flores' | 'mata' | 'bajo' = 'flores') {
  const azar = dado(semilla);
  conFinura(o, () => {
    torno(o, [[0, alto - 0.08], [r - 0.07, alto - 0.08], [r - 0.06, alto - 0.01], [r - 0.04, alto], [r + 0.012, alto], ...curvo([r + 0.022, alto - 0.012], [r + 0.022, alto - 0.05], 0.012, 4), [r, alto - 0.065], [r, 0.09]], HORMIGON, v(0, 0, 0), 44);
    torno(o, [[r + 0.004, alto - 0.075], [r + 0.012, alto - 0.085], [r + 0.004, alto - 0.095]], ORO, v(0, 0, 0), 44);
    torno(o, [[r, 0.1], ...curvo([r + 0.012, 0.095], [r + 0.03, 0.05], 0.012, 4), [r + 0.03, 0.03]], PULIDO, v(0, 0, 0), 44);
    torno(o, [[r + 0.022, 0.03], [r + 0.03, 0.018], [r + 0.022, 0]], { ...ORO, brillo: 0.9 }, v(0, 0, 0), 44);
    const duelas = Math.round(r * (BASTO ? 16 : 30));
    for (let i = 0; i < duelas; i++) {
      const g = ((i + 0.5) / duelas) * 2 * Math.PI;
      en2(o, Math.sin(g) * r, Math.cos(g) * r, g, () => o.caja('macizo', [-0.004, 0.004], [0.1, alto - 0.1], [-0.01, 0.002], { tono: 0x2a2b2e, aspero: 0.8 }));
    }
  });
  for (let i = 0; i < 4; i++) {
    const g = Math.PI / 4 + (i / 4) * 2 * Math.PI;
    en2(o, Math.sin(g) * r, Math.cos(g) * r, g, () => {
      o.caja('macizo', [-0.018, 0.018], [0.1, alto - 0.1], [-0.01, 0.012], CALIDA);
      for (const s of [-1, 1]) o.caja('macizo', [s * 0.03 - 0.006, s * 0.03 + 0.006], [0.1, alto - 0.1], [-0.01, 0.014], ORO);
    });
    o.foco(Math.sin(g) * (r + 0.35), 0.3, Math.cos(g) * (r + 0.35), CALOR, 1);
    const h = g + Math.PI / 4;
    conFinura(o, () => ramo(o, (a, b) => v(Math.sin(h + a / r) * (r + 0.008), 0.14 + b, Math.cos(h + a / r) * (r + 0.008)), Math.min(alto - 0.3, r * 0.95)));
  }
  plantar(o, r, alto - 0.06, azar, planta);
  o.tope(0, 0, r, alto, { r: r * 1.3 + 0.5, y0: 0, y1: alto + 1.25 });
}

function en2(o: Obra, x: number, z: number, giro: number, hacer: () => void) {
  const antes = o.marco;
  const [s, c] = [Math.sin(giro), Math.cos(giro)];
  o.marco = (u, h, d, sale) => antes(x + u * c + d * s, h, z - u * s + d * c, sale);
  hacer();
  o.marco = antes;
}

function plantar(o: Obra, r: number, y: number, azar: () => number, cual: 'flores' | 'mata' | 'bajo') {
  {
    const [trozo, w, h] = cual === 'mata' ? [PLANTAS.mata, r * 2.3, r * 1.5] : cual === 'bajo' ? [PLANTAS.mata, r * 2, r * 0.7] : [PLANTAS.hojas, r * 2.2, r * 1.0];
    for (let i = 0; i < 3; i++) recorte(o, trozo, w, h, v(0, y, 0), (i / 3) * Math.PI + azar(), 0);
    if (cual === 'flores') for (let i = 0; i < 6; i++) {
      const g = (i / 6) * 2 * Math.PI;
      recorte(o, PLANTAS.flores, r * 1.15, r * 0.96, v(Math.sin(g) * r * 0.86, y - r * 0.36, Math.cos(g) * r * 0.86), g, 0);
    }
  }
  if (ligera) return;
  // En el PC, además, hojas y flores de verdad por fuera.
  const n = Math.round(r * r * (cual === 'bajo' ? 90 : 150));
  mataReal(o, r, cual === 'mata' ? r * 1.9 : r * 1.1, y, n, azar, cual === 'bajo' ? 0.5 : Math.min(1.25, r * 1.15));
  // Las flores, por el borde, y alguna rama que cuelga.
  const blancas = Math.round(r * (cual === 'mata' ? 7 : 24));
  for (let i = 0; i < blancas; i++) {
    const [g, k] = [azar() * 2 * Math.PI, 0.55 + azar() * 0.5];
    florReal(o, Math.sin(g) * r * k, y + 0.1 + (1.1 - k) * r * 0.55 + azar() * 0.08, Math.cos(g) * r * k, 0.055 + azar() * 0.03, 0xf1ecf5, azar);
  }
  if (cual !== 'flores') return;
  for (let i = 0; i < 9; i++) {
    const [g, largo] = [azar() * 2 * Math.PI, 0.25 + azar() * 0.4];
    const [s, c] = [Math.sin(g), Math.cos(g)];
    const R = r + 0.05;
    o.tubo([v(s * r * 0.8, y + 0.08, c * r * 0.8), v(s * R, y + 0.1, c * R), v(s * (R + 0.04), y - largo * 0.5, c * (R + 0.04)), v(s * (R + 0.02), y - largo, c * (R + 0.02))], 0.007, { tono: 0x2f5420 }, { lados: 3, pasos: 8 });
    for (let k = 0; k < 9; k++) {
      const h = y + 0.05 - (largo * (k + 0.5)) / 9;
      hojita(o, girar(1.9 + azar() * 0.6, g + (azar() - 0.5) * 1.6, 0), v(s * (R + 0.04), h, c * (R + 0.04)), 0.1, 0.06, VERDES[1 + (k % 3)]);
      if (k % 3 === 1) florReal(o, s * (R + 0.07), h, c * (R + 0.07), 0.045, 0xf1ecf5, azar, v(s, 0.2, c));
    }
  }
}

/** Una rama con corteza: surcos que suben torciéndose, más ancha donde nace. */
function rama(o: Obra, puntos: readonly THREE.Vector3[], de: number, a: number, nivel: number) {
  const lados = BASTO ? [7, 5, 3, 3][nivel] : [14, 9, 6, 4][nivel];
  const pasos = BASTO ? [8, 5, 3, 2][nivel] : [18, 11, 6, 4][nivel];
  const forma = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...puntos], false, 'centripetal'), pasos, 1, lados);
  const { position, normal } = forma.attributes;
  const [p, n] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i++) {
    const [t, g] = [Math.floor(i / (lados + 1)) / pasos, ((i % (lados + 1)) / lados) * 2 * Math.PI];
    const surco = nivel < 2 ? 1 + 0.13 * Math.sin(g * 3 + t * 4) + 0.07 * Math.sin(g * 5 - t * 7) : 1;
    const r = (de + (a - de) * t) * surco * (1 + (nivel ? 0.25 : 0.75) * Math.exp(-t * 9));
    p.fromBufferAttribute(position, i).addScaledVector(n.fromBufferAttribute(normal, i), r - 1);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  forma.computeVertexNormals();
  o.poner('macizo', forma, nivel > 1 ? { ...CORTEZA, tono: 0x2b211a } : CORTEZA);
}

/** Un árbol en su macetero: tronco con corteza, ramas que nacen a lo largo de otras y hojas o flores solo en las ramitas, para que se vea el aire entre medias. */
export function arbol(o: Obra, rosa: boolean, semilla: number) {
  const azar = dado(semilla);
  macetero(o, 0.62, 0.72, semilla + 1, 'bajo');
  const ramitas: THREE.CatmullRomCurve3[] = [];
  const hijas = rosa ? [4, 5, 4] : [5, 4, 4];
  const crecer = (de: THREE.Vector3, hacia: THREE.Vector3, largo: number, grueso: number, nivel: number) => {
    const puntos = [de];
    const va = hacia.clone();
    for (let i = 0; i < 4; i++) {
      va.add(v(azar() - 0.5, (azar() - 0.5) * 0.5 + (nivel && !rosa ? 0.1 : 0), azar() - 0.5).multiplyScalar(nivel ? 0.5 : rosa ? 0.55 : 0.22)).normalize();
      puntos.push(puntos[i].clone().addScaledVector(va, largo / 4));
    }
    rama(o, puntos, grueso, grueso * 0.55, nivel);
    const curva = new THREE.CatmullRomCurve3(puntos, false, 'centripetal');
    if (nivel > 1) ramitas.push(curva);
    if (nivel === 3) return;
    const n = hijas[nivel];
    const vuelta = azar() * 6.28;
    for (let i = 0; i < n; i++) {
      // Del tronco salen casi juntas, arriba; de las demás, repartidas.
      const t = nivel ? 0.35 + (0.65 * (i + 1)) / n : 0.8 + (0.2 * (i + 1)) / n;
      const g = vuelta + i * 2.4;
      const abre = rosa ? 1.15 : 1.05;
      const nace = curva.getPoint(t);
      const sigue = curva.getTangent(t).add(v(Math.cos(g) * abre, rosa ? 0.12 : 0.3, Math.sin(g) * abre)).normalize();
      // Hacia la pared, menos.
      if (sigue.z < 0) sigue.z *= 0.45;
      crecer(nace, sigue.normalize(), largo * (nivel ? 0.62 : rosa ? 0.95 : 0.6) * (0.85 + azar() * 0.3), grueso * (nivel ? 0.5 : 0.55), nivel + 1);
    }
  };
  o.tope(0, 0, 0.13, rosa ? 1.8 : 2.4, { r: rosa ? 1.6 : 1.35, y0: 1.6, y1: 4.6 });
  conFinura(o, () => crecer(v(0, 0.62, 0), v(rosa ? 0.25 : 0.05, 1, 0.05).normalize(), rosa ? 0.85 : 1.75, rosa ? 0.1 : 0.07, 0));
  const alto = Math.max(...ramitas.map((c) => c.getPoint(1).y));
  const centro = v(0, alto - (rosa ? 0.7 : 0.9), 0);
  for (const c of ramitas) {
    for (const t of ligera ? [0.75] : [0.45, 1]) {
      const p = c.getPoint(t);
      // Lo de dentro de la copa, en sombra.
      const luz = Math.min(1, 0.45 + p.distanceTo(centro) * 0.5);
      const tam = (rosa ? 0.34 : 0.32) * (0.75 + azar() * 0.5) * (ligera ? 1.35 : 1);
      const forma = new THREE.PlaneGeometry(tam, tam);
      recortar(forma, PLANTAS[rosa ? 'rosa' : 'verde'][Math.floor(azar() * 4)]);
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((azar() - 0.5) * 1.8, azar() * 6.28, azar() * 6.28)).setPosition(p.x, p.y, p.z);
      o.poner('hojas', forma, { tono: new THREE.Color(rosa ? 0xffffff : 0xcfe0c0).multiplyScalar(luz).getHex() }, m);
    }
    if (ligera) continue;
    // De cerca, hojas y flores de una en una a lo largo de la ramita.
    for (let i = 0; i < 6; i++) {
      const q = c.getPoint(0.25 + (0.75 * (i + azar())) / 6).add(v(azar() - 0.5, azar() - 0.4, azar() - 0.5).multiplyScalar(0.14));
      if (rosa && i % 3 !== 2) florReal(o, q.x, q.y, q.z, 0.045 + azar() * 0.02, [0xf3a8c4, 0xf8c6d8, 0xe88ab0][Math.floor(azar() * 3)], azar, v(azar() - 0.5, azar() * 0.6, azar() - 0.5));
      else hojita(o, girar(azar() * 2, azar() * 6.28, 0), q, 0.15, 0.065, VERDES[Math.floor(azar() * 4)]);
    }
  }
}

/** Jardinera del tamaño de un escondite: por lo que tapa y por dónde se salta, igual que el murete o la caja a los que sustituye. */
export function jardinera(o: Obra, ancho: number, alto: number, fondo: number, semilla: number, sencilla = ligera) {
  const azar = dado(semilla);
  const r = Math.min(0.24, fondo / 2 - 0.01);
  o.planta('macizo', redondo([-ancho / 2, ancho / 2], [-fondo / 2, fondo / 2], r), [0.05, alto], HORMIGON);
  o.planta('macizo', redondo([-ancho / 2 - 0.015, ancho / 2 + 0.015], [-fondo / 2 - 0.015, fondo / 2 + 0.015], r), [0, 0.05], { ...ORO, brillo: 0.9 });
  o.planta('macizo', redondo([-ancho / 2 - 0.015, ancho / 2 + 0.015], [-fondo / 2 - 0.015, fondo / 2 + 0.015], r), [alto - 0.07, alto], METAL);
  const rayas = Math.max(1, Math.round(ancho / 1.3));
  for (let i = 0; i < rayas; i++) {
    const u = -ancho / 2 + ((i + 0.5) * ancho) / rayas;
    for (const s of [-1, 1]) {
      const d = (s * fondo) / 2;
      o.caja('macizo', [u - 0.018, u + 0.018], [0.05, alto - 0.07], [Math.min(d, d + s * 0.012), Math.max(d, d + s * 0.012)], CALIDA);
      o.foco(u, 0.45, d + s * 0.4, CALOR, 1.3);
    }
  }
  if (!sencilla) conFinura(o, () => {
    // Filo de oro bajo el borde y, entre luz y luz, un ramo de bronce por cada cara.
    const contorno = redondo([-ancho / 2 - 0.018, ancho / 2 + 0.018], [-fondo / 2 - 0.018, fondo / 2 + 0.018], r).getPoints(4).map((q) => v(q.x, 0, q.y));
    for (const y of [alto - 0.075, alto - 0.005, 0.075]) o.tubo(contorno.map((q) => q.clone().setY(y)), 0.009, ORO, { lados: 5, pasos: contorno.length * 2, cerrado: true });
    for (let i = 0; i <= rayas; i++) for (const s of [-1, 1]) {
      const u = Math.max(-ancho / 2 + 0.32, Math.min(ancho / 2 - 0.32, -ancho / 2 + (i * ancho) / rayas));
      ramo(o, (a, b) => v(u + a * s, 0.16 + b, s * (fondo / 2 + 0.006)), Math.min(0.62, alto - 0.36));
    }
  });
  const matas = Math.max(1, Math.round(ancho / 0.6));
  for (let i = 0; i < matas; i++) {
    const u = -ancho / 2 + ((i + 0.5) * ancho) / matas;
    en2(o, u, 0, 0, () => {
      if (!sencilla) return plantar(o, Math.max(0.34, fondo * 0.52), alto - 0.02, azar, i % 2 ? 'flores' : 'bajo');
      for (const g of [0, 1.57]) recorte(o, PLANTAS.mata, 0.85, 0.5, v(0, alto - 0.03, 0), g + azar() * 0.4);
    });
  }
}
