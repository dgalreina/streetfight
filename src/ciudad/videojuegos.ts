/**
 * La tienda de videojuegos (la pidió el 31-12-2026): dentro se ven las carátulas de los juegos que han inspirado este. Las hay en cajas grandes
 * con luz tras el cristal, en las baldas del fondo y en el escaparate; y, para jugar, dos máquinas a cada lado y una tele con su consola.
 */
import * as THREE from 'three/webgpu';
import { AMBAR, AZUL, caja, giro, laca, lamina, LILA, palo, sitio, trazos, type Oficio } from './escaparates';
import { CARATULAS, PANTALLAS } from './materiales';
import { v, type Acabado, type Obra } from './obra';
import { BASTO, bola, BRONCE, butaca, HIERRO, LATON, LUZ, moldura, mostrador, NOGAL, torno, trozos, type Par, type Tramo } from './rico';

const [NEGRO, GRAFITO] = [laca(0x14161a, 0.25), laca(0x272b33, 0.35)];
/** Los lomos y las cajas: pocos colores, como el resto de la calle. */
const LOMOS = [0x24405c, 0x1c1e22, 0x4a2024, 0x2c3a4a].map((t) => laca(t, 0.3));
const FILAS = 5;
/** Lo ancha que es cada carátula para su alto. */
const ancho = (cual: number) => (cual === 8 ? 1 : 0.72);
/** El orden en las baldas, para que no caigan juntas dos del mismo juego. */
const ORDEN = [0, 4, 3, 7, 1, 5, 8, 2, 6];

const taco = (o: Obra, w: number, h: number, f: number, acabado: Acabado, m: THREE.Matrix4) => o.poner('macizo', new THREE.BoxGeometry(w, h, f), acabado, m);

/** Una caja de juego de pie, un poco echada atrás. */
function juego(o: Obra, u: number, y: number, d: number, alto: number, cual: number, luz: number, gy = 0) {
  const m = sitio(u, y + alto / 2, d, gy, -0.09);
  taco(o, alto * ancho(cual) + 0.016, alto + 0.016, 0.045, LOMOS[cual % LOMOS.length], m);
  lamina(o, alto * ancho(cual), alto, CARATULAS[cual], 1.05 * luz, m.clone().multiply(new THREE.Matrix4().setPosition(0, 0, 0.024)));
}

/** Una carátula en grande, en caja de luz con marco de latón redondeado. */
function cajaDeLuz(o: Obra, u: number, y: number, d: number, alto: number, cual: number, luz: number) {
  const [w, r] = [alto * 0.36, 0.09];
  o.caja('macizo', [u - w - 0.05, u + w + 0.05], [y - 0.05, y + alto + 0.05], [d - 0.09, d], NEGRO);
  lamina(o, w * 2, alto, CARATULAS[cual], 1.45 * luz, sitio(u, y + alto / 2, d + 0.004));
  const borde = [[-w - 0.03, r], [-w - 0.03, alto - r], [-w + r, alto + 0.03], [w - r, alto + 0.03], [w + 0.03, alto - r], [w + 0.03, r], [w - r, -0.03], [-w + r, -0.03]];
  o.tubo([...borde, borde[0]].map(([a, b]) => v(u + a, y + b, d + 0.01)), 0.022, LATON, { lados: 6, pasos: 8, recto: true });
  for (const s of [-1, 1]) palo(o, v(u + s * w * 0.7, y - 0.04, d - 0.05), v(u + s * w * 0.7, 0.42, d - 0.05), 0.016, LATON);
}

/** Una consola de pie, un mando y su cable. */
function mando(o: Obra, u: number, y: number, d: number, t: number, gy: number, tono: number, gx = -0.5) {
  const m = sitio(u, y, d, gy, gx).scale(v(t, t, t));
  const medio: Par[] = [[0, 0.2], [0.2, 0.22], [0.42, 0.2], [0.52, 0.02], [0.56, -0.26], [0.46, -0.34], [0.34, -0.24], [0.2, -0.1], [0, -0.1]];
  const puntas = [...medio, ...[...medio].reverse().slice(1, -1).map(([a, b]) => [-a, b] as const)].map(([a, b]) => new THREE.Vector2(a, b));
  const forma = new THREE.Shape(new THREE.SplineCurve([...puntas, puntas[0]]).getPoints(trozos(48, 22)));
  o.poner('macizo', new THREE.ExtrudeGeometry(forma, { depth: 0.12, bevelEnabled: !BASTO, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), laca(tono, 0.3), m);
  const pon = (geo: THREE.BufferGeometry, x: number, h: number, z: number, acabado: Acabado) => o.poner('macizo', geo.rotateX(Math.PI / 2).translate(x, h, z), acabado, m);
  for (const s of [-1, 1]) pon(new THREE.CylinderGeometry(0.075, 0.06, 0.08, trozos(14, 8)), s * 0.17, -0.02, 0.19, NEGRO);
  for (const [a, b, c] of [[0, 0.055, AZUL], [0.055, 0, AMBAR], [0, -0.055, AZUL], [-0.055, 0, LILA]]) pon(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 8), 0.36 + a, 0.1 + b, 0.16, { tono: c, brillo: 1.4 });
  for (const [w, h] of [[0.13, 0.045], [0.045, 0.13]]) o.poner('macizo', new THREE.BoxGeometry(w, h, 0.03).translate(-0.36, 0.1, 0.16), NEGRO, m);
}

/** Una máquina recreativa: mueble curvo, pantalla encendida, palanca y botones. */
function maquina(o: Obra, u: number, d: number, gy: number, cual: number, luz: number, tono: number) {
  const m = sitio(u, 0.04, d, gy);
  const perfil: Par[] = [[-0.38, 0], [0.32, 0], [0.32, 0.86], [0.42, 0.94], [0.4, 1.02], [0.1, 1.1], [0.0, 1.62], [0.26, 1.72], [0.26, 1.98], [0.08, 2.06], [-0.38, 2.06]];
  const lado = new THREE.Shape(perfil.map(([z, y]) => new THREE.Vector2(z, y)));
  // El perfil se dibuja de lado (z, y) y se gira para que mire al frente.
  const costado = (x: number, grueso: number, acabado: Acabado) => o.poner('macizo', new THREE.ExtrudeGeometry(lado, { depth: grueso, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x + grueso, 0, 0), acabado, m);
  for (const x of [-0.37, 0.33]) costado(x, 0.04, laca(tono, 0.22));
  const pieza = (w: number, h: number, f: number, x: number, y: number, z: number, acabado: Acabado, gx = 0) => taco(o, w, h, f, acabado, m.clone().multiply(sitio(x, y, z, 0, gx)));
  pieza(0.66, 0.9, 0.62, 0, 0.45, -0.03, NEGRO);
  pieza(0.66, 1.1, 0.36, 0, 1.5, -0.2, NEGRO);
  pieza(0.66, 0.06, 0.36, 0, 0.99, 0.23, GRAFITO, 0.26);
  pieza(0.66, 0.3, 0.3, 0, 1.86, 0.1, NEGRO);
  const pantalla = m.clone().multiply(sitio(0, 1.36, 0.045, 0, -0.19));
  lamina(o, 0.62, 0.46, PANTALLAS[cual % 2], 1.7 * luz, pantalla);
  // La marquesina de arriba, con su dibujo iluminado y sin letras.
  pieza(0.6, 0.17, 0.02, 0, 1.85, 0.255, { tono: cual % 2 ? 0x8fc6ea : 0xffc684, brillo: 1.9 * luz });
  for (const s of [-1, 1]) o.tubo([[0.3, 0.02], [0.33, 0.86], [0.43, 0.95], [0.4, 1.03], [0.11, 1.11], [0.01, 1.62], [0.27, 1.72], [0.27, 1.98]].map(([z, y]) => v(s * 0.352, y, z).applyMatrix4(m)), 0.01, LATON, { lados: 4, pasos: 7, recto: true });
  const palanca = v(-0.17, 1.04, 0.24);
  palo(o, palanca.clone().applyMatrix4(m), palanca.clone().add(v(0, 0.12, 0.02)).applyMatrix4(m), 0.012, HIERRO);
  bola(o, palanca.clone().add(v(0, 0.14, 0.02)).applyMatrix4(m), 0.035, laca(0x8a2a24, 0.2), 'macizo', 10);
  for (let k = 0; k < 6; k++) o.poner('macizo', new THREE.CylinderGeometry(0.024, 0.024, 0.03, 10), { tono: [AMBAR, AZUL, LILA][k % 3], brillo: 1.3 * luz }, m.clone().multiply(sitio(0.02 + (k % 3) * 0.09, 1.05 - Math.floor(k / 3) * 0.025, 0.19 + Math.floor(k / 3) * 0.09, 0, 0.26)));
  // La ranura de las monedas.
  for (const s of [-1, 1]) pieza(0.1, 0.16, 0.02, s * 0.1, 0.5, 0.29, BRONCE);
  // El taburete.
  torno(o, [[0, 0.62], [0.17, 0.62], [0.18, 0.56], [0.03, 0.53], [0.025, 0.05], [0.17, 0.02], [0.18, 0]], LATON, v(0, 0, 0.78).applyMatrix4(m), 14);
}

function interior(o: Obra, [u0, u1]: Tramo, alto: number, _semilla: number, luz: number) {
  const f = Math.max(0.12, luz);
  const [m, w, fondo] = [(u0 + u1) / 2, u1 - u0, 2.75];
  const pared = laca(0x46505e, 0.7);
  o.dentro([[m, alto - 0.7, -1.2, 0xffd8ac, 9 * f], [u0 + w * 0.2, 2.6, -0.8, 0xffcb94, 5.5 * f], [u1 - w * 0.2, 2.6, -0.8, 0xffcb94, 5.5 * f], [m, 1.6, -1.9, 0x9cc4f0, 1.6 * f]], () => {
    o.caja('macizo', [u0, u1], [0, 0.04], [-fondo, -0.1], laca(0x4a4038, 0.12));
    o.caja('macizo', [u0, u1], [alto - 0.04, alto], [-fondo, -0.1], laca(0x2a2c32, 0.7));
    o.caja('macizo', [u0, u1], [0, alto], [-fondo - 0.08, -fondo], pared);
    for (const u of [u0, u1 - 0.04]) o.caja('macizo', [u, u + 0.04], [0, alto], [-fondo, -0.1], pared);
    // Dos líneas de luz que recorren el techo, dobladas como un látigo.
    for (const s of [-1, 1]) o.tubo([v(u0 + 0.3, alto - 0.1, -1.4 + s * 0.7), v(u0 + w * 0.25, alto - 0.1, -1.4 + s * 0.25), v(m, alto - 0.1, -1.4 + s * 0.8), v(u1 - w * 0.25, alto - 0.1, -1.4 + s * 0.25), v(u1 - 0.3, alto - 0.1, -1.4 + s * 0.7)], 0.018, { tono: s < 0 ? AZUL : 0xffd2a0, brillo: 2.4 * f }, { lados: 5, pasos: 40 });

    // En medio del fondo, la tele, con la consola debajo.
    const medio = Math.min(1.35, w * 0.14);
    const [y0, h] = [1.3, medio * 2 * 0.5625];
    o.caja('macizo', [m - medio - 0.07, m + medio + 0.07], [y0 - 0.07, y0 + h + 0.07], [-fondo, -fondo + 0.1], NEGRO);
    lamina(o, medio * 2, h, PANTALLAS[0], 1.8 * f, sitio(m, y0 + h / 2, -fondo + 0.106));
    moldura(o, [[m - medio - 0.2, -fondo], [m - medio - 0.2, -fondo + 0.5], [m, -fondo + 0.58], [m + medio + 0.2, -fondo + 0.5], [m + medio + 0.2, -fondo]], [[-0.06, 0.04], [-0.06, 0.1], [0, 0.12], [0, 0.56], [0.03, 0.6], [0.03, 0.64], [-0.6, 0.64]], NOGAL);
    caja(o, v(m - 0.25, 0.64, -fondo + 0.3), 0.36, 0.09, 0.26, GRAFITO);
    caja(o, v(m - 0.25, 0.73, -fondo + 0.3), 0.32, 0.02, 0.22, { tono: AZUL, brillo: 1.3 * f });
    caja(o, v(m + 0.3, 0.64, -fondo + 0.3), 0.12, 0.42, 0.28, laca(0xd8d4cc, 0.3));
    for (const s of [-1, 1]) {
      butaca(o, m + s * 0.95, 0.04, -1.3, Math.PI + s * 0.5, s < 0 ? 0x4a2a30 : 0x2c4456);
      mando(o, m + s * 0.62, 0.7, -fondo + 0.45, 0.2, s * 0.2, s < 0 ? 0x2a2d34 : 0xd8d4cc, -1.1);
    }

    // A los lados, las baldas llenas de carátulas, todas de frente.
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [u0 + 0.12, m - medio - 0.3] : [m + medio + 0.3, u1 - 0.12];
      const n = Math.max(3, Math.floor((b - a) / 0.44));
      const filas = Math.min(FILAS, Math.floor((alto - 0.82) / 0.66));
      for (let k = 0; k < filas; k++) {
        const y = 0.82 + k * 0.66;
        o.caja('macizo', [a, b], [y - 0.035, y], [-fondo, -fondo + 0.3], NOGAL);
        o.caja('macizo', [a, b], [y - 0.055, y - 0.035], [-fondo + 0.24, -fondo + 0.28], { ...LUZ, brillo: 1.7 * f });
        // En cada balda, otro orden, para que no se repitan en columna.
        for (let i = 0; i < n; i++) juego(o, a + ((i + 0.5) * (b - a)) / n, y, -fondo + 0.17, 0.5, ORDEN[(i + k * 4 + (s > 0 ? 4 : 0)) % ORDEN.length], f);
      }
      o.caja('macizo', [a, b], [0.04, 0.72], [-fondo, -fondo + 0.34], NOGAL);
      for (const u of [a, b]) o.caja('macizo', [u - 0.03, u + 0.03], [0.04, 0.82 + filas * 0.66], [-fondo, -fondo + 0.34], NOGAL);
      // Las máquinas, giradas hacia la calle.
      for (const k of [0, 1]) maquina(o, (s < 0 ? u0 : u1) - s * (0.62 + k * 0.92), -1.72 + k * 0.1, -s * 0.35, k + (s > 0 ? 1 : 0), f, [0x33587c, 0x74302c][k]);
    }
    // El mostrador, con un mando enorme encima, que hace de emblema.
    mostrador(o, m, -1.5, 0.42, 0.26, 0.45);
    mando(o, m, 0.68, -1.4, 0.6, 0, 0x343a44, -0.35);

    // Tras el cristal, la tarima: carátulas en grande con luz y, entre ellas, cajas de pie.
    // En medio está la puerta: ahí no se pone nada, y se ve el fondo.
    const lado = w / 2 - 0.95;
    const huecos = Math.max(1, Math.round(lado / 2));
    for (const s of [-1, 1]) o.caja('macizo', s < 0 ? [u0 + 0.05, m - 0.95] : [m + 0.95, u1 - 0.05], [0, 0.42], [-0.6, -0.12], NOGAL);
    for (let i = 0; i < huecos * 2; i++) {
      const u = i < huecos ? u0 + ((i + 0.5) * lado) / huecos : m + 0.95 + ((i - huecos + 0.5) * lado) / huecos;
      cajaDeLuz(o, u, 0.95, -0.42, 1.25, [2, 3, 7, 4, 0, 5][i % 6], f);
      for (const [k, x] of [-0.62, 0.62].entries()) juego(o, u + x * 0.95, 0.42, -0.34, 0.36, [8, 6, 1, 4, 8, 0, 5, 7][(i * 2 + k) % 8], f, -Math.sign(x) * 0.12);
    }
  });
}

/** El rótulo: un mando, con su cruceta y sus botones. */
const MANDO: Par[] = [[0, 0.16], [0.2, 0.2], [0.34, 0.14], [0.42, -0.1], [0.38, -0.26], [0.26, -0.22], [0.14, -0.08], [-0.14, -0.08], [-0.26, -0.22], [-0.38, -0.26], [-0.42, -0.1], [-0.34, 0.14], [-0.2, 0.2], [0, 0.16]];
export const VIDEOJUEGOS: Oficio = {
  nombre: 'videojuegos',
  neon: trazos(
    [MANDO, AZUL, 0.016], [[[-0.29, 0.04], [-0.22, 0.04], [-0.15, 0.04]], AMBAR], [[[-0.22, -0.03], [-0.22, 0.04], [-0.22, 0.11]], AMBAR],
    ...([[0.22, 0.1], [0.28, 0.04], [0.22, -0.02], [0.16, 0.04]] as const).map((c) => [giro(0.018, c, 0, 6.28, 6), LILA, 0.009] as const),
  ),
  tono: AZUL,
  pared: 0x2b3340,
  genero: [],
  interior,
};
