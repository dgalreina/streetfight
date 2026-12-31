import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import grabadas from '../voces/grabadas.json' with { type: 'json' };
import latigadora from '../voces/latigadora.json' with { type: 'json' };
import { declamar, INDICA } from './eleven.ts';

// Graba con la voz de Xemini las frases de voces/grabadas.json que falten en voces/grabadas (gasta créditos). Para repetir una, borrarla.
// node --env-file=.env servidor/grabar.ts

const CARPETA = new URL('../voces/grabadas/', import.meta.url);
mkdirSync(CARPETA, { recursive: true });
const faltan = Object.entries(grabadas).flatMap(([cuando, frases]) =>
  frases.map(([texto, tono], i) => ({ archivo: new URL(`${cuando}-${i}.mp3`, CARPETA), dice: `${INDICA[tono as keyof typeof INDICA]} ${texto}` })),
).filter(({ archivo }) => !existsSync(archivo));
const { audios, gastado, fallo } = await declamar(faltan.map((f) => f.dice), latigadora.eleven, process.env.ELEVENLABS_API_KEY!, new AbortController().signal);
audios.forEach((audio, i) => audio && writeFileSync(faltan[i].archivo, Buffer.from(audio, 'base64')));
console.log(`${audios.filter(Boolean).length} de ${faltan.length}, ${gastado} créditos${fallo ? `; ha fallado: ${fallo}` : ''}`);
