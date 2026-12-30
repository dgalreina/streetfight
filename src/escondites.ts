/** Los sitios donde se puede uno agachar sin que lo vean: detrás de muretes, cajas y tarimas. */
import { seVen, tocaPared } from './calle';
import { dentroDeBloque, type Bloque } from './colisiones';

export interface Escondite {
  x: number;
  z: number;
  bloque: Bloque;
  /** El punto del murete o la caja que queda enfrente. */
  cara: { x: number; z: number };
}

/** Cada cuántos metros hay uno a lo largo de un murete, y a cuánto de él. */
const CADA = 1.2;
const PEGADO = 0.6;

const hechos = new WeakMap<readonly Bloque[], Escondite[]>();

/** Todos los de la calle. Se calculan una vez, porque los bloques no se mueven. */
export function escondites(bloques: readonly Bloque[]) {
  let todos = hechos.get(bloques);
  if (!todos) hechos.set(bloques, (todos = bloques.filter((b) => !b.mueble && b.y0 <= 0 && b.y1 >= 1).flatMap((b) => alrededorDe(b, bloques))));
  return todos;
}

function alrededorDe(bloque: Bloque, bloques: readonly Bloque[]): Escondite[] {
  const { x0, x1, z0, z1, giro = 0 } = bloque;
  const [cx, cz, mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2];
  const [cos, sen] = [Math.cos(giro), Math.sin(giro)];
  const caras: [u: number, v: number, du: number, dv: number][] = [];
  for (const signo of [1, -1]) {
    for (let u = 0; u <= mx - 0.4; u += CADA) for (const lado of u ? [1, -1] : [1]) caras.push([u * lado, signo * (mz + PEGADO), 0, signo * PEGADO]);
    for (let u = 0; u <= mz - 0.4; u += CADA) for (const lado of u ? [1, -1] : [1]) caras.push([signo * (mx + PEGADO), u * lado, signo * PEGADO, 0]);
  }
  const aqui = (u: number, v: number) => ({ x: cx + u * cos + v * sen, z: cz + v * cos - u * sen });
  return caras
    .map(([u, v, du, dv]) => ({ ...aqui(u, v), bloque, cara: aqui(u - du, v - dv) }))
    .filter((p) => seVen({ x: cx, z: cz }, p) && !tocaPared(p, 0.45) && !dentroDeBloque(bloques, { ...p, y: 0.5 }, 0.35));
}
