import * as THREE from 'three/webgpu';
import { CamaraOrbital } from './camara';
import { Combate } from './combate';
import { Efectos } from './efectos';
import { Cuadrilla } from './cuadrilla';
import { Estilo } from './estilo';
import { Fijado } from './fijar';
import * as sonido from './sonido';
import { iniciarEntrada, leerFijar, leerToque } from './entrada';
import { bloques, crearEscena, limites } from './escena';
import { Jugador } from './jugador';
import { EfectoMagia } from './magia';
import { Marcador } from './marcador';

const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
iniciarEntrada(renderer.domElement);
await renderer.init();

const escena = crearEscena();
const fijos = [...bloques, ...limites];
const cuadrilla = new Cuadrilla(fijos);
const { enemigos } = cuadrilla;
for (const { grupo } of enemigos) escena.add(grupo);

const solidos = [...fijos, ...enemigos.map((e) => e.cuerpo)];
const jugador = new Jugador(solidos, enemigos);
jugador.grupo.rotation.y = Math.PI;
escena.add(jugador.grupo);
const camara = new CamaraOrbital(solidos);
const efectos = new Efectos(escena, enemigos);
const estilo = new Estilo();
const marcador = new Marcador(jugador, cuadrilla, estilo, () => {
  jugador.reiniciar();
  estilo.reiniciar();
  camara.giro = 0;
  cuadrilla.reiniciar(jugador.grupo.position);
});
const combate = new Combate(jugador, enemigos, efectos, estilo);
combate.alEsquivarPerfecto = () => marcador.anunciar('¡Esquiva perfecta!', '', 900);
/** Vida que se recupera al superar una oleada. */
const DESCANSO = 20;
cuadrilla.alEmpezar = (oleada) => marcador.oleada(oleada);
cuadrilla.alVencer = () => jugador.curar(DESCANSO);
cuadrilla.reiniciar(jugador.grupo.position);
const magia = new EfectoMagia(escena, jugador.cuerpo);
jugador.alSalir = () => {
  magia.salir();
  sonido.magiaSale();
};
jugador.alLlegar = () => {
  magia.llegar();
  sonido.magiaLlega();
};
const fijado = new Fijado(jugador.grupo, enemigos);
camara.alCambiar = (lado) => fijado.cambiar(lado, camara.giro);

function ajustarTamano() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camara.ajustarTamano(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', ajustarTamano);
ajustarTamano();

// Solo en desarrollo: permite comprobar el juego desde la consola y las pruebas.
if (import.meta.env.DEV) Object.assign(window, { juego: { jugador, camara, renderer, cuadrilla, enemigos, fijado, combate, efectos, estilo, marcador, magia, escena } });

/** A qué velocidad van los enemigos tras una esquiva perfecta. */
const LENTITUD = 0.22;
const reloj = new THREE.Timer();
renderer.setAnimationLoop(() => {
  reloj.update();
  // Tope para que una pausa larga (pestaña oculta) no provoque un salto.
  const dt = Math.min(reloj.getDelta(), 0.1);
  // Al impactar, los personajes se congelan un instante; la cámara y las chispas, no.
  const paso = Math.max(0, dt - combate.pausa);
  combate.pausa = Math.max(0, combate.pausa - dt);
  combate.lento = Math.max(0, combate.lento - dt);
  const pasoEnemigos = combate.lento > 0 ? paso * LENTITUD : paso;
  if (leerFijar()) fijado.alternar(camara.giro);
  const toque = leerToque();
  if (toque) fijado.tocar(toque, camara.camara);
  fijado.actualizar();
  jugador.fijado = fijado.objetivo;
  jugador.actualizar(camara.giro, paso);
  cuadrilla.actualizar(jugador.grupo.position, jugador.vida > 0, pasoEnemigos);
  jugador.vibrar(dt);
  cuadrilla.vibrar(dt);
  combate.actualizar(paso, pasoEnemigos);
  estilo.actualizar(paso);
  magia.actualizar(paso, dt);
  camara.tiron = magia.tiron;
  efectos.frenar(combate.lento > 0);
  camara.actualizar(jugador.grupo.position, dt, fijado.objetivo?.grupo.position);
  efectos.actualizar(camara.camara, dt);
  fijado.dibujar(camara.camara);
  marcador.actualizar();
  renderer.render(escena, camara.camara);
});
