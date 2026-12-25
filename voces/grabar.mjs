/**
 * Graba los gritos fijos de los enemigos (los de `grabadas` en voces/personalidades.json) con las voces de Google que actúan
 * y los deja en public/voces. Lo demás que dicen se inventa jugando (servidor/frases.ts). Quedan:
 * un MP3 por personalidad con todas sus frases seguidas, y voces.json con el tono y dónde empieza y acaba cada una.
 *
 *   node --env-file=.env voces/grabar.mjs           graba lo que falte y monta los MP3
 *   node --env-file=.env voces/grabar.mjs cuenta    solo dice cuánto falta, sin gastar
 *
 * Cada toma se guarda en voces/tomas (fuera del repositorio): si se cambia una frase, solo se vuelve a grabar esa.
 * Usa GEMINI_API_KEY y gasta en la cuenta de Google del usuario: pedirle permiso antes.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const MODELO = 'gemini-3.8-flash-lite-tts';
const BASE = 'Español de España, acento de Madrid, en plena pelea callejera, natural y nada de locutor. ';
const A_LA_VEZ = 6;
const ESPERA = 45_000;
/** Fuerza media con que quedan todas, y tope para que no chasquen. */
const [MEDIA, TOPE] = [0.11, 0.95];
const SILENCIO = 0.02;

const raiz = new URL('..', import.meta.url);
const tomas = new URL('voces/tomas/', raiz);
const carpeta = new URL('public/voces/', raiz);
const personalidades = JSON.parse(await readFile(new URL('voces/personalidades.json', raiz), 'utf8'));
await mkdir(tomas, { recursive: true });

const frases = personalidades.flatMap((p, cual) =>
  Object.entries(p.grabadas).flatMap(([clase, textos]) =>
    textos.map((texto) => ({ ...p, cual, clase, texto, toma: new URL(`${createHash('sha1').update([MODELO, p.voz, BASE + p.estilo, texto].join('|')).digest('hex').slice(0, 16)}.wav`, tomas) })),
  ),
);

class Tope extends Error {}

async function grabar({ voz, estilo, texto, toma }, intento = 1) {
  const respuesta = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(ESPERA),
    body: JSON.stringify({
      model: MODELO,
      input: [{ type: 'user_input', content: [{ type: 'text', text: texto, annotations: [{ type: 'speech_metadata', style: BASE + estilo }] }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: voz }] },
    }),
  }).catch((error) => error);
  if (respuesta.ok) {
    const audio = ((await respuesta.json()).steps ?? []).flatMap((s) => s.content ?? []).find((c) => c.data);
    if (audio) return writeFile(toma, Buffer.from(audio.data, 'base64'));
  }
  const motivo = respuesta instanceof Error ? respuesta.message : `${respuesta.status} ${respuesta.bodyUsed ? 'sin audio' : (await respuesta.text()).slice(0, 300)}`;
  if (/per day/.test(motivo)) throw new Tope(motivo);
  if (intento === 4) throw new Error(`«${texto}»: ${motivo}`);
  const pide = Number(/retry in (\d+)s/.exec(motivo)?.[1] ?? 2 * intento);
  await new Promise((listo) => setTimeout(listo, (pide + 1) * 1000));
  return grabar({ voz, estilo, texto, toma }, intento + 1);
}

/** El sonido de una toma, sin los silencios de los lados y con la misma fuerza que las demás. */
async function limpiar(toma) {
  const wav = await readFile(toma);
  const inicio = wav.indexOf('data', 12, 'latin1') + 8;
  const datos = Float32Array.from({ length: (wav.length - inicio) >> 1 }, (_, i) => wav.readInt16LE(inicio + 2 * i) / 32768);
  const hz = wav.readUInt32LE(24);
  let [de, a] = [datos.findIndex((v) => Math.abs(v) > SILENCIO), datos.length - 1];
  if (de < 0) throw new Error(`Toma muda: ${toma}`);
  while (Math.abs(datos[a]) <= SILENCIO) a--;
  const util = datos.subarray(Math.max(0, de - 0.03 * hz), a + 0.08 * hz);
  const alto = util.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const suena = util.filter((v) => Math.abs(v) > SILENCIO);
  const media = Math.sqrt(suena.reduce((s, v) => s + v * v, 0) / suena.length);
  const k = Math.min(MEDIA / media, TOPE / alto);
  const pcm = Buffer.alloc(util.length * 2);
  util.forEach((v, i) => pcm.writeInt16LE(Math.round(v * k * 32767), 2 * i));
  const { status, stdout, stderr } = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 's16le', '-ar', String(hz), '-ac', '1', '-i', '-', '-b:a', '56k', '-f', 'mp3', '-'], { input: pcm, maxBuffer: 1e8 });
  if (status) throw new Error(String(stderr));
  return { mp3: stdout, segundos: util.length / hz };
}

const faltan = frases.filter((f) => !existsSync(f.toma));
console.log(`${frases.length} frases; faltan ${faltan.length}, de ${faltan.reduce((s, f) => s + f.texto.length, 0)} letras`);
if (process.argv[2] === 'cuenta') process.exit();
if (faltan.length && !process.env.GEMINI_API_KEY) throw new Error('Falta GEMINI_API_KEY en el entorno');

const cola = [...faltan];
let hechas = 0;
let tope;
await Promise.all(
  Array.from({ length: A_LA_VEZ }, async () => {
    while (cola.length && !tope) {
      try {
        await grabar(cola.shift());
        if (++hechas % 20 === 0) console.log(hechas, 'grabadas');
      } catch (error) {
        console.log(error.message);
        if (error instanceof Tope) tope = error;
      }
    }
  }),
);
const quedan = frases.filter((f) => !existsSync(f.toma)).length;
if (quedan) {
  console.log(`Quedan ${quedan} por grabar: los MP3 se dejan como estaban. Al repetir, sigue por donde iba.`);
  process.exit(1);
}

await mkdir(carpeta, { recursive: true });
const indice = [];
for (const [cual, { nombre, tono }] of personalidades.entries()) {
  const trozos = [];
  const sitios = {};
  let desde = 0;
  for (const f of frases.filter((f) => f.cual === cual)) {
    const { mp3, segundos: dura } = await limpiar(f.toma);
    // Alguna toma sale con ruidos o frases de más: se ve porque dura demasiado para lo que dice.
    if (dura > 1.6 + f.texto.replace(/<.*?>/g, 'jajajajaja').length / 7) console.log(`Revisar: ${dura.toFixed(1)} s para «${f.texto}» (${f.toma.pathname.split('/').pop()})`);
    (sitios[f.clase] ??= []).push([desde, desde + mp3.length]);
    desde += mp3.length;
    trozos.push(mp3);
  }
  indice.push({ tono, frases: sitios });
  await writeFile(new URL(`${cual}.mp3`, carpeta), Buffer.concat(trozos));
  console.log(nombre, trozos.length, 'frases,', Math.round(desde / 1024), 'KB');
}
await writeFile(new URL('voces.json', carpeta), JSON.stringify(indice));
