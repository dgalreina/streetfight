/**
 * Los movimientos de la chica del látigo: posturas de pasarela y de esgrima, con pausas largas y golpes secos. Mira a +Z y su derecha
 * es -X. Las manos se dan desde la base del cuello; los pies, por la puntera. Metros y radianes; los giros: inclina, gira y ladea.
 */

export interface Postura {
  /** La cadera: dónde está, y cómo gira. */
  cad: number[];
  gc: number[];
  /** Cintura y pecho, desde lo de debajo; y la cabeza, hacia dónde mira de verdad. */
  cin: number[];
  pec: number[];
  cab: number[];
  /** La mano del látigo, hacia dónde va la hoja y hacia dónde sale el codo. */
  md: number[];
  bl: number[];
  codo: number[];
  /** La otra: dónde está, hacia dónde van los dedos, a dónde mira la palma, el codo y su gesto. */
  mi: number[];
  di: number[];
  ni: number[];
  codi: number[];
  hi: number[];
  /** Los pies: x, z, alto de la puntera, giro y cuánto se levanta el talón. */
  pd: number[];
  pi: number[];
  /** Cuánto se suelta el látigo (0, espada) y cuánto manda la mano sobre él. */
  suelto: number[];
  /** Cuánto lo tiene enroscado en alguien (0 a 1), y a qué distancia de ella tiene que acabar ese alguien. */
  coge: number[];
  /** Lo que avanza (x, z) y gira todo el cuerpo desde que empieza. */
  va: number[];
}
export type Clave = { t: number } & Partial<Postura>;
export interface Claves {
  dura: number;
  bucle?: boolean;
  claves?: Clave[];
  /** Los de andar y correr se calculan: a cada parte del paso (de 0 a 1), su postura. */
  paso?: (fase: number) => Postura;
  /** Lo que avanza por segundo. */
  rapidez?: number;
}

/** Su puño, a la medida del mango: con el del protagonista se le mete en los dedos. */
export const EMPUÑA = [0.53, 1.19, 0.97, 1.27, 0.99, 1.13, 0.65, 2.13, 0, 0.26, 0.74, -0.12, -0.11];
/** Los dedos de la otra mano: largos y sueltos, como de bailarina. */
const FINA = [0.02, 0.18, 0.2, 0.35, 0.34, 0.5, 0.42, 0.55, 0.05, 0.45, 0.3, 0.1, 0.15];
const TENSA = [-0.12, 0.1, -0.05, 0.22, 0.02, 0.32, 0.0, 0.3, 0.16, 0.8, 0.12, 0, 0];
/** Señalando con el índice; y la mano abierta, ofreciendo o cortando el aire. */
const INDICE = [0.0, 0.06, 1.2, 1.5, 1.3, 1.5, 1.35, 1.5, 0.02, 0.35, 0.7, -0.1, -0.1];
const ABIERTA = [0.04, 0.1, 0.07, 0.15, 0.1, 0.2, 0.13, 0.26, 0.13, 0.75, 0.08, 0, 0];
const CADERA = [0.35, 0.35, 0.4, 0.4, 0.45, 0.45, 0.5, 0.5, 0.03, 0.9, -0.1, 0.1, 0.1];

const canales = new WeakMap<Claves, Record<string, { t: number[]; v: number[][]; m: number[][] }>>();

/** Cada parte del cuerpo va por su cuenta: solo cuentan las claves que la nombran. Entre dos, sin pasarse de largo (Fritsch y Carlson). */
function preparar({ claves, dura, bucle }: Claves) {
  const todo: Record<string, { t: number[]; v: number[][]; m: number[][] }> = {};
  for (const k of Object.keys(claves![0]).filter((n) => n !== 't') as (keyof Postura)[]) {
    const suyas = claves!.filter((c) => c[k]).map((c) => [c.t, c[k]!] as const);
    if (bucle && suyas.length > 1) {
      const [a, z] = [suyas[0], suyas[suyas.length - 1]];
      if (z[0] < dura) suyas.push([dura + a[0], a[1]]);
      suyas.unshift([suyas[suyas.length - 2][0] - dura, suyas[suyas.length - 2][1]]);
      suyas.push([suyas[2][0] + dura, suyas[2][1]]);
    }
    const [t, v] = [suyas.map((s) => s[0]), suyas.map((s) => s[1] as number[])];
    const m = v.map((fila) => fila.map(() => 0));
    for (let c = 0; c < v[0].length; c++) {
      const cuesta = (i: number) => (v[i + 1][c] - v[i][c]) / (t[i + 1] - t[i]);
      for (let i = 1; i < v.length - 1; i++) {
        const [a, b] = [cuesta(i - 1), cuesta(i)];
        const [ha, hb] = [t[i] - t[i - 1], t[i + 1] - t[i]];
        m[i][c] = a * b <= 0 ? 0 : (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
      }
    }
    todo[k] = { t, v, m };
  }
  return todo;
}

/** La postura de ese gesto en ese momento. */
export function muestra(gesto: Claves, momento: number): Postura {
  const t = gesto.bucle ? ((momento % gesto.dura) + gesto.dura) % gesto.dura : Math.min(Math.max(momento, 0), gesto.dura);
  if (gesto.paso) return gesto.paso(t / gesto.dura);
  let pistas = canales.get(gesto);
  if (!pistas) canales.set(gesto, (pistas = preparar(gesto)));
  const sale = {} as Postura;
  for (const [k, { t: ts, v, m }] of Object.entries(pistas) as [keyof Postura, { t: number[]; v: number[][]; m: number[][] }][]) {
    let i = 0;
    while (i < ts.length - 2 && t >= ts[i + 1]) i++;
    if (ts.length === 1 || t <= ts[0]) sale[k] = v[0];
    else if (t >= ts[ts.length - 1]) sale[k] = v[ts.length - 1];
    else {
      const h = ts[i + 1] - ts[i];
      const x = (t - ts[i]) / h;
      const [x2, x3] = [x * x, x * x * x];
      sale[k] = v[i].map((a, c) => (2 * x3 - 3 * x2 + 1) * a + (x3 - 2 * x2 + x) * h * m[i][c] + (3 * x2 - 2 * x3) * v[i + 1][c] + (x3 - x2) * h * m[i + 1][c]);
    }
  }
  return sale;
}

const CODO = { codo: [-0.95, -0.2, -0.25], codi: [0.8, -0.35, -0.6] };

/** Plantada como en la lámina: una cadera más alta, la mano en ella y la espada baja. */
const PLANTADA: Omit<Clave, 't'> = {
  cad: [0.045, 1.068, 0], gc: [0.02, -0.2, 0.13], cin: [0.02, 0.06, -0.12], pec: [-0.09, 0.12, -0.07], cab: [0.07, 0.02, 0.05],
  md: [-0.34, -0.575, 0.07], bl: [-0.3, -0.66, 0.68], mi: [0.262, -0.455, -0.015], di: [-0.62, -0.42, 0.66], ni: [-0.75, 0.1, -0.65], hi: CADERA,
  ...CODO, codi: [1, 0.05, -0.55], pi: [0.115, 0.0, 0, 0.22, 0], pd: [-0.2, 0.2, 0, -0.42, 0.02], suelto: [0, 1], coge: [0, 2.7], va: [0, 0, 0],
};

/** En guardia: la espada por delante, apuntándote a la cara, con el codo abajo y pegado; la otra mano, abierta y baja, a su lado. Nunca con la mano detrás: se veía raro (lo señaló el 29-12-2026). */
const EN_GUARDIA: Omit<Clave, 't'> = {
  cad: [-0.02, 0.985, -0.07], gc: [0.06, -0.38, 0.03], cin: [0.04, 0.02, 0.02], pec: [-0.03, 0.1, 0.04], cab: [0.08, 0.05, 0.08],
  md: [-0.22, -0.27, 0.34], bl: [0.14, 0.42, 0.9], mi: [0.4, -0.33, 0.1], di: [0.62, -0.1, 0.75], ni: [0.1, -1, 0], hi: FINA,
  codo: [-0.6, -0.95, -0.1], codi: [0.75, -0.6, -0.3], pi: [0.09, 0.3, 0, -0.05, 0.02], pd: [-0.16, -0.36, 0, -1.05, 0.28], suelto: [0, 1], coge: [0, 2.7], va: [0, 0, 0],
};
const guardia = (t: number, mas: Partial<Postura> = {}): Clave => ({ t, ...EN_GUARDIA, ...mas });

const { sin, cos, PI, max, min } = Math;
const suave = (x: number, a: number, b: number) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Un pie a lo largo del paso, que empieza al posarlo: apoyado, va hacia atrás a la misma velocidad que avanza ella; luego vuela.
 * Los tiempos, de una persona real (100STYLE, «Proud»): talón primero, y el pie se dobla casi 70° al despegar.
 */
function pisada(fase: number, { apoya, largo, alto, dobla, cruza, abre }: { apoya: number; largo: number; alto: number; dobla: number; cruza: number; abre: number }, lado: number) {
  const f = ((fase % 1) + 1) % 1;
  const [delante, detras] = [largo * 0.5, -largo * 0.5];
  if (f < apoya) {
    const t = f / apoya;
    return [lado * cruza, delante + (detras - delante) * t, 0, lado * abre, dobla * suave(t, 0.55, 1) ** 1.4 - 0.2 * (1 - suave(t, 0, 0.14))];
  }
  const t = (f - apoya) / (1 - apoya);
  const vuelo = t - 0.16 * sin(2 * PI * t) * (1 - t);
  return [lado * (cruza + 0.045 * sin(PI * t)), detras + (delante - detras) * vuelo, alto * sin(PI * t ** 0.8) ** 1.2, lado * abre, dobla * (1 - suave(t, 0.1, 0.72)) - 0.2 * suave(t, 0.6, 1)];
}

const ANDA = { dura: 1.06, rapidez: 1.42 };
/** De pasarela: un pie delante del otro, la cadera cae a cada paso y arriba no se mueve casi nada. */
function andar(fase: number): Postura {
  const a = 2 * PI * fase;
  const apoya = 0.6;
  const huella = { apoya, largo: ANDA.rapidez * ANDA.dura * apoya, alto: 0.075, dobla: 0.95, cruza: 0.012, abre: 0.1 };
  // A la mitad del apoyo del izquierdo (fase 0,3), la cadera va sobre él.
  const sobre = cos(a - 2 * PI * 0.28);
  const gira = cos(a);
  const brazo = cos(a + 0.35);
  return {
    cad: [0.046 * sobre, 1.05 + 0.014 * cos(2 * (a - 2 * PI * 0.28)), 0.01], gc: [0.03, -0.2 * gira, 0.19 * sobre],
    cin: [0.0, 0.14 * gira, -0.17 * sobre], pec: [-0.1, 0.13 * gira, -0.05 * sobre], cab: [0.06, 0.03 * sobre, 0.02 * sobre],
    md: [-0.33 - 0.02 * brazo, -0.59 + 0.015 * brazo, -0.02 + 0.1 * brazo], bl: [-0.34, -0.7 + 0.05 * brazo, 0.62 + 0.1 * brazo], codo: [-0.95, 0, -0.3],
    mi: [0.27 - 0.05 * suave(-brazo, -1, 1), -0.6 + 0.05 * suave(-brazo, 0, 1), 0.02 - 0.24 * brazo], di: [0.06, -1, 0.2 - 0.5 * brazo], ni: [-0.8, 0.1, -0.5], codi: [0.75, 0, -0.8], hi: FINA,
    pi: pisada(fase, huella, 1), pd: pisada(fase + 0.5, huella, -1), suelto: [0, 1], coge: [0, 2.7], va: [0, 0, 0],
  };
}

const CORRE = { dura: 0.6, rapidez: 5.2 };
/** Corriendo, tendida hacia delante, de puntillas, con la espada atrás, como una estela. */
function correr(fase: number): Postura {
  const a = 2 * PI * fase;
  const apoya = 0.33;
  const pie = (f0: number, lado: number) => {
    const f = ((f0 % 1) + 1) % 1;
    const largo = CORRE.rapidez * CORRE.dura * apoya;
    const [de, hasta] = [largo * 0.36, -largo * 0.64];
    if (f < apoya) {
      const t = f / apoya;
      return [lado * 0.035, de + (hasta - de) * t, 0, lado * 0.04, 0.24 + 0.85 * suave(t, 0.35, 1)];
    }
    // El talón sube hacia atrás, la rodilla pasa alta y el pie cae por delante.
    const t = (f - apoya) / (1 - apoya);
    const x = t - 0.1 * sin(2 * PI * t);
    return [lado * (0.035 + 0.03 * sin(PI * t)), hasta + (de - hasta) * x - 0.12 * sin(PI * t) * (1 - t) + 0.16 * sin(PI * t) * t * t * 2, 0.44 * sin(PI * min(1, t * 1.02)) ** 1.1 * (1 - 0.3 * t), lado * 0.04, 1.09 + 0.45 * sin(PI * min(1, t * 1.6)) * (t < 0.625 ? 1 : 0) - 0.95 * suave(t, 0.3, 0.8) + 0.1 * suave(t, 0.8, 1)];
  };
  const bota = cos(2 * (a - 2 * PI * 0.17));
  const gira = cos(a - 0.35);
  return {
    cad: [0.012 * cos(a - 2 * PI * 0.17), 1.0 - 0.034 * bota, 0], gc: [0.3, -0.26 * gira, 0.05 * cos(a - 2 * PI * 0.17)],
    cin: [0.08, 0.2 * gira, 0], pec: [0.05, 0.22 * gira, 0], cab: [0.1, 0, 0],
    md: [-0.42, -0.45 + 0.02 * bota, 0.06 + 0.05 * gira], bl: [-0.62, -0.38 + 0.04 * bota, -0.6], codo: [-0.95, -0.1, -0.3],
    mi: [0.24 - 0.09 * suave(gira, -1, 1), -0.33 + 0.12 * suave(-gira, -0.4, 1), 0.06 - 0.3 * gira], di: [-0.15, 0.25 - 0.6 * gira, 0.9], ni: [-1, 0, 0], codi: [0.6, -0.3, -0.9], hi: TENSA,
    pi: pie(fase, 1), pd: pie(fase + 0.5, -1), suelto: [0, 1], coge: [0, 2.7], va: [0, 0, 0],
  };
}

/** Tajo en diagonal, vuelta entera y revés: empieza así tanto el combo como el doble tajo. */
const UNO_DOS: Clave[] = [
  guardia(0),
  // Uno.
  { t: 0.24, codo: [-0.9, -0.4, 0.15], gc: [0.0, -0.7, -0.03], pec: [-0.12, -0.25, -0.08], md: [-0.38, 0.24, 0.1], bl: [-0.7, 0.62, -0.2], cad: [-0.05, 1.0, -0.12], pi: [0.09, 0.32, 0.03, 0, 0.35], pd: [-0.16, -0.36, 0, -1.05, 0.1], mi: [0.3, -0.16, 0.34] },
  { t: 0.12, bl: [-0.75, 0.2, 0.5] },
  { t: 0.36, di: [0.65, 0.6, 0.25], ni: [0.0, -0.7, 0.7], codi: [0.6, -0.7, -0.2], gc: [0.1, -0.35, 0], pec: [0.05, 0.1, 0.02], md: [-0.27, 0.1, 0.36], bl: [-0.35, 0.5, 0.8], cad: [0, 0.94, 0.1], pi: [0.12, 0.52, 0, 0.1, 0], codo: [-0.9, -0.3, -0.2], cin: [0.05, 0, 0] },
  { t: 0.44, gc: [0.18, 0.12, 0.03], pec: [0.12, 0.35, 0.06], cin: [0.08, 0.15, 0.02], md: [0.12, -0.28, 0.38], bl: [0.55, -0.45, 0.72], codo: [-0.7, -0.6, 0.1], mi: [0.34, -0.15, -0.08], di: [0.6, 0.3, -0.6], ni: [0.2, -0.8, 0.2], codi: [0.6, -0.5, -0.6] },
  { t: 0.56, cad: [0.04, 0.9, 0.17], gc: [0.18, 0.4, 0.05], pec: [0.1, 0.45, 0.06], md: [0.27, -0.36, 0.16], bl: [0.75, -0.35, -0.5], pd: [-0.16, -0.36, 0, -0.9, 0.6], mi: [0.36, -0.12, -0.2] },
  { t: 0.72, codo: [-0.28, -0.94, 0.19], cad: [0.05, 0.9, 0.18], md: [0.26, -0.33, 0.12], bl: [0.76, -0.45, -0.4], pi: [0.12, 0.52, 0, 0.1, 0], pd: [-0.16, -0.36, 0, -0.9, 0.65], gc: [0.14, 0.45, 0.05], va: [0, 0, 0], cab: [0.08, 0.05, 0.02] },
  // Dos: gira hacia su derecha, y la hoja, que viene de la izquierda, barre por delante; la cabeza llega antes que el cuerpo.
  { t: 0.9, codo: [-0.28, -0.94, 0.19], cad: [0.06, 0.99, 0.38], gc: [0.04, 0.3, 0.04], cin: [0, 0.1, 0], pec: [-0.04, 0.2, 0], md: [0.2, -0.14, 0.22], bl: [0.95, 0.05, -0.2], cab: [0.06, -0.9, 0], pd: [-0.02, 0.36, 0.1, 0.2, 0.7], pi: [0.09, 0.5, 0, 0.1, 0.45], va: [0, 0, -2.0], mi: [0.26, -0.12, 0.25] },
  { t: 1.02, codo: [-0.5, -0.75, -0.3], va: [0, 0.03, -3.9], md: [-0.02, -0.08, 0.42], bl: [0.3, 0.1, 0.9], cab: [0.06, -0.8, 0], pd: [-0.1, 0.44, 0.06, 0, 0.5] },
  { t: 1.14, va: [0, 0.06, -5.6], md: [-0.42, -0.08, 0.26], bl: [-0.75, 0.05, 0.65], pec: [-0.05, -0.1, 0], codo: [-0.4, -0.85, -0.1], cab: [0.06, -0.3, 0], pd: [-0.14, 0.2, 0.02, -0.4, 0.2], pi: [0.09, 0.52, 0, 0.1, 0.35], cad: [0.0, 0.95, 0.36] },
  { t: 1.24, codo: [-0.28, -0.94, 0.19], va: [0, 0.08, -6.283], cad: [-0.02, 0.9, 0.34], gc: [0.06, -0.55, 0], cin: [0.03, -0.15, 0], pec: [-0.05, -0.3, -0.02], md: [-0.52, -0.1, 0.12], bl: [-0.92, 0.28, 0.05], cab: [0.08, 0.05, 0.03], mi: [0.2, -0.1, 0.42], di: [-0.1, 0.75, 0.6], ni: [-0.1, -0.5, 0.85], codi: [0.6, -0.7, 0], hi: TENSA, pd: [-0.16, -0.02, 0, -1.0, 0.1], pi: [0.12, 0.72, 0, 0.05, 0] },
  { t: 1.5, codo: [-0.28, -0.94, 0.19], va: [0, 0.08, -6.283], cad: [-0.02, 0.89, 0.34], md: [-0.51, -0.12, 0.13], bl: [-0.88, 0.34, 0.08], pd: [-0.16, -0.02, 0, -1.0, 0.1], pi: [0.12, 0.72, 0, 0.05, 0], gc: [0.06, -0.6, 0], pec: [-0.05, -0.32, -0.02], cab: [0.08, 0.05, 0.03] },
];

/** Al presentarse, entre qué dos momentos de su gesto espera a acabar de hablar. */
export const APUNTA = { desde: 1, hasta: 1.9 };

export const GESTOS_CHICA = {
  /** Espera: respira, cambia el peso y hace girar la punta de la espada, aburrida. */
  espera: { dura: 5.2, bucle: true, claves: [
    { t: 0, ...PLANTADA },
    { t: 1.3, cad: [0.05, 1.062, 0.004], pec: [-0.125, 0.12, -0.075], cab: [0.05, 0.04, 0.06], md: [-0.342, -0.568, 0.075] },
    { t: 2.1, cab: [0.08, 0.3, 0.09], bl: [-0.3, -0.62, 0.72] },
    { t: 2.35, bl: [-0.62, -0.7, 0.4], md: [-0.36, -0.565, 0.07] },
    { t: 2.6, bl: [-0.72, -0.3, 0.6], md: [-0.37, -0.545, 0.08], cad: [0.045, 1.068, 0], pec: [-0.09, 0.1, -0.07] },
    { t: 2.85, bl: [-0.35, -0.25, 0.9], cab: [0.08, 0.28, 0.1] },
    { t: 3.15, bl: [-0.2, -0.66, 0.74], md: [-0.34, -0.58, 0.07] },
    { t: 3.9, cad: [0.05, 1.062, 0.004], pec: [-0.12, 0.13, -0.075], cab: [0.06, -0.06, 0.04], bl: [-0.3, -0.62, 0.72] },
  ] },
  guardia: { dura: 2.6, bucle: true, claves: [
    guardia(0),
    guardia(1.3, { cad: [-0.015, 0.965, -0.045], pec: [-0.05, 0.12, 0.05], md: [-0.225, -0.285, 0.33], bl: [0.09, 0.38, 0.92], mi: [0.4, -0.345, 0.09], di: [0.6, -0.16, 0.76], cab: [0.09, 0.05, 0.1] }),
  ] },
  andar: { ...ANDA, bucle: true, paso: andar },
  correr: { ...CORRE, bucle: true, paso: correr },

  /** El de la lámina, de ida y vuelta: lo cruza por delante en una zancada, y al volver barre todo y acaba abierta, con el brazo tendido. */
  latigazo: { dura: 2.75, claves: [
    guardia(0),
    { t: 0.4, cad: [-0.07, 0.93, -0.2], gc: [0.04, -1.05, -0.06], cin: [0.02, -0.3, -0.03], pec: [-0.06, -0.32, -0.1], cab: [0.08, 0.1, 0.02], md: [-0.5, -0.2, -0.28], bl: [-0.62, -0.25, -0.78], codo: [-0.94, -0.19, -0.28],
      mi: [0.02, -0.16, 0.5], di: [-0.3, 0.6, 0.7], ni: [-0.1, -0.6, 0.8], codi: [0.6, -0.8, 0], hi: TENSA, pi: [0.1, 0.24, 0.02, 0, 0.5], pd: [-0.16, -0.36, 0, -1.1, 0.05], suelto: [0, 1] },
    { t: 0.54, codo: [-0.57, -0.77, -0.29], cad: [-0.06, 0.92, -0.18], md: [-0.53, -0.23, -0.24], bl: [-0.66, -0.4, -0.74], pi: [0.13, 0.5, 0.06, 0.05, 0.1], suelto: [0.35, 1] },
    { t: 0.66, cad: [0.0, 0.87, 0.1], gc: [0.1, -0.5, 0.02], cin: [0.05, -0.05, 0], pec: [0.02, 0.0, 0], md: [-0.5, -0.08, 0.12], bl: [-0.96, -0.75, 0.28], codo: [-0.28, -0.94, 0.19], mi: [0.3, -0.18, 0.2], pi: [0.16, 0.74, 0, 0.12, 0], pd: [-0.16, -0.36, 0, -1.1, 0.12], suelto: [0.9, 1] },
    { t: 0.77, gc: [0.12, 0.0, 0.05], pec: [0.05, 0.2, 0.02], md: [-0.22, -0.1, 0.5], bl: [-0.35, -0.6, 1], suelto: [1, 1] },
    { t: 0.9, cad: [0.04, 0.83, 0.22], gc: [0.12, 0.25, 0.08], cin: [0.04, 0.15, 0.02], pec: [0.03, 0.35, 0.04], cab: [0.08, 0.05, -0.04], md: [0.18, -0.1, 0.46], bl: [0.8, -0.25, 0.6], codo: [-0.6, -0.7, 0.1], mi: [0.44, -0.12, -0.16], di: [0.8, 0.4, -0.35], ni: [0.3, -0.8, 0.3], codi: [0.5, -0.7, -0.5] },
    { t: 1.0, md: [0.3, -0.08, 0.28], bl: [0.95, 0.12, -0.3], pec: [0.02, 0.42, 0.05], gc: [0.12, 0.34, 0.09], cad: [0.05, 0.84, 0.2] },
    // La vuelta: abre el pecho y el brazo se va del todo a la derecha.
    { t: 1.1, cad: [0.03, 0.85, 0.18], md: [0.28, -0.02, 0.3], bl: [0.75, 0.08, -0.7], pec: [0.0, 0.45, 0.05], pi: [0.16, 0.74, 0, 0.12, 0], pd: [-0.16, -0.36, 0, -1.1, 0.35] },
    { t: 1.22, gc: [0.08, 0.05, 0.04], cin: [0, 0, 0], pec: [-0.03, 0.05, 0.02], md: [0.06, -0.06, 0.48], bl: [0.75, -0.04, 0.7], codo: [-0.6, -0.7, -0.1], mi: [0.4, -0.16, 0.1] },
    { t: 1.31, gc: [0.05, -0.35, 0.0], pec: [-0.06, -0.2, -0.04], md: [-0.34, -0.07, 0.42], bl: [-0.5, -0.08, 0.9] },
    { t: 1.4, cad: [-0.03, 0.8, 0.12], gc: [0.02, -0.62, -0.04], cin: [-0.03, -0.12, -0.02], pec: [-0.12, -0.25, -0.1], cab: [0.1, 0.1, -0.1], md: [-0.64, -0.07, 0.12], bl: [-1, -0.02, 0.05], codo: [-0.3, -0.8, -0.4], mi: [0.4, -0.14, 0.24], di: [0.5, 0.75, 0.35], ni: [0.1, -0.35, 0.9], codi: [0.7, -0.6, -0.3], hi: TENSA },
    { t: 1.52, codo: [-0.28, -0.94, 0.19], md: [-0.63, -0.03, 0.0], bl: [-0.85, 0.25, -0.5], cad: [-0.04, 0.785, 0.1], pd: [-0.16, -0.36, 0, -1.2, 0.0], suelto: [1, 1] },
    { t: 1.85, codo: [-0.28, -0.94, 0.19], cad: [-0.04, 0.79, 0.1], gc: [0.02, -0.64, -0.04], pec: [-0.12, -0.26, -0.1], md: [-0.63, -0.03, 0.0], bl: [-0.85, 0.25, -0.5], cab: [0.1, 0.1, -0.1], mi: [0.4, -0.13, 0.24], pi: [0.16, 0.74, 0, 0.12, 0], pd: [-0.16, -0.36, 0, -1.2, 0.0], suelto: [0.97, 0.85] },
    // Lo recoge de un tirón: se cierra con un chasquido y vuelve a la guardia girando la muñeca.
    { t: 2.08, cad: [0.0, 0.88, 0.02], gc: [0.04, -0.7, 0.0], pec: [-0.06, -0.1, 0.0], md: [-0.46, 0.04, 0.16], bl: [-0.7, 0.66, 0.1], codo: [-0.6, -0.75, 0], suelto: [0.1, 1], pd: [-0.16, -0.36, 0, -1.1, 0.2] },
    { t: 2.3, pi: [0.12, 0.5, 0.045, 0.0, 0.2], md: [-0.33, -0.12, 0.28], bl: [-0.5, 0.5, 0.65], suelto: [0, 1], codo: [-0.7, -0.8, 0] },
    guardia(2.65),
  ] },

  /** Por encima de la cabeza: dos vueltas en alto, se arquea hacia atrás y lo descarga recto, cayendo sobre una rodilla casi. */
  restallido: { dura: 2.7, claves: [
    guardia(0),
    { t: 0.32, cad: [0.03, 1.05, 0.05], gc: [0.0, -0.3, 0.1], cin: [0, 0, -0.06], pec: [-0.12, 0, -0.08], cab: [0.02, 0, 0.1], md: [-0.12, 0.4, 0.05], bl: [-0.9, 0.25, 0.3], codo: [-0.45, -0.54, -0.72],
      mi: [0.4, -0.2, 0.16], di: [0.7, -0.25, 0.5], ni: [0, -1, 0.1], codi: [0.4, -0.5, -0.8], hi: FINA, pi: [0.07, 0.12, 0, 0.1, 0], pd: [-0.12, -0.12, 0, -0.5, 0.5], suelto: [0.5, 1] },
    { t: 0.44, bl: [-0.4, 0.18, -0.95], md: [-0.15, 0.41, 0.0], suelto: [0.9, 1] },
    { t: 0.55, bl: [0.85, 0.2, -0.6], md: [-0.1, 0.42, -0.04], gc: [0.0, -0.1, 0.12] },
    { t: 0.66, bl: [0.7, 0.18, 0.75], md: [-0.05, 0.42, 0.04] },
    { t: 0.77, codo: [-0.45, -0.54, -0.72], bl: [-0.7, 0.18, 0.7], md: [-0.1, 0.41, 0.07], gc: [0.0, -0.3, 0.1] },
    { t: 0.88, bl: [-0.75, 0.2, -0.7], md: [-0.15, 0.41, 0.0], suelto: [1, 1] },
    { t: 1.0, codo: [-0.75, -0.6, -0.1], cad: [0.0, 1.06, -0.05], gc: [-0.12, -0.35, 0.03], cin: [-0.14, 0, 0], pec: [-0.25, -0.1, 0], cab: [-0.02, 0, 0], bl: [-0.2, 0.35, -1], md: [-0.13, 0.38, -0.12], mi: [0.18, 0.1, 0.46], di: [0, 0.8, 0.6], ni: [0, -0.5, 0.85], codi: [0.7, -0.6, 0], hi: TENSA,
      pi: [0.06, 0.3, 0.2, 0, 0.55], pd: [-0.12, -0.12, 0, -0.6, 0.15] },
    { t: 1.13, cad: [0.0, 1.05, -0.02], bl: [-0.35, 0.8, -0.65], md: [-0.14, 0.4, -0.1], pi: [0.07, 0.52, 0.16, 0, -0.1], pec: [-0.27, -0.1, 0] },
    { t: 1.22, cad: [0.0, 0.93, 0.16], gc: [0.1, -0.1, 0], cin: [0.08, 0.05, 0], pec: [0.05, 0.1, 0], md: [-0.13, 0.34, 0.28], bl: [-0.42, 0.75, 0.7], pi: [0.08, 0.7, 0, 0.04, 0] },
    { t: 1.3, cad: [0.0, 0.76, 0.3], gc: [0.25, 0.08, 0], cin: [0.16, 0.08, 0], pec: [0.18, 0.16, 0], cab: [0.06, 0, 0], md: [-0.1, -0.16, 0.52], bl: [-0.32, -0.42, 0.86], codo: [-0.7, -0.6, 0], mi: [0.4, 0.0, -0.22], di: [0.65, 0.65, -0.4], ni: [0.3, -0.5, 0.6], codi: [0.6, -0.4, -0.6] },
    { t: 1.4, cad: [0.0, 0.7, 0.34], md: [-0.1, -0.42, 0.42], bl: [-0.15, -0.6, 0.8], pd: [-0.13, -0.12, 0, -0.35, 0.8], mi: [0.4, 0.12, -0.28] },
    { t: 1.8, cad: [0.0, 0.705, 0.34], md: [-0.1, -0.43, 0.41], bl: [0.02, -0.8, 0.6], cab: [0.0, 0.0, 0.06], mi: [0.4, 0.13, -0.28], pi: [0.08, 0.7, 0, 0.04, 0], pd: [-0.13, -0.12, 0, -0.35, 0.8], suelto: [1, 0.85], gc: [0.24, 0.08, 0] },
    { t: 2.05, cad: [0.0, 0.88, 0.2], gc: [0.1, -0.3, 0.03], cin: [0.04, 0, 0], pec: [0, 0, 0.03], md: [-0.26, 0.08, 0.2], bl: [-0.45, 0.35, 0.8], codo: [-0.75, -0.7, -0.05], suelto: [0.1, 1] },
    { t: 2.3, pi: [0.08, 0.5, 0.05, 0, 0.25], suelto: [0, 1], pd: [-0.14, -0.24, 0.02, -0.8, 0.7] },
    guardia(2.6),
  ] },

  /** De cerca, con la espada cerrada: tajo en diagonal, vuelta entera con revés, y el tacón que cae desde arriba. */
  combo: { dura: 3.5, claves: [
    ...UNO_DOS,
    // Tres: la pierna sube recta como la de una bailarina, aguanta arriba y el tacón cae.
    { t: 1.72, cad: [0.06, 1.04, 0.58], gc: [0.0, 0.05, 0.05], cin: [0.08, -0.05, -0.03], pec: [0.0, -0.1, -0.03], md: [-0.5, -0.16, 0.04], bl: [-0.95, 0.05, -0.2], codo: [-0.5, -0.85, 0], pd: [-0.08, 0.86, 0.42, 0, 0.35], pi: [0.1, 0.72, 0, 0.35, 0], mi: [0.4, -0.04, 0.22], di: [0.6, 0.35, 0.55], ni: [0, -0.8, 0.5] },
    { t: 1.8, pd: [-0.09, 1.3, 1.15, 0, -1.1] },
    { t: 1.92, cad: [0.05, 1.07, 0.64], gc: [-0.5, 0.12, 0.02], cin: [0.0, -0.05, 0], pec: [0.28, -0.12, 0], cab: [0.14, 0, 0.02], pd: [-0.08, 1.05, 2.0, 0, -2.35], md: [-0.51, -0.2, 0.04], mi: [0.48, -0.02, 0.1], pi: [0.1, 0.72, 0, 0.4, 0.12] },
    { t: 2.1, md: [-0.51, -0.16, 0.03], cad: [0.05, 1.065, 0.66], gc: [-0.52, 0.12, 0.02], pd: [-0.08, 1.04, 2.03, 0, -2.4], pec: [0.29, -0.12, 0], bl: [-0.95, 0.12, -0.25] },
    { t: 2.18, md: [-0.51, -0.14, 0.02], bl: [-0.95, 0.15, -0.25], cad: [0.03, 0.99, 0.84], gc: [-0.08, 0.12, 0], pd: [-0.09, 1.86, 1.0, 0, -1.4], pec: [0.16, 0.0, 0], cin: [0.1, 0, 0], pi: [0.1, 0.72, 0, 0.35, 0.5] },
    { t: 2.25, cad: [0.0, 0.83, 1.08], gc: [0.26, 0.1, -0.03], cin: [0.12, 0.02, 0], pec: [0.05, -0.05, 0.02], cab: [0.05, 0, 0.05], pd: [-0.1, 1.55, 0, 0, 0], pi: [0.1, 0.72, 0, 0.3, 0.85], md: [-0.52, -0.12, 0.02], bl: [-0.95, 0.2, -0.2], mi: [0.44, -0.06, -0.1], di: [0.75, 0.3, -0.4], ni: [0.2, -0.9, 0.1] },
    { t: 2.65, cad: [0.0, 0.84, 1.08], gc: [0.22, 0.08, -0.03], pd: [-0.1, 1.55, 0, 0, 0], pi: [0.1, 0.72, 0, 0.3, 0.85], md: [-0.52, -0.11, 0.02], bl: [-0.95, 0.22, -0.2], cab: [0.08, 0.1, 0.08], mi: [0.44, -0.05, -0.1], pec: [0.03, -0.05, 0.02], va: [0, 0.08, -6.283] },
    { t: 2.98, bl: [-0.85, 0.14, 0.4], md: [-0.42, -0.1, 0.2], cad: [0.0, 1.0, 1.2], gc: [0.04, -0.3, 0.05], pi: [0.1, 1.35, 0.08, 0.1, 0.5], pd: [-0.12, 1.55, 0, -0.5, 0.15] },
    { t: 3.2, pd: [-0.14, 1.3, 0.03, -0.9, 0.5] },
    guardia(3.4, { cad: [-0.02, 0.985, 1.39], pi: [0.09, 1.76, 0, -0.05, 0.02], pd: [-0.16, 1.1, 0, -1.05, 0.28], va: [0, 0.08, -6.283] }),
  ] },

  /** El tajo y el revés, sin tacón: vuelve antes a la guardia. */
  doble: { dura: 2.1, claves: [
    ...UNO_DOS,
    { t: 1.72, bl: [-0.6, 0.3, 0.75], md: [-0.38, -0.12, 0.26], cad: [-0.02, 0.96, 0.32], pec: [-0.04, -0.2, 0.02] },
    guardia(1.98, { cad: [-0.02, 0.985, 0.35], pi: [0.09, 0.72, 0, -0.05, 0.02], pd: [-0.16, 0.06, 0, -1.05, 0.28], va: [0, 0.08, -6.283] }),
  ] },

  /** Estocada de esgrima: recoge el codo junto a la cara y se tira a fondo, recta de la punta al talón de atrás. */
  estocada: { dura: 1.5, claves: [
    guardia(0),
    { t: 0.24, cad: [-0.03, 0.94, -0.2], gc: [0.0, -0.75, 0], cin: [0, -0.12, 0], pec: [-0.1, -0.2, -0.04], codo: [-0.7, -0.75, -0.2], md: [-0.31, -0.2, 0.06], bl: [0.1, 0.08, 1], pi: [0.09, 0.34, 0.05, 0, -0.1], mi: [0.3, -0.1, 0.36] },
    { t: 0.34, pi: [0.1, 0.78, 0.07, 0, -0.25], codo: [-0.8, -0.6, -0.2] },
    { t: 0.42, cad: [0.02, 0.83, 0.42], gc: [0.16, -0.12, 0.02], cin: [0.06, 0.12, 0], pec: [0.08, 0.32, 0], cab: [0.04, 0.02, 0.02], md: [-0.12, -0.08, 0.56], bl: [0.05, -0.1, 1], codo: [-0.7, -0.7, 0.1], pi: [0.1, 1.04, 0, 0, 0], pd: [-0.16, -0.36, 0, -1.0, 0.55],
      mi: [0.36, -0.06, -0.3], di: [0.7, 0.35, -0.6], ni: [0.2, -0.85, 0.2], codi: [0.6, -0.5, -0.6] },
    { t: 0.68, cad: [0.02, 0.82, 0.44], md: [-0.12, -0.08, 0.57], bl: [0.05, -0.08, 1], pi: [0.1, 1.04, 0, 0, 0], pd: [-0.16, -0.36, 0, -1.0, 0.6], gc: [0.16, -0.1, 0.02], pec: [0.08, 0.34, 0], mi: [0.37, -0.05, -0.3] },
    { t: 0.98, cad: [0, 0.94, 0.4], md: [-0.26, -0.14, 0.32], bl: [0.05, 0.25, 1], codo: [-0.7, -0.8, -0.1], pd: [-0.16, -0.05, 0.05, -1.0, 0.4], pi: [0.1, 0.96, 0, 0, 0] },
    guardia(1.3, { cad: [-0.02, 0.985, 0.54], pi: [0.09, 0.91, 0, -0.05, 0.02], pd: [-0.16, 0.25, 0, -1.05, 0.28] }),
  ] },

  /** Esquiva: se echa atrás arqueada y sale girando de lado, sin perder la cara. */
  esquiva: { dura: 1.35, claves: [
    guardia(0),
    { t: 0.14, cad: [0.0, 0.93, -0.16], gc: [-0.16, -0.5, -0.05], cin: [-0.16, 0, 0], pec: [-0.3, 0.1, 0.05], cab: [0.1, 0, 0.1], md: [-0.42, 0.05, 0.12], bl: [-0.8, 0.25, 0.5], mi: [0.44, 0.05, 0.12], di: [0.8, 0.4, 0.3], ni: [0, -0.9, 0.4], pd: [-0.2, -0.46, 0, -1.0, 0.1], pi: [0.09, 0.3, 0, 0, -0.3] },
    { t: 0.32, codo: [-0.7, -0.6, -0.3], va: [0.18, -0.2, 1.7], cad: [0.03, 1.08, -0.1], gc: [-0.05, 0.1, 0.05], cin: [-0.05, 0, 0], pec: [-0.12, 0.1, 0], cab: [0.05, -0.9, 0], md: [-0.4, -0.12, 0.2], bl: [-0.8, -0.1, 0.4], mi: [0.3, 0.1, 0.36], pd: [-0.06, -0.12, 0.05, -0.1, 0.9], pi: [0.08, 0.0, 0.07, 0.2, 0.9] },
    { t: 0.5, bl: [-0.87, 0.38, -0.33], codo: [-0.28, -0.94, 0.19], va: [0.5, -0.55, 4.4], md: [-0.42, -0.14, 0.1], cad: [0.0, 1.06, -0.05], cab: [0.05, 0.9, 0], pd: [-0.08, -0.1, 0, -0.2, 0.7], pi: [0.09, 0.12, 0.09, 0.1, 0.7] },
    { t: 0.68, codo: [-0.6, -0.9, 0], va: [0.72, -0.85, 6.283], cad: [0.0, 0.9, -0.1], gc: [0.12, -0.75, 0], cin: [0.08, -0.05, 0], pec: [0.05, 0, 0.03], cab: [0.06, 0.03, 0.05], md: [-0.46, -0.12, 0.14], bl: [-0.8, 0.55, 0.15], mi: [0.3, -0.16, 0.34], di: [-0.1, 0.7, 0.65], ni: [-0.1, -0.6, 0.8], pd: [-0.16, -0.48, 0, -1.05, 0.15], pi: [0.1, 0.36, 0, -0.05, 0.05] },
    { t: 0.88, codo: [-0.6, -0.9, 0], cad: [0, 0.89, -0.08], md: [-0.46, -0.12, 0.15], bl: [-0.78, 0.55, 0.2], va: [0.74, -0.88, 6.283], pd: [-0.16, -0.48, 0, -1.05, 0.15] },
    { t: 1.08, bl: [-0.45, 0.6, 0.65], md: [-0.34, -0.2, 0.26] },
    guardia(1.3, { va: [0.74, -0.88, 6.283] }),
  ] },

  /** Lo lanza recto, se le enrosca al otro, forcejea y se lo trae de un tirón para quitárselo de encima con el tacón. */
  agarre: { dura: 4.4, claves: [
    guardia(0),
    { t: 0.36, cad: [-0.04, 0.95, -0.2], gc: [-0.04, -0.95, -0.02], cin: [-0.04, -0.2, 0], pec: [-0.14, -0.25, -0.06], cab: [0.06, 0.05, 0.03], md: [-0.4, 0.2, -0.24], bl: [-0.6, 0.55, -0.55], codo: [-0.9, -0.3, -0.3],
      mi: [0.06, -0.08, 0.5], di: [-0.1, 0.75, 0.65], ni: [-0.1, -0.6, 0.8], codi: [0.6, -0.8, 0], hi: TENSA, pi: [0.1, 0.36, 0.03, 0, 0.35], pd: [-0.16, -0.36, 0, -1.1, 0.05], suelto: [0.2, 1] },
    { t: 0.52, cad: [0.0, 0.9, 0.08], gc: [0.08, -0.35, 0.02], cin: [0.05, 0.05, 0], pec: [0.05, 0.1, 0], md: [-0.26, 0.12, 0.36], bl: [-0.05, 0.25, 1], codo: [-0.7, -0.7, 0], pi: [0.12, 0.68, 0, 0.05, 0], suelto: [1, 1] },
    { t: 0.64, cad: [0.02, 0.86, 0.2], gc: [0.12, 0.1, 0.04], pec: [0.06, 0.28, 0.02], md: [-0.08, -0.06, 0.56], bl: [0.02, 0.05, 1], mi: [0.4, -0.16, -0.1], di: [0.75, 0.4, -0.4], ni: [0.3, -0.8, 0.3], codi: [0.4, -0.8, -0.4], pd: [-0.16, -0.36, 0, -1.0, 0.4], coge: [0, 2.7] },
    { t: 0.86, coge: [0.9, 2.7], md: [-0.07, -0.07, 0.55] },
    { t: 1.0, coge: [1, 2.68] },
    // Tensa: se echa atrás con todo el peso y da dos tirones.
    { t: 1.2, codi: [0.4, -0.85, -0.3], cad: [-0.02, 0.88, -0.08], gc: [-0.08, -0.6, -0.04], cin: [-0.05, -0.1, 0], pec: [-0.12, -0.1, -0.04], cab: [0.08, 0.04, 0.08], md: [-0.22, -0.16, 0.36], bl: [0.1, 0.1, 1], codo: [-0.9, -0.5, -0.2], mi: [0.43, -0.06, -0.1], di: [0.85, 0.45, -0.25], ni: [0.2, -0.8, 0.5], coge: [1, 2.55], pi: [0.12, 0.68, 0, 0.05, 0], pd: [-0.16, -0.36, 0, -1.05, 0.02] },
    { t: 1.5, cad: [-0.01, 0.88, 0.0], gc: [-0.03, -0.48, -0.03], md: [-0.18, -0.13, 0.44], coge: [1, 2.66], pec: [-0.08, -0.02, -0.04] },
    { t: 1.68, cad: [-0.03, 0.86, -0.13], gc: [-0.1, -0.7, -0.04], md: [-0.25, -0.17, 0.32], coge: [1, 2.42], pec: [-0.15, -0.14, -0.05] },
    { t: 2.0, codi: [0.4, -0.85, -0.3], cad: [-0.02, 0.88, -0.03], gc: [-0.04, -0.5, -0.03], md: [-0.19, -0.13, 0.42], coge: [1, 2.55], pec: [-0.1, -0.05, -0.04], cab: [0.08, 0.04, 0.08], mi: [0.43, -0.06, -0.1] },
    // El tirón de verdad: gira entera y se lo trae.
    { t: 2.28, cad: [-0.06, 0.9, -0.24], gc: [-0.06, -1.25, -0.05], cin: [-0.05, -0.3, 0], pec: [-0.12, -0.35, -0.06], md: [-0.5, 0.02, -0.12], bl: [0.05, 0.25, 1], codo: [-0.7, 0.1, -0.8], mi: [0.12, -0.1, 0.46], di: [0, 0.8, 0.6], ni: [-0.1, -0.6, 0.8], codi: [0.6, -0.8, 0], coge: [1, 1.7], pi: [0.1, 0.5, 0, 0, 0.3], pd: [-0.16, -0.36, 0, -1.1, 0.0] },
    { t: 2.46, coge: [1, 1.06], cad: [-0.06, 0.98, -0.2], pi: [0.09, 0.55, 0.45, 0, 0.35], suelto: [1, 1] },
    { t: 2.56, coge: [0.5, 1.0], suelto: [0.6, 1], pi: [0.08, 0.78, 0.85, 0, -0.5], md: [-0.5, 0.1, -0.2], bl: [-0.6, 0.5, -0.4], codo: [-0.94, -0.19, -0.28] },
    { t: 2.66, codi: [0.4, -0.85, -0.3], cad: [-0.04, 1.02, -0.1], gc: [-0.35, -0.95, -0.08], cin: [0.05, -0.1, 0], pec: [0.1, -0.2, 0], coge: [0, 1.12], suelto: [0.1, 1], pi: [0.03, 1.12, 1.08, 0, -1.0], pd: [-0.16, -0.36, 0, -1.2, 0.15], mi: [0.44, -0.12, 0.12], di: [0.75, 0.5, 0.3], ni: [0.1, -0.8, 0.5] },
    { t: 2.86, coge: [0, 2.2], suelto: [0, 1], pi: [0.03, 1.13, 1.09, 0, -1.0], cad: [-0.04, 1.02, -0.08], gc: [-0.36, -0.95, -0.08], pec: [0.12, -0.2, 0] },
    { t: 3.1, coge: [0, 2.7], pi: [0.08, 0.5, 0.45, 0, 0.3], cad: [-0.04, 1.03, -0.12], gc: [0.0, -0.85, 0.02], pec: [-0.05, -0.1, 0] },
    { t: 3.4, pi: [0.09, 0.32, 0.03, -0.05, 0.1], bl: [-0.5, 0.5, 0.65], md: [-0.35, -0.1, 0.24], codo: [-0.7, -0.8, 0] },
    guardia(3.8),
    guardia(4.4),
  ] },

  /** Le dan flojo: la cabeza se le va, un paso atrás y vuelve a cuadrarse. */
  golpe: { dura: 0.95, claves: [
    guardia(0),
    { t: 0.08, cad: [-0.02, 0.97, -0.14], gc: [-0.08, -0.5, 0.05], cin: [-0.08, 0.15, 0.05], pec: [-0.2, 0.3, 0.15], cab: [-0.28, 0.65, 0.25], md: [-0.4, -0.14, 0.22], bl: [-0.4, 0.3, 0.85], mi: [0.32, 0.0, 0.4], di: [0.3, 0.6, 0.7], codo: [-0.75, -0.8, 0] },
    { t: 0.24, cad: [0.0, 0.94, -0.26], gc: [0.05, -0.55, 0.02], pec: [0.0, 0.25, 0.1], cab: [0.1, 0.5, 0.2], pd: [-0.16, -0.5, 0.04, -1.0, 0.4], mi: [0.3, -0.12, 0.34], md: [-0.36, -0.26, 0.24], bl: [-0.35, 0.05, 0.95] },
    { t: 0.4, cad: [0.0, 0.92, -0.28], gc: [0.12, -0.65, 0.0], pec: [0.06, 0.1, 0.06], cab: [0.2, 0.2, 0.1], pd: [-0.16, -0.64, 0, -1.05, 0.15], pi: [0.09, 0.3, 0, -0.05, 0.05] },
    { t: 0.58, pi: [0.09, 0.14, 0.04, -0.05, 0.25] },
    guardia(0.85, { cad: [-0.02, 0.985, -0.35], pi: [0.09, 0.02, 0, -0.05, 0.02], pd: [-0.16, -0.64, 0, -1.05, 0.28] }),
  ] },

  /** Le dan fuerte: se dobla, trastabilla dos pasos y se sujeta con la mano en el muslo antes de volver a mirar. */
  tambaleo: { dura: 1.9, claves: [
    guardia(0),
    { t: 0.09, cad: [0.0, 0.93, -0.2], gc: [0.2, -0.35, 0], cin: [0.3, 0.05, 0], pec: [0.4, 0.05, 0.05], cab: [0.55, 0.1, 0.1], md: [-0.34, -0.12, 0.42], bl: [-0.45, 0.0, 0.9], codo: [-0.8, -0.7, 0.05], mi: [0.3, -0.1, 0.45], di: [0.2, 0.0, 1], ni: [-0.3, -0.9, 0.1], codi: [0.8, -0.5, 0] },
    { t: 0.26, cad: [0.02, 0.96, -0.5], gc: [0.12, -0.3, 0.05], pi: [0.12, -0.2, 0.07, 0.0, 0.5], pd: [-0.16, -0.5, 0, -0.8, 0.3], cin: [0.2, 0, 0.05], pec: [0.25, 0.1, 0.08], cab: [0.4, 0.2, 0.15] },
    { t: 0.42, cad: [0.05, 0.92, -0.72], pi: [0.13, -0.62, 0, 0.15, 0.25], pd: [-0.17, -0.55, 0.03, -0.6, 0.7], gc: [0.2, -0.1, -0.05] },
    { t: 0.62, cad: [-0.02, 0.88, -0.98], pd: [-0.2, -1.22, 0, -0.75, 0.2], pi: [0.13, -0.64, 0, 0.15, 0.1], gc: [0.25, -0.35, 0.05], cin: [0.2, 0, 0], pec: [0.22, 0.05, 0.0], cab: [0.6, 0.0, 0.05], md: [-0.4, -0.36, 0.22], bl: [-0.55, -0.35, 0.7], mi: [0.2, -0.42, 0.26], di: [-0.3, -0.8, 0.5], ni: [-0.3, -0.7, -0.6], hi: CADERA },
    { t: 0.95, cad: [-0.02, 0.86, -0.98], cab: [0.65, -0.05, 0.05], pec: [0.26, 0.05, 0.0], pd: [-0.2, -1.22, 0, -0.75, 0.2] },
    // Levanta primero la cara, despacio: ahora está enfadada.
    { t: 1.25, cad: [-0.02, 0.88, -0.98], cab: [0.02, 0.02, 0.14], pec: [0.2, 0.0, 0.0], mi: [0.2, -0.4, 0.27] },
    { t: 1.5, md: [-0.34, -0.24, 0.26], bl: [-0.4, 0.3, 0.85] },
    guardia(1.8, { cad: [-0.02, 0.985, -0.97], pi: [0.13, -0.6, 0, -0.05, 0.02], pd: [-0.2, -1.22, 0, -1.05, 0.28] }),
  ] },

  /** La tiran: vuela de espaldas, cae y le rebotan las piernas; luego se recoge y se levanta de un latigazo, sin manos. */
  caida: { dura: 4.3, claves: [
    guardia(0),
    { t: 0.1, cad: [0.0, 1.0, -0.18], gc: [-0.2, -0.4, 0], cin: [-0.05, 0.05, 0], pec: [0.15, 0.1, 0], cab: [-0.1, 0.1, 0], md: [-0.34, -0.12, 0.42], bl: [-0.5, 0.2, 0.85], codo: [-0.9, -0.4, 0], mi: [0.3, -0.08, 0.45], di: [0.2, 0.1, 1], ni: [-0.3, -0.9, 0.1], codi: [0.8, -0.5, 0] },
    { t: 0.3, cad: [0.0, 0.92, -0.62], gc: [-0.8, -0.2, 0], cin: [0.1, 0, 0], pec: [0.25, 0, 0], cab: [-0.3, 0, 0], pi: [0.12, 0.2, 0.35, 0, -0.4], pd: [-0.14, 0.0, 0.22, -0.2, -0.1], md: [-0.4, 0.15, 0.4], mi: [0.38, 0.2, 0.4] },
    { t: 0.5, codo: [-0.7, -0.6, 0.3], codi: [0.7, -0.6, 0.3], ni: [-0.3, 0.3, -0.8], cad: [0.0, 0.46, -1.05], gc: [-1.35, 0, 0], cin: [0.1, 0, 0], pec: [0.15, 0, 0], cab: [-0.9, 0, 0], pi: [0.12, -0.3, 0.85, 0, -0.9], pd: [-0.14, -0.35, 0.65, -0.1, -0.8], md: [-0.5, 0.25, 0.2], bl: [-0.8, 0.4, 0.4], mi: [0.5, 0.28, 0.2] },
    { t: 0.6, cad: [0.0, 0.155, -1.22], gc: [-1.55, 0, 0], cin: [0.0, 0, 0], pec: [-0.02, 0, 0], cab: [-1.35, 0, 0], pi: [0.12, -0.75, 0.95, 0, -1.2], pd: [-0.14, -0.6, 0.72, -0.1, -1.1], md: [-0.52, 0.03, 0.02], bl: [-0.55, 0.02, -0.83], codo: [-0.3, -0.1, 1], mi: [0.55, 0.03, 0.08], di: [0.9, 0, 0.35], ni: [0, 1, 0.1], codi: [0.3, -0.2, 1], hi: FINA },
    { t: 0.72, cad: [0.0, 0.2, -1.32], cab: [-1.2, 0, 0], gc: [-1.5, 0, 0] },
    { t: 0.92, cad: [0.0, 0.145, -1.42], gc: [-1.55, 0, 0], pi: [0.15, -0.95, 0, 0.1, 0.1], pd: [-0.17, -0.55, 0.2, -0.25, -1.15], cab: [-1.35, 0.25, 0] },
    { t: 1.7, codo: [-0.3, -0.1, 1], codi: [0.3, -0.2, 1], ni: [0, 1, 0.1], di: [0.9, 0, 0.35], cad: [0.0, 0.145, -1.44], gc: [-1.55, 0, 0], pi: [0.15, -0.96, 0, 0.1, 0.1], pd: [-0.17, -0.55, 0.2, -0.25, -1.15], cab: [-1.2, -0.1, 0], md: [-0.52, 0.03, 0.02], bl: [-0.55, 0.02, -0.83], mi: [0.55, 0.02, 0.08], pec: [0.0, 0, 0], cin: [0.0, 0, 0] },
    // Se recoge: las rodillas al pecho.
    { t: 2.1, codo: [-0.3, -0.2, 1], codi: [0.3, -0.2, 1], ni: [0, 1, 0.1], di: [0.8, -0.1, 0.5], cad: [0, 0.25, -1.5], gc: [-2.1, 0, 0], cin: [0.3, 0, 0], pec: [0.2, 0, 0], cab: [-1.0, 0, 0], pi: [0.1, -1.95, 1.0, 0, -1.9], pd: [-0.1, -1.85, 0.95, 0, -1.8], md: [-0.45, 0.04, 0.15], bl: [-0.7, 0.2, -0.6], mi: [0.45, 0.02, 0.2] },
    { t: 2.22, md: [-0.45, 0.04, 0.15], mi: [0.45, 0.04, 0.2], cad: [0, 0.41, -1.5], gc: [-2.15, 0, 0], pi: [0.1, -2.0, 0.98, 0, -2.0], pd: [-0.1, -1.9, 0.95, 0, -1.9] },
    // Y se lanza hacia arriba, arqueada.
    { t: 2.4, bl: [-0.9, 0.3, -0.1], ni: [-0.6, -0.3, 0.6], di: [0.6, -0.6, 0.5], codo: [-0.7, -0.5, 0.4], codi: [0.7, -0.5, 0.4], cad: [0.0, 0.68, -1.12], gc: [-1.3, 0, 0], cin: [-0.25, 0, 0], pec: [-0.35, 0, 0], cab: [-1.0, 0, 0], pi: [0.12, -0.5, 0.75, 0, -0.9], pd: [-0.13, -0.6, 0.7, 0, -0.9], md: [-0.45, -0.1, 0.12], mi: [0.45, -0.1, 0.12] },
    { t: 2.56, cad: [0.0, 0.74, -0.82], gc: [-0.45, 0, 0], cin: [-0.2, 0, 0], pec: [-0.3, 0, 0], cab: [-0.4, 0, 0], pi: [0.14, -0.5, 0.05, 0.15, 0.1], pd: [-0.16, -0.62, 0.05, -0.2, 0.2] },
    { t: 2.7, cad: [0.0, 0.52, -0.72], gc: [0.35, -0.1, 0], cin: [0.15, 0, 0], pec: [0.1, 0, 0], cab: [0.25, 0, 0], pi: [0.16, -0.46, 0, 0.25, 0.45], pd: [-0.2, -0.66, 0, -0.5, 0.75], md: [-0.55, -0.1, -0.1], bl: [-0.85, 0.2, -0.35], codo: [-0.5, -0.85, -0.1], mi: [0.12, -0.42, 0.34], di: [0.1, -0.9, 0.4], ni: [0, -0.4, -0.9], codi: [0.9, 0.1, 0] },
    { t: 3.0, cad: [0.0, 0.5, -0.72], gc: [0.38, -0.15, 0], cab: [0.12, 0, 0.05], md: [-0.56, -0.08, -0.12], pi: [0.16, -0.46, 0, 0.25, 0.45], pd: [-0.2, -0.66, 0, -0.5, 0.75] },
    // Sube en onda: primero la cadera, el pecho después y la cabeza la última.
    { t: 3.4, cad: [0.03, 0.9, -0.66], gc: [0.45, -0.35, 0.05], cin: [-0.05, 0, 0], pec: [-0.15, 0, 0], cab: [0.45, 0.0, 0.05], md: [-0.38, -0.28, 0.18], bl: [-0.6, 0.1, 0.75], codo: [-0.75, -0.75, 0], mi: [0.26, -0.35, 0.22], pd: [-0.17, -0.8, 0.03, -0.8, 0.4], pi: [0.13, -0.4, 0, 0.1, 0.1] },
    { t: 3.65, pec: [-0.28, -0.05, 0.03], cab: [0.1, 0.03, 0.08], gc: [0.1, -0.6, 0.03], cad: [0.0, 1.0, -0.65], pd: [-0.16, -0.96, 0, -1.0, 0.28], pi: [0.09, -0.32, 0, -0.05, 0.05] },
    guardia(4.0, { cad: [-0.02, 0.985, -0.67], pi: [0.09, -0.3, 0, -0.05, 0.02], pd: [-0.16, -0.96, 0, -1.05, 0.28] }),
  ] },

  /**
   * Se presenta: te ve, sube la espada con un giro de muñeca y te apunta a la cara, plantada y con la barbilla alta, mientras te habla
   * (lo pidió el 29-12-2026). De `APUNTA.desde` a `APUNTA.hasta` aguanta lo que dure la frase; luego sacude la hoja y se pone en guardia.
   */
  apunta: { dura: 3, claves: [
    { t: 0, ...PLANTADA },
    { t: 0.28, md: [-0.42, -0.47, -0.02], bl: [-0.55, -0.75, 0.1], gc: [0.02, -0.38, 0.13], pec: [-0.08, -0.08, -0.05], cab: [0.1, 0.02, 0.04], codo: [-0.95, -0.2, -0.25] },
    { t: 0.52, md: [-0.38, -0.12, 0.36], bl: [-0.5, 0.75, 0.35], gc: [0.02, -0.1, 0.13], pec: [-0.1, 0.22, -0.06], codo: [-0.85, -0.55, -0.1] },
    { t: 0.76, md: [-0.2, -0.05, 0.68], bl: [0.08, -0.1, 1], gc: [0.03, 0.06, 0.14], cin: [0.02, 0.12, -0.12], pec: [-0.09, 0.32, -0.07], cab: [-0.02, 0.0, 0.0], codo: [-0.7, -0.75, 0], cad: [0.045, 1.064, 0.03] },
    { t: 1, md: [-0.2, -0.06, 0.67], bl: [0.08, -0.05, 1], cab: [-0.06, 0.0, -0.06], cad: [0.047, 1.066, 0.025], mi: [0.262, -0.455, -0.015], di: [-0.62, -0.42, 0.66], ni: [-0.75, 0.1, -0.65], hi: CADERA, codi: [1, 0.05, -0.55], pi: PLANTADA.pi, pd: PLANTADA.pd },
    { t: 1.9, md: [-0.195, -0.075, 0.665], bl: [0.06, -0.035, 1], cab: [-0.05, 0.03, -0.12], cad: [0.055, 1.058, 0.03], pec: [-0.12, 0.33, -0.08], gc: [0.03, 0.06, 0.15], cin: [0.02, 0.12, -0.12], codo: [-0.7, -0.75, 0], mi: [0.262, -0.455, -0.015], di: [-0.62, -0.42, 0.66], ni: [-0.75, 0.1, -0.65], hi: CADERA, codi: [1, 0.05, -0.55], pi: PLANTADA.pi, pd: PLANTADA.pd },
    { t: 2.15, md: [-0.4, -0.2, 0.36], bl: [-0.75, -0.35, 0.6], codo: [-0.85, -0.55, -0.1], gc: [0.03, -0.12, 0.08], pec: [-0.06, 0.2, 0] },
    { t: 2.32, md: [-0.38, -0.26, 0.32], bl: [-0.6, 0.6, 0.5], pd: [-0.18, -0.08, 0.05, -0.75, 0.3] },
    { t: 2.5, pi: [0.1, 0.15, 0.03, 0.08, 0.05], pd: [-0.16, -0.36, 0, -1.05, 0.28] },
    guardia(2.7),
    guardia(3),
  ] },

  /**
   * Los de hablar, cuando la dejan libre: la espada baja y la otra mano, contando lo que dice. Se lee desde lejos, así que son amplios y a golpes de voz.
   * Este: se toca la sien, que ya te ha calado, te señala con el índice y lo aparta de un manotazo.
   */
  cala: { dura: 5, claves: [
    { t: 0, ...PLANTADA },
    { t: 0.42, mi: [0.225, 0.045, 0.15], di: [-0.62, 0.68, -0.35], ni: [-0.5, -0.6, -0.5], codi: [0.85, -0.5, 0.1], hi: INDICE, cab: [0.04, -0.12, 0.14], pec: [-0.1, 0.02, -0.09] },
    { t: 0.62, mi: [0.25, 0.04, 0.17] },
    { t: 0.78, mi: [0.222, 0.046, 0.15], cab: [0.09, -0.1, 0.15] },
    { t: 1.05, mi: [0.23, 0.04, 0.16], di: [-0.62, 0.68, -0.35], ni: [-0.5, -0.6, -0.5], codi: [0.85, -0.5, 0.1], pec: [-0.1, 0.02, -0.09], cab: [0.03, -0.08, 0.12], cad: [0.045, 1.068, 0], gc: [0.02, -0.2, 0.13] },
    { t: 1.36, mi: [0.2, -0.12, 0.53], di: [-0.08, 0.05, 1], ni: [-0.35, -0.9, 0], codi: [0.7, -0.7, 0], pec: [0.0, -0.16, -0.05], cab: [0.1, 0.02, 0.0], cad: [0.04, 1.05, 0.05], gc: [0.06, -0.3, 0.1] },
    { t: 1.6, mi: [0.22, -0.08, 0.47], di: [-0.02, 0.18, 0.98] },
    { t: 1.8, mi: [0.19, -0.15, 0.53], di: [-0.08, -0.05, 1], cab: [0.16, 0.02, 0.0] },
    { t: 2.05, mi: [0.22, -0.1, 0.47], di: [-0.02, 0.15, 0.98], cab: [0.05, 0.02, 0.03] },
    { t: 2.25, mi: [0.19, -0.16, 0.53], di: [-0.08, -0.08, 1], ni: [-0.35, -0.9, 0], codi: [0.7, -0.7, 0], hi: INDICE, cab: [0.16, 0.0, 0.0], pec: [0.02, -0.18, -0.05] },
    { t: 2.65, mi: [0.0, -0.1, 0.42], di: [-0.65, 0.35, 0.65], ni: [0.3, -0.75, 0.5], hi: ABIERTA, cab: [0.05, 0.05, 0.05], cad: [0.045, 1.06, 0.02] },
    { t: 2.9, mi: [0.46, -0.13, 0.24], di: [0.85, 0.1, 0.5], ni: [0.1, -0.95, 0.3], codi: [0.5, -0.8, -0.3], pec: [-0.12, 0.16, -0.08], gc: [0.02, -0.15, 0.13], cab: [0.0, -0.1, 0.1] },
    { t: 3.5, mi: [0.45, -0.2, 0.22], di: [0.8, -0.1, 0.55], ni: [0.1, -0.95, 0.2], codi: [0.5, -0.8, -0.3], hi: ABIERTA, pec: [-0.11, 0.14, -0.08], cab: [0.03, -0.02, 0.08] },
    { t: 4.1, ...PLANTADA },
    { t: 5, ...PLANTADA },
  ] },
  /** Te dice que no con el dedo, y corta el aire con la mano: hasta aquí. */
  niega: { dura: 5, claves: [
    { t: 0, ...PLANTADA },
    { t: 0.4, mi: [0.37, -0.06, 0.33], di: [0.3, 1, 0.1], ni: [0.0, -0.1, 1], codi: [0.55, -0.85, 0], hi: INDICE, cab: [0.04, 0.12, -0.04], pec: [-0.06, 0.0, -0.06], cad: [0.045, 1.06, 0.02], gc: [0.03, -0.22, 0.12] },
    { t: 0.66, mi: [0.33, -0.06, 0.34], di: [-0.3, 0.95, 0.1], cab: [0.04, -0.1, 0.04] },
    { t: 0.92, mi: [0.38, -0.06, 0.33], di: [0.38, 0.97, 0.1], cab: [0.05, 0.12, -0.04] },
    { t: 1.18, mi: [0.33, -0.06, 0.34], di: [-0.3, 0.95, 0.1], cab: [0.05, -0.08, 0.04] },
    { t: 1.5, mi: [0.35, -0.04, 0.34], di: [0.05, 1, 0.12], ni: [0.0, -0.1, 1], hi: INDICE, cab: [0.0, 0.0, 0.02], pec: [-0.09, 0.02, -0.07] },
    { t: 1.85, mi: [-0.04, -0.1, 0.4], di: [-0.75, 0.05, 0.65], ni: [0, -1, 0.05], codi: [0.65, -0.55, 0.3], hi: ABIERTA, pec: [-0.04, -0.2, -0.05], gc: [0.03, -0.32, 0.11], cab: [0.08, 0.05, 0.0] },
    { t: 2.12, mi: [0.5, -0.16, 0.18], di: [0.9, 0.0, 0.42], ni: [0, -1, 0.05], codi: [0.45, -0.75, -0.45], pec: [-0.1, 0.2, -0.07], gc: [0.04, -0.12, 0.12], cab: [0.12, 0.0, -0.02] },
    { t: 2.6, mi: [0.5, -0.17, 0.19], di: [0.9, -0.05, 0.42], pec: [-0.1, 0.19, -0.07], cab: [0.02, 0.0, 0.06] },
    { t: 2.95, mi: [0.27, -0.24, 0.42], di: [0.0, 0.05, 1], ni: [-0.2, -1, 0], codi: [0.65, -0.75, -0.1], hi: INDICE, gc: [0.03, -0.24, 0.12], pec: [-0.03, 0.0, -0.06] },
    { t: 3.2, mi: [0.24, -0.42, 0.42], di: [0.0, -0.75, 0.75], ni: [-0.2, -0.75, -0.7], cab: [0.14, 0.0, 0.0] },
    { t: 3.7, mi: [0.25, -0.41, 0.4], di: [0.0, -0.75, 0.75], ni: [-0.2, -0.75, -0.7], codi: [0.65, -0.75, -0.1], hi: INDICE, cab: [0.03, 0.0, 0.05], pec: [-0.05, 0.02, -0.06], gc: [0.03, -0.24, 0.12] },
    { t: 4.3, ...PLANTADA },
    { t: 5, ...PLANTADA },
  ] },
  /** Abre la mano hacia ti, con la palma arriba, como quien enseña lo evidente; y te llama con los dedos. */
  llama: { dura: 5, claves: [
    { t: 0, ...PLANTADA },
    { t: 0.42, mi: [0.36, -0.2, 0.36], di: [0.45, 0.2, 0.85], ni: [-0.15, 1, -0.1], codi: [0.5, -0.85, -0.2], hi: ABIERTA, cab: [0.0, 0.05, 0.12], pec: [-0.1, 0.12, -0.02], cad: [0.045, 1.06, 0.01] },
    { t: 0.72, mi: [0.37, -0.29, 0.37], di: [0.45, 0.02, 0.9], cab: [0.1, 0.04, 0.08] },
    { t: 1.05, mi: [0.4, -0.17, 0.32], di: [0.6, 0.25, 0.75], pec: [-0.13, 0.18, 0.0], cab: [0.0, -0.06, 0.14] },
    { t: 1.35, mi: [0.4, -0.28, 0.34], di: [0.6, 0.02, 0.8], cab: [0.08, -0.04, 0.1] },
    { t: 1.75, mi: [0.4, -0.25, 0.33], di: [0.55, 0.1, 0.8], ni: [-0.15, 1, -0.1], hi: ABIERTA, codi: [0.5, -0.85, -0.2], pec: [-0.12, 0.14, -0.02], cab: [0.04, 0.0, 0.1] },
    { t: 2.1, mi: [0.27, -0.2, 0.47], di: [0.0, 0.25, 0.97], ni: [-0.1, 1, -0.2], pec: [-0.05, -0.08, -0.05], cab: [-0.03, 0.0, 0.04], gc: [0.03, -0.26, 0.12], cad: [0.043, 1.058, 0.03] },
    { t: 2.25, hi: ABIERTA },
    { t: 2.45, hi: [0.95, 1.1, 1.0, 1.15, 1.05, 1.2, 1.1, 1.2, 0.02, 0.6, 0.1, 0, 0], mi: [0.28, -0.17, 0.42], cab: [-0.07, 0.0, 0.05] },
    { t: 2.68, hi: ABIERTA, mi: [0.27, -0.2, 0.47] },
    { t: 2.9, hi: [0.95, 1.1, 1.0, 1.15, 1.05, 1.2, 1.1, 1.2, 0.02, 0.6, 0.1, 0, 0], mi: [0.28, -0.17, 0.42] },
    { t: 3.2, hi: ABIERTA, mi: [0.27, -0.22, 0.46], di: [0.0, 0.2, 0.97], ni: [-0.1, 1, -0.2], codi: [0.5, -0.85, -0.2], pec: [-0.06, -0.06, -0.05], cab: [-0.02, 0.0, 0.05], gc: [0.03, -0.26, 0.12] },
    { t: 3.9, ...PLANTADA },
    { t: 5, ...PLANTADA },
  ] },

  /** Cae para no levantarse: de rodillas, con la espada cerrada, y levanta la cara y abre los brazos mientras se deshace. */
  derrota: { dura: 4.2, claves: [
    guardia(0),
    { t: 0.1, cad: [0.0, 0.97, -0.16], gc: [-0.12, -0.35, 0], cin: [-0.15, 0.05, 0], pec: [-0.35, 0.15, 0.05], cab: [-0.5, 0.2, 0.1], md: [-0.45, 0.0, 0.05], bl: [-0.6, 0.4, 0.6], codo: [-0.9, -0.3, -0.2], mi: [0.45, 0.05, 0.1], di: [0.7, 0.6, 0.2], ni: [0.1, -0.7, 0.6] },
    { t: 0.4, cad: [0.02, 0.92, -0.16], gc: [0.05, -0.2, 0.05], cin: [0, 0, 0], pec: [-0.2, 0.05, 0.05], cab: [-0.3, 0.05, 0.2], pi: [0.12, 0.2, 0, 0, 0.3], pd: [-0.14, -0.36, 0, -0.5, 0.6] },
    { t: 0.85, cad: [0.0, 0.55, -0.02], gc: [0.0, -0.1, 0.03], cin: [0.05, 0, 0], pec: [0.05, 0.0, 0.03], cab: [0.25, 0.0, 0.15], pi: [0.13, -0.42, 0.07, 0.05, 1.45], pd: [-0.14, -0.46, 0.07, -0.1, 1.45], md: [-0.36, -0.52, 0.1], bl: [-0.35, -0.55, 0.75], codo: [-0.6, 0, -0.8], mi: [0.32, -0.55, 0.05], di: [0.15, -0.97, 0.2], ni: [-0.95, -0.1, -0.2], codi: [0.6, 0, -0.8], suelto: [0, 1], hi: FINA },
    { t: 0.97, cad: [0.0, 0.52, -0.02] },
    { t: 1.05, cad: [0.0, 0.53, -0.02] },
    // Se queda un momento, con la espada cerrada en la mano.
    { t: 1.75, cad: [0.0, 0.525, -0.03], gc: [0.03, -0.1, 0.0], cin: [0.05, 0, 0], pec: [0.12, 0, 0.0], cab: [0.5, 0.0, 0.05], md: [-0.36, -0.54, 0.08], bl: [-0.35, -0.55, 0.75], mi: [0.32, -0.56, 0.04], pi: [0.13, -0.42, 0.07, 0.05, 1.45], pd: [-0.14, -0.46, 0.07, -0.1, 1.45] },
    // Y mientras se deshace, levanta la cara y abre el pecho: cae con la cabeza alta.
    { t: 2.35, cad: [0.0, 0.54, -0.03], gc: [-0.08, -0.05, 0.0], cin: [-0.06, 0, 0], pec: [-0.2, 0, 0.0], cab: [-0.2, 0.0, 0.0], md: [-0.4, -0.5, 0.02], bl: [-0.4, -0.55, 0.7], mi: [0.4, -0.5, 0.02], di: [0.35, -0.9, 0.2], ni: [-0.3, 0.2, 0.9], hi: FINA, pi: [0.13, -0.42, 0.07, 0.05, 1.45], pd: [-0.14, -0.46, 0.07, -0.1, 1.45] },
    { t: 4.2, cad: [0.0, 0.59, -0.03], cab: [-0.55, 0.0, 0.0], pec: [-0.34, 0, 0.0], md: [-0.55, -0.3, 0.0], bl: [-0.55, -0.5, 0.6], mi: [0.56, -0.27, 0.0], di: [0.75, -0.6, 0.25], ni: [-0.1, 0.5, 0.85] },
  ] },
} satisfies Record<string, Claves>;
export type GestoChica = keyof typeof GESTOS_CHICA;
