// Separa un sonido con varias frases seguidas. Hay pausas también dentro de cada frase, así que no basta con buscar los silencios:
// se eligen los que dejan a cada frase la duración que le toca por sus letras.

/** Segundos que se miran de una vez, volumen por debajo del que es silencio y lo que tiene que durar para poder cortar ahí. */
const PASO = 0.02;
const SILENCIO = 0.02;
const MINIMO = 0.14;
/** Letras que valen una risa o un suspiro, y las que se suman a cada frase: las muy cortas se dicen más despacio. */
const GESTO = 14;
const BASE = 5;
/** Cuánto cuenta que el silencio sea largo frente a que cuadre la duración. */
const LARGO = 0.9;

const peso = (texto: string) => BASE + texto.replace(/<[^>]*>/g, 'x'.repeat(GESTO)).replace(/[^\p{L}]/gu, '').length + 2 * (texto.match(/[.,!?…]+/g)?.length ?? 0);

/** De cada frase, un WAV; nada si no hay por dónde cortar. */
export function cortar(wav: Buffer, textos: readonly string[]): Buffer[] | undefined {
  const inicio = wav.indexOf('data', 12, 'latin1') + 8;
  const hz = wav.readUInt32LE(24);
  const paso = Math.round(PASO * hz);
  const pasos = Math.floor((wav.length - inicio) / 2 / paso);
  const suena = Array.from({ length: pasos }, (_, i) => {
    for (let k = 0; k < paso; k++) if (Math.abs(wav.readInt16LE(inicio + 2 * (i * paso + k))) > SILENCIO * 32768) return true;
    return false;
  });
  const de = suena.indexOf(true);
  const a = suena.lastIndexOf(true) + 1;
  if (de < 0) return;
  /** Silencios entre medias: dónde empiezan y dónde acaban. */
  const huecos: [number, number][] = [];
  for (let i = de; i < a; i++) {
    if (suena[i]) continue;
    const empieza = i;
    while (!suena[i]) i++;
    if ((i - empieza) * PASO >= MINIMO) huecos.push([empieza, i]);
  }
  if (huecos.length < textos.length - 1) return;

  const pesos = textos.map(peso);
  const total = pesos.reduce((s, p) => s + p, 0);
  const hablado = a - de - huecos.reduce((s, [x, y]) => s + y - x, 0);
  // Lo hablado, sin silencios, hasta cada hueco: es lo que se compara con las letras.
  const callado = [0];
  for (const [x, y] of huecos) callado.push(callado.at(-1)! + y - x);
  const hasta = [...huecos.map(([x], h) => x - de - callado[h]), hablado];
  /** Lo mal que cuadra la frase `f` entre dos cortes. */
  const cuadra = (f: number, desde: number, fin: number) => (fin > desde ? 3 * Math.log((fin - desde) / hablado / (pesos[f] / total)) ** 2 : Infinity);
  // mejor[f][h]: lo peor que sale poniendo el corte tras la frase f en el hueco h.
  const mejor = textos.slice(1).map(() => huecos.map(() => ({ mal: Infinity, antes: -1 })));
  for (let f = 0; f < textos.length - 1; f++) {
    huecos.forEach(([x, y], h) => {
      const premio = LARGO * Math.log((y - x) * PASO / MINIMO);
      if (!f) mejor[0][h] = { mal: cuadra(0, 0, hasta[h]) - premio, antes: -1 };
      else for (let g = 0; g < h; g++) {
        const mal = mejor[f - 1][g].mal + cuadra(f, hasta[g], hasta[h]) - premio;
        if (mal < mejor[f][h].mal) mejor[f][h] = { mal, antes: g };
      }
    });
  }
  const cortes: number[] = [];
  if (textos.length > 1) {
    const ultima = textos.length - 1;
    const finales = mejor[ultima - 1].map(({ mal }, h) => mal + cuadra(ultima, hasta[h], hablado));
    let h = finales.indexOf(Math.min(...finales));
    if (!Number.isFinite(finales[h])) return;
    for (let f = ultima - 1; f >= 0; f--) {
      cortes.unshift(h);
      h = mejor[f][h].antes;
    }
  }
  return textos.map((_, f) => {
    const x = f ? huecos[cortes[f - 1]][1] - 2 : de;
    const y = f < cortes.length ? huecos[cortes[f]][0] + 3 : a;
    const datos = wav.subarray(inicio + 2 * paso * Math.max(0, x), inicio + 2 * paso * Math.min(pasos, y));
    const cabecera = Buffer.from(wav.subarray(0, inicio));
    cabecera.writeUInt32LE(inicio - 8 + datos.length, 4);
    cabecera.writeUInt32LE(datos.length, inicio - 4);
    return Buffer.concat([cabecera, datos]);
  });
}
