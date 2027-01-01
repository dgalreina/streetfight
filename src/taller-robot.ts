/** El taller del soldado robot (taller.html?robot, solo en desarrollo): verlo moverse, un botón por movimiento, y romperlo pieza a pieza. `?robot=5`, cinco a la vez; `?noche`, con la luz de la ciudad. */
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { abrirCon } from './modelos';
import { MIEMBROS, PLACAS, type Pieza, type Robot, ROBOT, montarRobot } from './robot';
import { Chisporroteo } from './chispas';
import { GESTOS_ROBOT, type NombreGesto, NOMBRES } from './gestos-robot';
import { Soldado } from './soldado';
import { Tiros } from './tiros';

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
await renderer.init();
abrirCon(renderer);

const pedido = new URLSearchParams(location.search);
const noche = pedido.has('noche');
const escena = new THREE.Scene();
const FONDO = noche ? 0x0a0d14 : 0xa9a9ab;
escena.background = new THREE.Color(FONDO);
escena.fog = new THREE.Fog(FONDO, 12, 30);
escena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
escena.environmentIntensity = noche ? 0.16 : 0.62;
const suelo = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: noche ? 0x15171c : 0x77777a, roughness: noche ? 0.35 : 0.9 }));
suelo.receiveShadow = true;
escena.add(suelo);
const sol = new THREE.DirectionalLight(noche ? 0xbfd0ee : 0xfff6ec, noche ? 2.4 : 2.1);
sol.position.set(-2.6, 5.2, 4.2);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.015;
// De noche, los colores de la luz de la ciudad (src/ciudad.ts).
const contra = new THREE.DirectionalLight(noche ? 0x9fc4ff : 0xdfe8ff, noche ? 2.2 : 1.1);
contra.position.set(3, 2.6, -3.5);
escena.add(sol, contra);

const camara = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
camara.position.set(-2, 1.5, 4.6);
const orbita = new OrbitControls(camara, renderer.domElement);
orbita.target.set(0, 0.95, 0);
// En vertical, los botones van abajo: el robot, más arriba.
if (window.innerHeight > window.innerWidth) {
  orbita.target.y = 0.55;
  camara.position.set(-2.6, 1.5, 6);
}

const modelo = await montarRobot(await (await fetch(`${import.meta.env.BASE_URL}${ROBOT}`)).arrayBuffer());
const cuantos = Number(pedido.get('robot') || 1);
const chispas = new Chisporroteo();
const tiros = new Tiros((sitio, rumbo) => chispas.estallar(sitio, rumbo.clone().negate().setY(0.6), 0.05));
escena.add(chispas, tiros);
const soldados = Array.from({ length: cuantos }, () => new Soldado(modelo));
const robots = soldados.map((s, i) => {
  const r = s.robot;
  s.clavado = true;
  s.alTirar = (boca, rumbo) => tiros.tirar(boca, rumbo, 14);
  s.alChispa = (sitio, rumbo, k) => chispas.estallar(sitio, rumbo, k);
  r.position.set((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.1, 0, -Math.ceil(i / 2) * 0.9);
  escena.add(r, r.sueltos);
  return r;
});

/** Como de un tajo: sale hacia fuera del cuerpo, algo hacia arriba y girando. */
function golpear(r: Robot, pieza: Pieza, fuerza = 1) {
  const h = r.huesos.get(pieza)!;
  const p = h.getWorldPosition(new THREE.Vector3());
  const c = r.huesos.get('pecho')!.getWorldPosition(new THREE.Vector3());
  const va = p.sub(c).setY(0);
  if (va.lengthSq() < 0.001) va.set(0, 0, 1);
  const azar = () => Math.random() - 0.5;
  const placa = pieza.startsWith('placa');
  va.normalize().multiplyScalar((placa ? 2.4 : 1.3) * fuerza).add(new THREE.Vector3(azar(), (placa ? 2.2 : 1.1) * fuerza, azar()));
  return r.romper(pieza, va, new THREE.Vector3(azar(), azar(), azar()).multiplyScalar((placa ? 16 : 5) * fuerza));
}

const ajustar = () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camara.aspect = window.innerWidth / window.innerHeight;
  camara.updateProjectionMatrix();
};
window.addEventListener('resize', ajustar);
ajustar();

/** Agacharse y levantar un pie: para ver que la pata, con su tramo de más, se dobla bien. */
function encoger(r: Robot, baja: number, levanta = 0) {
  const pies = (['i', 'd'] as const).map((l) => [l, r.sitio(`pie_${l}`, new THREE.Vector3())] as const);
  r.huesos.get('pelvis')!.position.y -= baja;
  for (const [l, p] of pies) {
    if (l === 'd') p.add(new THREE.Vector3(0, levanta, levanta * 1.2));
    r.pisar(l, p, l === 'i' ? 0.17 : -0.17, l === 'd' ? levanta : 0);
  }
}

const menu = document.querySelector('#menu')!;
const boton = (nombre: string, al: () => void) => menu.append(Object.assign(document.createElement('button'), { textContent: nombre, onclick: al }));
const todos = (al: (r: Robot) => void) => () => robots.forEach(al);
const a = (nombre: string, al: (s: Soldado) => void) => boton(nombre, () => soldados.forEach(al));
a('entero', (s) => s.reponer());
// Los que rompen algo, siempre desde entero.
for (const [n, texto] of Object.entries(NOMBRES) as [NombreGesto, string][])
  a(texto, (s) => {
    if ('sucesos' in GESTOS_ROBOT[n] || PLACAS.some((p) => !s.robot.tiene(p)) || MIEMBROS.some((p) => !s.robot.tiene(p))) s.reponer();
    s.hacer(n);
    parado = false;
  });
let parado = false;
boton('sin placas', todos((r) => PLACAS.forEach((p) => golpear(r, p))));
boton('a trozos', todos((r) => [...PLACAS, ...MIEMBROS].forEach((p) => golpear(r, p))));
boton('agachado', todos((r) => ((parado = true), r.recomponer(), encoger(r, 0.3))));
boton('da un paso', todos((r) => ((parado = true), r.recomponer(), encoger(r, 0.06, 0.22))));
for (const p of [...MIEMBROS, 'metralleta', ...PLACAS] as Pieza[]) boton(p.replace('placa_', '').replace('_', ' '), () => golpear(robots[0], p));

/** Todo lo que se mueve. Lo que no va en bucle vuelve a empezar solo. */
function mover(dt: number) {
  for (const s of soldados) {
    if (parado) s.robot.caer(dt);
    else {
      s.actualizar(dt);
      const g = GESTOS_ROBOT[s.gesto];
      if (!repite || 'bucle' in g || s.tiempo < g.dura + 1.2) continue;
      const n = s.gesto;
      s.reponer();
      s.hacer(n);
    }
  }
  camara.updateMatrixWorld();
  chispas.actualizar(camara, dt, 0);
  tiros.actualizar(camara, dt);
}

let repite = true;
let mano = false;
let antes = performance.now();
renderer.setAnimationLoop(() => {
  if (mano) return;
  const ahora = performance.now();
  mover(Math.min(0.05, (ahora - antes) / 1000));
  antes = ahora;
  orbita.update();
  renderer.render(escena, camara);
});
Object.assign(window, { taller: { THREE, robots, soldados, mover, modelo, camara, escena, renderer, sol, golpear, encoger, pintar: () => renderer.render(escena, camara), aMano: () => ((mano = true), (repite = false)) } });
