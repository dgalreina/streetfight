/** Lo que hay en medio de la calle: muretes, cajas y tarimas con escaleras. Se colocan siguiendo la calle, también en las curvas. */
import { enCalle } from './calle';
import type { Bloque } from './colisiones';

/** Los muretes tapan los disparos y se pueden saltar. */
const MURETE = { alto: 1.2, grueso: 0.5 };
const CAJA = 1.1;
/** Cada peldaño se sube andando. */
const PELDANO = { alto: 0.3, fondo: 0.45 };

export const TONOS = { murete: 0xc9a07c, caja: 0xb5794f, tarima: 0x8fa3a0, peldano: 0xa9bab6 };

export interface Obstaculo extends Bloque {
  tono: number;
}

export const bloques: Obstaculo[] = [];

/** Un bloque a `s` metros del inicio y a `lado` del centro. `largo` va a lo largo de la calle y `ancho`, a lo ancho. */
function poner(s: number, lado: number, largo: number, ancho: number, alto: number, tono: number, giro = 0, y0 = 0) {
  const [a, b] = [enCalle(s - 0.5, 0), enCalle(s + 0.5, 0)];
  const { x, z } = enCalle(s, lado);
  bloques.push({ x0: x - ancho / 2, x1: x + ancho / 2, z0: z - largo / 2, z1: z + largo / 2, y0, y1: y0 + alto, giro: Math.atan2(b.x - a.x, b.z - a.z) + giro, tono });
}

/** Atravesado en la calle, o a lo largo si se gira un cuarto de vuelta. */
const murete = (s: number, lado: number, ancho = 4, giro = 0) => poner(s, lado, MURETE.grueso, ancho, MURETE.alto, TONOS.murete, giro);
const caja = (s: number, lado: number, giro = 0, piso = 0) => poner(s, lado, CAJA, CAJA, CAJA, TONOS.caja, giro, piso * CAJA);

/** Tarima con escalera por delante y por detrás. */
function tarima(s: number, lado: number, largo: number, ancho: number, peldanos: number) {
  poner(s, lado, largo, ancho, peldanos * PELDANO.alto, TONOS.tarima);
  for (const sentido of [1, -1]) {
    for (let i = 1; i < peldanos; i++) {
      // Cada peldaño llega hasta la tarima por debajo de los siguientes: no quedan huecos.
      const fondo = PELDANO.fondo * (peldanos - i);
      poner(s + sentido * (largo / 2 + fondo / 2), lado, fondo, ancho * 0.6, i * PELDANO.alto, i % 2 ? TONOS.peldano : TONOS.tarima);
    }
  }
}

// Donde se empieza queda despejado, con un par de escondites a cada lado.
caja(-15, 4.2, 0.2);
caja(-16.2, 4.3);
murete(-22, -3, 3.4);
murete(15, -3.4, 3.2);
caja(21, 4, 0.3);
caja(22.2, 4.1);
murete(30, -3.2);
murete(37, 3.2);
caja(52, 5);
caja(53.2, 5.1, 0.2);
caja(53.2, 5.1, 0.35, 1);
caja(58, -4.6, 0.4);
murete(70, 0, 5);
murete(76, -5, 3, Math.PI / 2);
caja(92, -4.4, 0.3);
caja(93.4, -4.2, -0.1);
murete(118, 3, 4);
caja(126, -4, 0.6);
tarima(145, 0, 8, 7, 6); // La primera plaza.
murete(166, -3, 4);
murete(173, 3, 4);
caja(196, 4.8, 0.2);
caja(197.2, 4.9);
caja(197.2, 4.9, -0.15, 1);
murete(212, 0, 5);
tarima(236, -4.6, 5, 3.6, 4);
murete(248, 3, 4);
// La segunda plaza: cuatro muretes alrededor de un pedestal.
for (const [s, lado, giro] of [[269, 0, 0], [281, 0, 0], [275, -6, Math.PI / 2], [275, 6, Math.PI / 2]]) murete(s, lado, 4.5, giro);
poner(275, 0, 3, 3, 1.1, TONOS.tarima, Math.PI / 4);
murete(300, -3.4, 3.6);
caja(312, 4.4, 0.4);
caja(313.5, 4.2, 0.1);
murete(328, 2.8, 4);
caja(338, -4.6, 0.3);
