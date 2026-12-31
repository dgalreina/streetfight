# Cómo se hacen los escenarios

Lo aprendido con la ciudad de noche (`src/ciudad.ts` y `src/ciudad/`). Para otro sitio (la plaza, por ejemplo) se repite este camino.

## Pasos
1. **Concepto y láminas.** El usuario cuenta la idea; se le enseñan cuatro láminas a pie de calle, nunca desde lo alto, y elige una. Con esa,
   seis de detalle: las dos aceras de frente y sin perspectiva (`d1`, `d2`), farola y marquesina (`d3`), vidriera (`d4`), el suelo desde arriba
   (`d5`) y el mobiliario suelto (`d6`). Lo que se le pidió a OpenAI está en `pruebas/laminas-escenario*.mjs`. Son privadas (`referencias/escenario`).
2. **Texturas**: `python blender/texturas_ciudad.py` las saca de las láminas y las deja en `public/ciudad`. Dónde está cada recorte
   (`VISTAS`, `PLANTAS`) va igual ahí y en `materiales.ts`.
3. **Medidas**: de puntos de la lámina a metros (`X`, `Y`, en `medidas.ts`). Las fachadas se copian de ahí, no a ojo.
4. **Un trozo pequeño, acabado y probado en el iPhone**, y luego el resto. Pieza a pieza, enseñando fotos.
5. **Comparar** con la lámina desde su misma cámara, en las dos versiones, y medir triángulos, memoria y choques (`pruebas/LEEME.md`).

## Cómo está montado
- **El recorrido** es de `calle.ts` (`TRAZADO`, `MEDIO`, `PLAZAS`): `enCalle(s, lado)` da el sitio a `s` metros del principio. Los escondites, en
  `obstaculos.ts`. La ciudad solo viste eso.
- **`obra.ts`** es con lo que se construye. `Obra` junta piezas sueltas en pocas mallas, una por material. Las fachadas se dibujan derechas (`u` a
  lo largo, `y` hacia arriba, `d` hacia la calle) y `marco` las dobla con la curva. `Focos` apunta la luz de la calle en cada punto.
- **`rico.ts`**, las piezas trabajadas: `moldura` (un perfil barrido por un camino), `torno` (lo redondo), `rizo` y `latigo` (hierro que se
  enrosca), `hojaViva`, `lirio`, `pilastra`, `ventanal`, `balcon`, `rotulo`, y los metales (`PAVON`, `HIERRO`, `ORO`, `BRONCE`…).
- **Edificios**: los del primer trozo, a mano (`fachadas.ts`, `casas.ts`, `enfrente.ts`). Los demás los reparte `urbanista`, en `edificios.ts`: bajo,
  plantas y remate sacados de barajas, sin repetir. Qué vende cada tienda, en `escaparates.ts` y `generos.ts` (`Oficio`: género, pared y dibujo del rótulo).
- **Letreros**: `letreros.ts` (óvalo, banderola, placa, suelto, escudo, reloj o nada). Lo que lleva cada casa del primer tramo, en `PRIMERAS`, de `edificios.ts`.
- **Curvas**: un tubo con pocos puntos sale a picos; una onda necesita al menos doce por vuelta, y en el móvil `fino` aún quita trozos.
- **Tiendas del primer tramo**: a mano, por su `nombre` (`vende`, en `PRIMERAS`); las demás salen de la baraja. Una tienda con interior propio lo da en `interior` (ver `videojuegos.ts`), o en `INTERIORES`, de `interiores.ts`, por su nombre: `sala` hace las paredes y `armario` llena una pared.
- **Portadas de juegos y discos**: `node blender/caratulas.mjs` las junta en `public/ciudad/caratulas.webp` y `discos.webp`, que se suben con lo demás.
- **El taller de vidrieras** (31-12-2026, por aprobar): la última casa de la derecha, la que se ve detrás de Sofi en la entrada (`TRAS_SOFI`, en edificios.ts). Lo hace `vidrieras.ts`; las vidrieras las dibuja `node blender/vitrales.mjs` en `public/ciudad/vitrales.webp` (se trazan los plomos y cada hueco cerrado es un vidrio). Abajo, oscuro: ahí está ella.
- **Torres** (31-12-2026, por aprobar): `torres.ts` tiene las piezas (`cuerpo`, retranqueos, coronas, `pasarela`); `rascacielos` las junta, y lo usan `encima` (fachadas.ts) y `torres` (fondo.ts). La del lirio, en medio del primer plano de la entrada, es `PRINCIPAL`, en ciudad.ts. En el material `torre`, el metal dice cuánta luz le sube del pie: hasta 0,5 azul; más, cálida.
- **Lo demás**: `mobiliario.ts` (farolas, bancos, árboles), `vida.ts` (terrazas, toldos, guirnaldas), `plazas.ts`, `suelo.ts` (losas mojadas y
  reflejo de verdad), `fondo.ts` (cielo con nubes, bruma que se traga la punta de las torres, torres, tren, lluvia) y `materiales.ts` (muy pocos, para todo). `ciudad.ts` lo junta y lo coloca.

## Cómo añadir algo
- **Una tienda**: otro `Oficio` en `generos.ts`. **Un edificio**: otro bajo, planta o remate en las barajas de `edificios.ts`.
- **Un mueble**: una función que construya alrededor del origen, colocada con `en`, que diga lo que ocupa con `tope`. Así se choca con él.
- **Otra zona**: ensanchar en `PLAZAS` o cambiar `TRAZADO`, y vestirla con las mismas piezas. Hoy la calle es un circuito cerrado: para que se
  bifurque hay que cambiar antes `calle.ts`, que solo sabe de un camino.

## Lo que pidió el usuario
- De noche, con lluvia ligera y futurista, con solo un toque Art Nouveau. Tenue, con parte de las tiendas apagadas.
- **Rica y recargada**, sin que se vean polígonos simples. La misma arquitectura en PC y en móvil.
- **Pocos colores**, que si no parece un circo: grafito, azul noche, piedra y madera, luz cálida y algún neón azul o lila. Lo que varía es la forma.
- Tiendas parecidas, **nunca iguales**. Rótulos con dibujos, sin letras. Sin motos.
- Con todo se choca, y entre mueble y mueble cabe una persona (`cabe`).

## Lo que falló, para no repetirlo
- **Memoria del iPhone**: cerraba el juego al abrir la ciudad, y parecía un fallo de red. Cada malla se entrega a la gráfica y aquí se suelta (`entregar`);
  nada de guardar copias. Medir la memoria antes de subir algo grande.
- **Triángulos**: lo menudo va aparte (`menudos`) y solo se dibuja de cerca; y solo se dibuja la zona que se alcanza a ver (`mostrar`).
- **Luces**: las de verdad son solo para los personajes. Las de la calle van apuntadas en cada punto.
- **La carga**: construir cede el paso (`respira`), para que la pantalla de carga se mueva.
- El juego se abre desde la app instalada: nada de darle direcciones con añadidos (`?…`).
