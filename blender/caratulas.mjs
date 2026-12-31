/**
 * Junta en public/ciudad/caratulas.webp las carátulas de la tienda de videojuegos y las portadas de la de discos, sacadas de referencias/juegos
 * (privadas), y en discos.webp los demás discos, todos distintos. Los sitios van igual en CARATULAS, PANTALLAS, PORTADAS y DISCOS, en src/ciudad/materiales.ts. Se lanza desde la raíz: node blender/caratulas.mjs
 */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
const de = 'referencias/juegos/';
const alta = (f, i) => ({ f, w: 248, h: 344, x: 4 + (i % 4) * 256, y: 4 + Math.floor(i / 4) * 352 });
const cuadrada = (f, x, y) => ({ f, w: 248, h: 248, x, y });
const piezas = [
  // Devil May Cry 1, 3 y 5; Final Fantasy XVI, casi cuadrada, entera para que se lea el título; Tekken 8, 7 y 3, y Crash.
  ...['0.jpg', '1.jpg', '2.jpg', '3.png', '4.jpg', '5.jpg', '6.jpg', '8.jpg'].map(alta).map((p) => (p.f === '3.png' ? { ...p, antes: 'scale=248:300,pad=248:344:0:0:color=0x17191c,' } : p)),
  // Lo que se ve en la tele y en las máquinas: trozos de las mismas, sin letras.
  { f: '2.jpg', antes: 'crop=273:154:0:30,', w: 504, h: 284, x: 4, y: 712 },
  { f: '5.jpg', antes: 'crop=265:149:0:78,', w: 504, h: 284, x: 516, y: 712 },
  // El Crash de 1996 y los discos de Madonna.
  cuadrada('9.png', 1028, 4), cuadrada('disco-1.png', 1028, 260), cuadrada('disco-0.png', 1028, 516), cuadrada('disco-2.png', 1028, 772),
  cuadrada('disco-3.png', 1284, 4), cuadrada('disco-4.png', 1284, 260),
  cuadrada('disco-15.png', 1284, 516),
];
/** Los pega todos en una imagen de ese tamaño. */
function juntar(piezas, ancho, alto, salida) {
  const filtros = piezas.map(({ antes = '', w, h }, i) => `[${i}]${antes}scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},setsar=1[p${i}]`);
  const pone = piezas.map(({ x, y }, i) => `[${i ? `q${i}` : 'base'}][p${i}]overlay=${x}:${y}[q${i + 1}]`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...piezas.flatMap(({ f }) => ['-i', de + f]), '-filter_complex',
    [`color=black:s=${ancho}x${alto}[base]`, ...filtros, ...pone].join(';'), '-map', `[q${piezas.length}]`, '-frames:v', '1', '-quality', '88', `public/ciudad/${salida}`], { stdio: 'inherit' });
}
juntar(piezas, 1536, 1024, 'caratulas.webp');

// Barajados a saltos, para que no caigan juntos los de la misma persona: vienen seguidos por orden de lista.
const todos = readdirSync(`${de}discos`).sort();
const salto = [23, 19, 17, 13].find((s) => todos.length % s);
const discos = todos.map((_, i) => todos[(i * salto) % todos.length]);
if (discos.length > 64) throw new Error('No caben más de 64 discos');
juntar(discos.map((f, i) => ({ f: `discos/${f}`, w: 156, h: 156, x: 2 + (i % 8) * 160, y: 2 + Math.floor(i / 8) * 160 })), 1280, 1280, 'discos.webp');
console.log(`${discos.length} discos: que coincida con CUANTOS_DISCOS, en src/ciudad/materiales.ts`);
