import * as THREE from 'three/webgpu';
import { CamaraOrbital } from './camara';
import { Combate } from './combate';
import { Efectos } from './efectos';
import { Enemigo } from './enemigo';
import { iniciarEntrada } from './entrada';
import { bloques, crearEscena, limites } from './escena';
import { Jugador } from './jugador';

const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
iniciarEntrada(renderer.domElement);
await renderer.init();

const escena = crearEscena();
const fijos = [...bloques, ...limites];
const enemigo = new Enemigo(fijos, 0, -5);
escena.add(enemigo.grupo);

const solidos = [...fijos, enemigo.cuerpo];
const jugador = new Jugador(solidos, [enemigo]);
jugador.grupo.rotation.y = Math.PI;
escena.add(jugador.grupo);
const camara = new CamaraOrbital(solidos);
const efectos = new Efectos(escena, [enemigo]);
const combate = new Combate(jugador, [enemigo], efectos);

function ajustarTamano() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camara.ajustarTamano(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', ajustarTamano);
ajustarTamano();

// Solo en desarrollo: permite comprobar el juego desde la consola y las pruebas.
if (import.meta.env.DEV) Object.assign(window, { juego: { jugador, camara, renderer, enemigo, combate, efectos, escena } });

const reloj = new THREE.Timer();
renderer.setAnimationLoop(() => {
  reloj.update();
  // Tope para que una pausa larga (pestaña oculta) no provoque un salto.
  const dt = Math.min(reloj.getDelta(), 0.1);
  // Al impactar, los personajes se congelan un instante; la cámara y las chispas, no.
  const paso = Math.max(0, dt - combate.pausa);
  combate.pausa = Math.max(0, combate.pausa - dt);
  jugador.actualizar(camara.giro, paso);
  enemigo.actualizar(jugador.grupo.position, paso);
  enemigo.vibrar(dt);
  combate.actualizar(paso);
  camara.actualizar(jugador.grupo.position, dt);
  efectos.actualizar(camara.camara, dt);
  renderer.render(escena, camara.camara);
});
