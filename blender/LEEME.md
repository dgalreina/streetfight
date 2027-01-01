`luchador.py`, `cara.py` y `sastre.py`, con `cabeza/`, `cuerpo/` y `caidas/`, hacen al protagonista de este juego.

`chica.py`, `casco.py`, `traje.py`, `desplegar_chica.py`, `pintar_chica.py`, `texturar_chica.py`, `pesar_brazos.py` y `boca_chica.py` hacen a Xemini; en
qué orden, en `../PERSONAJES.md`.

`robot.py` hace al soldado robot y su metralleta, con `robot_formas.py` (herramientas y materiales), `robot_taller.py` (fotos desde la cámara de la lámina) y
`robot_pintar.py` (despliega, calcula cantos y sombras, pinta y exporta); cómo se lanza y cómo se llaman sus piezas, en `../PERSONAJES.md`.

`texturas_ciudad.py` saca de las láminas las texturas de la ciudad (`src/ciudad`).

`sofi.py` hace a Sofi, con `sofi/`: `mechones.png` lo dibuja `pelo_sofi.py` y `reposo.json` es la postura quieta de `src/perro.ts`.

Los demás son scripts copiados tal cual de ../palacio-zhou el 24-12-2026. Son el punto de partida, no
los personajes de este juego: `protagonista.py` hace una mujer de la corte y
`cortesano.py`, un joven, los dos con ropa larga. Cómo funciona cada uno está en
`../PERSONAJES.md`.

Para un personaje nuevo, hacer otro archivo que use estas herramientas y cambiar cuerpo,
cara, pelo y ropa. Lo que no se acabe usando, se borra. `cejas.png` son las cejas del
cortesano, calcadas de su foto.
