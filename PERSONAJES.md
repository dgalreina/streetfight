# Cómo se generan los personajes

Lo aprendido al hacer los dos personajes de «Primaveras y Otoños». Los scripts de Blender
ya están copiados en `blender/`; lo que mueve y pinta a los personajes en el juego sigue en
`../palacio-zhou/src` (salvo `vivo.ts`, ya copiado) y se trae cuando haga falta. Las medidas
y colores de los scripts son de aquellos dos personajes.

## El protagonista de aquí
`blender/luchador.py` lo monta entero (`-- --capturas CARPETA --glb public/modelos/protagonista.glb`, 1 minuto). Se copia de unas láminas
hechas con OpenAI (frente, espalda, perfil y tres cuartos), que no se suben.
- **Cara** (`cara.py`, `cabeza/`): malla de ICT-FaceKit (USC ICT, licencia MIT: hay que citarlo), ajustada a las láminas, con su piel y el pelo a tiras.
- **Cuerpo** (`cuerpo/`): malla, piel y relieve ya calculados a partir de las láminas: primero el contorno en todas las vistas y luego el músculo, sin mover el bulto.
  A la piel hay que quitarle las sombras de la lámina, o se suman a las del juego y todo parece más hinchado.
- **Vello**: pintado en la piel; en 3D solo asoma en el contorno (`avivar`, en cuerpo.ts), porque de frente se ve a puntos.
- **Camiseta** (`camiseta.py`): pieza aparte sobre el cuerpo entero (`vestir`, en cuerpo.ts, la quita; `_tapa` es la piel que no se dibuja debajo). Va tensa por delante y mete la carne hasta 9 mm (`tensar`), como en la lámina: ceñida a cada hueco, el pecho parecía un globo; y los brazos tiran poco del tronco (`soltar_carne`), que al abrirlos se ensanchaba hasta 13 cm (lo señaló el usuario el 29-12-2026). Se corta bajo el cinturón (`RECORTA`): más larga, asomaba por la ingle en las patadas. En el pantalón, un hueso que gira la mitad (`musloM`, `mediar_ingle`) reparte el estirón de la entrepierna. Sigue a la
  carne en el pecho y los tirantes, pero en la sisa se queda con las costillas (`apartarse`, con `sisas.py`): si sigue al brazo, al levantarlo se estira. En la celebración resbala hacia abajo (`baja`), como en `v_con.png`, y lleva su propia luz (`_luz`).
- **Vaqueros** (`sastre.py`, `caidas/`): la tela se deja caer en varias posturas, pero de pie llevan la forma y el dibujo calcados de las láminas
  (`calcar_vaqueros.py`). Lo que cambia en cada postura se cuenta desde esa forma; si no, el muslo se infla.
- **Cuero** (`cuero.py`): cinturón con hebilla y trabillas, y botas, hechos por código con las medidas de las láminas; un solo dibujo para todo. Los zapatos de MPFB
- **Correa y muñequera** (`correas.py`): se hacen en plano (a lo largo, a lo ancho, lo que sale) y `Doblez` las dobla sobre la camiseta o el antebrazo, con sus huesos y sus formas suavizados. Comprobar siempre la correa en la victoria: al girar el hombro, el cuello de la camiseta le asomaba por encima y hay que medirlo en esa postura (`sisas.npz`), no en reposo. La correa lleva siempre el mismo ancho: cortada con planos inclinados, en el costado salía casi el doble (lo señaló el 29-12-2026). Al ladearla para que apoye, contar solo donde hay tela debajo; si no, en el hombro se queda en el aire.
- **Brazo en alto fuera de la celebración**: al guardar o sacar la espada se usan las mismas formas esculpidas (`victoria`), según lo alto que vaya el brazo (`alza`, en `muneco.ts`), y sin subir la clavícula: subida, tira de la axila y del costado. A medio camino la piel cruzaba la tela; `bajoLaTela`, en `cuerpo.ts`, hace que la piel del tronco ceda (si se adelanta la tela, tapa la espada). La camiseta y la correa no siguen ahí al brazo (la sisa giraba y saltaba 10 cm; lo señaló el 02-01-2027): tienen su propio brazo derecho, que se queda quieto sobre el pecho (`tela`), y una forma que se calcula al cargar (`aquietar`, en `cuerpo.ts`) a partir de la de la celebración. Si cambia esa postura, volver a sacar `TELA_QUIETA`.
- **Correa sin camiseta** (`correa-piel`, en `correas.py`, con `correa(…, desnudo=True)`): otra pieza, no una forma de la primera, porque tiene que moverse con la piel y no con la tela. `apoyar` la sube donde la atravesaría un músculo o el hombro (brazos en alto, delante y atrás, de `sisas.npz`) y, celebrando, la tumba tensa sobre la piel de esa postura. `vestir`, en cuerpo.ts, enseña una u otra. Con la espada en la mano, la funda vacía se tumba en ella (`arrimar`, en cuerpo.ts) y vuelve a su sitio antes de que llegue la hoja.
- **Nuca** (`limpiar_nuca`, en `luchador.py`): quita unos mechones sueltos pintados que parecían suciedad. Va después de `vello`: si se limpia antes, cambia el vello de todo el cuerpo.
- **Media funda** (`funda`, en `correas.py`): 11 cm, con su propio hueso (`funda`), para que la hoja pase por dentro, y abierta por el canto de la columna (`abre`). Si se cambia la espada, comprobar que la hoja cabe (`FUNDA`).
- **Espada** (`espada.py`, aparte del personaje: `blender -b --python blender/espada.py -- --glb …`): 120 cm, con el dibujo proyectado de `c_detalle.png` y el grano de `blender/muestras`. El GLB sustituye a la espada provisional sin tocar por dónde se coge ni hasta dónde llega la hoja.
- **Materiales**: `blender/muestras` (cuero, bronce, acero) son muestras planas; `cuero()` las calca y las lleva al tono medido en la lámina (`MARRON`).
  solo sirven para que caiga el pantalón: luego se cambian por las botas, que apartan el bajo por donde lo tocarían (`apartar_bajos`).
- El cuerpo sube 8 cm al final del montaje (`SUBE`; mide 1,88 m). Lo que se saque del juego viene ya subido: hay que restárselo antes de usarlo en
  Blender. `sisas.py` lo hace; a `esculpir_dobleces.py`, `esculpir_victoria.py` y `calcar_piel.py` les falta.
- Comparar siempre lámina y juego con la misma cámara, lejos y con teleobjetivo (5 m): de cerca engorda los brazos y encoge la cabeza.

## Sofi
- `blender/sofi.py` la esculpe con volúmenes fundidos (en centímetros y con los ejes del juego), sobre la postura quieta de
  `src/perro.ts`: `blender/sofi/reposo.json` guarda dónde está cada pieza de `huesos()`. Si cambian las medidas o las piezas de
  perro.ts hay que volver a sacarlo; si no, el modelo no encaja y sale el esquema de antes. Con `--basto` monta en 20 s para probar.
- Lo que la hizo creíble es el pelo: tiras finas que se arriman a una guía hacia la punta (`juntar_puntas`), con el tono de cada
  mechón algo distinto, peinadas por zonas (lomo, costado, pata, ceja, mejilla, bigote, barba). La luz, la del volumen de debajo.
- La barba se tiñe por donde acaba el pelo, no por donde nace. El faldón de las patas cuelga del tronco hacia la punta: si sigue
  entero al muslo se abre un hueco en la ingle, y si se suelta desde la raíz salen calvas.
- Pelo blanco con bordes recortados: hay que conservar la opacidad del fondo (`vestir`, en `src/pelaje.ts`) o salen motas grises.
- Comparar con las láminas referencias/diseno/sofi_cuerpo.png y sofi_cara.png, de frente y de lado, y fotografiar todas las posturas.

## Xemini, y la receta para los demás enemigos
La primera enemiga con cuerpo de verdad. Para los otros cuatro se repite este camino, en este orden:

1. **Láminas**, antes de tocar Blender. El usuario da el concepto y sus imágenes; se le enseñan varias propuestas hechas con OpenAI y elige.
   Hacen falta el cuerpo entero de frente, de lado y de espaldas, a la misma altura, y la cabeza aparte, de frente y de perfil; luego, el arma y
   una de pelea. Las de Xemini: `referencias/enemigos/chica1_*.png`. Son privadas: no se suben, y solo están en este ordenador.
2. **Medir la lámina**: cuántos metros mide cada punto, por dónde pasa el suelo y el centro de cada vista (en `traje.py`, `casco.py` y
   `pintar_chica.py`: `PUNTO`, `SUELA`, `CENTRO`, `DE_LADO`). Todas las piezas se modelan en puntos de la lámina, no a ojo.
3. **Montarla** con los programas de abajo, comparando con la lámina tras cada cambio (`--fotos`).
4. **Gestos sueltos** en `taller.html`, y que el usuario los vea en vídeo antes de meterla en el juego.
5. **En el juego**: su clase encima de `Enemigo` (como `latigadora.ts`), sus gestos, su arma, su voz, sus quejidos y su muerte.

Los programas, cada uno con lo que deja el anterior (CARPETA, una fuera del repositorio; los de Xemini están guardados en `referencias/enemigos/obra`):
```
blender -b --python blender/chica.py -- --blend CARPETA/chica.blend
blender -b CARPETA/chica.blend --python blender/desplegar_chica.py -- CARPETA/plano.npz CARPETA/plana.blend
python blender/pintar_chica.py CARPETA/plano.npz CARPETA/chica_color.png CARPETA/chica_relieve.png CARPETA/chica_brillo.png
blender -b CARPETA/plana.blend --python blender/texturar_chica.py -- CARPETA --fotos CARPETA/fotos
blender -b CARPETA/plana.blend --python blender/texturar_chica.py -- CARPETA --glb public/modelos/chica.glb
```
- `chica.py`: el cuerpo de MPFB con sus medidas (`FENOTIPO`, `RASGOS`, `TALLA`), sobre el esqueleto de `luchador.py`. **Siempre vestida**: es un solo
  bloque con la ropa, sin cuerpo debajo, y `comprobar` no deja hacer fotos ni exportar si falta ropa (lo pidió el usuario).
- `casco.py` y `traje.py`: la cabeza y la ropa, pieza a pieza.
- `desplegar_chica.py`: reparte la textura, con más sitio para la cara y la piel (`GRANDE`). `pintar_chica.py`: calca el color de la vista que mejor ve cada punto.
- `texturar_chica.py`: pone las texturas, hace las fotos con la cámara de la lámina (en perspectiva, a 6 m) y exporta. Al exportar llama a otros dos:
  - `pesar_brazos.py`: engancha la ropa a los huesos de en medio y engorda los brazos. Sin eso, hombro y codo se estrangulan.
  - `boca_chica.py`: cuatro huesos y los dientes, para hablar y quejarse.

Lo que hubo que corregir, para no repetirlo:
- **Brazos** retorcidos, delgados o con el codo hacia atrás: mirar de cerca hombro, codo y muñeca en todos los gestos antes de enseñar nada.
- **En guardia**, el arma por delante y el codo abajo, nunca con la mano detrás.
- **De perfil** es donde más se nota: las curvas, redondas y no picudas; punteras y hombreras, como en la lámina.
- **Manos** más pequeñas que las del protagonista: necesitan su propio puño para el mango. El `empuna` de `manos.ts` se le mete en los dedos.
- **Efectos** (la muerte, el arma): halo, estelas y movimiento orgánico, nada de cajitas ni rayas fijas.
- **Quejidos**: de la misma voz con la que habla, de tono parecido y pocos.
- **Memoria del iPhone**: texturas de 2048 (en el móvil van a la mitad) y los materiales, compartidos entre enemigos siempre que se pueda.

## El soldado robot
El enemigo que va en grupo (1-1-2027, por aprobar; tres patrullan la pérgola, con `src/patrulla.ts`; sueltos se ven en `robot.html` y en `taller.html?robot`, con `&ligera`, `&noche` o `?robot=5`). Copia
referencias/enemigos/robot_b_maquina.png, que eligió él: negro y blanco, redondeado, un solo ojo, luces azules y metralleta. Pidió que se rompa a espadazos.

- **Cómo se hace**: `blender -b --python blender/robot.py -- --texturas CARPETA --glb public/modelos/robot.glb`, y otra vez con `--ligero` para
  `robot_ligero.glb`. Los puntos están tomados de la lámina ampliada (1 punto = 1,947 mm) y se compara con cámara a 10 m (`--fotos`). Sin `--texturas`, rápido y liso.
- **Una malla, 74 huesos, cada pieza pegada entera a uno solo**: cada robot se dibuja de una vez, y romper una pieza es soltar su hueso. Nada se dobla.
- **Cifras**: 172.276 triángulos en PC y 52.355 en el móvil; tres texturas compartidas (2048 y 1024); dos programas (dibujo y sombra), sean uno o cinco.
- **Blanco, brazos y luces** (retoques del revisor, 1-1-2027): el blanco es algo frío porque las farolas de la ciudad lo vuelven crema; en el PC va barnizado (`clearcoat`) y en el móvil no.
  Las carcasas de brazos y antebrazos, con ranuras, varillas y anillas de acero, las hace `funda`. El halo de las luces va pintado en la textura y el ámbar se enciende por su color: ni programas ni coste.
- **Romper** (`src/robot.ts`): `romper(pieza, va, gira)`, `tiene(pieza)`, `caer(dt, suelo)`, `recomponer()`. Hay que añadir `robot.sueltos` a la escena.
  Lo que cuelga de una pieza cortada se va con ella; si cae el brazo derecho, también la metralleta.
- **Moverse** (1-1-2027, por aprobar): `src/soldado.ts` (`new Soldado(modelo)`, `hacer(gesto)`, `actualizar(dt, suelo)`, `alTirar`, `alChispa`) lo coloca en las posturas de `src/gestos-robot.ts`.
  Un gesto son claves por partes (cadera, tronco, cabeza, arma, mano libre, pies, luces), todo en los ejes del robot: las manos y los pies van a su sitio y los brazos y las patas se doblan solos.
  Entre claves va como un motor (`motor`: arranca y frena en seco) y tiembla al parar (`TIEMBLA`); la cabeza tiene sus claves, siempre antes que el cuerpo. Andar y correr se calculan (`pisada`), y `rapidez` es
  lo que avanza sin patinar. `sucesos`: lo que se rompe, dispara o chispea a mitad. `avance`: lo que se ha movido al acabar, que se pasa a su sitio. `falta`: la pieza que tiene que haber perdido ya. `pasa`: claves por las que pasa sin frenar (el barrido del culatazo, `barrer`).
- **Sus disparos** (`src/tiros.ts`): fogonazo de dos fotogramas y balas trazadoras, blanco azulado (el fuego naranja es del protagonista), en una sola malla para todos. El haz del ojo es un cono que cuelga de él. La mancha que deja en el suelo (`MANCHA`) y el halo del ojo (`HALO`), en soldado.ts, son dos cuadrados sin luces de verdad: dicen hacia dónde mira.

| Qué | Nombres (`_i`, su izquierda; `_d`, su derecha) |
|---|---|
| Placas que saltan, de una | `placa_pecho`, `placa_pelvis`, `placa_sacro`, `placa_casco` |
| Placas que saltan, por pares | `placa_espalda_`, `placa_costado_`, `placa_vientre_`, `placa_hombro_`, `placa_antebrazo_`, `placa_mano_`, `placa_muslo_`, `placa_corva_`, `placa_rodilla_`, `placa_espinilla_`, `placa_cana_`, `placa_empeine_` |
| Lo que se corta | `cabeza`, `brazo_`, `antebrazo_`, `muslo_`, `pierna_`, y `metralleta`, que se suelta |
| Muñones | `roto_<lo cortado>_dentro`, en el cuerpo, y `roto_<lo cortado>_fuera`, en lo que cae (con `_i` o `_d` al final). Siempre están, a tamaño cero; `romper` los enseña |
| Articulaciones | `pelvis`, `cintura`, `pecho`, `cuello`, `cabeza`, `hombro_`, `brazo_`, `antebrazo_`, `mano_`, `dedos_`, `yemas_`, `muslo_`, `pierna_`, `cana_`, `pie_`, `punta_` |
| Puntos sin nada | `ojo` (de ahí saldrá el haz), `boca_arma`, `guardamanos` (donde va la mano izquierda) |

- **Con las animaciones de siempre**: tronco y brazos casan con `src/muneco.ts` (antebrazo de 0,336 m en vez de 0,26). Las patas tienen un tramo más,
  la caña (`cana_`, del corvejón al tobillo): muslo 0,42, espinilla 0,459 y caña 0,30, con la cadera a 1,16 m en vez de 1,02. `pisar(lado, tobillo, rumbo, punta)`
  la tumba sola, así que basta dar cadera y tobillo, como en los demás. Al andar habrá que alargar la zancada en proporción.

## Resumen
Todo sale de scripts de Python que ejecuta Blender sin ventana: no se retoca nada a
mano, así que cualquier cambio se repite con una orden. El orden es: cuerpo → ropa →
cara → pelo → animaciones → exportar a GLB.

    blender -b --python blender/protagonista.py -- --capturas CARPETA --solo-cara
    blender -b --python blender/protagonista.py -- --glb SALIDA.glb

En este PC: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`, con el
complemento MPFB y sus paquetes de recursos ya instalados.

| Parte | Archivo |
|---|---|
| Orden general, cámara de fotos y exportación | `blender/protagonista.py` (mujer), `blender/cortesano.py` (hombre) |
| Herramientas comunes: telas, cintas, pesos, zapatos, recortar el cuerpo | `blender/vestuario.py` |
| Cara: forma | `blender/facciones.py` (ella), `blender/rostro.py` (él, y lo común) |
| Cara: piel, cejas, maquillaje, barba | `blender/rostro.py`, `maquillaje.py`, `barba.py` |
| Pelo | `blender/mechones.py` (textura y material), `peinado.py` (peinado de ella) |
| Ropa simulada, pliegues y su textura | `blender/ropa.py` (ella), `telas.py` (él) |
| Dibujos de las telas | `blender/sedas.py`, `bordado.py` |
| Postura y animaciones | `blender/animacion.py` |
| Cómo se ven en el juego | `../palacio-zhou/src/figura.ts`, `src/vivo.ts` (piel y pelo) |
| Pelo y mangas con inercia | `../palacio-zhou/src/melena.ts` |

## Cuerpo
- MPFB crea un cuerpo humano con esqueleto a partir de unos valores (`FENOTIPO` y
  `RASGOS`). La edad no va en años: 0,5 son 25 años y 1,0 son 90.
- Los personajes son siempre claramente adultos.
- La piel que tapa la ropa se borra: ahorra polígonos y evita que asome.
- Convenio en Blender: metros, Z arriba, el personaje mira hacia -Y.

## Cara
- Los deslizadores de MPFB dan caras genéricas y parecidas entre sí. Lo que funcionó
  fue partir de una cabeza neutra y llevar cada rasgo a unas proporciones medidas en la
  foto de referencia (silueta, ojos, nariz por su perfil en milímetros, labios).
- Hay que subdividir la malla antes de esculpir.
- Los ojos de serie se cambian por otros más anchos y se reforma el párpado.
- La piel se pinta por capas y se guarda en tres texturas: color, relieve y brillo.
- Comparar siempre con la foto en el mismo giro y con la cámara lejos. De frente todo
  parece bien; los fallos de nariz y frente salen de perfil y a tres cuartos.

## Pelo
- Por mechones: tiras con una textura pintada pelo a pelo, sobre un casco opaco que
  tapa los huecos. Un casco solo parece plástico, y mechones gordos parecen cuerdas.
- En el juego se dibuja dos veces: el núcleo opaco y encima las puntas finas.
- El brillo del pelo va en banda, atravesado a la hebra (`MaterialPelo`).
- Para que se mueva, cuelga de cadenas de huesos que el juego mueve con inercia.

## Ropa
- Lo que más tiempo cuesta. Se corta un patrón, se simula su caída sobre el cuerpo y
  se guarda ya caída; no hay simulación de tela en el juego.
- Las arrugas de ruido o muy marcadas quedan irreales. Las que gustaron son suaves,
  calcadas del dibujo de referencia, nacen donde la tela se recoge y se desvanecen.
- La ropa se cose en una postura, y al alejarse mucho de ella se deforma. En el palacio
  da igual porque solo se anda. **En un juego de lucha es el mayor riesgo**: con
  patadas y volteretas, faldas y mangas anchas se atraviesan. Mejor ropa ceñida o corta,
  y si hay faldones o abrigo, que cuelguen de cadenas de huesos como el pelo.
- Conviene probar pronto la ropa en las posturas más extremas, antes de pulir telas.

## Animaciones
- Ella tiene Reposo, Andar y Correr; él, solo Reposo. Se calculan por código, y sirven
  para movimientos sencillos. Para golpes creíbles no es buen camino.
- El esqueleto usa los nombres de huesos de Mixamo (`mixamorig:…`), que tiene golpes,
  patadas, esquivas y caídas gratuitas. **Sin probar todavía**: los nombres coinciden,
  pero la postura de reposo y el giro de los huesos pueden no hacerlo, y habría que
  adaptarlas. Es lo primero que habría que comprobar. Las animaciones se descargan con
  una cuenta de Adobe, que pone el usuario; revisar antes sus condiciones de uso.

## Exportar y rendimiento
- GLB con texturas WebP de hasta 2048 y malla comprimida (Draco).
- Referencia: ella tiene 332.000 triángulos, 184 huesos (casi todos de pelo, mangas y
  falda) y 3,3 MB; él, 435.000 triángulos, 52 huesos y 3,7 MB. Está bien para dos
  personajes tranquilos. Con varios enemigos a la vez habría que hacerlos mucho más
  ligeros, o tener versiones sencillas para cuando están lejos.
- Lo que usa `src/vivo.ts` y `src/figura.ts` es de Three.js (WebGPURenderer): en Unity
  o Unreal sirven los GLB y sus texturas, pero la piel, el pelo y las telas se rehacen allí.

## Cómo trabajar con el usuario
- Pedir una imagen de referencia por personaje y copiarla con fidelidad. Si la cara y
  el pelo salen de fotos distintas, dejar claro cuál manda en cada parte.
- Ir por partes y enseñar capturas de cada una, al lado de la referencia: cuerpo, cara,
  pelo, ropa y movimiento. No esperar a tenerlo todo.
- Le importa el realismo: no recortar calidad ni polígonos sin decírselo.
