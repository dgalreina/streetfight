import { Intro } from './intro';
import { Esquiva } from './esquiva';
import * as THREE from 'three/webgpu';
import { contarPor, fotograma, vigilarGrafica } from './caja';
import { abrir, empezarA, fallar, paso } from './carga';
import { Ajustes } from './ajustes';
import { CamaraOrbital } from './camara';
import { moverTormenta, relampago, relampaguear } from './ciudad/tormenta';
import { Combate, GOLPE_FINAL, IMPACTO_FINAL } from './combate';
import { Disparos } from './disparos';
import { Efectos } from './efectos';
import { Escuadra } from './escuadra';
import { Subtitulos } from './subtitulos';
import { Cuadrilla } from './cuadrilla';
import { Estilo } from './estilo';
import { Fijado } from './fijar';
import * as sonido from './sonido';
import { iniciarEntrada, leerFijar, leerPalancas, leerToque } from './entrada';
import { crearCiudad } from './ciudad';
import { SIN_REFLEJO } from './ciudad/calidad';
import { crearEscena } from './escena';
import { Fuego } from './fuego';
import { Jugador, RUIDO } from './jugador';
import { EfectoMagia } from './magia';
import { Marcador } from './marcador';
import { Patrullero } from './patrulla';
import { ROBOT } from './robot';
import { Medidas } from './medidas';
import { Musica } from './musica';
import { abrirCon, cerrarModelos } from './modelos';
import { BOTON } from './palancas';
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
const { escena, seguir, rompibles } = maqueta ? crearEscena() : await crearCiudad(renderer);
const cuadrilla = new Cuadrilla(bloques);
const { enemigos } = cuadrilla;
for (const { grupo } of enemigos) escena.add(grupo);
const { latigadora } = cuadrilla;
escena.add(latigadora.figura, latigadora.deshacer);

const { patrulla } = cuadrilla;
const subtitulos = new Subtitulos();

const solidos = [...bloques, ...enemigos.map((e) => e.cuerpo)];
const jugador = new Jugador(solidos, enemigos);
jugador.grupo.rotation.y = Math.PI;
escena.add(jugador.grupo);
const sofi = new Sofi(bloques, jugador, enemigos);
escena.add(sofi.grupo);
const camara = new CamaraOrbital(solidos);
camara.camara.layers.enable(SIN_REFLEJO);
const efectos = new Efectos(escena, enemigos);
const estilo = new Estilo();
/** Vuelve a empezar. `sinElla`: ver cuadrilla.ts. */
function empezar(sinElla = false) {
  jugador.reiniciar();
  sofi.reiniciar();
  estilo.reiniciar();
  camara.giro = 0;
  fijado.soltar();
  fuego.reiniciar();
  disparos.reiniciar();
  combate.reiniciar();
  rompibles?.reiniciar();
  camara.cortar();
  escuadra.olvidar();
  subtitulos.olvidar();
  cuadrilla.reiniciar(jugador.grupo.position, sinElla);
  vencida = false;
  sola = 0;
}
const escuadra = new Escuadra(patrulla, jugador, subtitulos);
const musica = new Musica();
/** Vencida ella, silencio mientras muere; y los segundos que lleva ya deshecha, hasta que vuelve la de pasear. */
let vencida = false;
let sola = 0;
const SILENCIO = 0.5;
/** Y los que la cámara se queda viendo subir sus estelas. */
const ESTELAS = 1.1;
const marcador = new Marcador(jugador, cuadrilla, estilo, () => empezar(vencida));
const disparos = new Disparos(escena, bloques, jugador, enemigos);
const combate = new Combate(jugador, enemigos, efectos, estilo, disparos);
const ella = new Solista(latigadora, jugador, sofi, cuadrilla.voces);
combate.alPasar = (suceso, quien) => {
  // Los soldados no hablan, y ella no está para verlo.
  if (quien instanceof Patrullero) return;
  if (quien && (suceso === 'duele' || suceso === 'compi')) cuadrilla.voces.golpear(quien, quien.estado === 'sujeto');
  if (suceso === 'acierta') latigadora.cortarSerie();
  ella.ocurre(suceso);
};
combate.mascota = sofi;
combate.rompibles = rompibles;
if (rompibles) rompibles.alRomper = (cual, sitio, rumbo) => {
  sonido.romper(cual);
  efectos.temblar(0.018);
  const alto = sitio.clone().setY(sitio.y + 0.6);
  // Solo salta chispa donde hay metal.
  if (cual === 'farol') efectos.rozar(alto, rumbo, 14);
  if (cual === 'jarron') efectos.salpicar(alto, rumbo);
  estilo.sumar(5);
};
sofi.alMorder = (quien, dano, direccion, cara, sitio) => combate.morder(quien, dano, direccion, cara, sitio);
const ladridos = new Ladridos(sofi.grupo);
sofi.alSonar = (cual) => ladridos.soltar(cual);
combate.alMorder = (quien) => {
  if (quien instanceof Patrullero) return;
  cuadrilla.voces.golpear(quien);
  ella.morder();
};
combate.alEnfocar = (cual, quien) => camara.enfocar(cual, jugador.grupo.position, quien?.grupo.position, quien?.grupo.scale.y);
combate.alChocar = (largo) => marcador.anunciar('¡Choque!', '', largo ? 700 : 600, true);
combate.alAcabarChoque = (gana, largo) => {
  if (largo) camara.desenfocar();
  ella.chocar(gana);
  if (gana) marcador.anunciar(largo ? '¡Tuyo!' : '¡Parado!', 'Ataca: contragolpe', 900, true);
};
/** Vida que se recupera al vencer. */
const DESCANSO = 20;
const intro = new Intro(jugador, sofi, camara);
const portada = new Portada(() => intro.empezar());
cuadrilla.alAcercarse = () => ella.preparar();
cuadrilla.alEmpezar = () => {
  ella.empezar();
  latigadora.rotulada = false;
};
// Tras Xemini, la cámara es para ella y sus estelas; él, a un lado, guarda la espada y aprieta el puño (lo pidió el 30-12-2026).
cuadrilla.alVencer = () => {
  vencida = true;
  sola = 0;
  jugador.curar(DESCANSO);
  marcador.guardar();
};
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
const efectoEsquiva = new Esquiva(escena);
combate.alEsquivarPerfecto = (sigue, dura) => {
  marcador.anunciar('¡Esquiva perfecta!', '', 900, true);
  efectoEsquiva.empezar(sigue, dura);
};
// El golpe que la vence, aparte: la música se corta y todo casi se para. Primero, encima del impacto; luego, desde abajo y girando,
// con el relámpago detrás y la lluvia colgada en el aire. Luego ya, para ella.
let golpeFinal = 0;
/** La luz de la calle entera, que sube con el relámpago. */
const EXPOSICION = renderer.toneMappingExposure;
latigadora.alVencida = () => {
  golpeFinal = GOLPE_FINAL;
  jugador.acabar();
  efectoEsquiva.cortar();
  musica.cortar();
  sonido.ultimoGolpe(GOLPE_FINAL);
  camara.enfocar('impacto', jugador.grupo.position, latigadora.centro);
  relampaguear();
  const rumbo = latigadora.centro.clone().sub(jugador.grupo.position).setY(0).normalize();
  efectos.sacudir(latigadora.grupo.position.clone().add(new THREE.Vector3(0, 1.15, 0)), rumbo);
};
latigadora.alApuntar = () => camara.enfocar('presenta', jugador.grupo.position, latigadora.centro);
latigadora.alBajar = () => {
  if (camara.enPlano(latigadora.centro)) camara.desenfocar();
};
latigadora.alCallar = () => cuadrilla.voces.acallar(latigadora);
// Lo que dice ella, también escrito.
cuadrilla.voces.alDecir = (quien, texto, dura) => {
  if (quien === latigadora) subtitulos.poner(latigadora, 'Xemini', texto, dura, () => latigadora.centro.clone().setY(latigadora.grupo.position.y + 2));
};
cuadrilla.voces.alCallarse = (quien) => quien === latigadora && latigadora.vida > 0 && subtitulos.quitar(latigadora);
latigadora.rival = jugador;
latigadora.alPararAprendido = (que) => ella.aprendido(que);
latigadora.alAtacar = () => {
  cuadrilla.voces.esforzarse(latigadora);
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
  efectos.onda(sitio, 0.8);
  efectos.rozar(sitio.setY(sitio.y + 0.05), new THREE.Vector3(0, 1, 0), 16);
  efectos.temblar(0.05);
  sonido.restalla();
};
const { sigilo } = cuadrilla;
sigilo.alDescubrir = (quien) => {
  efectos.descubrir(quien);
  cuadrilla.mando.avistar(quien);
  if (!quien.tranquilo) ella.ver('lo has vuelto a encontrar, que se había escondido');
};
sigilo.alPerder = () => ella.ver('se ha escondido y lo has perdido de vista');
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
combate.alAtacar = (tajo) => cuadrilla.verVenir(tajo, jugador.grupo.position);
cuadrilla.mando.alAprender = () => marcador.anunciar('¡Ya se saben ese golpe!', 'Cambia, o acaba con el jefe', 1600);
combate.alTocar = (quien) => (quien instanceof Patrullero ? patrulla.sigilo : sigilo).sentir(quien, jugador.grupo.position);
combate.alSorprender = (quien) => {
  marcador.anunciar('¡Por sorpresa!', '', 900);
  if (!(quien instanceof Patrullero)) ella.ver('te ha pillado por sorpresa, sin que lo vieras');
};
for (const p of patrulla.todos) {
  p.alHerir = (dano, empuje, quien) => combate.herir(quien, dano, empuje);
  p.alChispa = (sitio, rumbo, cuantas) => efectos.rozar(sitio, rumbo, cuantas);
}
patrulla.alImpactar = (sitio, rumbo) => efectos.rozar(sitio, rumbo, 7);
const magia = new EfectoMagia(escena, () => jugador.viaje);
/** De dónde sale el teletransporte. */
const partida = new THREE.Vector3();
jugador.alSalir = () => {
  magia.salir();
  partida.copy(jugador.grupo.position);
  sigilo.sonar(partida, RUIDO.magia);
  patrulla.sigilo.sonar(partida, RUIDO.magia);
  sonido.magiaSale();
};
jugador.alLlegar = () => {
  magia.llegar();
  const loVeia = latigadora.sabe;
  sigilo.saltar(partida, jugador.grupo.position, jugador);
  patrulla.sigilo.saltar(partida, jugador.grupo.position, jugador);
  cuadrilla.mando.desconcertar();
  cuadrilla.mando.anotar('teletransporte');
  ella.ver('se ha teletransportado con magia');
  latigadora.verMagia(jugador.grupo.position, loVeia);
  sonido.magiaLlega();
};
const fuego = new Fuego(escena, bloques, enemigos);
fuego.alChispear = (sitio, rumbo, cuantas) => efectos.humear(sitio, rumbo, cuantas);
jugador.alLanzar = (sitio, rumbo, carga, blanco) => {
  fuego.lanzar(sitio, rumbo, carga, blanco);
  sigilo.sonar(jugador.grupo.position, RUIDO.magia);
  patrulla.sigilo.sonar(jugador.grupo.position, RUIDO.magia);
  sonido.fuegoSale(carga);
  latigadora.verFuego(jugador.grupo.position);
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
  patrulla.sigilo.sonar(sitio, RUIDO.fuego);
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

const medidas = new Medidas(renderer, ella.mente);
const ajustes = new Ajustes(medidas, musica);
ajustes.alEmpezar = () => empezar();
/** Parado en los ajustes no se vuelve a dibujar (la lluvia seguiría cayendo), salvo si cambia algo. */
let repintar = false;
window.addEventListener('resize', () => (repintar = true));
ajustes.alVestir = (puesta) => {
  jugador.ponerCamiseta(puesta);
  repintar = true;
};
cuadrilla.sinXemini = ajustes.sinXemini;
ajustes.alQuitarla = (sin) => {
  cuadrilla.sinXemini = sin;
  empezar();
};

const suCuerpo = latigadora.cargar(`${import.meta.env.BASE_URL}modelos/chica.glb`);
suCuerpo.catch(() => {}); // Se mira más abajo.
const susCuerpos = patrulla.cargar(`${import.meta.env.BASE_URL}${ROBOT}`);
susCuerpos.catch(() => {});
await jugador.listo.catch((error) => fallar(error, true));
jugador.ponerCamiseta(ajustes.camiseta);
// Sin su cuerpo se juega igual: se queda con el esquema.
await sofi.lista.catch((error) => console.error('Sofi:', error));
// Sin la chica, se pasea.
await suCuerpo.catch((error) => console.error('La chica:', error));
// Sin los soldados también se juega.
await susCuerpos.catch((error) => console.error('Los soldados:', error));
escena.add(...patrulla.figuras);
cuadrilla.reiniciar(jugador.grupo.position);
cerrarModelos();
paso('personaje');
// Lo que tarda la gráfica en prepararse, aquí y no al primer golpe de vista.
// Lo que aún no sale (los avisos, la magia) se prepara ya: si no, el tirón sería al salir. Menos los muñecos tapados por su cuerpo.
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
// Y con Xemini a la vista: montar sus programas no basta, y la primera vez que se dibujaba, al salir, el juego se paraba más de un segundo.
const suyas: THREE.Object3D[] = [];
latigadora.figura.traverse((o) => { if (o.frustumCulled) suyas.push(o); });
const seVeia = latigadora.figura.visible;
latigadora.figura.visible = true;
for (const o of suyas) o.frustumCulled = false;
for (let i = 0; i < 2; i++) {
  empezarA('Preparando el reflejo');
  camara.actualizar(jugador.grupo.position, 0, undefined, undefined, jugador.marcha);
  seguir(jugador.grupo.position, camara.camara);
  renderer.render(escena, camara.camara);
  await (renderer.backend as { device?: GPUDevice }).device?.queue.onSubmittedWorkDone();
}
latigadora.figura.visible = seVeia;
for (const o of suyas) o.frustumCulled = true;
paso('reflejo');

// En las pruebas no hace falta.
if (!(window as { sinIntro?: boolean }).sinIntro) intro.preparar();

const reloj = new THREE.Timer();
/** A qué altura está el suelo que pisa: ahí rebotan las chispas. */
let suelo = 0;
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
  // La entrada, en lugar del juego: con la portada puesta, quieta en su primer plano.
  if (intro.activa && !ajustes.abierto) {
    intro.fotograma(portada.abierta ? 1e-4 : dt);
    moverTormenta(dt, false);
    seguir(jugador.grupo.position, camara.camara);
    ladridos.actualizar(camara.camara);
    efectos.actualizar(camara.camara, dt, 0);
    // Lo que se enciende solo jugando se queda apagado.
    magia.actualizar(dt, dt);
    fuego.dibujar(camara.camara, dt, undefined, 0);
    fijado.dibujar(camara.camara);
    if (!portada.abierta) musica.poner(intro.suena ? 'paseo' : 'nada', false);
    return dibujar();
  }
  if (portada.abierta) {
    camara.actualizar(jugador.grupo.position, 0, undefined, undefined, jugador.marcha);
    efectos.actualizar(camara.camara, 0);
    marcador.actualizar();
  }
  if (ajustes.abierto) {
    if (repintar) dibujar();
    return void (repintar = false);
  }
  if (portada.abierta) return dibujar();
  if (vencida && latigadora.estado === 'fuera') sola += dt;
  musica.poner(jugador.vida <= 0 || (vencida && sola < SILENCIO) ? 'nada' : (!vencida && latigadora.peleando && !camara.enPlano(latigadora.centro)) || patrulla.peleando ? 'pelea' : 'paseo', latigadora.habla > 0);
  // Su nombre, el consejo y su barra: cuando acaba de presentarse y la cámara vuelve a él.
  if (!latigadora.rotulada && !vencida && latigadora.peleando && !camara.enPlano(latigadora.centro)) {
    latigadora.rotulada = true;
    marcador.presentar();
  }
  // Al impactar, los personajes se congelan un instante; la cámara y las chispas, no.
  const { paso, pasoEnemigos } = combate.tiempos(dt);
  if (leerFijar()) fijado.alternar();
  const toque = leerToque();
  if (toque) fijado.tocar(toque, camara.camara);
  fijado.actualizar();
  jugador.fijado = fijado.objetivo;
  // Hasta que la cámara vuelve a él.
  jugador.atento = latigadora.presentandose || (!latigadora.rotulada && !vencida && camara.enPlano(latigadora.centro));
  jugador.actualizar(camara.giro, paso);
  document.body.classList.toggle('agachado', jugador.agachado);
  sofi.actualizar(paso);
  ladridos.actualizar(camara.camara);
  cuadrilla.actualizar(jugador.grupo.position, jugador.vida > 0, pasoEnemigos);
  jugador.vibrar(dt);
  cuadrilla.vibrar(dt);
  combate.actualizar(paso, pasoEnemigos, dt);
  rompibles?.actualizar(paso, camara.camara.position);
  cuadrilla.verFuego(fuego.bolas, jugador.grupo.position);
  fuego.avanzar(paso);
  disparos.actualizar(pasoEnemigos, paso, dt);
  seguir(jugador.grupo.position, camara.camara);
  estilo.actualizar(paso);
  latigadora.brillar(pasoEnemigos);
  patrulla.dibujar(camara.camara, pasoEnemigos);
  escuadra.actualizar(camara.camara, dt);
  moverTormenta(dt, golpeFinal > 0);
  renderer.toneMappingExposure = EXPOSICION * (1 + 0.9 * relampago.value);
  const quedaba = golpeFinal;
  golpeFinal = Math.max(0, golpeFinal - dt);
  const abre = GOLPE_FINAL - IMPACTO_FINAL;
  if (quedaba > abre && golpeFinal <= abre) camara.enfocar('final', jugador.grupo.position, latigadora.centro);
  if (quedaba > 0 && golpeFinal === 0) {
    jugador.posar();
    camara.enfocar('deshace', jugador.grupo.position, latigadora.centro);
  }
  if (latigadora.porDespedir > 0) camara.sostener();
  // Mientras él no se mueva, la cámara no se va de ella hasta que sus motas han subido.
  if (vencida && golpeFinal === 0 && jugador.contempla) {
    if (latigadora.deshacer.cuanto > 0) jugador.cerrarPuño();
    if (sola < ESTELAS && camara.enPlano(latigadora.centro)) camara.aguantar();
  }
  magia.actualizar(paso, dt);
  camara.tiron = magia.tiron;
  camara.actualizar(jugador.grupo.position, dt, fijado.objetivo?.grupo.position, fijado.objetivo ? undefined : fijado.cercano()?.grupo.position, jugador.marcha);
  for (const e of enemigos) e.marcado = e === jugador.rematable;
  for (const e of enemigos) e.despejar(camara.camara.position, camara.enPlano(e.grupo.position) || camara.enPlano(latigadora.centro) ? 0.7 : undefined);
  ella.actualizar(dt);
  cuadrilla.voces.actualizar(camara.camara, dt);
  if (jugador.enSuelo) suelo = jugador.grupo.position.y;
  efectos.actualizar(camara.camara, dt * combate.ritmo, suelo);
  fuego.dibujar(camara.camara, dt, jugador.fuegoEnMano > 0 ? jugador.palma(palma) : undefined, jugador.fuegoEnMano);
  fijado.dibujar(camara.camara);
  efectoEsquiva.actualizar(camara.camara, dt, jugador.grupo.position);
  marcador.empujar(combate.choque.rival && combate.choque.largo ? combate.choque.fuerza : jugador.estado === 'atado' ? latigadora.forcejeo : undefined);
  marcador.actualizar();
  subtitulos.dibujar(camara.camara, dt, camara.enPlano(latigadora.centro));
  dibujar();
});
// Con un par de fotogramas ya dibujados, se abre.
setTimeout(() => {
  portada.lista = true;
  contarPor(() => `${portada.abierta ? 'portada' : ajustes.abierto ? 'ajustes' : cuadrilla.paseando ? 'paseo' : 'pelea'} · él ${jugador.estado} ${Math.round(jugador.vida)} · ${enemigos.filter((e) => e.estado !== 'fuera').map((e) => `${e.clase} ${e.estado}`).join(', ')}`);
  abrir();
  musica.cargar();
  localStorage.removeItem(A_MEDIAS);
}, 150);

// Solo en desarrollo: permite comprobar el juego desde la consola y las pruebas.
if (import.meta.env.DEV) Object.assign(window, { juego: { jugador, sofi, ladridos, camara, renderer, cuadrilla, enemigos, fijado, combate, efectos, estilo, ella, marcador, musica, magia, fuego, disparos, seguir, escena, rompibles } });
