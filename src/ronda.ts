/** Cómo llegan las oleadas: de lejos, andando sin prisa y en grupo, con el que manda delante, hasta que dan con el jugador. */
import { enCalle, recorrido, seVen, tocaPared, tramo } from './calle';
import { dentroDeBloque, type Bloque } from './colisiones';
import type { Enemigo } from './enemigo';

interface Punto {
  x: number;
  z: number;
}

/** Entre qué distancias salen: en cuanto los tape una curva y, si no hay, a la de siempre. */
const SALEN = { desde: 24, hasta: 34, siempre: 28 };
/** La del látigo, que abre la partida sola, sale más cerca: se la ve venir enseguida. */
const SOLA = 19;
/** Lo que andan, y lo que aprietan si el jugador se ha ido lejos. */
const PASEO = 1.35;
const APRIETAN = { metros: 36, paso: 3 };
/** Lo que se pasan de largo antes de dar la vuelta. */
const DE_LARGO = 18;
/** Metros entre filas y a los lados. */
const FILA = 1.3;
const LADO = 1.15;
/** Si son estos o más, uno viene por el otro lado de la calle. */
const RODEAN = 4;
/** El sitio de cada uno va siempre estos metros por delante de él. */
const GUIA = 1.5;

interface Grupo {
  miembros: Enemigo[];
  /** Por dónde va el primero, y hacia dónde andan, 1 o -1. */
  s: number;
  sentido: number;
}

export class Ronda {
  private grupos: Grupo[] = [];
  private reloj = 0;

  constructor(private readonly bloques: readonly Bloque[]) {}

  /** Los coloca lejos del jugador; `sentido` es hacia dónde recorre él la calle. */
  formar(vivos: readonly Enemigo[], jugador: Punto, sentido: number) {
    const orden = [...vivos].sort((a, b) => Number(b.manda) - Number(a.manda));
    const solo = orden.length >= RODEAN ? [orden.pop()!] : [];
    this.grupos = [this.salir(orden, jugador, sentido), this.salir(solo, jugador, -sentido)].filter((g) => g.miembros.length);
    for (const g of this.grupos) {
      g.miembros.forEach((e, i) => {
        const { x, z } = this.sitio(g, i, 0);
        const delante = this.sitio(g, i, 1);
        e.colocar(x, z, Math.atan2(delante.x - x, delante.z - z));
      });
    }
  }

  avanzar(jugador: Punto, dt: number) {
    this.reloj += dt;
    const suyo = recorrido(jugador);
    for (const g of this.grupos) {
      g.miembros = g.miembros.filter((e) => e.tranquilo && e.vida > 0);
      const [primero] = g.miembros;
      if (!primero) continue;
      const pasado = tramo(suyo, g.s) * g.sentido;
      if (pasado > DE_LARGO) g.sentido *= -1;
      const paso = Math.abs(pasado) > APRIETAN.metros ? APRIETAN.paso : PASEO;
      const lejos = (e: Enemigo, p: Punto) => Math.hypot(p.x - e.grupo.position.x, p.z - e.grupo.position.z);
      // Si el primero se ha entretenido con algo, lo esperan.
      if (lejos(primero, this.sitio(g, 0, GUIA)) < GUIA * 2) g.s += g.sentido * paso * dt;
      g.miembros.forEach((e, i) => {
        const sitio = this.sitio(g, i, GUIA);
        e.rastro = { sitio, paso: Math.min(paso * 2, (paso * lejos(e, sitio)) / GUIA), vuelta: this.mira(e, sitio, g.miembros, i) };
      });
    }
  }

  /** Hacia dónde vuelve la cara: al que habla o, si nadie habla, a los lados de la calle. */
  private mira(e: Enemigo, sitio: Punto, grupo: readonly Enemigo[], i: number) {
    const habla = grupo.find((o) => o !== e && o.habla > 0);
    const oye = habla ?? (e.habla > 0 ? grupo.find((o) => o !== e) : undefined);
    if (!oye) return 0.35 * Math.sin(this.reloj * 0.9 + i * 2);
    const { x, z } = e.grupo.position;
    const a = Math.atan2(oye.grupo.position.x - x, oye.grupo.position.z - z) - Math.atan2(sitio.x - x, sitio.z - z);
    return Math.max(-0.7, Math.min(0.7, Math.atan2(Math.sin(a), Math.cos(a))));
  }

  private salir(miembros: Enemigo[], jugador: Punto, hacia: number): Grupo {
    const s = recorrido(jugador);
    if (miembros[0]?.clase === 'latigo') return { miembros, s: s + hacia * SOLA, sentido: -hacia };
    let metros = SALEN.siempre;
    for (let d = SALEN.desde; d <= SALEN.hasta; d += 2) {
      if (seVen(jugador, enCalle(s + hacia * d))) continue;
      metros = d + 1;
      break;
    }
    return { miembros, s: s + hacia * metros, sentido: -hacia };
  }

  /** El sitio de cada uno en la formación, unos metros más adelante, apartándose de lo que haya en medio. */
  private sitio({ s, sentido }: Grupo, i: number, delante: number) {
    const fila = Math.ceil(i / 2);
    const lado = i === 0 ? 0 : i % 2 ? LADO : -LADO;
    const aqui = s + sentido * (delante - fila * FILA);
    const cabe = (l: number) => [0, 1, 2].every((d) => {
      const p = enCalle(aqui + sentido * d, l);
      return !tocaPared(p, 0.5) && !dentroDeBloque(this.bloques, { ...p, y: 0.2 }, 0.5);
    });
    const desvio = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].find((d) => cabe(lado + d)) ?? 0;
    return enCalle(aqui, lado + desvio);
  }
}
