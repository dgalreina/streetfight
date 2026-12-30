/**
 * La tormenta en el golpe que acaba la pelea (30-12-2026, por aprobar): un relámpago enciende el cielo y la bruma por detrás de los dos,
 * y la lluvia se queda casi parada en el aire, gota a gota.
 */
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

/** Lo que ha llovido, en segundos: la lluvia cae con este reloj, que se puede frenar. */
export const relojLluvia = uniform(0);
/** De 0 a 1: lo parada que está. Las rayas se encogen hasta ser gotas. */
export const gotasQuietas = uniform(0);
/** De 0 a 1: la luz del relámpago. */
export const relampago = uniform(0);

/** El relámpago, en segundos y fuerza: un amago con el impacto, y el de verdad justo al cambiar al segundo plano (`IMPACTO_FINAL`). Dos y no más: parpadeando molesta. */
const LUZ = [[0, 0], [0.03, 0.45], [0.25, 0.08], [0.44, 0.08], [0.48, 1], [0.62, 0.7], [1.35, 0]] as const;
/** A qué velocidad cae la lluvia cuando se para. */
const PARADA = 0.025;

let hace = Infinity;

export function relampaguear() {
  hace = 0;
}

/** `quieta`: si la lluvia tiene que estar parada. */
export function moverTormenta(dt: number, quieta: boolean) {
  gotasQuietas.value = THREE.MathUtils.damp(gotasQuietas.value, quieta ? 1 : 0, quieta ? 30 : 7, dt);
  relojLluvia.value += dt * THREE.MathUtils.lerp(1, PARADA, gotasQuietas.value);
  hace += dt;
  const i = LUZ.findIndex(([t]) => t > hace);
  if (i < 1) return void (relampago.value = 0);
  const [[a, de], [b, hasta]] = [LUZ[i - 1], LUZ[i]];
  relampago.value = THREE.MathUtils.lerp(de, hasta, (hace - a) / (b - a));
}
