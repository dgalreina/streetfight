/**
 * Lo único grabado de lo que se oye: los gritos al recibir un golpe y al morir. Una voz inventada los lee, no los grita: son de personas
 * de verdad, una por personaje, de dominio público (CC0), sacadas de opengameart.org: «Male Grunt/Yelling sounds», de HaelDB, y para el
 * Mudo, «grunts of male death and pain», de thebardofblasphemy. Los de la chica del látigo los grita su propia voz, con
 * el motor de ElevenLabs que actúa (eleven_v3 y v4, «[shouting in pain] ¡AAAGH!»), para que suene siempre a la misma persona: si cambia de
 * voz, hay que volver a hacerlos.
 */

/** Cada archivo es `personaje-cual.wav`, con el número de caracteres.ts, `personaje-mcual.wav` los de morir y `personaje-acual.wav` los de hacer fuerza al atacar. */
const archivos = import.meta.glob<string>('../voces/quejidos/*.wav', { eager: true, query: '?url', import: 'default' });
/** Mucho más agudo que los demás (500 Hz, y ellos 330): parecía de otra persona (lo notó el 30-12-2026). */
const DESENTONA = '6-6.wav';
const todos = new Map<string, AudioBuffer[]>();
const ultimos = new Map<string, AudioBuffer>();
let pedidos = false;

/** Los descarga, la primera vez que ya puede sonar algo. */
export function cargarQuejidos(contexto: BaseAudioContext) {
  if (pedidos) return;
  pedidos = true;
  for (const [ruta, url] of Object.entries(archivos)) {
    if (ruta.endsWith(DESENTONA)) continue;
    const cual = /(\d+-[ma]?)\d+[^/]*$/.exec(ruta)![1];
    void fetch(url)
      .then((r) => r.arrayBuffer())
      .then((datos) => contexto.decodeAudioData(datos))
      .then((audio) => todos.set(cual, [...(todos.get(cual) ?? []), audio]))
      .catch(() => {}); // Sin ese quejido: se queda callado.
  }
}

/** Uno de los suyos, sin repetir el último. */
export function quejido(quien: number, de: '' | 'm' | 'a' = '') {
  const cual = `${quien}-${de}`;
  const suyos = todos.get(cual) ?? [];
  const nuevos = suyos.length > 1 ? suyos.filter((a) => a !== ultimos.get(cual)) : suyos;
  const elegido = nuevos[Math.floor(Math.random() * nuevos.length)];
  if (elegido) ultimos.set(cual, elegido);
  return elegido;
}
