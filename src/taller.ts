/** El taller: una página aparte (taller.html, solo en desarrollo) para ver y grabar las animaciones de un personaje, fuera del juego. */
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Chica, montarChica } from './chica';
import { type Claves, GESTOS_CHICA, type GestoChica } from './gestos-chica';

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
await renderer.init();

const escena = new THREE.Scene();
const FONDO = 0x8e8d93;
escena.background = new THREE.Color(FONDO);
escena.fog = new THREE.Fog(FONDO, 9, 22);
escena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.42;
const suelo = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6b6a6e, roughness: 0.85 }));
suelo.receiveShadow = true;
const rejilla = new THREE.GridHelper(80, 80, 0x5f5e66, 0x6b6a71);
rejilla.position.y = 0.002;
escena.add(suelo, rejilla);
const sol = new THREE.DirectionalLight(0xfff1e2, 3.4);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
sol.shadow.bias = -0.0005;
sol.shadow.normalBias = 0.02;
const azules = [-1, 1].map((x) => {
  const l = new THREE.DirectionalLight(0x2f6bff, 3.2);
  l.position.set(x * 3, 2, -3);
  return l;
});
const foco = new THREE.Object3D();
escena.add(sol, foco, ...azules);
sol.target = foco;
for (const l of azules) l.target = foco;

const camara = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
camara.layers.enableAll();
camara.position.set(-2.2, 1.7, 5);
const orbita = new OrbitControls(camara, renderer.domElement);
orbita.target.set(0, 0.95, 0);

const chica = new Chica(await montarChica(await (await fetch(`${import.meta.env.BASE_URL}modelos/chica.glb`)).arrayBuffer()));
escena.add(chica, chica.latigo);

let cual: GestoChica = 'espera';
let t = 0;
/** De dónde salió este gesto: lo que avanza y gira se cuenta desde aquí. */
const base = new THREE.Vector3();
let rumbo = 0;
const arriba = new THREE.Vector3(0, 1, 0);

/** A quien agarra: un maniquí, que se deja traer. Solo sale en ese gesto. */
const maniqui = new THREE.Group();
{
  const tela = new THREE.MeshStandardMaterial({ color: 0x8d8f94, roughness: 0.8 });
  const parte = (g: THREE.BufferGeometry, y: number, x = 0) => {
    const m = new THREE.Mesh(g, tela);
    m.position.set(x, y, 0);
    m.castShadow = true;
    maniqui.add(m);
  };
  parte(new THREE.CapsuleGeometry(0.18, 0.42, 6, 20), 1.2);
  parte(new THREE.SphereGeometry(0.115, 20, 14), 1.72);
  for (const x of [-0.1, 0.1]) parte(new THREE.CapsuleGeometry(0.075, 0.75, 6, 14), 0.46, x);
  escena.add(maniqui);
}

function poner(nombre: GestoChica) {
  cual = nombre;
  t = 0;
  base.set(0, 0, 0);
  rumbo = 0;
  chica.parar();
  paso(0);
  for (const b of document.querySelectorAll('button')) b.classList.toggle('puesto', b.textContent === nombre);
}

let antesLejos = 2.7;

function paso(dt: number) {
  const gesto: Claves = GESTOS_CHICA[cual];
  t += dt;
  if (gesto.rapidez) base.z += gesto.rapidez * dt;
  else if (!gesto.bucle && t > gesto.dura + 0.6) t = 0;
  chica.posar(gesto, t);
  const [x, z, gira] = chica.pose.va;
  // Gira sobre la cadera, no sobre el sitio del que salió.
  const eje = new THREE.Vector3(chica.pose.cad[0], 0, chica.pose.cad[2]);
  chica.rotation.y = rumbo + gira;
  chica.position.copy(eje).sub(eje.clone().applyAxisAngle(arriba, gira)).add(new THREE.Vector3(x, 0, z)).applyAxisAngle(arriba, rumbo).add(base);
  chica.updateMatrixWorld(true);
  maniqui.visible = cual === 'agarre';
  maniqui.position.set(0, 0, chica.pose.coge[1]);
  // Traído, se vence hacia ella; con la patada, hacia atrás.
  const va = dt > 0 ? (chica.pose.coge[1] - antesLejos) / dt : 0;
  antesLejos = chica.pose.coge[1];
  maniqui.rotation.x = THREE.MathUtils.damp(maniqui.rotation.x, THREE.MathUtils.clamp(va * 0.07, -0.35, 0.35), 14, dt);
  chica.latigo.presa.sitio.set(0, 1.12, 0).applyEuler(maniqui.rotation).add(maniqui.position);
  chica.colocar(dt);
  chica.updateMatrixWorld(true);
  foco.position.copy(chica.position);
  foco.updateMatrixWorld();
  sol.position.copy(chica.position).add(new THREE.Vector3(-2.4, 4.6, 3.6));
  azules.forEach((l, i) => l.position.copy(chica.position).add(new THREE.Vector3(i ? 3 : -3, 0.25, -3)));
}

/** Para grabar: la cámara, a esos grados y a esa distancia de ella. */
function mirar(grados: number, lejos: number, alto = 1.25, centro = 0.95, sigue = true, delante = 0) {
  const p = sigue ? chica.cadera(new THREE.Vector3()) : new THREE.Vector3();
  p.z += delante;
  const a = THREE.MathUtils.degToRad(grados);
  camara.position.set(p.x + Math.sin(a) * lejos, alto, p.z + Math.cos(a) * lejos);
  camara.lookAt(p.x, centro, p.z);
}

const ajustar = () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camara.aspect = window.innerWidth / window.innerHeight;
  camara.updateProjectionMatrix();
};
window.addEventListener('resize', ajustar);
ajustar();
document.querySelector('#menu')!.append(...Object.keys(GESTOS_CHICA).map((n) => Object.assign(document.createElement('button'), { textContent: n, onclick: () => poner(n as GestoChica) })));
poner('espera');

let mano = false;
let antes = performance.now();
renderer.setAnimationLoop(() => {
  if (mano) return;
  const ahora = performance.now();
  const z = chica.position.z;
  paso(Math.min(0.05, (ahora - antes) / 1000));
  antes = ahora;
  camara.position.z += chica.position.z - z;
  orbita.target.z = chica.position.z;
  orbita.update();
  renderer.render(escena, camara);
});
Object.assign(window, { taller: { chica, camara, escena, renderer, poner, paso, mirar, gestos: GESTOS_CHICA, pintar: () => renderer.render(escena, camara), aMano: () => (mano = true) } });
