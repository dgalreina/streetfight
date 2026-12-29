/** Farolas, bancos, bolardos, maceteros y árboles (láminas d3 y d6). Se construyen alrededor del origen y se colocan con `en`. */
import * as THREE from 'three/webgpu';
import { ligera } from './calidad';
import { CALIDA, METAL, ORO, redondo } from './fachadas';
import { PLANTAS } from './materiales';
import { dado, recortar, v, type Acabado, type Obra } from './obra';

const CALOR = 0xffd09e;
const HORMIGON: Acabado = { tono: 0x54565c, metal: 0.25, aspero: 0.3 };
const TALLO: Acabado = { tono: 0x3b2c22, aspero: 0.8 };

/** Construye con el origen en ese sitio y girado. */
export function en(o: Obra, x: number, y: number, z: number, giro: number, hacer: () => void) {
  const antes = o.marco;
  const [s, c] = [Math.sin(giro), Math.cos(giro)];
  o.marco = (u, h, d, sale) => sale.set(x + u * c + d * s, y + h, z - u * s + d * c);
  hacer();
  o.marco = antes;
}

const torno = (o: Obra, perfil: readonly (readonly [number, number])[], acabado: Acabado, sitio = v(0, 0, 0), lados = 24) =>
  // De abajo arriba: si no, sale del revés.
  o.poner('macizo', new THREE.LatheGeometry([...perfil].reverse().map(([r, y]) => new THREE.Vector2(r, y)), lados).translate(sitio.x, sitio.y, sitio.z), acabado);

/** La farola como un tallo: dos ramas que se abren y una campana de cristal. La cabeza va hacia +d. */
export function farola(o: Obra) {
  torno(o, [[0, 0.16], [0.36, 0.16], [0.37, 0.13], [0.37, 0]], METAL);
  torno(o, [[0.215, 1.05], [0.24, 0.6], [0.25, 0.16]], { ...METAL, aspero: 0.2 });
  torno(o, [[0.255, 0.22], [0.27, 0.2], [0.255, 0.18]], ORO);
  // La luz del pie, entre tres costillas.
  o.poner('macizo', new THREE.CylinderGeometry(0.13, 0.15, 1.25, 14, 1, true).translate(0, 1.55, 0), { ...CALIDA, brillo: 4 });
  for (const g of [0.2, 2.3, 4.4]) o.tubo([v(Math.sin(g) * 0.2, 0.9, Math.cos(g) * 0.2), v(Math.sin(g) * 0.18, 1.6, Math.cos(g) * 0.18), v(Math.sin(g) * 0.13, 2.4, Math.cos(g) * 0.13)], 0.04, g > 4 ? ORO : METAL, { lados: 6, pasos: 6 });
  // Tronco y ramas.
  o.tubo([v(0, 2, 0), v(0, 3, 0), v(0, 4, -0.02), v(-0.05, 4.7, 0.06), v(-0.1, 5.25, 0.3), v(-0.05, 5.62, 0.62)], (t) => 0.15 - t * 0.085, METAL, { pasos: 28, lados: 9 });
  o.tubo([v(0.04, 2.1, -0.02), v(0.04, 3.2, -0.04), v(0.05, 4.2, -0.12), v(0.1, 5, -0.42), v(0.12, 5.75, -0.72), v(0.1, 6.02, -0.6), v(0.04, 6.14, -0.1), v(0, 6.06, 0.55), v(-0.02, 5.82, 1.05)], (t) => 0.1 - t * 0.055, ORO, { pasos: 44, lados: 8 });
  o.tubo([v(0.06, 4.5, -0.2), v(0.1, 5.2, -0.5), v(0.12, 5.8, -0.76)], 0.02, { ...CALIDA, brillo: 3 }, { pasos: 10, lados: 5 });
  const cabeza = v(0, 5.45, 0.95);
  torno(o, [[0, 0.42], [0.1, 0.42], [0.12, 0.36], [0.26, 0.34], [0.28, 0.28], [0.5, 0.2], [0.7, 0.06], [0.74, 0], [0.7, -0.03]], { ...METAL, aspero: 0.2 }, cabeza, 32);
  torno(o, [[0.745, 0.015], [0.765, 0], [0.745, -0.02]], ORO, cabeza, 32);
  torno(o, [[0.68, -0.02], [0.56, -0.15], [0.32, -0.27], [0, -0.32]], { tono: 0xffd6a0, brillo: 5 }, cabeza, 24);
  for (let i = 0; i < 6; i++) {
    const g = (i / 6) * 2 * Math.PI;
    const q = (r: number, y: number) => v(Math.cos(g) * r, cabeza.y + y, cabeza.z + Math.sin(g) * r);
    o.tubo([q(0.69, -0.02), q(0.57, -0.16), q(0.33, -0.285), q(0.02, -0.335)], 0.014, ORO, { lados: 4, pasos: 8 });
  }
  o.foco(cabeza.x, cabeza.y - 0.9, cabeza.z, CALOR, 26, true);
  o.foco(0, 1.6, 0.6, CALOR, 3, true);
}

export function bolardo(o: Obra) {
  torno(o, [[0, 0.1], [0.2, 0.1], [0.2, 0]], METAL);
  torno(o, [[0.125, 0.42], [0.13, 0.1]], { ...METAL, aspero: 0.2 });
  o.poner('macizo', new THREE.CylinderGeometry(0.1, 0.1, 0.62, 14, 1, true).translate(0, 0.72, 0), { ...CALIDA, brillo: 5 });
  for (let i = 0; i < 4; i++) {
    const g = 0.4 + (i / 4) * 2 * Math.PI;
    o.tubo([v(Math.cos(g) * 0.115, 0.4, Math.sin(g) * 0.115), v(Math.cos(g) * 0.115, 1.04, Math.sin(g) * 0.115)], 0.014, METAL, { lados: 5, pasos: 1, recto: true });
  }
  torno(o, [[0, 1.13], [0.09, 1.12], [0.13, 1.07], [0.13, 1.02]], METAL);
  o.foco(0, 0.75, 0, CALOR, 3.4, true);
}

export function banco(o: Obra) {
  const perfil = [v(0, 0.46, 0.34), v(0, 0.44, 0.1), v(0, 0.47, -0.12), v(0, 0.66, -0.26), v(0, 0.92, -0.36)];
  const curva = new THREE.CatmullRomCurve3(perfil);
  for (let i = 0; i < 17; i++) {
    const q = curva.getPoint(i / 16);
    o.tubo([v(-1.05, q.y, q.z), v(1.05, q.y, q.z)], 0.024, { ...METAL, tono: 0x6a6259, aspero: 0.26 }, { lados: 6, pasos: 3, recto: true });
  }
  for (const lado of [-1, 1]) {
    const costado = new THREE.Shape();
    costado.moveTo(0.3, 0).lineTo(-0.1, 0).quadraticCurveTo(-0.2, 0.3, -0.42, 0.95).quadraticCurveTo(-0.34, 1.02, -0.28, 0.94).quadraticCurveTo(-0.18, 0.68, 0.1, 0.66).quadraticCurveTo(0.44, 0.66, 0.42, 0.5).quadraticCurveTo(0.4, 0.2, 0.3, 0);
    const forma = new THREE.ExtrudeGeometry(costado, { depth: 0.09, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 10 });
    // El perfil está dibujado de lado: x pasa a ser hacia la calle.
    o.poner('macizo', forma, METAL, new THREE.Matrix4().makeBasis(v(0, 0, 1), v(0, 1, 0), v(1, 0, 0)).setPosition(lado * 1.1 - 0.045, 0, 0));
    o.caja('macizo', [lado * 1.16 - 0.01, lado * 1.16 + 0.01], [0.1, 0.55], [0.08, 0.11], { ...CALIDA, brillo: 3.5 });
  }
  o.foco(0, 0.25, 0.5, CALOR, 0.8);
}

/** Una planta recortada, siempre derecha y mirando a `giro`. */
function recorte(o: Obra, trozo: readonly number[], ancho: number, alto: number, sitio: THREE.Vector3, giro: number, tumba = 0, tono = 0xffffff) {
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

/** Macetero redondo de hormigón pulido, con su raya de luz. */
export function macetero(o: Obra, r: number, alto: number, semilla: number, planta: 'flores' | 'mata' | 'bajo' = 'flores') {
  const azar = dado(semilla);
  torno(o, [[0, alto - 0.08], [r - 0.07, alto - 0.08], [r - 0.06, alto], [r, alto], [r, 0.07]], HORMIGON, undefined, 36);
  torno(o, [[r + 0.012, 0.07], [r + 0.02, 0.045], [r + 0.012, 0]], { ...ORO, brillo: 0.9 }, undefined, 36);
  for (let i = 0; i < 4; i++) {
    const g = Math.PI / 4 + (i / 4) * 2 * Math.PI;
    en2(o, Math.sin(g) * r, Math.cos(g) * r, g, () => o.caja('macizo', [-0.018, 0.018], [0.05, alto - 0.03], [-0.01, 0.012], CALIDA));
    o.foco(Math.sin(g) * (r + 0.35), 0.3, Math.cos(g) * (r + 0.35), CALOR, 1);
  }
  plantar(o, r, alto - 0.06, azar, planta);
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

/** Un árbol en su macetero: tronco que se abre en ramas y copa de hojas o de flores. */
export function arbol(o: Obra, rosa: boolean, semilla: number) {
  const azar = dado(semilla);
  macetero(o, 0.62, 0.72, semilla + 1, 'bajo');
  const puntas: THREE.Vector3[] = [];
  const crecer = (de: THREE.Vector3, hacia: THREE.Vector3, largo: number, grueso: number, nivel: number) => {
    const medio = de.clone().addScaledVector(hacia, largo * 0.5).add(v(azar() - 0.5, 0, azar() - 0.5).multiplyScalar(largo * 0.22));
    const fin = de.clone().addScaledVector(hacia, largo);
    o.tubo([de, medio, fin], (t) => grueso * (1 - t * 0.38), TALLO, { lados: nivel > 1 ? 4 : 7, pasos: nivel > 1 ? 4 : 7 });
    if (nivel >= 2) puntas.push(medio, fin);
    if (nivel === 3) return;
    const hijas = nivel === 0 ? 4 : 3;
    for (let i = 0; i < hijas; i++) {
      const g = (i / hijas) * 2 * Math.PI + azar() * 1.2;
      const abre = rosa ? 0.85 : 0.55;
      crecer(fin, hacia.clone().add(v(Math.cos(g) * abre, rosa ? 0.05 : 0.25, Math.sin(g) * abre)).normalize(), largo * (0.62 + azar() * 0.15), grueso * 0.58, nivel + 1);
    }
  };
  crecer(v(0, 0.6, 0), v(0.05, 1, 0.03).normalize(), rosa ? 1.15 : 1.7, rosa ? 0.1 : 0.075, 0);
  const lados = ligera ? 1 : 2;
  for (const p of puntas) {
    for (let i = 0; i < lados; i++) {
      const tam = (rosa ? 0.72 : 0.78) * (0.75 + azar() * 0.5) * (ligera ? 1.25 : 1);
      const forma = new THREE.PlaneGeometry(tam, tam);
      recortar(forma, PLANTAS[rosa ? 'rosa' : 'verde'][Math.floor(azar() * 4)]);
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((azar() - 0.5) * 1.6, azar() * 6.28, azar() * 6.28)).setPosition(p.x + (azar() - 0.5) * 0.2, p.y + (azar() - 0.5) * 0.2, p.z + (azar() - 0.5) * 0.2);
      o.poner('hojas', forma, { tono: rosa ? 0xffffff : 0xcfe0c0 }, m);
    }
    if (ligera) continue;
    // De cerca, hojas y flores de una en una por encima de los ramilletes.
    for (let i = 0; i < (rosa ? 7 : 9); i++) {
      const q = p.clone().add(v(azar() - 0.5, azar() - 0.4, azar() - 0.5).multiplyScalar(0.55));
      if (rosa) florReal(o, q.x, q.y, q.z, 0.05 + azar() * 0.02, azar() < 0.5 ? 0xf3a8c4 : 0xf8c6d8, azar, v(azar() - 0.5, azar() * 0.6, azar() - 0.5));
      else hojita(o, girar(azar() * 2, azar() * 6.28, 0), q, 0.15, 0.07, VERDES[Math.floor(azar() * 4)]);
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
  const matas = Math.max(1, Math.round(ancho / 0.6));
  for (let i = 0; i < matas; i++) {
    const u = -ancho / 2 + ((i + 0.5) * ancho) / matas;
    en2(o, u, 0, 0, () => {
      if (!sencilla) return plantar(o, Math.max(0.34, fondo * 0.52), alto - 0.02, azar, i % 2 ? 'flores' : 'bajo');
      for (const g of [0, 1.57]) recorte(o, PLANTAS.mata, 0.85, 0.5, v(0, alto - 0.03, 0), g + azar() * 0.4);
    });
  }
}
