/** Dos versiones del mismo juego: la del PC y la del móvil (lo pidió el 30-12-2026). Con `?alta` o `?ligera` se elige a mano. */
const pedido = new URLSearchParams(location.search);
export const ligera = pedido.has('ligera') || (!pedido.has('alta') && window.matchMedia('(pointer: coarse)').matches);

/** La capa de lo que solo sale en el reflejo del móvil. */
export const EN_REFLEJO = 3;
/** Y la de lo que dobla la imagen (estelas.ts), que en el reflejo no sale. */
export const SIN_REFLEJO = 4;

export const CALIDAD = ligera
  ? { detalle: 0.45, reflejo: 0.3, muestras: 3, gotas: 500, luces: 2, sombra: 1024 }
  : { detalle: 1, reflejo: 0.6, muestras: 13, gotas: 1800, luces: 4, sombra: 4096 };
