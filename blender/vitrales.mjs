/**
 * Dibuja en public/ciudad/vitrales.webp las vidrieras emplomadas del taller que se ve detrás de Sofi en la entrada (src/ciudad/vidrieras.ts).
 * Nada sale de fotos ni de láminas: se trazan los plomos, cada trozo que queda cerrado es un vidrio con su color, sus vetas y su luz por detrás.
 * Los sitios van igual en VITRALES, en src/ciudad/materiales.ts. Se lanza desde la raíz (necesita Chrome y ffmpeg): node blender/vitrales.mjs [copia.png]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function pintar() {
  const LADO = 1024;
  const F = 2; // Se dibuja al doble y se reduce: los plomos salen sin dientes.
  const lienzo = document.querySelector('canvas');
  lienzo.width = lienzo.height = LADO;
  const final = lienzo.getContext('2d');
  final.fillStyle = '#0b0c10';
  final.fillRect(0, 0, LADO, LADO);
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  const hex = (c) => [c >> 16, (c >> 8) & 255, c & 255];
  const mezcla = (a, b, t) => a.map((x, i) => x + (b[i] - x) * Math.min(1, Math.max(0, t)));
  /** Un degradado por paradas: [[0, color], [1, color]]. */
  const rampa = (paradas) => (t) => {
    let i = 1;
    while (i < paradas.length - 1 && paradas[i][0] < t) i++;
    const [[a, c], [b, d]] = [paradas[i - 1], paradas[i]];
    return mezcla(hex(c), hex(d), (t - a) / (b - a));
  };
  // Ruido suave, para las vetas del vidrio.
  const tabla = Float32Array.from({ length: 65536 }, azar);
  const ruido = (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
    const q = (a, b) => tabla[((a & 255) + (b & 255) * 256)];
    return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v;
  };

  /** Una vidriera de w × h en (x0, y0). `trazar` pone plomos y vidrios; `fondo(x, y)` da el color de lo demás y `luz(x, y)`, cuánta le llega. */
  function vidriera(x0, y0, w, h, trazar, fondo, luz = () => 1, repite = false) {
    const [W, H] = [w * F, h * F];
    const [plomo, tinte] = [0, 1].map(() => { const c = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }); c.scale(F, F); c.lineCap = c.lineJoin = 'round'; return c; });
    // En las que dan la vuelta a una lámpara, todo se dibuja también a los dos lados.
    const veces = repite ? [-w, 0, w] : [0];
    const en = (c, hacer) => veces.forEach((dx) => { c.save(); c.translate(dx, 0); hacer(c); c.restore(); });
    const camino = (c, p) => {
      c.beginPath();
      if (typeof p === 'function') return p(c);
      // Curva suave por los puntos.
      const cerrado = p.cerrado;
      const q = (i) => (cerrado ? p[(i + p.length) % p.length] : p[Math.min(p.length - 1, Math.max(0, i))]);
      c.moveTo(...p[0]);
      for (let i = 0; i < p.length - (cerrado ? 0 : 1); i++) {
        const [a, b, d, e] = [q(i - 1), q(i), q(i + 1), q(i + 2)];
        c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]);
      }
      if (cerrado) c.closePath();
    };
    const linea = (p, g = 2) => en(plomo, (c) => { camino(c, p); c.lineWidth = g; c.strokeStyle = '#000'; c.stroke(); });
    const vidrio = (p, color, g = 2) => {
      if (Array.isArray(p)) p.cerrado = true;
      en(plomo, (c) => { camino(c, p); c.globalCompositeOperation = 'destination-out'; c.fill(); c.globalCompositeOperation = 'source-over'; c.lineWidth = g; c.stroke(); });
      en(tinte, (c) => { camino(c, p); c.fillStyle = `rgb(${hex(color)})`; c.fill(); });
    };
    trazar({ linea, vidrio, w, h });
    const [P, T] = [plomo, tinte].map((c) => c.getImageData(0, 0, W, H).data);
    // Cada hueco cerrado, un vidrio.
    const de = new Int32Array(W * H).fill(-1);
    const trozos = [];
    const cola = new Int32Array(W * H);
    for (let s = 0; s < W * H; s++) {
      if (de[s] >= 0 || P[s * 4 + 3] > 110) continue;
      const k = trozos.length;
      let [i, n, sx, sy, tr, tg, tb, tn] = [0, 1, 0, 0, 0, 0, 0, 0];
      cola[0] = s;
      de[s] = k;
      while (i < n) {
        const p = cola[i++];
        const [x, y] = [p % W, (p / W) | 0];
        sx += x; sy += y;
        if (T[p * 4 + 3] > 200) { tr += T[p * 4]; tg += T[p * 4 + 1]; tb += T[p * 4 + 2]; tn++; }
        for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          const c = repite ? (a + W) % W : a;
          if (c < 0 || c >= W || b < 0 || b >= H) continue;
          const q = b * W + c;
          if (de[q] < 0 && P[q * 4 + 3] <= 110) { de[q] = k; cola[n++] = q; }
        }
      }
      const base = tn > n * 0.5 ? [tr / tn, tg / tn, tb / tn] : fondo(sx / n / F, sy / n / F);
      const suerte = 0.82 + azar() * 0.36;
      trozos.push({ c: base.map((x, j) => x * suerte * (1 + (azar() - 0.5) * (j === 1 ? 0.05 : 0.1))), g: azar() * 6.28, dx: azar() * 200, dy: azar() * 200 });
    }
    // Lo cerca que está el plomo: el vidrio se oscurece al llegar a él.
    const borroso = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
    borroso.filter = `blur(${2.2 * F}px)`;
    borroso.drawImage(plomo.canvas, 0, 0);
    const B = borroso.getImageData(0, 0, W, H).data;
    const sale = new ImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const lleno = P[i * 4 + 3] / 255;
      let c = [20, 16, 14];
      if (de[i] >= 0) {
        const t = trozos[de[i]];
        const [a, b] = [(x * Math.cos(t.g) + y * Math.sin(t.g)) / F, (y * Math.cos(t.g) - x * Math.sin(t.g)) / F];
        const veta = ruido(a / 26 + t.dx, b / 5 + t.dy) * 0.6 + ruido(a / 9 + t.dy, b / 3.4 + t.dx) * 0.4;
        const k = (0.62 + veta * 0.76) * luz(x / F, y / F) * (1 - 0.5 * (B[i * 4 + 3] / 255));
        c = t.c.map((q) => q * k + Math.max(0, veta - 0.66) * 70 * luz(x / F, y / F));
      }
      c = mezcla(c, [20, 16, 14], lleno);
      sale.data.set([...c.map((q) => Math.min(255, q)), 255], i * 4);
    }
    const c = new OffscreenCanvas(W, H).getContext('2d');
    c.putImageData(sale, 0, 0);
    final.imageSmoothingQuality = 'high';
    // Un borde de más alrededor, para que de lejos no se cuele lo de al lado.
    final.drawImage(c.canvas, x0 - 3, y0 - 3, w + 6, h + 6);
    final.drawImage(c.canvas, x0, y0, w, h);
  }

  const [ORO, AMBAR, MIEL, CREMA, NOCHE, MAR, CELESTE, LILA, VERDE, MUSGO] = [0xffc65c, 0xf0983a, 0xc8702a, 0xfff0cc, 0x122a5c, 0x1f5c86, 0x6fb4d8, 0x9a8ce0, 0x3f8a72, 0x2a6248];
  const giro = (x, y, r, n = 24, a = 0, b = Math.PI * 2) => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(a + ((b - a) * i) / n) * r, y + Math.sin(a + ((b - a) * i) / n) * r]);
  /** Una hoja larga, que nace en (x, y), se va hacia (a, b) y se vence `comba`. */
  const hoja = (x, y, a, b, ancho, comba) => {
    const [dx, dy] = [a - x, b - y];
    const l = Math.hypot(dx, dy);
    const [nx, ny] = [-dy / l, dx / l];
    const p = (t, s) => { const k = Math.sin(t * Math.PI) * comba + s * ancho * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * 0.5; return [x + dx * t + nx * k, y + dy * t + ny * k]; };
    return [p(0, 0.4), p(0.3, 1), p(0.65, 0.8), p(1, 0), p(0.65, -0.8), p(0.3, -1), p(0, -0.4)];
  };
  /** Un racimo de glicina, que cuelga en punta: vidrios pequeños, claros arriba. */
  const racimo = (vidrio, x, y, ancho, largo, tonos, paso = 9) => {
    const filas = Math.round(largo / paso);
    for (let j = filas; j >= 0; j--) {
      const t = j / filas;
      const medio = (ancho / 2) * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8;
      const n = Math.max(1, Math.round((medio * 2) / paso));
      for (let i = 0; i < n; i++) {
        const [cx, cy] = [x + (i - (n - 1) / 2) * paso + (j % 2 ? 1.6 : -1.6) + Math.sin(t * 5) * 2, y + t * largo];
        const r = paso * (0.62 + azar() * 0.12);
        vidrio(giro(cx, cy, r, 6, azar()).slice(0, 6).map(([a, b]) => [a, cy + (b - cy) * 1.15]), tonos[Math.min(tonos.length - 1, Math.floor(t * tonos.length + azar() * 0.9))], 1.3);
      }
    }
  };
  /** Un lirio de agua o de jardín, de frente. */
  const lirio = (vidrio, x, y, r, tonos, corazon = ORO) => {
    for (const [i, g] of [-2.5, -0.64, -2.05, -1.09, -1.57].entries()) vidrio(hoja(x, y, x + Math.cos(g) * r, y + Math.sin(g) * r * 1.05, r * 0.55, (i % 2 ? 1 : -1) * r * 0.08), tonos[i % tonos.length], 1.8);
    for (const s of [-1, 1]) vidrio(hoja(x, y, x + s * r * 0.85, y + r * 0.5, r * 0.42, -s * r * 0.16), tonos[1], 1.8);
    vidrio(hoja(x, y - r * 0.1, x, y + r * 0.8, r * 0.5, 0), tonos[0], 1.8);
    vidrio(giro(x, y - r * 0.02, r * 0.14, 8).slice(0, 8), corazon, 1.4);
  };
  /** Una libélula con las alas abiertas. */
  const libelula = (vidrio, x, y, l, g, alas, cuerpo) => {
    const p = (a, b) => [x + (a * Math.cos(g) - b * Math.sin(g)) * l, y + (a * Math.sin(g) + b * Math.cos(g)) * l];
    for (const s of [-1, 1]) for (const [a, b, k] of [[0.62, -0.2, 0.17], [0.56, 0.14, 0.15]]) {
      const [n, f] = [p(s * 0.03, -0.18 + (b > 0 ? 0.08 : 0)), p(s * a, -0.18 + b)];
      vidrio(hoja(...n, ...f, l * k, s * l * 0.03), alas[b > 0 ? 1 : 0], 1.5);
      vidrio(hoja(...p(s * a * 0.55, -0.18 + b * 0.62), ...f, l * k * 0.72, s * l * 0.02), alas[2], 1.1);
    }
    for (let i = 5; i >= 0; i--) vidrio(giro(...p(0, -0.06 + i * 0.1), l * (0.05 - i * 0.0045), 8).slice(0, 8), cuerpo[i % 2], 1.2);
    vidrio(giro(...p(0, -0.2), l * 0.07, 10).slice(0, 10), cuerpo[0], 1.3);
    for (const s of [-1, 1]) vidrio(giro(...p(s * 0.045, -0.3), l * 0.042, 8).slice(0, 8), 0xff8a3a, 1.2);
  };

  // --- La vidriera grande: un lago de noche, la luna, montes, glicinas que cuelgan y lirios en la orilla ---
  const [mx, my] = [300, 232];
  vidriera(4, 4, 556, 660, ({ linea, vidrio, w, h }) => {
    // El cielo: aros de luz alrededor de la luna, cortados por rayos torcidos.
    for (const [i, r] of [112, 152, 196, 246, 302, 364, 430].entries()) {
      linea(giro(mx, my, r, 40), 2);
      const n = 12 + i * 3;
      for (let k = 0; k < n; k++) {
        const a = ((k + (i % 2) * 0.5) / n) * 6.283;
        const R = [112, 152, 196, 246, 302, 364, 430, 500];
        linea([[mx + Math.cos(a) * r, my + Math.sin(a) * r], [mx + Math.cos(a + 0.06) * (r + R[i + 1]) * 0.5, my + Math.sin(a + 0.06) * (r + R[i + 1]) * 0.5], [mx + Math.cos(a + 0.02) * R[i + 1], my + Math.sin(a + 0.02) * R[i + 1]]], 1.8);
      }
    }
    vidrio(giro(mx, my, 76, 36).slice(0, 36), CREMA, 2.6);
    linea([[mx - 74, my + 14], [mx - 20, my - 8], [mx + 30, my + 12], [mx + 75, my - 4]], 1.6);
    linea([[mx - 12, my - 76], [mx - 24, my - 30], [mx - 18, my - 6]], 1.6);
    linea([[mx + 24, my + 10], [mx + 14, my + 44], [mx + 26, my + 72]], 1.6);
    // Los montes, de más lejos a más cerca.
    const monte = (puntos, tono, cortes) => {
      const p = [[-20, h], [-20, puntos[0][1]], ...puntos, [w + 20, puntos.at(-1)[1]], [w + 20, h]];
      vidrio((c) => { c.moveTo(...p[0]); for (const q of p.slice(1)) c.lineTo(...q); c.closePath(); }, tono, 2.6);
      for (const [a, b, d, e] of cortes) linea([[a, b], [(a + d) / 2 + 9, (b + e) / 2], [d, e]], 1.8);
    };
    monte([[0, 392], [70, 340], [130, 372], [205, 326], [262, 382], [330, 396], [410, 344], [470, 306], [556, 362]], 0x2f5f96, [[70, 340, 90, 440], [205, 326, 180, 440], [262, 382, 285, 440], [410, 344, 440, 440], [470, 306, 505, 440], [130, 372, 128, 440], [330, 396, 350, 440]]);
    monte([[0, 424], [90, 400], [170, 430], [240, 436], [340, 438], [430, 410], [556, 420]], 0x1b3d6e, [[90, 400, 60, 470], [170, 430, 150, 470], [430, 410, 400, 470], [500, 414, 520, 470]]);
    // El agua: franjas largas y, en medio, el reflejo de la luna a trozos.
    vidrio((c) => c.rect(-10, 452, w + 20, 230), 0x17406c, 2.4);
    for (let j = 0; j < 9; j++) {
      const y = 452 + j * 23;
      linea(Array.from({ length: 9 }, (_, i) => [i * 72 - 10, y + Math.sin(i * 1.5 + j * 2) * 5]), 1.7);
      for (let k = 0; k < 5; k++) { const x = ((k + azar()) / 5) * w; linea([[x, y + 1], [x + 7, y + 22]], 1.5); }
      const a = 44 - Math.abs(j - 3) * 4 + azar() * 18;
      vidrio(hoja(mx - a + azar() * 14, y + 11, mx + a + azar() * 14, y + 11, 21, 0), j % 2 ? ORO : 0xffdf98, 1.6);
    }
    // La orilla: hojas de lirio, largas, y tres flores.
    for (const [x, a, b, g, c, t] of [[30, 6, 420, 24, -10, 0], [58, 92, 452, 26, 16, 1], [96, 70, 500, 24, -14, 2], [128, 176, 520, 26, 20, 0], [24, 0, 510, 22, -12, 1], [540, 552, 400, 24, 10, 1], [508, 470, 446, 26, -18, 0], [470, 500, 500, 26, 12, 2], [436, 384, 530, 26, -22, 1], [548, 520, 520, 24, -8, 2], [170, 236, 588, 24, 18, 1], [398, 340, 596, 24, -18, 0]]) vidrio(hoja(x, h + 10, a, b, g, c), [VERDE, MUSGO, 0x4f9a94][t], 2);
    for (const [x, y, r] of [[92, 478, 52], [474, 466, 56], [176, 570, 44], [398, 574, 42]]) { linea([[x, y + r * 0.6], [x + (x < 280 ? -6 : 6), y + 90], [x + (x < 280 ? -4 : 4), h]], 4); lirio(vidrio, x, y, r, [LILA, 0xc2b4f4, 0x7668cc]); }
    // Arriba, la rama con sus glicinas.
    linea([[-10, 60], [70, 34], [170, 44], [270, 20], [380, 30], [470, 14], [570, 40]], 9);
    linea([[170, 44], [215, 70], [262, 62]], 5);
    linea([[470, 14], [440, 60], [470, 92]], 5);
    for (const [x, y, a, b, t] of [[40, 40, 74, 26, 0], [120, 38, 84, 8, 1], [214, 40, 240, 4, 0], [330, 22, 300, 62, 1], [430, 22, 408, 60, 0], [520, 28, 546, 66, 1], [150, 42, 186, 74, 0], [262, 60, 300, 90, 1]]) vidrio(hoja(x, y, a, b, 20, 5), t ? 0x5aa088 : MUSGO, 1.8);
    for (const [x, y, a, l] of [[34, 62, 58, 190], [104, 56, 50, 130], [172, 74, 40, 86], [392, 50, 44, 96], [462, 84, 54, 150], [528, 60, 56, 210]]) racimo(vidrio, x, y, a, l, [0xdcd4fc, 0xb4a6f0, 0x8474d8, 0x4c56b8], 11);
  }, (x, y) => {
    const r = Math.hypot(x - mx, (y - my) * 1.02);
    return rampa([[76, 0xffd890], [130, 0xf2b05e], [185, 0xb08a86], [240, 0x5a7cb4], [320, 0x27508e], [440, 0x16326a], [560, 0x10244e]])(r);
  }, (x, y) => 0.82 + 0.5 * Math.exp(-(((x - mx) ** 2 + (y - my) ** 2) / 26000)));

  // --- La cenefa de arriba del escaparate: hojas de ginkgo sobre la noche. Se repite a lo largo ---
  vidriera(568, 4, 450, 270, ({ linea, vidrio, w, h }) => {
    for (const y of [54, 118, 190]) linea(Array.from({ length: 10 }, (_, i) => [(i * w) / 9, y + Math.sin((i / 9) * 6.283 * 2 + y) * 12]), 2);
    for (let i = 0; i < 9; i++) for (const [a, b, s] of [[0, 54, 0], [54, 118, 0.5], [118, 190, 0.2], [190, h, 0.7]]) { const x = ((i + s) / 9) * w; linea([[x, a - 14], [x + 8, (a + b) / 2], [x - 2, b + 14]], 1.8); }
    // Un látigo que recorre la cenefa, y de él cuelgan los abanicos.
    linea(Array.from({ length: 13 }, (_, i) => [(i * w) / 12, 44 + Math.sin((i / 12) * 6.283) * 24]), 6);
    const abanico = (x, y, r, g, tonos) => {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const [a, b] = [g - 0.95 + (i / n) * 1.9, g - 0.95 + ((i + 1) / n) * 1.9];
        const k = (q) => r * (1 - 0.1 * Math.abs(Math.sin((q - g) * 5)) - (Math.abs(q - g) < 0.05 ? 0.16 : 0));
        vidrio([[x, y], [x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5], [x + Math.cos(a) * k(a), y + Math.sin(a) * k(a)], [x + Math.cos((a + b) / 2) * r * 1.03, y + Math.sin((a + b) / 2) * r * 1.03], [x + Math.cos(b) * k(b), y + Math.sin(b) * k(b)], [x + Math.cos(b) * r * 0.5, y + Math.sin(b) * r * 0.5]], tonos[i % tonos.length], 1.7);
      }
    };
    for (const [x, y, r, g, t] of [[70, 62, 104, 1.75, 0], [186, 66, 82, 1.3, 1], [262, 30, 118, 1.62, 0], [372, 22, 92, 1.9, 1], [128, 150, 74, 1.5, 1], [334, 134, 84, 1.35, 0], [430, 110, 88, 1.7, 0], [28, 168, 66, 1.4, 1], [220, 168, 70, 1.7, 0]]) {
      linea([[x, y], [x + (r % 2 ? 9 : -9), y - 24], [x, y - 60]], 3);
      abanico(x, y, r, g, t ? [AMBAR, ORO, MIEL] : [ORO, 0xffdc8c, AMBAR]);
    }
  }, (x, y) => rampa([[0, 0x2f78a4], [120, 0x1f5488], [270, 0x14305e]])(y), () => 1, true);

  // --- Tres pantallas de lámpara, desenrolladas: arriba, la corona; abajo, el borde ---
  vidriera(568, 282, 450, 176, ({ linea, vidrio, w, h }) => {
    // Glicinas: ramas arriba y racimos que caen hasta el borde.
    for (const y of [40, 74, 108, 142]) linea([[0, y], [w / 2, y + 4], [w, y]], 1.6);
    for (let i = 0; i < 24; i++) linea([[(i * w) / 24, 0], [(i * w) / 24 + 5, h]], 1.6);
    for (let i = 0; i < 9; i++) { const x = ((i + 0.5) * w) / 9; racimo(vidrio, x, 44 + (i % 3) * 8, 46, 118 - (i % 2) * 18, [0xeae6ff, 0x9cc4f4, 0x5f8ce0, 0x3f5cc0], 11); }
    for (let i = 0; i < 12; i++) { const x = (i * w) / 12; vidrio(hoja(x, 6, x + 26, 46 + (i % 2) * 10, 24, 5), i % 3 ? 0x7ab88a : 0xc8d070, 1.6); }
    linea(Array.from({ length: 9 }, (_, i) => [(i * w) / 8, 12 + (i % 2) * 6]), 5);
  }, (x, y) => rampa([[0, 0xffd27a], [80, 0xffbe60], [176, 0xe89a48]])(y), () => 1.12, true);
  vidriera(568, 466, 450, 176, ({ linea, vidrio, w, h }) => {
    // Libélulas boca abajo sobre ámbar.
    for (const [j, y] of [26, 54, 84, 114, 146].entries()) {
      linea([[0, y], [w / 2, y + 3], [w, y]], 1.6);
      const n = 14 + j * 2;
      for (let i = 0; i < n; i++) { const x = ((i + (j % 2) * 0.5) / n) * w; linea([[x, y], [x + 2, y + 32]], 1.5); }
    }
    for (let i = 0; i < 14; i++) linea([[(i * w) / 14, 0], [(i * w) / 14, 26]], 1.5);
    for (let i = 0; i < 9; i++) vidrio(giro(((i + 0.5) * w) / 9, 30 + (i % 2) * 14, 8, 10).slice(0, 10), i % 2 ? 0x6fc0d8 : 0xffe6a8, 1.5);
    for (let i = 0; i < 3; i++) libelula(vidrio, ((i + 0.5) * w) / 3, 104, 118, Math.PI, [0x7fc4d8, 0x5a9cc4, 0xbfe4ec], [0x2f7a80, 0x4fa090]);
  }, (x, y) => rampa([[0, 0xffdc94], [90, 0xffb44e], [176, 0xd87a2a]])(y + Math.sin(x / 40) * 10), () => 1.12, true);
  vidriera(568, 650, 450, 176, ({ linea, vidrio, w, h }) => {
    // Escamas ámbar y una cenefa de amapolas.
    for (let j = 0; j < 5; j++) { const n = 15; for (let i = 0; i < n; i++) { const x = ((i + (j % 2) * 0.5) * w) / n; linea([[x - w / n / 2, j * 22], [x - w / n / 2.6, j * 22 + 17], [x, j * 22 + 24], [x + w / n / 2.6, j * 22 + 17], [x + w / n / 2, j * 22]], 1.7); } }
    linea([[0, 110], [w, 110]], 3);
    for (let i = 0; i < 18; i++) linea([[(i * w) / 18, 110], [(i * w) / 18 + 4, h]], 1.6);
    linea([[0, 158], [w, 158]], 2.4);
    for (let i = 0; i < 6; i++) {
      const [x, y] = [((i + 0.5) * w) / 6, 128 + (i % 2) * 8];
      for (const s of [-1, 1]) vidrio(hoja(x + s * 12, y + 8, x + s * 38, y - 14, 15, s * 5), VERDE, 1.5);
      for (let k = 0; k < 5; k++) { const g = (k / 5) * 6.283 - 1.57; vidrio(giro(x + Math.cos(g) * 12, y + Math.sin(g) * 11, 11.5, 9).slice(0, 9), k % 2 ? 0xe8642c : 0xf08840, 1.5); }
      vidrio(giro(x, y, 6.5, 8).slice(0, 8), 0x24406c, 1.4);
    }
  }, (x, y) => rampa([[0, 0xffe2a0], [100, 0xffb858], [176, 0xe08c3c]])(y), () => 1.12, true);

  // --- El rótulo: una lámpara de pie encendida, sin letras ---
  vidriera(4, 676, 336, 340, ({ linea, vidrio, w, h }) => {
    const [x, y] = [w / 2, 150];
    for (const r of [96, 140, 186, 236]) linea(giro(x, y, r, 30), 2);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283 + 0.1; for (const [p, q, s] of [[60, 96, 0], [96, 140, 0.17], [140, 186, 0], [186, 236, 0.17], [236, 300, 0]]) linea([[x + Math.cos(a + s) * p, y + Math.sin(a + s) * p], [x + Math.cos(a + s) * q, y + Math.sin(a + s) * q]], 1.8); }
    // El pie: un tallo que se abre en raíces, con dos hojas.
    for (const s of [-1, 1]) { vidrio(hoja(x + s * 6, 300, x + s * 92, 226, 30, s * 16), VERDE, 2.4); vidrio(hoja(x, 306, x + s * 74, 322, 24, -s * 8), 0xb87a3a, 2.4); }
    vidrio([[x - 8, 150], [x - 7, 220], [x - 12, 280], [x - 20, 312], [x + 20, 312], [x + 12, 280], [x + 7, 220], [x + 8, 150]], 0xd8964a, 2.4);
    linea([[x - 9, 236], [x + 9, 232]], 2);
    // La pantalla, a gajos, con el borde de ondas.
    const [n, arriba, abajo] = [7, 66, 172];
    for (let i = 0; i < n; i++) {
      const [a, b] = [i / n, (i + 1) / n].map((t) => Math.sin((t - 0.5) * 2.7) / Math.sin(1.35));
      const p = (k, t) => [x + k * (24 + 104 * Math.sin((t * Math.PI) / 2) ** 0.8), arriba + (abajo - arriba) * t * t * 0.62 + (abajo - arriba) * t * 0.38];
      const onda = p((a + b) / 2, 1);
      vidrio([p(a, 0), p(a, 0.4), p(a, 0.75), p(a, 1), [onda[0], onda[1] + 13], p(b, 1), p(b, 0.75), p(b, 0.4), p(b, 0)], [ORO, 0xffd98a, AMBAR][(i * 2) % 3], 2.4);
      if (i) linea([p(a, 0.55), [x + ((a + b) / 2) * 96, arriba + 58], p(b, 0.55)], 1.8);
      vidrio(giro(...p((a + b) / 2, 0.8), 9, 9).slice(0, 9), i % 2 ? 0x6fb4d8 : 0xe8702e, 1.8);
    }
    vidrio([[x - 24, 66], [x - 16, 50], [x, 44], [x + 16, 50], [x + 24, 66]], 0xd8964a, 2.4);
  }, (x, y) => rampa([[60, 0x6f7c98], [130, 0x2a5a94], [200, 0x173a72], [300, 0x0f2450]])(Math.hypot(x - 168, y - 150)), (x, y) => 0.85 + 0.4 * Math.exp(-((x - 168) ** 2 + (y - 150) ** 2) / 16000));

  // --- El paño de la puerta: una libélula sobre juncos ---
  vidriera(348, 676, 212, 340, ({ linea, vidrio, w, h }) => {
    for (const [i, y] of [40, 88, 140, 196, 250, 300].entries()) linea([[0, y + 8], [w * 0.35, y - 8], [w * 0.7, y + 6], [w, y - 6]], 2);
    for (let i = 1; i < 6; i++) linea([[(i * w) / 6, 0], [(i * w) / 6 + 10, h * 0.4], [(i * w) / 6 - 6, h]], 1.8);
    for (const [x, a, b, g, c, t] of [[20, 44, 150, 20, 10, 0], [52, 20, 190, 20, -8, 1], [190, 168, 130, 20, -12, 1], [160, 190, 200, 20, 8, 0], [110, 90, 220, 20, -10, 0], [128, 146, 236, 18, 8, 1]]) vidrio(hoja(x, h + 8, a, b, g, c), t ? MUSGO : 0x4f9a94, 2);
    libelula(vidrio, 106, 118, 168, 0.22, [ORO, AMBAR, 0xffe6ae], [0x5fb0c8, 0x2f7a96]);
  }, (x, y) => rampa([[0, 0x1c4a80], [150, 0x3a80b0], [260, 0x24588a], [340, 0x15325e]])(y));

  // --- Hojas de vidrio sin cortar, para las estanterías: ocho muestras ---
  const muestras = [0xf0a040, 0x2a5a9a, 0xffd890, 0x3f8a8a, 0xc86a2a, 0x7c74c8, 0x1c3a70, 0x9cc8dc];
  const sin = final.createImageData(450, 182);
  for (let y = 0; y < 182; y++) for (let x = 0; x < 450; x++) {
    const k = Math.min(7, Math.floor(x / 56.25));
    const veta = ruido(x / 18 + k * 31, y / 46 + k * 7 + ruido(x / 30, y / 30) * 2) * 0.65 + ruido(x / 6, y / 16 + k * 50) * 0.35;
    sin.data.set([...hex(muestras[k]).map((c) => Math.min(255, c * (0.5 + veta) + Math.max(0, veta - 0.62) * 130)), 255], (y * 450 + x) * 4);
  }
  final.putImageData(sin, 568, 834);
  return lienzo.toDataURL('image/png').split(',')[1];
}

const aqui = mkdtempSync(join(tmpdir(), 'vitrales-'));
try {
  writeFileSync(join(aqui, 'v.html'), `<body style="margin:0"><canvas></canvas><pre id="sale"></pre><script>${pintar};document.getElementById('sale').textContent=pintar()</script>`);
  const pagina = execFileSync('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--user-data-dir=${join(aqui, 'perfil')}`, '--no-first-run', '--virtual-time-budget=60000', '--dump-dom', `file:///${join(aqui, 'v.html').replaceAll('\\', '/')}`], { maxBuffer: 1 << 28, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const png = Buffer.from(pagina.match(/<pre id="sale">([^<]+)/)[1], 'base64');
  const copia = process.argv[2] ?? join(aqui, 'v.png');
  writeFileSync(copia, png);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', copia, '-quality', '90', 'public/ciudad/vitrales.webp'], { stdio: 'inherit' });
} finally {
  rmSync(aqui, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
