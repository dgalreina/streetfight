# streetfight

Juego 3D de acción y combate al estilo de Devil May Cry. Es un proyecto aparte
de «Primaveras y Otoños» (../palacio-zhou), en el que se trabaja en paralelo.

## Estado
Funciona una escena de prueba: una calle ancha en circuito cerrado, hecha de planos como una maqueta, un muñeco articulado con espada que anda, corre y
salta, y un combo de cinco golpes contra otros muñecos. Manteniendo atacar los lanza al
aire, y allí hay otro combo de cuatro. Cada enemigo recibe los golpes, retrocede, cae, se
levanta. Vienen por oleadas cada vez más difíciles, con récord guardado. El enemigo persigue, avisa (se pone rojo y le brilla la espada)
y ataca; el jugador tiene vida, voltereta para esquivar y vuelve a empezar si cae. En pantalla
táctil solo se anda desde el círculo de abajo a la izquierda; el resto gira la cámara.
Las posturas se calculan por código en src/muneco.ts (los pies se apoyan sin patinar): clavículas que siguen al brazo, la cadera se adelanta al pecho en los tajos (EMPUJA), y `guardia`, la postura de pelear.
El protagonista (lo pidió el 25-12-2026) lleva la espada a la espalda si no hay peligro (PELIGRO, en jugador.ts) y si lo hay la saca (`porte`, `sacada`, GESTO_SACAR) y la lleva por delante: de cada modo hay andar, correr, sigilo y salto. Tiene doble salto (DOBLE, `pirueta`). Sin peligro pasea más lento (PASEO). Andar, correr y sigilo salen de personas reales (andares.ts: 100STYLE Dataset, CC BY 4.0, y ACCAD de Ohio State, CC BY 3.0; hay que citarlos) con la postura de Dante; al andar, hombros quietos,
brazos separados, pecho por delante. La chulería es calma, no vaivén de hombros (lo pidió el 25-12-2026). Para otras animaciones, mirar antes referencias reales y de Devil May Cry o Final Fantasy XVI.
El agente .claude/agents/revisor-animaciones.md puntúa las animaciones a partir de láminas de fotogramas: se le pasa cuando el usuario lo pida.
Vamos animación por animación, solo con el protagonista. Hecho su combo de cinco (TAJOS, en tajos.ts): tajo a la derecha, a la izquierda, pincho, patada que lo desclava y aparta el escudo (`aparta`), y clavar la espada para girar tendido sobre ella (`pivote`; `abanderar`, en muneco.ts), que barre alrededor.
Los tajos copian a Clive, de Final Fantasy XVI (le encantan al usuario): se encoge, se abre con los brazos en cruz y aguanta la postura (`cuerpo`: mano izquierda, espalda y cabeza); el giro, el «Crazy Dance» de Dante; la patada sale de una persona real (ACCAD).
La espada va fija a la palma, siempre con el mismo ángulo (`CRUZA`; lo pidió el 25-12-2026): lo que se mueve es la muñeca, y `alinear`, en muneco.ts, gira el puño para que siga al antebrazo. Cada golpe puede decir hacia dónde va el codo (`codo`) y enlaza desde la postura del anterior (`enlace`).
Las peleas copian la viveza de las de Clive (lo pidió el 26-12-2026; lo que más le gusta, el choque de espadas). choque.ts: atacar justo cuando te atacan cruza las espadas; si su golpe es
flojo se para al momento, y si es fuerte (`derriba`) hay que machacar atacar para ganar el pulso; al ganar, atacar da el contragolpe (`CONTRA`, en tajos.ts). Machacar sin mirar no lo saca. Al empezar se separan de golpe (`DE_GOLPE`), tapado por el corte de cámara, y el que pierde el pulso recula; al acabar, el enemigo te aparta (`EMPELLON`) o se le va la espada (`VENCIDO`).
Nada atraviesa nada (lo pidió el 29-12-2026): `frenar`, en muneco.ts, tumba la hoja y recoge la mano ante paredes, cajas y cuerpos, y topes.ts dice qué hay delante. Los tajos con `roza` (tajos.ts) resbalan por delante del cuerpo; pinchos y golpes fuertes sí lo atraviesan. Lo que se ve es `hoja`; el golpe se mide con `filo`, que no se aparta. En el escudo la espada rebota (`rebotar`, `REBOTE`, en jugador.ts): queda vendido 0,36 s y, si se sigue atacando, sale la patada que lo aparta. Los caídos no se meten en paredes (`acomodar`) y se apartan de quien está de pie (`separar`, en cuadrilla.ts).
Los destellos, pequeños y cortos: que se vea la hoja dar (lo señaló el revisor).
El zoom copia al de FF16 (lo pidió el 26-12-2026; `ZOOM`, en camara.ts, según `marcha` del jugador): quieto, pegada y él a la izquierda; andando, algo menos; peleando, lejos y centrado; en vertical, siempre centrado y sin perder de vista al fijado (`FIJADO_ESTRECHO` y `retener`; lo pidió el 29-12-2026: vertical u horizontal, como prefiera cada uno). Sin sitio detrás, sube y mira desde arriba.
La cámara encuadra a los dos aunque no se fije a nadie (7 m) y sube con el salto; los planos cortos (`TOMAS`, en camara.ts) son solo para lo grande: choque, parada, esquiva perfecta, final de combo, remate y último de la oleada.
Cada golpe enseña los puntos que quita (`Cifras`, en efectos.ts; lo pidió el 26-12-2026, como en FF16): blancos, dorados desde 20 y naranjas desde 40, hacia el lado al que va el golpe.
En el aire, tres tajos y el `PICADO`, que revienta el suelo (`REVIENTA`). Lo vistoso de cada golpe es su `gala` (0 a 1): estela, ondas y rayas crecen a lo largo del combo.
Las PATADAS (tajos.ts) son al pecho, giratoria a la cara y talonazo desde arriba; las dos primeras, de personas reales (ACCAD). En `pierna`, además de la pierna, lo que vence el tronco y giran y adelantan las caderas.
La RAFAGA son cinco estocadas a distinta altura, cada una con su pisotón (`pasos`), y la última, a fondo y más vistosa (`cierre`); la remata el MANDOBLE, a dos manos (`dosManos`; `asir`, en muneco.ts). La ESTOCADA va tendida, en línea con la hoja, y patina al llegar (`derrapa`); el GIRATORIO se desenrosca desde abajo al salir de la voltereta, que rueda pegada al suelo (`apoyar`, en muneco.ts).
Al cargar el fuego mira a quien va a tirárselo, echa la mano atrás (CARGA_FUEGO, en jugador.ts) y la bola le crece en la palma; lo lanza con una zancada y retrocede (LANZA_FUEGO).
El teletransporte copia el «Phoenix Shift» de Clive (lo pidió el 26-12-2026): sale tendido y hecho una llamarada, con dos alas de fuego (magia.ts), y llega agachado, derrapando (VIAJE y LLEGADA, en tajos.ts).
Sofi (lo pidió el 26-12-2026) es su mascota: un westy blanco de 8 kg, ya con cuerpo de verdad (29-12-2026, por aprobar; ver PERSONAJES.md): blender/sofi.py hace sofi.glb, `encarnar`, en perro.ts, lo pone sobre las articulaciones del esquema, que sigue saliendo si el modelo no llega, y pelaje.ts mueve el pelo, lo tumba en el suelo y dibuja menos mechones de lejos. Collar azul claro (lo pidió el 29-12-2026). El pelo del hocico nace junto a la trufa, sube hacia los lados, gira y cae largo (`vuelta`, en sofi.py; lo pidió el 29-12-2026). No puede morir. perro.ts, su cuerpo y sus posturas (paso, trote, galope, sentado, tumbado, rascarse…); sofi.ts, lo que decide: va a su lado (`PUESTO`), sigue su rastro y salta los muretes (`migas`), y en sigilo se mete entre sus piernas (`DEBAJO`). Pelea por su cuenta, sin Haiku (`pelear`, en sofi.ts): elige a quién (`interes`: antes que nadie, al que vaya a darle a él por la espalda; nunca a quien no los ha descubierto), le muerde el tobillo, que lo tambalea y le corta el ataque flojo, o le salta a la cara y cuelga de ella un segundo (`forcejear`, en enemigo.ts), sin que pueda atacar ni taparse; al Patrón, solo de rodillas. Quita poco. Si le dan o se la quitan de un manotazo, huye 3,4 s y vuelve. Se la oye (ladridos.ts; grabaciones de perros de verdad, de dominio público, en voces/perro): gruñe al morder, ladra al rondar y cuando a él lo atacan por la espalda (`LADRA`), chilla y gime si le dan; en sigilo, callada. La banda habla de ella: el mordido protesta (`mordido`, en guion.ts; `morder`, en piques.ts), con la voz rápida; no saben cómo se llama y nadie habla de hacerle daño.
Las manos, con dedos, están en manos.ts: cada una es una sola pieza (por el móvil) y sus gestos, GESTOS. Los enemigos se mueven todos igual a propósito: sus gestos propios, cuando se definan los personajes (lo pidió el 25-12-2026).
Al frenar en carrera clava un pie (`frena`), y al arrancar se inclina; el salto tiene subida, `cima` y bajada; `hechizo` y `brinca` son la magia y el brinco atrás.
Los tajos (posturas, tiempos, daño, empuje, pausa) están en src/tajos.ts; combate.ts sigue la
hoja y solo hay golpe si toca el cuerpo; enemigo.ts, sus estados y su física; efectos.ts,
estela, chispas, temblor y barra de vida; sonido.ts, sonidos hechos por código.
mando.ts es el cabecilla (cresta roja): elige táctica (rodear, emboscada tras los muretes, tirador en alto,
muro tras el escudo), manda a cada uno a su sitio con `orden` y da la señal; si cae, 5 s de desorden y toma el mando el otro jefe, si queda.
Las órdenes se oyen, nunca salen escritas: voces.ts las hace sonar desde quien habla, con eco de calle. La banda son cinco,
definidos con el usuario el 25-12-2026: el Risas (actor fracasado, gorro de bufón, amaga), el Bocas (exboxeador fanfarrón, cadena de oro, ataca seguido y se queda vendido), el
Mudo (exguardaespaldas, pañuelo, castiga los tajos al aire), el Mecha (exoficial, se le enciende la cabeza y pega más cuanta menos vida) y el Primo (contable cobarde, casco enorme, busca la
espalda). Manda siempre el Mudo o el Mecha, y el escudo lo lleva el otro; si caen los dos, nadie manda. Cómo pelean está en caracteres.ts; lo que llevan, en
adornos.ts; cómo hablan y qué hay entre ellos, en voces/personalidades.json;
piques.ts decide cuándo hablan de lo que va pasando. No hay nada grabado (así lo quiso probar el usuario el 25-12-2026; lo
anterior está en el commit «Las frases inventadas llegan también a la web»): todo lo inventa Haiku mientras se juega (servidor/frases.ts)
y le pone voz Google (servidor/voz.ts: la barata y la buena de Gemini, que actúan, con cupo de 10 por minuto y 100 al día cada una, a medias con
palacio-zhou; cuando se acaba o falla, servidor/chirp.ts sigue con los mismos locutores en Chirp 3 HD, sin cupo diario). guion.ts lo encarga con
antelación, porque con Gemini tarda 5-8 s; las pullas caducan y se le recuerda a Haiku lo ya dicho, también en otras partidas. archivo.ts guarda lo
dicho, pero no vuelve a sonar hasta el día siguiente; si no hay nada pensado, callan. Las reacciones salen al momento, cortando la charla, o no salen.
Gasta en Google (GEMINI_API_KEY y GOOGLE_TTS_API_KEY en .env; esta es la de trainer, que en SSM es /trainer/google-tts-api-key). En la web lo sirve servidor/lambda-frases.ts, con la clave en SSM
(/streetfight/gemini-api-key) y su dirección en .env.production como VITE_FRASES.
voces/frases.json es solo el menú de órdenes que ve Haiku al elegir táctica.
El cabecilla es Haiku: consejo.ts le cuenta la pelea unos segundos antes de cada orden y servidor/mando.ts le pregunta. En
desarrollo lo sirve servidor/local.ts, con la clave de .env y el gasto en la consola; en la web, servidor/lambda.ts (Lambda
`StreetfightStack`, en eu-west-1, montada en infra/; lee la clave de trainer en SSM; su dirección está en .env.production).
Tras cambiar servidor/ o voces/*.json hay que volver a desplegar, con permiso: cd infra && npm ci && npx cdk deploy
En la web no hay tope de gasto: el usuario prefirió no ponerlo por ahora (25-12-2026). Si Haiku falla o tarda, mando.ts decide al azar.
ajustes.ts, el botón pequeño que para el juego y enseña lo gastado; gasto.ts lleva la cuenta en cada aparato y tiene los precios. Su
interruptor «Medir» (medidas.ts, copiado de palacio-zhou; también vale ?medir) enseña fps, lo que ha tardado en cargar (`tardanza`, en carga.ts), también por pasos (`paso`), resolución, gráfica y qué voz ha hablado.
palancas.ts lee el mando de consola (PS5 y similares; rombo igual que el táctil, R1 fija, Options para) y lo hace vibrar; entrada.ts reparte sus botones.
portada.ts, el «Toca para empezar»: el iPhone no deja sonar nada sin un toque limpio, y arrastrar el joystick no le vale.
marcador.ts lleva la vida del jugador y el final; cuadrilla.ts, las oleadas y su dificultad, y los
turnos para atacar; tipos.ts, los tipos de enemigo (soldado, escudo, rápido y tirador) y en qué oleada sale cada uno;
disparos.ts, lo que lanza el tirador, que se devuelve de un tajo; estilo.ts, la nota de D a S; fijar.ts, el enemigo fijado (tocándolo, o el
más cercano con el botón Fijar o Q), al que siguen cámara y golpes; si cae, pasa al siguiente más cercano.
Mantener magia carga una bola de fuego (aro en el botón) que sale al soltar: fuego.ts; cargada del todo, lanza hacia arriba.
Movimientos sin botón propio: correr y atacar (estocada), voltereta y atacar (giratorio), brinco
atrás y atacar (estocada), dos tajos, pausa y otro (ráfaga), mantener en el aire (picado), un tajo,
pausa y seguir (patadas). La magia teletransporta junto al enemigo señalado, también en el aire:
está en jugador.ts y lo que se ve, en magia.ts. En táctil, cuatro botones en rombo como en Play.
Esquivar justo antes del corte da cámara lenta a los enemigos.
Agacharse (botón Agachar, C o L1) detrás de algo hace que lo pierdan si no lo están viendo. sigilo.ts lleva lo que sabe cada enemigo (`sabe`, `ve`, `pista`): ve por delante,
oye correr, tajos y magia, y avisa a los que tiene a menos de 10 m; perdido, va a donde lo vio y registra escondites (escondites.ts), repartidos si hay jefe. «!» lo descubre, «?» lo busca.
Si lo ven meterse detrás de algo saben que está ahí (`donde`) mientras no se aparte 2,5 m: solo lo pierden si se esconde cuando no miran (lo pidió el 25-12-2026).
El primer tajo a quien lleva 1 s sin saber de él pega el triple y se salta el escudo. Cada uno busca a su manera (OLFATOS, en caracteres.ts):
el Mudo, callado, adivina por dónde andas; el Mecha la paga a golpes con las cajas y no oye; el Bocas no calla; el Risas finge que se va (`finge`) y se vuelve a mirar; el Primo tarda en verte y a veces se hace el loco (`disimula`, «…»).
La pinza (mando.ts): el cebo te habla (`distrae`) y solo amaga mientras otro va callado a tu espalda; nadie la canta, esa voz es la pista, y si te giras a tiempo se corta (`pillado`).
aprender.ts: desde la oleada 2, si repites un golpe el jefe lo dice (`aprende`) y lo esquivan (`esquivar`, en enemigo.ts) hasta que cambies o caiga él.
Por la espalda (REMATE, en tajos.ts; lo lleva jugador.ts, con `agarrar` y `rematar`): atacar a menos de 1,9 m detrás de quien no sabe nada de ti (sale «▼» sobre él) lo mata sin hacer ruido; el que manda pierde el 60 % y se entera.
Si cae uno sin que nadie sepa del jugador, a los 3-6 s lo llaman (`falta`), se juntan espalda con espalda unos 9 s (`corro`, en sigilo.ts), con la voz temblorosa (`miedo`), y vuelven a buscar; verte u oírte lo corta.
El jefe malherido (35 % de vida, desde la oleada 2, dos veces como mucho) se aparta a curarse (`amparo`, en mando.ts; «+» y barra verde) y los demás lo tapan; se corta si le das.
Descartado (25-12-2026): la piedra y la falsa retirada.
El Patrón (patron.ts, una clase encima de Enemigo): el que paga a la banda, que nunca lo ha visto. Viene solo en la oleada 5 y luego cada 5 (ESTRENO; de la 1 a la 4, enemigos normales: lo pidió el 29-12-2026); no entra en mando.ts ni en piques.ts (`banda`, en cuadrilla.ts, son los otros cinco).
Los golpes no lo tiran: le rompen la guardia y cae de rodillas (`roto`), donde recibe casi el doble. Al 67 % de vida llama a dos (`llamar`), al 34 % se quita el abrigo y salta (el círculo del suelo es efectos.ts); si cae, los otros huyen.
Sus golpes son DEL_PATRON, en tajos.ts. En ajustes, «Pelear con el Patrón» empieza en su primera oleada y no cuenta para el récord. Falta la segunda parte, aprobada: su voz (grave y tranquila, con la rápida) y lo que habla con la banda.
Las oleadas llegan de lejos (24-34 m), andando en grupo con el jefe delante y charlando de sus cosas (ronda.ts, `tranquilo`): distraídos, ven a 16 m, o a 10 si está agachado;
al dar con él, el jefe abre la pelea y corren. Las charlas son un momento más de guion.ts, por parejas: mando.ts decide antes quién irá seguro con el jefe, para que la traigan pensada. El que lo descubre lo grita al momento (`visto`).
Los chistes, solo de camino: peleando van en serio y hablan poco (lo pidió el 26-12-2026; 4-7 s de silencio, PELEANDO en piques.ts): órdenes, avisos (`salta`, `socorro`) y consignas de estrategia, sin contestarse (CON_REPLICA), y alguna pulla suelta si algo da pie (DA_PIE). Charlas (de dos o tres), consignas, pullas y lo que dicen al buscarte (`busca`) son el «palique» de guion.ts, que va aparte y
siempre con la voz rápida (Chirp, sin Gemini; 2-3,5 s), con varias preparadas. Saben cuántos son: las órdenes y avisos (DE_GRUPO) se piden para los que
están en pie y se vuelven a pedir si cae uno; con uno solo le hablan en singular, con más reparten por el nombre (`orden`, en servidor/frases.ts).
Las historias de cada uno, provisionales, están en voces/personalidades.json: gente lista venida a menos, nada de paletos (lo pidió el 25-12-2026). Hablan con Haiku y no con
Sonnet, que escribe mejor pero tarda 7-13 s y cuesta unas 20 veces más: le importa más la rapidez. Lo único grabado, aparte de Sofi: los gritos de dolor y de muerte (voces/quejidos, quejidos.ts), que cortan lo que
esté diciendo el que recibe un golpe (al morir gritan siempre, con uno de los suyos de morir y la voz cayendo). Son de personas reales, una por personaje, de dominio público (opengameart.org): las voces inventadas leen el «argh» sin gritar (lo rechazó el 26-12-2026), y las risas (voces/risas.json), que chirp.ts pega a la voz de reserva porque no sabe reírse. Faltan las risas del Risas y del Mecha: hay
que pedirlas a Gemini cuando haya cupo.
El protagonista ya tiene cuerpo de verdad (public/modelos/protagonista.glb; con ?muneco en la dirección sale el de antes): cuerpo.ts lo pone sobre las
articulaciones del muñeco, así que valen todas las animaciones; arrugas.ts dobla la ropa. expresion.ts le mueve la cara (parpadeo, mirada, grito, dolor…), la respiración y los músculos, que abultan según lo que hace cada brazo (`tensar`, en cuerpo.ts y en luchador.py); en calma, la cara es la aprobada. Al ganar sonríe, guiña el ojo o lo guiña mordiéndose la lengua, por turno (`GANA`, en jugador.ts); la lengua, gorda, de comisura a comisura y casi sin pasar del labio (lo pidió el 28-12-2026). Al acabar la oleada celebra (`celebrar`, en jugador.ts; `VICTORIA`, ahí y en muneco.ts; aprobado el 28-12-2026): copia la lámina referencias/diseno/v_torso.png, con la mano en la espada a la espalda, la axila a la vista, el pulgar de la izquierda arriba, guiño y lengua; un botón lo corta y la oleada siguiente espera. Con el brazo en alto, lo que se tuerce se lo queda el hombro (`EN_ALTO`, en cuerpo.ts). Lo que se tuerce el brazo se mide desde media altura (`A_MEDIAS`), no desde el brazo colgando: si no, al subir el codo el hombro se estrangula (lo señaló el 28-12-2026). Ese hombro y ese brazo van esculpidos músculo a músculo para la celebración (blender/esculpir_victoria.py, que hace blender/cuerpo/victoria.npz): si cambia la postura o el reparto del giro, hay que volver a esculpir. El brazo entero se trata como un tubo doblado con los músculos encima, el relieve va lo último (si se alisa después, se borra) y el brazo del pulgar es una forma aparte (`victoria_i`), que sube con el pulgar. Las manos van agrandadas (`MANO_GRANDE`, en luchador.py; las vio pequeñas el 28-12-2026). Al bajar, la mano no suelta la espada hasta que el brazo se va (`cogida`, en muneco.ts). Con la espada, parte de lo que se tuerce la muñeca se lo queda el codo (`MUÑECA`, en cuerpo.ts). Primero la musculatura y, cuando el usuario la dé por buena, la textura (lo pidió el 28-12-2026): se compara con la lámina en gris y con cada músculo de un color (referencias/diseno/v_musculos.png), desde la cámara de la celebración; el contorno se ajusta solo a la lámina, y `_luz` lleva la luz de esa piel, que calculada en reposo sale mal. La mano coge la espada con su propio gesto (`espalda`, en manos.ts). La piel y el vello del tronco se calcan de esa lámina (blender/calcar_piel.py: de piel_base.jpg sale piel.jpg), atados a puntos de la malla (línea del medio, ombligo, pezones, borde del pectoral): sin eso, la línea del ombligo salía torcida (lo señaló el 28-12-2026); si cambia la forma o la postura, hay que volver a calcar. Con el brazo bajado, el vello de la axila se esconde (`esconderAxila`, en expresion.ts). Los pliegues del codo y de la axila los alisan cuatro formas (blender/esculpir_dobleces.py). Hombros y tríceps, sin que sean una bola (`REBAJA`, en luchador.py; lo pidió el 28-12-2026). Donde sobren triángulos sin que se note, quitarlos (lo pidió el 28-12-2026; `AFINA`). Los pliegues de la piel los dibuja `dibujarPliegues`, en expresion.ts. Lo que se tuerce el brazo va repartido entre varios huesos (REPARTE, en cuerpo.ts, igual que en luchador.py): junto en uno, la carne se retuerce como un caramelo (lo señaló el 28-12-2026). Lo hace blender/luchador.py (ver PERSONAJES.md). Va por partes, enseñando cada una:
cara (aprobada: no tocarla sin que lo pida) y cuerpo hechos; el cuello se juzga desde la cámara del juego, que mira desde arriba, no desde la de la lámina (lo señaló el 28-12-2026), y de perfil calca el contorno de la lámina (`GARGANTA`, en luchador.py); cabeza y cuello comparten luz y brillo en la costura (`casar_luz`); los ojos, abiertos, sin entornar (lo pidió el 28-12-2026); camiseta y vaqueros hechos, por aprobar (ver PERSONAJES.md; 28-12-2026): para comparar proporciones, erguido como la lámina y con rayas a la misma altura; cinturón y botas hechos, por aprobar (blender/cuero.py; 29-12-2026), y correa del pecho y muñequera (blender/correas.py), también por aprobar; al celebrar, la camiseta se queda abajo con el arco de siempre y es la piel la que sube (`sisa_quieta`, en camiseta.py; lo pidió el 29-12-2026); la vaina es media funda de 11 cm a la espalda, no la entera de la lámina (lo pidió el 29-12-2026): abierta por el canto que da a la columna, porque el brazo no llega a sacar la hoja entera por la boca: sube y sale de lado (`CARRIL` y `seguirCarril`, en muneco.ts); al guardarla va con calma (`RITMO_GUARDA`, 1,25 s) y al soltarla cae hasta el fondo (`CAE`); su sitio, `EN_ESPALDA`, va igual en muneco.ts y en luchador.py; la espada (blender/espada.py, que hace espada.glb; la pone `cargarEspada`, en cuerpo.ts) es la de la lámina alargada a 120 cm; el cuero se calca de blender/muestras (`calcar`, en cuero.py; lo pidió el 29-12-2026); los tatuajes (rey azul en el brazo izquierdo, dama de amarillo en el derecho y caligrafía en el costado derecho), en su capa (blender/calcar_tatuajes.py, que hace tatuajes.png), pegados sin deformar el dibujo (lo pidió el 29-12-2026). El brazo en alto se juzga también por detrás: esos músculos los pone blender/esculpir_detras.py, siempre después de esculpir_victoria.py (lo señaló el 29-12-2026). El listón: que la lámina y el juego no se distingan.
La chica del látigo (latigadora.ts, una clase encima de Enemigo; 29-12-2026, por aprobar) es el primer enemigo: la partida empieza con ella sola (oleada 0, en cuadrilla.ts) y, al caer, llegan las oleadas de siempre (lo pidió el 29-12-2026: sin botón en ajustes). Si su modelo (chica.glb) no llega, se empieza por la 1. chica.ts la mueve, gestos-chica.ts son sus posturas (taller.html las enseña sueltas) y latigo.ts, el arma: espada que se suelta en látigo, que resbala por paredes y rodea cuerpos (`topar`). A menos de `CERCA` (2,2 m), siempre espadazos (doble tajo, estocada o combo con tacón); más lejos, siempre látigo: latigazo, restallido y agarre (lo pidió el 29-12-2026, con la espada corta, de 80 cm, y el látigo largo, de 4,3 m, y bonito). El agarre te enrosca (`atado`, en jugador.ts): machacar atacar suelta y da contragolpe. Lanzada, los golpes flojos no la paran; al recoger el látigo queda `vendida` y cobra la mitad más. A los tres golpes seguidos se escapa girando y contesta. En guardia, la espada por delante y el codo abajo, nunca con la mano detrás (lo pidió el 29-12-2026; `EN_GUARDIA`, en gestos-chica.ts), también al rodearte (`alerta`). Habla (lo pidió el 29-12-2026): la Claqueta, nombre provisional, operadora de cámara que dirige la pelea como un rodaje (voces/claqueta.json); solo le habla a él, poco (solista.ts), se lo inventa Haiku aparte de la banda (servidor/solista.ts) y siempre con la voz rápida. Quejidos y resoplidos al atacar, de personas reales (CC0; voces/quejidos/6-*). La boca se abre con lo que suena (`silabear`, en voces.ts) y al recibir pone cara de dolor: cuatro huesos y dientes, en blender/boca_chica.py. El golpe del látigo se mide entero (`cuerda` y `azotar`, en combate.ts). Su modelo: blender/chica.py, casco.py, traje.py, pintar_chica.py y texturar_chica.py; siempre vestida, un solo bloque. Al exportar, pesar_brazos.py engancha la ropa a los huesos de en medio y engorda los brazos: sin eso, hombro y codo se estrangulan (los vio deformes y delgados el 29-12-2026); los demás enemigos lo necesitarán también.
modelos.ts abre los modelos de uno en uno y comprime sus texturas dentro de la gráfica con spark.js (comprimir.ts, como en palacio-zhou; `?sincomprimir`, en desarrollo, para comparar): la gráfica pasa de 697 a 438 MB, y se sueltan además unos 340 MB de copias. Su licencia obliga a dejar a la vista «Powered by spark.js», en los ajustes. En la carga se prepara también lo que aún no sale (`asomar`, en main.ts): preparar un programa jugando congela el iPhone cerca de un segundo.
Si el juego se cuelga o el móvil lo cierra, se sabe por qué con la caja negra (caja.ts; lo pidió el 29-12-2026): manda por dónde va, la memoria, los fps y los parones, y un vigilante en otro hilo avisa si se queda congelado. servidor/registros.ts solo deja pasar datos técnicos. Van a la Lambda del cabecilla y se guardan 14 días en CloudWatch (eu-west-1, el grupo que empieza por `StreetfightStack-Registro`); en local, con `?registros`, salen en la consola del servidor.
carga.ts, la pantalla de carga (tanto por ciento, reintentos y fallo): tapa todo hasta que está el protagonista y la gráfica preparada. preparar.ts monta materiales y sombras de uno en uno, diciendo por cuál va: recién encendido, el iPhone se quedaba minutos ahí (29-12-2026). compartir.ts iguala las tablas de gestos para que piezas parecidas usen el mismo programa (casi un segundo cada uno en el iPhone), y lo que no se vería no da sombra (`SIN_SOMBRA`, en cuerpo.ts): al añadir personajes, reutilizar materiales y mirar cuántos programas salen. El reloj, el registro y dónde se quedó la vez anterior son provisionales, para encontrar por qué.
Decidido el 25-12-2026: primero que jugar sea muy divertido, con muñecos; las caras, después.
Cada push a main publica la web en https://dgalreina.github.io/streetfight/.
Se prueba en el navegador y con muñecos; según salga, se sigue así o se pasa a un motor.

## Stack y carpetas
TypeScript, Vite y Three.js (WebGPURenderer), como en ../palacio-zhou. Es provisional
mientras no se decida entre navegador y motor.
- src: el juego. main.ts arranca; jugador.ts, el protagonista; muneco.ts, los muñecos
  provisionales; tajos.ts, combate.ts, enemigo.ts, efectos.ts y sonido.ts, el combate; calle.ts, el trazado de la calle, sus paredes y aceras (se
  cambia en TRAZADO, MEDIO y PLAZAS); obstaculos.ts, los muretes, cajas y
  tarimas con escaleras; escena.ts, lo que la dibuja y la luz; entrada.ts y joystick.ts, los
  controles; camara.ts y colisiones.ts; vivo.ts, piel y pelo (aún sin usar).
- blender: los scripts para hacer personajes (ver blender/LEEME.md).
- public/modelos: los GLB exportados. personajes: un JSON por luchador.
- referencias: imágenes que pone el usuario. Son privadas: no se suben (.gitignore).

Para probarlo: npm run dev (http://localhost:5287). Para verlo también en el móvil, con la
misma wifi: npm run movil, y abrir en el móvil la dirección «Network» que sale.

## Por decidir con el usuario
- Título del juego, época y ambientación, y quién es el protagonista.
- Si se queda en el navegador, como el otro, o pasa a un motor como Unity o Unreal.
- Si va a ser para móvil, para PC o para los dos.
- Qué se aprovecha de ../palacio-zhou (personajes, carga, luz, controles).

## Forma de trabajar
- Responder en español, claro y sin tecnicismos.
- Proponer el plan antes de programar y no pasar de fase sin visto bueno.
- No hacer commit ni push sin permiso claro del usuario. Cada permiso vale solo
  para esa subida, no para las siguientes.
- Tras cada cambio visual, hacer una captura y corregir lo que más desentone.

## Personajes
Antes de crear o cambiar un personaje, leer PERSONAJES.md: cómo se generan con Blender,
qué funcionó en ../palacio-zhou y qué cambia en un juego de lucha.

## Trabajo en paralelo con ../palacio-zhou
- Desde este proyecto, ../palacio-zhou solo se lee: no se cambia nada allí. Lo que
  sirva se copia aquí.
- Blender puede estar abierto en los dos a la vez, pero cada proyecto lanza uno solo
  cada vez: la gráfica tiene 8 GB, y los cálculos de luz grandes van mejor de uno en uno.
- Cerrar solo los procesos que haya abierto uno mismo, por su número: los demás
  Blender, navegadores y servidores pueden ser del otro proyecto.
- El puerto 5187 y el 5194 los usa el otro proyecto; aquí, 5287 y 5294.
