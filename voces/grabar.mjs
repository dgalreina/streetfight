/**
 * Graba las frases de los enemigos con las voces de Google y las deja en public/voces: un MP3 por voz con todas
 * seguidas, y voces.json con dónde empieza y acaba cada una. Solo hace falta repetirlo si cambian frases.json o VOCES.
 *
 *   GOOGLE_TTS_API_KEY=... node voces/grabar.mjs
 *
 * La clave se usa solo aquí: no va ni al repositorio ni a la web. Gasta en la cuenta de Google del usuario: pedirle permiso antes.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const ENDPOINT = 'https://eu-texttospeech.googleapis.com/v1/text:synthesize';
/** Una por enemigo, por orden. */
const VOCES = ['Orus', 'Algenib', 'Puck', 'Fenrir', 'Sadachbia'];
const ESPERA = 15_000;

const raiz = new URL('..', import.meta.url);
const clave = process.env.GOOGLE_TTS_API_KEY;
if (!clave) throw new Error('Falta GOOGLE_TTS_API_KEY en el entorno');
const frases = JSON.parse(await readFile(new URL('voces/frases.json', raiz), 'utf8'));

async function decir(texto, voz, intento = 1) {
  try {
    const respuesta = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'X-Goog-Api-Key': clave, 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { text: texto }, voice: { languageCode: 'es-ES', name: `es-ES-Chirp3-HD-${voz}` }, audioConfig: { audioEncoding: 'MP3', speakingRate: 1.12 } }),
      signal: AbortSignal.timeout(ESPERA),
    });
    if (!respuesta.ok) throw new Error(`Google respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 200)}`);
    return Buffer.from((await respuesta.json()).audioContent, 'base64');
  } catch (error) {
    if (intento === 3) throw error;
    return decir(texto, voz, intento + 1);
  }
}

const carpeta = new URL('public/voces/', raiz);
await mkdir(carpeta, { recursive: true });
const todas = Object.entries(frases).flatMap(([clase, textos]) => textos.map((texto, i) => ({ clase, i, texto })));
/** Por voz: { clase: [[desde, hasta], ...] }, en bytes. */
const indice = [];
for (const voz of VOCES) {
  const trozos = [];
  for (let i = 0; i < todas.length; i += 8) trozos.push(...(await Promise.all(todas.slice(i, i + 8).map((f) => decir(f.texto, voz)))));
  const sitios = {};
  let desde = 0;
  todas.forEach(({ clase }, i) => {
    (sitios[clase] ??= []).push([desde, desde + trozos[i].length]);
    desde += trozos[i].length;
  });
  indice.push(sitios);
  await writeFile(new URL(`${indice.length - 1}.mp3`, carpeta), Buffer.concat(trozos));
  console.log(voz, todas.length, 'frases,', Math.round(desde / 1024), 'KB');
}
await writeFile(new URL('voces.json', carpeta), JSON.stringify(indice));
