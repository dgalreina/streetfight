import * as THREE from 'three/webgpu';
import { contarPor, fotograma, vigilarGrafica } from './caja';
import { abrir, empezarA, fallar, paso } from './carga';
import { Ajustes } from './ajustes';
import { CamaraOrbital } from './camara';
import { CARACTERES } from './caracteres';
import { Combate } from './combate';
import { Disparos } from './disparos';
import { Efectos } from './efectos';
import { Cuadrilla } from './cuadrilla';
import { Estilo } from './estilo';
import type { Enemigo } from './enemigo';
import { Fijado } from './fijar';
import * as sonido from './sonido';
import { iniciarEntrada, leerFijar, leerPalancas, leerToque } from './entrada';
import { crearCiudad } from './ciudad';
import { crearEscena } from './escena';
import { Fuego } from './fuego';
import { Jugador, RUIDO } from './jugador';
import { EfectoMagia } from './magia';
import { Marcador } from './marcador';
import { Medidas } from './medidas';
import { abrirCon, cerrarModelos } from './modelos';
import { BOTON } from './palancas';
import { ESTRENO } from './patron';
import { Portada } from './portada';
import { preparar, vigilar } from './preparar';
import { bloques } from './obstaculos';
import { Ladridos } from './ladridos';
import { Solista } from './solista';
import { Sofi } from './sofi';

const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
vigilar(renderer);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
iniciarEntrada(renderer.domElement);
await renderer.init();
vigilarGrafica((renderer.backend as { device?: GPUDevice }).device);
abrirCon(renderer);
paso('abrir');

/** La calle de antes, de planos: con `?maqueta`, o por una vez si la ciudad no llegó a abrirse la última (en un móvil justo de memoria). */
const A_MEDIAS = 'streetfight-ciudad-a-medias';
const maqueta = new URLSearchParams(location.search).has('maqueta') || localStorage.getItem(A_MEDIAS) !== null;
if (maqueta) localStorage.removeItem(A_MEDIAS);
else localStorage.setItem(A_MEDIAS, '1');
const { escena, seguir } = maqueta ? crearEscena() : await crearCiudad(renderer);
const cuadrilla = new Cuadrilla(bloques);
const { enemigos } = cuadrilla;
for (const { grupo } of enemigos) escena.add(grupo);
const { latigadora } = cuadrilla;
escena.add(latigadora.figura, latigadora.deshacer);

const solidos = [...bloques, ...enemigos.map((e) => e.cuerpo)];
const jugador = new Jugador(solidos, enemigos);
jugador.grupo.rotation.y = Math.PI;
escena.add(jugador.grupo);
const sofi = new Sofi(bloques, jugador, enemigos);
escena.add(sofi.grupo);
const camara = new CamaraOrbital(solidos);
const efectos = new Efectos(escena, enemigos);
const estilo = new Estilo();
/** Vuelve a empezar, desde el principio o desde una oleada. */
function empezar(oleada?: number) {
  marcador.prueba = oleada !== undefined;
  jugador.reiniciar();
  sofi.reiniciar();
  estilo.reiniciar();
  camara.giro = 0;
  fijado.soltar();
  fuego.reiniciar();
  disparos.reiniciar();
  efectos.borrarCerco();
  combate.reiniciar();
  camara.cortar();
  cuadrilla.reiniciar(jugador.grupo.position, oleada);
}
const marcador = new Marcador(jugador, cuadrilla, estilo, () => empezar());
const disparos = new Disparos(escena, bloques, jugador, enemigos);
const combate = new Combate(jugador, enemigos, efectos, estilo, disparos);
/** Todavía no habla. */
const callan: Enemigo[] = [cuadrilla.patron];
const ella = new Solista(latigadora, jugador, cuadrilla.voces);
combate.alPasar = (suceso, quien) => {
  if (quien && callan.includes(quien)) return;
  if (quien && (suceso === 'duele' || suceso === 'compi')) cuadrilla.voces.golpear(quien, quien.estado === 'sujeto');
  // Con ella no hay banda que lo comente.
  if (cuadrilla.oleada === 0) return ella.ocurre(suceso);
  // Si no lo ha visto nadie, no hay quien lo comente: ya lo echarán en falta.
  if (suceso === 'compi' && quien && sigilo.caer(quien)) {
    cuadrilla.voces.guion.contar(`el ${CARACTERES[quien.voz]} ha desaparecido sin que nadie sepa qué le ha pasado`);
    return;
  }
  cuadrilla.piques.ocurre(suceso, quien);
  if (suceso === 'falla') cuadrilla.aprovechar(jugador.grupo.position);
};
combate.mascota = sofi;
sofi.alMorder = (quien, dano, direccion, cara, sitio) => combate.morder(quien, dano, direccion, cara, sitio);
const ladridos = new Ladridos(sofi.grupo);
sofi.alSonar = (cual) => ladridos.soltar(cual);
sofi.alSoltar = (quien, cara) => {
  if (!callan.includes(quien) && quien !== latigadora) cuadrilla.piques.morder(quien, cara);
};
combate.alMorder = (quien) => {
  if (!callan.includes(quien)) cuadrilla.voces.golpear(quien);
};
combate.alEnfocar = (cual, quien) => camara.enfocar(cual, jugador.grupo.position, quien?.grupo.position, quien?.grupo.scale.y);
combate.alChocar = (largo) => marcador.anunciar('¡Choque!', '', largo ? 700 : 600, true);
combate.alAcabarChoque = (gana, largo) => {
  if (largo) camara.desenfocar();
  if (gana) marcador.anunciar(largo ? '¡Tuyo!' : '¡Parado!', 'Ataca: contragolpe', 900, true);
};
combate.alEsquivarPerfecto = () => marcador.anunciar('¡Esquiva perfecta!', '', 900, true);
/** Vida que se recupera al superar una oleada. */
const DESCANSO = 20;
const portada = new Portada(() => marcador.oleada(cuadrilla.oleada));
cuadrilla.alEmpezar = (oleada) => {
  ella.empezar();
  if (!portada.abierta) marcador.oleada(oleada);
};
cuadrilla.alVencer = () => {
  jugador.curar(DESCANSO);
  // Tras Xemini no celebra: la cámara se queda con ella (lo pidió el 29-12-2026, por ahora).
  if (cuadrilla.oleada > 0) jugador.celebrar();
};
cuadrilla.esperar = () => jugador.celebra;
jugador.alCelebrar = (rumbo) => {
  const { x, y, z } = jugador.grupo.position;
  camara.enfocar('victoria', jugador.grupo.position, new THREE.Vector3(x - Math.sin(rumbo), y, z - Math.cos(rumbo)));
};
jugador.alAcabarVictoria = () => camara.desenfocar();
jugador.alGuardar = () => sonido.encaja();
cuadrilla.mando.rival = cuadrilla.presa = jugador;
for (const e of enemigos) e.presa = jugador;
// Desde que la vence, la cámara es para ella.
latigadora.alDeshacerse = () => sonido.deshace(1);
latigadora.alVencida = () => camara.enfocar('deshace', jugador.grupo.position, latigadora.centro);
latigadora.alApuntar = () => camara.enfocar('presenta', jugador.grupo.position, latigadora.centro);
latigadora.alBajar = () => {
  if (camara.enPlano(latigadora.centro)) camara.desenfocar();
};
latigadora.alHablar = () => {
  // Solo si ya la estás mirando: si no, le daría un tirón a la cámara.
  const { position: p } = latigadora.grupo;
  const donde = new THREE.Vector3(p.x, p.y + 1, p.z).project(camara.camara);
  if (Math.abs(donde.x) < 0.8 && Math.abs(donde.y) < 1 && donde.z < 1) camara.enfocar('habla', jugador.grupo.position, latigadora.centro);
};
latigadora.alAcabar = () => latigadora.alBajar!();
latigadora.alCallar = () => cuadrilla.voces.acallar(latigadora);
latigadora.rival = jugador;
latigadora.alAtacar = () => {
  if (Math.random() < 0.8) cuadrilla.voces.esforzarse(latigadora);
};
latigadora.alAtrapar = () => {
  ella.atrapar();
  sonido.enrosca();
  efectos.temblar(0.05);
  marcador.anunciar('¡Te tiene!', 'Machaca atacar', 1200, true);
};
latigadora.alSoltarse = () => {
  ella.soltarse();
  sonido.quiebra();
  efectos.temblar(0.08);
  marcador.anunciar('¡Suelto!', 'Ataca: contragolpe', 1000, true);
};
latigadora.alRestallar = (sitio) => {
  efectos.onda(sitio, 0.8, true);
  efectos.rozar(sitio.setY(sitio.y + 0.05), new THREE.Vector3(0, 1, 0), 16);
  efectos.temblar(0.05);
  sonido.restalla();
};
const { sigilo } = cuadrilla;
sigilo.alDescubrir = (quien) => {
  efectos.descubrir(quien);
  sonido.descubierto();
  cuadrilla.mando.avistar(quien);
  if (!quien.tranquilo) cuadrilla.voces.guion.contar('han vuelto a encontrar al guerrero, que se había escondido');
};
sigilo.alPerder = () => cuadrilla.voces.guion.contar('el guerrero se ha escondido y no saben dónde está');
sigilo.alFingir = (quien) => cuadrilla.voces.decir(quien, 'finge', 0, true);
sigilo.alDisimular = (quien) => cuadrilla.voces.decir(quien, 'disimula', 0.2, true);
for (const e of enemigos) {
  e.alAporrear = ({ x, z }) => {
    const sitio = new THREE.Vector3(x, e.grupo.position.y + 0.8, z);
    const cerca = Math.max(0, 1 - sitio.distanceTo(jugador.grupo.position) / 22);
    efectos.impacto(sitio, e.grupo.position.clone().sub(sitio).setY(0).normalize(), false);
    efectos.temblar(0.09 * cerca);
    sonido.porrazo(cerca);
  };
}
const { patron } = cuadrilla;
patron.alRomper = () => {
  marcador.anunciar('¡Guardia rota!', 'Ahora: dale con todo', 1300);
  sonido.quiebra();
  efectos.temblar(0.12);
};
patron.alFase = (fase) => {
  marcador.anunciar(fase === 2 ? 'Llama a los suyos' : 'Se acabó la paciencia', '', 1500);
  sonido.trueno();
  efectos.temblar(0.1);
  if (fase === 2) cuadrilla.llamar(jugador.grupo.position);
  else patron.quitarseAbrigo();
};
patron.alMarcar = (sitio, radio, tarda) => efectos.marcar(sitio, radio, tarda);
patron.alEstampar = (sitio, radio) => combate.estampar(patron, sitio, radio);
patron.alMorir = () => {
  combate.pausa = 0.45;
  combate.lento = 2.2;
  jugador.curar(jugador.vidaMaxima);
  cuadrilla.desbandar();
  marcador.anunciar('El Patrón ha caído', '', 3600);
  sonido.trueno();
};
combate.alAtacar = (tajo) => cuadrilla.verVenir(tajo, jugador.grupo.position);
cuadrilla.mando.alAprender = () => marcador.anunciar('¡Ya se saben ese golpe!', 'Cambia, o acaba con el jefe', 1600);
combate.alTocar = (quien) => sigilo.sentir(quien, jugador.grupo.position);
combate.alSorprender = () => {
  marcador.anunciar('¡Por sorpresa!', '', 900);
  cuadrilla.voces.guion.contar('el guerrero ha salido de su escondite y ha pillado a uno por sorpresa');
};
const magia = new EfectoMagia(escena, () => jugador.viaje);
/** De dónde sale el teletransporte. */
const partida = new THREE.Vector3();
jugador.alSalir = () => {
  magia.salir();
  partida.copy(jugador.grupo.position);
  sigilo.sonar(partida, RUIDO.magia);
  sonido.magiaSale();
};
jugador.alLlegar = () => {
  magia.llegar();
  sigilo.saltar(partida, jugador.grupo.position, jugador);
  cuadrilla.mando.desconcertar();
  cuadrilla.mando.anotar('teletransporte');
  sonido.magiaLlega();
};
const fuego = new Fuego(escena, bloques, enemigos);
jugador.alLanzar = (sitio, rumbo, carga, blanco) => {
  fuego.lanzar(sitio, rumbo, carga, blanco);
  sigilo.sonar(jugador.grupo.position, RUIDO.magia);
  sonido.fuegoSale(carga);
  cuadrilla.mando.anotar('fuego');
  cuadrilla.mando.costumbres.anotar('fuego');
};
jugador.alCargar = (lleno) => {
  sonido.fuegoCarga(lleno);
  if (lleno) cuadrilla.mando.avisarFuego(jugador.grupo.position);
};
fuego.alEstallar = (sitio, rumbo, carga, tocado) => {
  combate.estallar(sitio, rumbo, carga, tocado);
  sigilo.sonar(sitio, RUIDO.fuego);
};
const palma = new THREE.Vector3();
const fijado = new Fijado(jugador.grupo, enemigos);
camara.alCambiar = (lado) => fijado.cambiar(lado, camara.giro);

function ajustarTamano() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camara.ajustarTamano(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', ajustarTamano);
ajustarTamano();

const medidas = new Medidas(renderer, cuadrilla.voces.guion);
const ajustes = new Ajustes(medidas);
ajustes.alPatron = () => empezar(ESTRENO);

const suCuerpo = latigadora.cargar(`${import.meta.env.BASE_URL}modelos/chica.glb`);
suCuerpo.catch(() => {}); // Se mira más abajo.
await jugador.listo.catch((error) => fallar(error, true));
// Sin su cuerpo se juega igual: se queda con el esquema.
await sofi.lista.catch((error) => console.error('Sofi:', error));
// Sin la chica, se empieza por la primera oleada.
await suCuerpo.catch((error) => console.error('La chica:', error));
cuadrilla.reiniciar(jugador.grupo.position);
cerrarModelos();
paso('personaje');
// Lo que tarda la gráfica en prepararse, aquí y no al primer golpe de vista.
// Lo que aún no sale (la banda, los avisos, la magia) se prepara ya: si no, el tirón sería al salir. Menos los muñecos tapados por su cuerpo.
const guardados: THREE.Object3D[] = [];
/** Y lo que no tiene delante la cámara: si no, se lo salta. */
const fueraDePlano: THREE.Object3D[] = [];
const asomar = (o: THREE.Object3D) => {
  if (o === jugador.grupo || o === latigadora.grupo) return;
  if (!o.visible) guardados.push(o);
  o.visible = true;
  if (o.frustumCulled) fueraDePlano.push(o);
  o.frustumCulled = false;
  o.children.forEach(asomar);
};
asomar(escena);
await preparar(renderer, escena, camara.camara).catch((error) => fallar(error));
for (const o of guardados) o.visible = false;
for (const o of fueraDePlano) o.frustumCulled = true;
// Un par de fotogramas desde la cámara del juego, aún tapados: el reflejo del suelo monta sus programas al dibujarse, y si no el juego se congelaba al abrir.
for (let i = 0; i < 2; i++) {
  empezarA('Preparando el reflejo');
  camara.actualizar(jugador.grupo.position, 0, undefined, undefined, jugador.marcha);
  seguir(jugador.grupo.position, camara.camara);
  renderer.render(escena, camara.camara);
  await (renderer.backend as { device?: GPUDevice }).device?.queue.onSubmittedWorkDone();
}
paso('reflejo');

const reloj = new THREE.Timer();
renderer.setAnimationLoop(() => {
  reloj.update();
  // Tope para que una pausa larga (pestaña oculta) no provoque un salto.
  const real = reloj.getDelta();
  fotograma(real);
  const dibujar = () => {
    renderer.render(escena, camara.camara);
    medidas.actualizar(real); // Después: al empezar cada fotograma se pone a cero lo dibujado.
  };
  const dt = Math.min(real, 0.1);
  const apretados = leerPalancas(dt, !portada.abierta && !ajustes.abierto && !jugador.vencido);
  if (apretados.length > 0) {
    if (portada.abierta) portada.pulsar();
    else if (ajustes.abierto) {
      if (apretados.includes(BOTON.options) || apretados.includes(BOTON.circulo)) ajustes.cerrar();
    } else if (apretados.includes(BOTON.options)) ajustes.abrir();
    else marcador.seguir();
  }
  if (portada.abierta) {
    cuadrilla.piques.preparar();
    ella.preparar();
    camara.actualizar(jugador.grupo.position, 0, undefined, undefined, jugador.marcha);
    efectos.actualizar(camara.camara, 0);
    marcador.actualizar();
  }
  if (ajustes.abierto || portada.abierta) return dibujar();
  // Al impactar, los personajes se congelan un instante; la cámara y las chispas, no.
  const { paso, pasoEnemigos } = combate.tiempos(dt);
  if (leerFijar()) fijado.alternar();
  const toque = leerToque();
  if (toque) fijado.tocar(toque, camara.camara);
  fijado.actualizar();
  jugador.fijado = fijado.objetivo;
  jugador.actualizar(camara.giro, paso);
  document.body.classList.toggle('agachado', jugador.agachado);
  sofi.actualizar(paso);
  ladridos.actualizar(camara.camara);
  cuadrilla.actualizar(jugador.grupo.position, jugador.vida > 0, pasoEnemigos);
  jugador.vibrar(dt);
  cuadrilla.vibrar(dt);
  combate.actualizar(paso, pasoEnemigos, dt);
  cuadrilla.verFuego(fuego.bolas, jugador.grupo.position);
  fuego.avanzar(paso);
  disparos.actualizar(pasoEnemigos, paso, dt);
  seguir(jugador.grupo.position, camara.camara);
  estilo.actualizar(paso);
  latigadora.brillar(pasoEnemigos);
  magia.actualizar(paso, dt);
  camara.tiron = magia.tiron;
  efectos.frenar(combate.lento > 0);
  camara.actualizar(jugador.grupo.position, dt, fijado.objetivo?.grupo.position, fijado.objetivo ? undefined : fijado.cercano()?.grupo.position, jugador.marcha);
  for (const e of enemigos) e.marcado = e === jugador.rematable;
  for (const e of enemigos) e.despejar(camara.camara.position, camara.enPlano(e.grupo.position) ? 0.7 : undefined);
  cuadrilla.piques.actualizar(jugador.grupo.position, jugador.vida > 0, dt);
  ella.actualizar(dt);
  cuadrilla.voces.actualizar(camara.camara, dt);
  efectos.actualizar(camara.camara, dt);
  fuego.dibujar(camara.camara, dt, jugador.fuegoEnMano > 0 ? jugador.palma(palma) : undefined, jugador.fuegoEnMano);
  fijado.dibujar(camara.camara);
  marcador.empujar(combate.choque.rival && combate.choque.largo ? combate.choque.fuerza : jugador.estado === 'atado' ? latigadora.forcejeo : undefined);
  marcador.actualizar();
  dibujar();
});
// Con un par de fotogramas ya dibujados, se abre.
setTimeout(() => {
  portada.lista = true;
  contarPor(() => `${portada.abierta ? 'portada' : ajustes.abierto ? 'ajustes' : `oleada ${cuadrilla.oleada}`} · él ${jugador.estado} ${Math.round(jugador.vida)} · ${enemigos.filter((e) => e.estado !== 'fuera').map((e) => `${e.clase} ${e.estado}`).join(', ')}`);
  abrir();
  localStorage.removeItem(A_MEDIAS);
}, 150);

// Solo en desarrollo: permite comprobar el juego desde la consola y las pruebas.
if (import.meta.env.DEV) Object.assign(window, { juego: { jugador, sofi, ladridos, camara, renderer, cuadrilla, enemigos, fijado, combate, efectos, estilo, marcador, magia, fuego, disparos, seguir, escena } });
