/**
 * Lo único grabado de lo que se oye: los gritos al recibir un golpe y al morir. Una voz inventada los lee, no los grita: son de personas
 * de verdad, una por personaje, de dominio público (CC0), sacadas de opengameart.org: «Male Grunt/Yelling sounds», de HaelDB, y para el
 * Mudo, «grunts of male death and pain», de thebardofblasphemy.
 */

/** Cada archivo es `personaje-cual.wav`, con el número de caracteres.ts, y `personaje-mcual.wav` los de morir. */
const archivos = import.meta.glob<string>('../voces/quejidos/*.wav', { eager: true, query: '?url', import: 'default' });
const todos = new Map<string, AudioBuffer[]>();
const ultimos = new Map<string, AudioBuffer>();
let pedidos = false;

/** Los descarga, la primera vez que ya puede sonar algo. */
export function cargarQuejidos(contexto: BaseAudioContext) {
  if (pedidos) return;
  pedidos = true;
  for (const [ruta, url] of Object.entries(archivos)) {
    const cual = /(\d+-m?)\d+[^/]*$/.exec(ruta)![1];
    void fetch(url)
      .then((r) => r.arrayBuffer())
      .then((datos) => contexto.decodeAudioData(datos))
      .then((audio) => todos.set(cual, [...(todos.get(cual) ?? []), audio]))
      .catch(() => {}); // Sin ese quejido: se queda callado.
  }
}

/** Uno de los suyos, sin repetir el último. */
export function quejido(quien: number, muere = false) {
  const cual = `${quien}-${muere ? 'm' : ''}`;
  const suyos = todos.get(cual) ?? [];
  const nuevos = suyos.length > 1 ? suyos.filter((a) => a !== ultimos.get(cual)) : suyos;
  const elegido = nuevos[Math.floor(Math.random() * nuevos.length)];
  if (elegido) ultimos.set(cual, elegido);
  return elegido;
}
