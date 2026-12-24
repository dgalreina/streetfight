import * as THREE from 'three/webgpu';
import { CamaraOrbital } from './camara';
import type { Bloque } from './colisiones';
import { iniciarEntrada } from './entrada';
import { bloques, crearEscena, limites } from './escena';
import { Jugador } from './jugador';
import { Muneco } from './muneco';

const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
iniciarEntrada(renderer.domElement);
await renderer.init();

const escena = crearEscena();
// El enemigo, de momento, solo ocupa su sitio.
const enemigo = new Muneco(0x3f5f8a);
enemigo.grupo.position.set(0, 0, -5);
escena.add(enemigo.grupo);
const cuerpo: Bloque = { x0: -0.3, x1: 0.3, y0: 0, y1: 1.8, z0: -5.3, z1: -4.7, dejaVer: true };

const solidos = [...bloques, ...limites, cuerpo];
const jugador = new Jugador(solidos);
jugador.grupo.rotation.y = Math.PI;
escena.add(jugador.grupo);
const camara = new CamaraOrbital(solidos);

function ajustarTamano() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camara.ajustarTamano(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', ajustarTamano);
ajustarTamano();

// Solo en desarrollo: permite comprobar el juego desde la consola y las pruebas.
if (import.meta.env.DEV) Object.assign(window, { juego: { jugador, camara, renderer, enemigo } });

const reloj = new THREE.Timer();
renderer.setAnimationLoop(() => {
  reloj.update();
  // Tope para que una pausa larga (pestaña oculta) no provoque un salto.
  const dt = Math.min(reloj.getDelta(), 0.1);
  jugador.actualizar(camara.giro, dt);
  enemigo.animar(dt);
  camara.actualizar(jugador.grupo.position, dt);
  renderer.render(escena, camara.camara);
});
