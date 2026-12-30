/** De los puntos de las láminas d1 y d2 a metros. */
export const X = (px: number) => px * 0.0185;
export const Y = (py: number) => (897 - py) * 0.0145;
/** Lo que mide a lo largo el trozo de calle que se repite. */
export const LARGO_TRAMO = X(1536);
export const ALTO = Y(38);
