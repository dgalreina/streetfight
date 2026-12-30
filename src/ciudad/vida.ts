/** Lo que llena la calle: terraza, papeleras, alcantarillas, guirnaldas, toldos y lo que cae de los árboles. Alrededor del origen, y se coloca con `en`. */
import * as THREE from 'three/webgpu';
import { dado, v, type Acabado, type Obra } from './obra';
import { BASTO, bola, BRONCE, conFinura, curvo, hojaViva, HIERRO, latigo, LATON, lirio, ORO, PAVON, rizo, torno, trozos, type Par, type Tramo } from './rico';

const PULIDO: Acabado = { ...PAVON, aspero: 0.14 };

/** Velador de mármol con pie de hierro, dos sillas, una taza y una lamparita. */
export const velador = (o: Obra, semilla: number) => conFinura(o, () => {
  torno(o, [[0, 0.76], [0.33, 0.76], [0.35, 0.745], [0.33, 0.725], [0, 0.72]], { tono: 0xd8d2c8, aspero: 0.1 }, v(0, 0, 0), 32);
  torno(o, [[0.35, 0.755], [0.362, 0.742], [0.35, 0.728]], ORO, v(0, 0, 0), 32);
  torno(o, [[0.12, 0.72], [0.05, 0.68], [0.022, 0.6], [0.022, 0.42], [0.045, 0.38], [0.022, 0.34], [0.03, 0.16], [0.05, 0.1], [0, 0.08]], HIERRO, v(0, 0, 0), 12);
  for (let i = 0; i < 3; i++) {
    const g = (i / 3) * 2 * Math.PI + 0.4;
    const pone = (a: number, b: number) => v(Math.cos(g) * a, b, Math.sin(g) * a);
    rizo(o, latigo([0.02, 0.3], -0.6, 0.5, 0.2, 2.4, 10), 0.018, HIERRO, pone, 5);
    hojaViva(o, pone(0.03, 0.4), v(Math.cos(g) * 0.5, 1, Math.sin(g) * 0.5), v(Math.cos(g), 0, Math.sin(g)), 0.24, 0.07, BRONCE, 0.7);
  }
  // Una lamparita, la taza con su plato y una flor.
  torno(o, [[0.015, 0.3], [0.06, 0.27], [0.095, 0.19], [0.1, 0.17]], { tono: 0xffcf8c, brillo: 3 }, v(-0.1, 0.76, -0.08), 14);
  torno(o, [[0.008, 0.2], [0.01, 0.03], [0.05, 0.012], [0.055, 0]], LATON, v(-0.1, 0.76, -0.08), 10);
  torno(o, [[0.036, 0.06], [0.03, 0.02], [0.02, 0.008], [0.07, 0.01], [0.075, 0.004], [0, 0]], { tono: 0xf2eee6, aspero: 0.12 }, v(0.14, 0.76, 0.1), 14);
  o.foco(0, 1, 0, 0xffcd98, 1.6, true);
  // Mesa y sillas, un solo tope hasta la pared: por detrás no cabe nadie y se quedaría encajado.
  o.topeCaja([-0.88, 0.88], [-0.75, 0.36], 0.9);
  const azar = dado(semilla);
  for (const s of [-1, 1]) silla(o, s * 0.68, (azar() - 0.5) * 0.12, s * -Math.PI / 2 + (azar() - 0.5) * 0.7);
});

/** Silla de café, de madera curvada. `giro` 0 mira a la calle. */
function silla(o: Obra, x: number, z: number, giro: number) {
  const madera: Acabado = { tono: 0x2f1b12, aspero: 0.24 };
  const [s, c] = [Math.sin(giro), Math.cos(giro)];
  const p = (a: number, y: number, b: number) => v(x + a * c + b * s, y, z - a * s + b * c);
  torno(o, [[0, 0.475], [0.19, 0.475], [0.205, 0.46], [0.2, 0.44], [0, 0.435]], { tono: 0x4a2c1c, aspero: 0.3 }, v(x, 0, z), 20);
  for (const k of [-1, 1]) {
    o.tubo([p(k * 0.13, 0.45, 0.13), p(k * 0.17, 0, 0.19)], 0.016, madera, { lados: 6, pasos: 1, recto: true });
    o.tubo([p(k * 0.2, 0, -0.22), p(k * 0.16, 0.45, -0.15), p(k * 0.18, 0.7, -0.2), p(k * 0.13, 0.88, -0.25), p(0, 0.94, -0.27)], 0.016, madera, { lados: 6, pasos: 14 });
    o.tubo([p(k * 0.1, 0.46, -0.15), p(k * 0.1, 0.65, -0.19), p(k * 0.03, 0.79, -0.23), p(0, 0.8, -0.235)], 0.011, madera, { lados: 5, pasos: 10 });
  }
  o.poner('macizo', new THREE.TorusGeometry(0.17, 0.01, 4, trozos(20, 10)).rotateX(Math.PI / 2).translate(x, 0.22, z), madera);
}

/** Papelera de hierro en forma de tulipán. */
export const papelera = (o: Obra) => conFinura(o, () => {
  torno(o, [[0.2, 0.07], [0.22, 0.05], [0.22, 0]], PULIDO, v(0, 0, 0), 24);
  torno(o, [[0.205, 0.78], [0.2, 0.5], [0.165, 0.2], [0.15, 0.07]], { tono: 0x1d1f23, metal: 0.6, aspero: 0.4 }, v(0, 0, 0), 24);
  const tiras = BASTO ? 9 : 18;
  for (let i = 0; i < tiras; i++) {
    const g = (i / tiras) * 2 * Math.PI;
    o.tubo([[0.17, 0.05], [0.185, 0.22], [0.225, 0.52], [0.23, 0.8]].map(([r, y]) => v(Math.cos(g) * r, y, Math.sin(g) * r)), 0.012, i % 3 ? HIERRO : BRONCE, { lados: 5, pasos: 8 });
  }
  for (const [y, r] of [[0.8, 0.235], [0.3, 0.203]]) o.poner('macizo', new THREE.TorusGeometry(r, 0.016, trozos(6, 3), trozos(32, 14)).rotateX(Math.PI / 2).translate(0, y, 0), y > 0.5 ? ORO : BRONCE);
  // Tapa en cúpula sobre tres tallos.
  for (let i = 0; i < 3; i++) {
    const g = (i / 3) * 2 * Math.PI + 0.5;
    o.tubo([v(Math.cos(g) * 0.23, 0.8, Math.sin(g) * 0.23), v(Math.cos(g) * 0.25, 0.92, Math.sin(g) * 0.25), v(Math.cos(g) * 0.2, 1.01, Math.sin(g) * 0.2)], 0.012, BRONCE, { lados: 5, pasos: 6 });
  }
  torno(o, [[0, 1.17], [0.02, 1.15], [0.035, 1.12], ...curvo([0.04, 1.1], [0.25, 1.01], 0.05, 5), [0.26, 0.99], [0.24, 0.98]], PULIDO, v(0, 0, 0), 28);
  lirio(o, v(0, 0.56, 0.23), v(0, 0.1, 1), 0.11);
  o.tope(0, 0, 0.25, 1.1);
});

/** Tapa de alcantarilla: aros y tallos de bronce a ras de suelo. */
export const alcantarilla = (o: Obra) => conFinura(o, () => {
  torno(o, [[0, 0.008], [0.4, 0.008], [0.41, 0]], { tono: 0x26272a, metal: 0.8, aspero: 0.4 }, v(0, 0, 0), 40);
  for (const [r, a] of [[0.4, BRONCE], [0.33, HIERRO], [0.13, BRONCE]] as const) o.poner('macizo', new THREE.RingGeometry(r - 0.014, r, trozos(44, 20)).rotateX(-Math.PI / 2).translate(0, 0.012, 0), a);
  for (let i = 0; i < 8; i++) {
    const g = (i / 8) * 2 * Math.PI;
    const forma = new THREE.CircleGeometry(0.095, 8).scale(1, 0.4, 1).translate(0.23, 0, 0).rotateZ(g).rotateX(-Math.PI / 2).translate(0, 0.012, 0);
    o.poner('macizo', forma, i % 2 ? BRONCE : { ...BRONCE, tono: 0x5e4a30 });
  }
});

/** Luces de lado a lado de la calle: de `-medio` a `medio`, con un farolillo en el centro. */
export const guirnalda = (o: Obra, medio: number, alto: number, cae: number, sesgo: number) => conFinura(o, () => {
  const cable = (t: number) => v(sesgo * (t - 0.5), alto - cae * 4 * t * (1 - t), (t * 2 - 1) * medio);
  o.tubo(Array.from({ length: 13 }, (_, i) => cable(i / 12)), 0.013, { tono: 0x17181b, aspero: 0.5 }, { lados: 4, pasos: 40 });
  const n = BASTO ? 19 : 29;
  for (let i = 1; i < n; i++) {
    if (i * 2 === n + 1 || i * 2 === n - 1) continue;
    const p = cable(i / n);
    torno(o, [[0.018, 0], [0.024, -0.05], [0.02, -0.06]], BRONCE, p, 7);
    bola(o, p.add(v(0, -0.1, 0)), 0.045, { tono: 0xffcf90, brillo: 4 }, 'macizo', 8);
  }
  const c = cable(0.5).add(v(0, -0.36, 0));
  torno(o, [[0.012, 0.36], [0.012, 0.24], [0.05, 0.22], [0.13, 0.15], [0.14, 0.13]], BRONCE, c, 14);
  torno(o, [[0.12, 0.14], [0.17, 0.02], [0.13, -0.1], [0.04, -0.17], [0, -0.18]], { tono: 0xffd8a4, brillo: 4 }, c, 16);
  for (let i = 0; i < 6; i++) {
    const g = (i / 6) * 2 * Math.PI;
    o.tubo([[0.13, 0.14], [0.176, 0.02], [0.136, -0.1], [0.02, -0.19]].map(([r, y]) => c.clone().add(v(Math.cos(g) * r, y, Math.sin(g) * r))), 0.008, ORO, { lados: 4, pasos: 8 });
  }
  o.foco(c.x, c.y - 0.3, c.z, 0xffd09e, 7, true);
  for (const t of [0.2, 0.8]) o.foco(cable(t).x, cable(t).y - 0.2, cable(t).z, 0xffd09e, 2.5);
});

/** Lo que ha caído de un árbol y se ha quedado pegado al suelo mojado. `bordillo`, a qué distancia baja la acera. */
export function caidas(o: Obra, tonos: readonly number[], cuantas: number, bordillo: number, escalon: number, semilla: number, talla = 0.05) {
  const azar = dado(semilla);
  for (let i = 0; i < (BASTO ? cuantas * 0.45 : cuantas); i++) {
    const [u, d] = [(azar() + azar() - 1) * 2.6, -0.6 + azar() ** 1.3 * 3.6];
    if (d > bordillo - 0.1 && d < bordillo + 0.55) continue;
    const forma = new THREE.CircleGeometry(talla * (0.7 + azar() * 0.6) * (BASTO ? 1.2 : 1), 5).scale(1, 0.55, 1).rotateX(-Math.PI / 2).rotateY(azar() * 6.28).translate(u, (d > bordillo ? -escalon : 0) + 0.006 + azar() * 0.004, d);
    o.poner('macizo', forma, { tono: tonos[Math.floor(azar() * tonos.length)], aspero: 0.3 });
  }
}

/** Toldo a rayas con su faldón de ondas, sobre un escaparate. */
export function toldo(o: Obra, [u0, u1]: Tramo, y: number, sale: number, baja: number, tonos: readonly [number, number]) {
  const n = Math.max(4, Math.round((u1 - u0) / 0.24));
  const w = (u1 - u0) / n;
  const corte: Par[] = [[0, 0], [sale * 0.35, -baja * 0.2], [sale * 0.7, -baja * 0.52], [sale, -baja]];
  for (let i = 0; i < n; i++) {
    const [a, b] = [u0 + i * w, u0 + (i + 1) * w];
    const s: number[] = [];
    for (let k = 1; k < corte.length; k++) {
      const [[d0, h0], [d1, h1]] = [corte[k - 1], corte[k]];
      s.push(a, y + h0, d0, b, y + h1, d1, b, y + h0, d0, a, y + h0, d0, a, y + h1, d1, b, y + h1, d1);
    }
    // La onda del faldón.
    const puntas = Array.from({ length: 6 }, (_, k) => [a + (k / 5) * w, y - baja - 0.13 - Math.sin((k / 5) * Math.PI) * 0.08] as const);
    for (let k = 1; k < 6; k++) {
      const [p, q] = [puntas[k - 1], puntas[k]];
      s.push(p[0], y - baja, sale, p[0], p[1], sale, q[0], q[1], sale, p[0], y - baja, sale, q[0], q[1], sale, q[0], y - baja, sale);
    }
    for (const cara of [1, -1]) {
      const suyos = cara > 0 ? s : s.map((_, j) => s[j - (j % 9) + [0, 1, 2, 6, 7, 8, 3, 4, 5][j % 9]]);
      const forma = new THREE.BufferGeometry();
      forma.setAttribute('position', new THREE.Float32BufferAttribute(suyos, 3));
      forma.computeVertexNormals();
      o.poner('macizo', cara > 0 ? forma : forma.translate(0, -0.006, -0.004), { tono: tonos[i % 2], aspero: 0.55, brillo: cara > 0 ? 0 : 0.12 });
    }
    o.tubo(puntas.map(([x, h]) => v(x, h, sale + 0.004)), 0.007, ORO, { lados: 3, pasos: 6 });
  }
  o.tubo([v(u0, y - baja, sale), v(u1, y - baja, sale)], 0.018, ORO, { lados: 6, pasos: 6, recto: true });
  for (const u of [u0 + 0.05, u1 - 0.05]) {
    o.tubo([v(u, y - baja - 0.75, 0.06), v(u, y - baja - 0.35, 0.4), v(u, y - baja, sale - 0.02)], 0.014, BRONCE, { lados: 6, pasos: 10 });
    bola(o, v(u, y - baja, sale), 0.035, ORO, 'macizo', 8);
  }
}
