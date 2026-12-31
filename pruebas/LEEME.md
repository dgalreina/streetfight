# Programas para mirar y medir el juego

Abren un Chrome sin ventana contra `http://localhost:5287` (`npm run dev`). `CARPETA` es donde dejan las fotos, fuera del repositorio;
`PUERTO`, uno libre, distinto en cada uno (9801, 9803…). La dirección se cambia con `URLJ`, y con `ESPERA=45000` esperan a que cargue la ciudad.
Como mucho, dos a la vez, y los que miden tiempos, de uno en uno. Nunca mientras el usuario juega: le quitan gráfica.

| Para qué | Cómo |
|---|---|
| Fotos de la calle | `URLJ='http://localhost:5287/?alta' node pruebas/gal.mjs CARPETA PUERTO nombre 12:-1,40:1:a` (metro de la calle:lado:modo; `f` de frente, `a` a lo largo, `c` de cerca) |
| Fotos de la entrada, siempre los mismos fotogramas | `node pruebas/entrada.mjs CARPETA PUERTO nombre ligera 1.7,5.7` (o `alta`; segundos de la entrada; al final, `ancha` para verla apaisada) |
| Jugar un poco y ver los fotogramas | `node pruebas/ciuj.mjs CARPETA PUERTO nombre "&alta"` (o `"&ligera"`) |
| Que nada se atraviese ni estorbe | `node pruebas/choca2.mjs CARPETA PUERTO "?ligera"` |
| Triángulos y tiempo de dibujo | `node pruebas/peso.mjs CARPETA PUERTO` (PC), `URLJ=… node pruebas/pesol.mjs CARPETA PUERTO` (móvil), `zon.mjs` (por zonas) |
| Memoria al cargar | `npx vite build --outDir DIST`, `npx vite preview --outDir DIST --port 5294`, y `node pruebas/mem.mjs CARPETA PUERTO http://localhost:5294/` |
| Qué tarda al construir la ciudad | `node pruebas/perf.mjs CARPETA PUERTO` |
| Gestos de Xemini, en tira o en vídeo | `node pruebas/taller.mjs CARPETA PUERTO 'latigazo:30:4' tira` (gesto:grados:lejos; `video` para MP4) |
| Aparece, cae y uno se queda solo | `node pruebas/solo.mjs CARPETA PUERTO`; `cae.mjs`, si cae él |
| Lo que piensa y dice Xemini | `node pruebas/cabeza.mjs CARPETA PUERTO`; `vence.mjs`, si gana ella, y lo que recuerda al volver. Gastan céntimos en pensar, nada en voz |
| Efectos y golpes, en vídeo | `SERIE=latigazo,restallido,magia node pruebas/graba.mjs CARPETA PUERTO pelea nombre video` (también `choque` en vez de `pelea`; las demás opciones, al principio del archivo) |
| Lo que cuestan los efectos | `node pruebas/cuesta.mjs CARPETA PUERTO`: milisegundos sin nada, con el cristal y con el fuego |
| Que Xemini haga lo que decide | `node pruebas/planes.mjs CARPETA PUERTO` |
| Leer los registros del móvil | bajar con `aws logs filter-log-events … --output json` (ver CLAUDE.md) y `node pruebas/reg.mjs ARCHIVO` |
| Láminas del escenario | `laminas-escenario.mjs MODELO` y `laminas-escenario-detalle.mjs`, con `OPENAI_API_KEY`. Cuestan dinero: solo con permiso |

`mudo.js` se mete en todas: cambia la voz por un pitido, para no gastar.
