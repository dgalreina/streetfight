/**
 * La ciudad de noche (la eligió el 29-12-2026: referencias/escenario/2-nouveau-toque.png). De momento, solo está acabado el
 * trozo de la salida; el recorrido y los escondites son los de siempre (calle.ts y obstaculos.ts). La luz de la calle va ya apuntada en cada punto;
 * solo los personajes llevan luces de verdad.
 */
import * as THREE from 'three/webgpu';
import { ACERA, enCalle, LARGO, mitad } from './calle';
import { CALIDAD, EN_REFLEJO, ligera } from './ciudad/calidad';
import { cambiarTanda, ladoDerecho, ladoIzquierdo, bloque } from './ciudad/fachadas';
import { LARGO_TRAMO } from './ciudad/medidas';
import { abrirCielo, crearHalos, crearLluvia, crearTren, crearVapor, materialTren, moverTren, torres, viaducto } from './ciudad/fondo';
import { crearMateriales } from './ciudad/materiales';
import { arbol, banco, bolardo, en, formasBrotes, jardinera, macetero } from './ciudad/mobiliario';
import { Focos, Obra } from './ciudad/obra';
import { farola } from './ciudad/rico';
import { crearSuelo } from './ciudad/suelo';
import { alcantarilla, caidas, guirnalda, papelera, velador } from './ciudad/vida';
import { bloques } from './obstaculos';

/** Dónde empieza el trozo acabado, en metros del recorrido. */
const EMPIEZA = 1;
const PASO_SOL = 4;

/** La curva, apuntada cada cuarto de metro: preguntarla de nuevo para cada punto tardaba segundos. */
const TRECHO = 0.25;
const cortes = new Map<number, { x: number; z: number; lx: number; lz: number; m: number }>();
function corte(i: number) {
  let c = cortes.get(i);
  if (!c) {
    const s = i * TRECHO;
    const [p, q] = [enCalle(s, 0), enCalle(s, 1)];
    cortes.set(i, (c = { ...p, lx: q.x - p.x, lz: q.z - p.z, m: mitad(s) }));
  }
  return c;
}

/** Dibuja derecho y dobla con la calle: `u` avanza a la derecha según se mira la fachada. */
function porLaCalle(obra: Obra, desde: number, lado: 1 | -1) {
  obra.marco = (u, y, d, sale) => {
    const s = (lado < 0 ? desde + u : desde + LARGO_TRAMO - u) / TRECHO;
    const i = Math.floor(s);
    const [a, b, k] = [corte(i), corte(i + 1), s - i];
    const l = lado * (a.m + (b.m - a.m) * k - d);
    return sale.set(a.x + (b.x - a.x) * k + (a.lx + (b.lx - a.lx) * k) * l, y, a.z + (b.z - a.z) * k + (a.lz + (b.lz - a.lz) * k) * l);
  };
}
const derecho = (obra: Obra) => (obra.marco = (u, y, d, sale) => sale.set(u, y, d));

/** Hacia dónde mira algo puesto a un lado, de espaldas a la pared. */
function rumbo(s: number, lado: number) {
  const [a, b] = [enCalle(s, lado), enCalle(s, 0)];
  return Math.atan2(b.x - a.x, b.z - a.z);
}

export async function crearCiudad(renderer: THREE.WebGPURenderer) {
  const escena = new THREE.Scene();
  abrirCielo(escena);
  const obras: Obra[] = [];
  const obra = () => {
    const o = new Obra();
    obras.push(o);
    return o;
  };

  // El trozo, y el siguiente y el anterior con los lados cambiados. En la curva, sin torres encima: ahí se abre la vista.
  for (const tramo of [-1, 0, 1]) {
    for (const lado of [-1, 1] as const) {
      const o = obra();
      porLaCalle(o, EMPIEZA + tramo * LARGO_TRAMO, lado);
      cambiarTanda(tramo);
      (lado * (tramo ? -1 : 1) < 0 ? ladoIzquierdo : ladoDerecho)(o, tramo < 1);
    }
  }
  // El resto del circuito, por ahora en bruto.
  const resto = obra();
  for (const lado of [-1, 1] as const) {
    porLaCalle(resto, 0, lado);
    const fin = LARGO + EMPIEZA - LARGO_TRAMO;
    for (let s = EMPIEZA + 2 * LARGO_TRAMO, i = 0; s < fin - 1; i++) {
      const w = Math.min(9 + ((i * 37) % 7), fin - s);
      const u: [number, number] = lado < 0 ? [s, s + w] : [LARGO_TRAMO - s - w, LARGO_TRAMO - s];
      bloque(resto, u, [0, 14 + ((i * 53) % 26)], [-12, ((i * 7) % 3) * -0.2 - 0.02], (i * 31 + (lado + 1) * 9) % 97, 1.2, 0x2b313a);
      s += w;
    }
  }

  const muebles = obra();
  const poner = (s: number, lado: number, hacer: () => void, giro = 0) => {
    const { x, z } = enCalle(s, lado);
    en(muebles, x, Math.abs(lado) > mitad(s) - ACERA.ancho ? ACERA.alto : 0, z, rumbo(s, lado) + giro, hacer);
  };
  const M = 8; // Aquí la calle mide siempre lo mismo.
  for (const s of [6, 17.5, 29, 40.5, 52]) poner(s, M - 1.95, () => farola(muebles));
  for (const s of [-6, 23, 34.5, 46, 58]) poner(s, 1.95 - M, () => farola(muebles));
  for (const s of [3.4, 13.4, 15.2, 21, 31]) poner(s, 1.8 - M, () => bolardo(muebles));
  for (const s of [9, 14.5, 25, 32]) poner(s, M - 1.8, () => bolardo(muebles));
  poner(4.6, 1.25 - M, () => macetero(muebles, 0.95, 0.85, 3));
  poner(14.3, 0.95 - M, () => macetero(muebles, 0.6, 0.8, 4, 'mata'));
  poner(26.5, 1 - M, () => arbol(muebles, false, 11));
  poner(38, 1 - M, () => arbol(muebles, false, 14));
  poner(49, 1 - M, () => arbol(muebles, false, 15));
  poner(8.6, M - 0.95, () => arbol(muebles, true, 12));
  poner(11.4, M - 0.75, () => banco(muebles));
  poner(13.2, M - 0.75, () => macetero(muebles, 0.45, 0.62, 5, 'mata'));
  poner(21, M - 0.75, () => banco(muebles));
  poner(24.3, M - 0.95, () => arbol(muebles, false, 13));
  poner(35, M - 0.95, () => arbol(muebles, true, 17));
  poner(47, M - 0.95, () => arbol(muebles, false, 18));
  // Lo que da vida: la terraza de la pastelería, papeleras, tapas de alcantarilla y luces de lado a lado.
  poner(2.85, M - 1, () => velador(muebles, 5));
  poner(4.5, M - 0.95, () => velador(muebles, 6));
  for (const [s, lado] of [[15.7, M - 1.3], [12.3, 1.2 - M], [27.6, M - 1.4], [30.2, 1.3 - M]]) poner(s, lado, () => papelera(muebles));
  for (const [s, lado] of [[7, -1.7], [18, 2.3], [27, -0.9], [40, 1.6]]) poner(s, lado, () => alcantarilla(muebles));
  for (const [i, s] of [9, 14.5, 20, 25.5, 31].entries()) poner(s, 0.01, () => guirnalda(muebles, M, 8.4, 1.1, i % 2 ? 3 : -3));
  const [bordillo, rosas, ocres] = [ACERA.ancho, [0xe88ab0, 0xf3a8c4, 0xf8c6d8, 0xd66f98], [0x6a7a2c, 0x8a6a24, 0x4a6a2c, 0xa07a30]];
  poner(8.6, M - 0.95, () => caidas(muebles, rosas, 150, bordillo - 0.95, ACERA.alto, 21));
  poner(35, M - 0.95, () => caidas(muebles, rosas, 110, bordillo - 0.95, ACERA.alto, 22));
  poner(24.3, M - 0.95, () => caidas(muebles, ocres, 45, bordillo - 0.95, ACERA.alto, 23, 0.06));
  poner(26.5, 1 - M, () => caidas(muebles, ocres, 45, bordillo - 1, ACERA.alto, 24, 0.06));
  // Los escondites de siempre, hechos jardineras del mismo tamaño.
  bloques.forEach((b, i) => {
    const [w, f] = [b.x1 - b.x0, b.z1 - b.z0];
    en(muebles, (b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2, b.giro ?? 0, () => jardinera(muebles, w, b.y1 - b.y0, f, 40 + i, i >= 10));
  });

  // Después de las jardineras, que salen de los de siempre: main.ts monta el juego con todos.
  bloques.push(...obras.flatMap((o) => o.topes).map((b) => ({ ...b, tono: 0 })));

  const lejos = obra();
  derecho(lejos);
  torres(lejos);
  viaducto(lejos);

  const focos = new Focos(obras.flatMap((o) => o.focos));
  const materiales = await crearMateriales();
  const formas = formasBrotes();
  for (const o of obras) escena.add(...o.mallas(materiales, focos), ...o.mallasBrotes(formas, materiales.verde, focos));
  const sol = new THREE.DirectionalLight(0xbfd0ee, 1.5);
  const desde = new THREE.Vector3(5, 14, 7);
  sol.castShadow = true;
  sol.shadow.mapSize.setScalar(CALIDAD.sombra);
  sol.shadow.normalBias = 0.04;
  Object.assign(sol.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: -25, far: 60 });
  const suelo = await crearSuelo(focos, sol);
  escena.add(...suelo.mallas, suelo.espejo);
  if (ligera) {
    const [sitios, colores] = [[] as number[], [] as number[]];
    for (const o of obras) o.paraReflejo(focos, sitios, colores, o === lejos);
    const forma = new THREE.BufferGeometry();
    forma.setAttribute('position', new THREE.Float32BufferAttribute(sitios, 3));
    forma.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));
    const copia = new THREE.Mesh(forma, materiales.copia);
    copia.name = 'ciudad-reflejo';
    copia.layers.set(EN_REFLEJO);
    escena.add(copia);
    // La vidriera y las pantallas ya son sencillas: valen las mismas.
    escena.traverse((m) => m.name === 'ciudad-vista' && m.layers.enable(EN_REFLEJO));
  }
  const tren = crearTren(materialTren());
  escena.add(tren);

  // Lo que reflejan metales y cristales es la propia calle, vista desde su centro.
  const centro = enCalle(EMPIEZA + 13, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  for (const m of suelo.mallas) m.visible = false;
  escena.environment = pmrem.fromScene(escena, 0.01, 0.1, 400, { position: new THREE.Vector3(centro.x, 5, centro.z) }).texture;
  escena.environmentIntensity = 1.15;
  for (const m of suelo.mallas) m.visible = true;
  pmrem.dispose();

  const rejillas = [[19, -5.35], [33, 5.35], [44, -5.35]].map(([s, lado]) => {
    const { x, z } = enCalle(s, lado);
    return new THREE.Vector3(x, 0.05, z);
  });
  escena.add(crearVapor(rejillas), crearLluvia(), crearHalos(focos.todos));

  // Las luces de los personajes: una con sombra, un contraluz que sigue a la cámara y las farolas que tengan más cerca.
  const contra = new THREE.DirectionalLight(0x9fc4ff, 2.2);
  escena.add(sol, sol.target, contra, contra.target, new THREE.HemisphereLight(0x8ea6cc, 0x4a3a2c, 0.55));
  const farolas = focos.todos.filter((f) => f.fuerza > 20);
  const cercanas = Array.from({ length: CALIDAD.luces }, () => new THREE.PointLight(0xffc080, 0, 14, 1.6));
  escena.add(...cercanas);

  const cerca = (n: number) => Math.round(n / PASO_SOL) * PASO_SOL;
  const mira = new THREE.Vector3();
  const seguir = (p: THREE.Vector3, camara?: THREE.Camera) => {
    sol.target.position.set(cerca(p.x), 0, cerca(p.z));
    sol.position.copy(sol.target.position).add(desde);
    const orden = farolas.map((f) => ({ f, d: f.sitio.distanceTo(p) })).sort((a, b) => a.d - b.d);
    const tope = orden[cercanas.length]?.d ?? 30;
    cercanas.forEach((l, i) => {
      const { f, d } = orden[i];
      l.position.copy(f.sitio);
      // Se apaga según se acerca al relevo: al cambiar de farola no hay salto.
      l.intensity = 26 * Math.min(1, Math.max(0, (tope - d) / 4));
    });
    if (camara) {
      camara.getWorldDirection(mira).setY(0).normalize();
      contra.target.position.copy(p);
      contra.position.copy(p).addScaledVector(mira, 8).add(new THREE.Vector3(mira.z * 4, 6, -mira.x * 4));
    }
    moverTren(tren, performance.now() / 1000);
  };
  if (import.meta.env.DEV) console.info('ciudad', ligera ? 'ligera' : 'alta', focos.todos.length, 'focos');
  return { escena, seguir };
}
