/** Lo único grabado de lo que se oye: los quejidos al recibir un golpe. Inventarlos sobre la marcha llegaría tarde. */

/** Cada archivo es `personaje-cual.wav`, con el número de caracteres.ts. */
const archivos = import.meta.glob<string>('../voces/quejidos/*.wav', { eager: true, query: '?url', import: 'default' });
const todos = new Map<number, AudioBuffer[]>();
const ultimos = new Map<number, AudioBuffer>();
let pedidos = false;

/** Los descarga, la primera vez que ya puede sonar algo. */
export function cargarQuejidos(contexto: BaseAudioContext) {
  if (pedidos) return;
  pedidos = true;
  for (const [ruta, url] of Object.entries(archivos)) {
    const quien = Number(/(\d+)-[^/]*$/.exec(ruta)![1]);
    void fetch(url)
      .then((r) => r.arrayBuffer())
      .then((datos) => contexto.decodeAudioData(datos))
      .then((audio) => todos.set(quien, [...(todos.get(quien) ?? []), audio]))
      .catch(() => {}); // Sin ese quejido: se queda callado.
  }
}

/** Uno de los suyos, sin repetir el último. Para el grito de morir, de los más largos. */
export function quejido(quien: number, muere = false) {
  const todosSuyos = todos.get(quien) ?? [];
  const suyos = muere ? [...todosSuyos].sort((a, b) => b.duration - a.duration).slice(0, 2) : todosSuyos;
  const nuevos = suyos.length > 1 ? suyos.filter((a) => a !== ultimos.get(quien)) : suyos;
  const elegido = nuevos[Math.floor(Math.random() * nuevos.length)];
  if (elegido) ultimos.set(quien, elegido);
  return elegido;
}
