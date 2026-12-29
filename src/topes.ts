/**
 * Contra qué se para la hoja: las paredes, las cajas y los cuerpos. Todo se reduce a planos: el primero que corta la línea que va del puño
 * a la punta, con lo que muneco.ts recoge la mano y tumba la espada hasta que queda por delante.
 */
import type { Vector3 } from 'three/webgpu';
import { paredEntre } from './calle';
import { caraEntre, type Bloque } from './colisiones';

/** Un plano: hacia fuera (de largo 1), y a qué distancia del origen queda en esa dirección. */
export interface Plano {
  nx: number;
  ny: number;
  nz: number;
  d: number;
}

/** El primer plano que hay entre los dos puntos, dejando `margen`. */
export function primerTope(bloques: readonly Bloque[], de: Vector3, a: Vector3, margen: number): Plano | undefined {
  let antes = Infinity;
  let elegido: Plano | undefined;
  for (const tope of [paredEntre(de, a, margen), caraEntre(bloques, de, a, margen)]) if (tope && tope.t < antes) [antes, elegido] = [tope.t, tope];
  return elegido;
}

/** Un cuerpo o un escudo, visto desde quien pega: un plano que solo cuenta cerca de su centro. */
export interface Frente {
  x: number;
  z: number;
  nx: number;
  nz: number;
  /** Lo que sobresale del centro del cuerpo, y hasta qué distancia, a los lados, manda del todo y deja de contar. */
  sale: number;
  ancho: readonly [number, number];
}

/** Lo que entra la hoja en la carne, contado desde el centro del cuerpo; y por dónde va el escudo. */
const CARNE = { sale: 0.1, ancho: [0.2, 0.46] } as const;
const MADERA = { sale: 0.47, ancho: [0.42, 0.62] } as const;
/** Más lejos que esto no llega ninguna espada. */
const LLEGA = 2.6;

interface Cuerpo {
  readonly vida: number;
  readonly golpeable: boolean;
  readonly cubierto?: boolean;
  readonly grupo: { readonly position: Vector3; readonly visible: boolean };
}

/** Los que tiene a mano. `escudos`, solo los que se tapan. */
export function frentes(yo: Vector3, otros: readonly Cuerpo[], escudos: boolean): Frente[] {
  const lista: Frente[] = [];
  for (const { vida, golpeable, cubierto, grupo } of otros) {
    const { x, y, z } = grupo.position;
    const [dx, dz] = [yo.x - x, yo.z - z];
    const lejos = Math.hypot(dx, dz);
    if (vida === 0 || !golpeable || !grupo.visible || (escudos && !cubierto) || lejos > LLEGA || lejos < 0.3 || Math.abs(yo.y - y) > 1.2) continue;
    lista.push({ x, z, nx: dx / lejos, nz: dz / lejos, ...(cubierto ? MADERA : CARNE) });
  }
  return lista;
}

/** El cuerpo tendido: la cabeza y las manos, en metros a lo largo y a un lado. */
const TENDIDO = [[1.8, 0], [1.3, 0.5], [1.3, -0.5]] as const;

/** Mueve los pies `p` de alguien tendido hacia `rumbo` hasta que ni la cabeza ni los brazos se meten en nada. Dice cuánto lo ha movido. */
export function acomodar(bloques: readonly Bloque[], p: Vector3, rumbo: number, largo: number) {
  const [sen, cos] = [Math.sin(rumbo), Math.cos(rumbo)];
  const [desde, hasta] = [p.clone(), p.clone()];
  let mueve = 0;
  for (const [lejos, lado] of TENDIDO) {
    desde.copy(p).y += 0.2;
    hasta.set(p.x + (sen * lejos + cos * lado) * largo, p.y + 0.2, p.z + (cos * lejos - sen * lado) * largo);
    const tope = primerTope(bloques, desde, hasta, 0.12);
    if (!tope || tope.ny > 0.5) continue;
    const falta = tope.d - (hasta.x * tope.nx + hasta.y * tope.ny + hasta.z * tope.nz);
    p.x += tope.nx * falta;
    p.z += tope.nz * falta;
    mueve += falta;
  }
  return mueve;
}
