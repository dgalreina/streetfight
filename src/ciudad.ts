/**
 * La ciudad de noche (la eligió el 29-12-2026: referencias/escenario/2-nouveau-toque.png). El primer trozo está copiado de las
 * láminas pieza a pieza; el resto lo reparte edificios.ts, sin repetir tienda ni casa. El recorrido y los escondites son los de siempre (calle.ts y obstaculos.ts). La luz de la calle va ya apuntada en cada punto;
 * solo los personajes llevan luces de verdad.
 */
import * as THREE from 'three/webgpu';
import { ACERA, enCalle, LARGO, libreHastaPared, mitad, tramo } from './calle';
import { CALIDAD, EN_REFLEJO, ligera } from './ciudad/calidad';
import { PRIMER_TRAMO, PRIMERAS, TRAS_SOFI, urbanista } from './ciudad/edificios';
import { encima, ladoDerecho, ladoIzquierdo } from './ciudad/fachadas';
import { LARGO_TRAMO } from './ciudad/medidas';
import { abrirCielo, crearHalos, crearLluvia, crearTren, crearVapor, materialTren, moverTren, torres, viaducto } from './ciudad/fondo';
import { crearMateriales } from './ciudad/materiales';
import { arbol, banco, bolardo, en, formasBrotes, jardinera, macetero } from './ciudad/mobiliario';
import { dado, Focos, Obra } from './ciudad/obra';
import { estrado, monumento, quiosco } from './ciudad/plazas';
import { farola } from './ciudad/rico';
import { crearRompibles } from './ciudad/rompibles';
import { crearSuelo } from './ciudad/suelo';
import { alcantarilla, caidas, guirnalda, papelera, velador } from './ciudad/vida';
import { prestar } from './destello';
import { relampago } from './ciudad/tormenta';
import { bloques, TONOS } from './obstaculos';

/** Lo que se rompe (rompibles.ts) está hecho pero guardado: el usuario aún duda (31-12-2026). Con `?rompibles` se ve. */
const CON_ROMPIBLES = new URLSearchParams(location.search).has('rompibles');

/** Dónde empieza el trozo acabado, en metros del recorrido. */
const EMPIEZA = 1;
const PASO_SOL = 4;
/** La casa de la izquierda que lleva encima la torre del lirio: la que queda en medio del primer plano de la entrada. */
const PRINCIPAL = 2;
const BRUMA = new THREE.Color(0.3, 0.36, 0.44);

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
function porLaCalle(obra: Obra, desde: number, lado: 1 | -1, ancho = LARGO_TRAMO) {
  obra.marco = (u, y, d, sale) => {
    const s = (lado < 0 ? desde + u : desde + ancho - u) / TRECHO;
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

/** Cada pieza de calle con los sitios desde donde se la reconoce: solo se dibuja si se alcanza a ver alguno. */
interface Trozo {
  obra: Obra;
  s: number;
  sitios: { x: number; z: number }[];
}

/** Deja que la pantalla de carga se mueva mientras se construye. */
let descanso = 0;
const respira = async () => {
  if (performance.now() - descanso < 60) return;
  await new Promise((r) => setTimeout(r));
  descanso = performance.now();
};

/**
 * Pasa la malla a la gráfica ya, y suelta la copia que se quedaba aquí. El 30-12-2026 el iPhone cerraba el juego al abrirlo:
 * con las copias de toda la calle a la vez, no le llegaba la memoria.
 */
function entregar(malla: THREE.Object3D, renderer: THREE.WebGPURenderer) {
  if (!(malla instanceof THREE.Mesh) || malla instanceof THREE.InstancedMesh) return;
  const forma = malla.geometry as THREE.BufferGeometry;
  forma.computeBoundingSphere();
  forma.computeBoundingBox();
  const { _attributes: grafica } = renderer as unknown as { _attributes: { update(a: THREE.BufferAttribute, tipo: number): void } };
  const [PUNTOS, ORDEN] = [1, 2]; // AttributeType, de Three.js.
  const suelta = (a: THREE.BufferAttribute, tipo: number) => {
    grafica.update(a, tipo);
    a.array = a.array.slice(0, 0) as THREE.TypedArray;
  };
  for (const a of Object.values(forma.attributes)) suelta(a as THREE.BufferAttribute, PUNTOS);
  if (forma.index) suelta(forma.index, ORDEN);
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
  const trozos: Trozo[] = [];
  const trozo = (de: number, a: number, lados: readonly number[]) => {
    const o = obra();
    const sitios = Array.from({ length: Math.ceil((a - de) / 3) + 1 }, (_, i, s = Math.min(a, de + i * 3)) => lados.map((l) => enCalle(s, l * (mitad(s) - 0.4)))).flat();
    trozos.push({ obra: o, s: (de + a) / 2, sitios });
    return o;
  };

  // El primer trozo, el de las láminas.
  for (const lado of [-1, 1] as const) {
    const o = trozo(EMPIEZA, EMPIEZA + LARGO_TRAMO, [lado]);
    porLaCalle(o, EMPIEZA, lado);
    (lado < 0 ? ladoIzquierdo : ladoDerecho)(o);
  }
  // Y todos los demás, edificio a edificio. Las torres de encima van aparte: se ven por encima de los tejados desde cualquier sitio.
  const pide = urbanista();
  const azar = dado(515);
  const salientes: { s0: number; s1: number; lado: 1 | -1 }[] = [];
  const terrazas: { s: number; lado: 1 | -1 }[] = [];
  const brumas: { sitio: THREE.Vector3; tam: number; tono: THREE.Color }[] = [];
  const altas = [obra(), obra(), obra(), obra()];
  for (const lado of [-1, 1] as const) {
    const [desde, hasta] = [EMPIEZA + LARGO_TRAMO, EMPIEZA + LARGO];
    const pesos = Array.from({ length: Math.round((hasta - desde) / 10.8) }, () => 0.75 + azar() * 0.5);
    const suma = pesos.reduce((a, b) => a + b);
    let s = desde;
    let o: Obra | undefined;
    for (const [i, peso] of pesos.entries()) {
      const ancho = ((hasta - desde) * peso) / suma;
      const siguiente = ((hasta - desde) * (pesos[i + 1] ?? 0)) / suma;
      if (i % 2 === 0) o = trozo(s, s + ancho + siguiente, [lado]);
      const casa = pide(ancho, s + ancho / 2 < PRIMER_TRAMO ? PRIMERAS[lado][i % PRIMERAS[lado].length] : lado > 0 && i === pesos.length - 1 ? TRAS_SOFI : undefined);
      porLaCalle(o!, s, lado, ancho);
      casa.hacer(o!);
      await respira();
      if (casa.sale) salientes.push({ s0: s, s1: s + ancho, lado });
      if (casa.terraza !== undefined) terrazas.push({ s: lado < 0 ? s + casa.terraza : s + ancho - casa.terraza, lado });
      const alta = altas[Math.floor((s / LARGO) * 4) % 4];
      porLaCalle(alta, s, lado, ancho);
      const principal = lado < 0 && i === PRINCIPAL;
      const mide = azar() < 0.62 ? (22 + azar() ** 2 * 55) * (principal ? 1.55 : 1) : 0;
      // Detrás de su corona, una bruma clara: es lo primero que se mira en la entrada.
      if (mide && principal) brumas.push({ sitio: alta.marco(ancho / 2, casa.alto + mide + 5, -12.5, new THREE.Vector3()), tam: 34, tono: BRUMA });
      if (mide) encima(alta, [0.2, ancho - 0.2], casa.alto, mide, 1.6 + azar() * 1.6, 100 + i * 7 + lado, azar() < 0.5 && azar() < 2, principal ? 'lirio' : undefined, principal);
      s += ancho;
    }
  }

  // Lo de la acera y la calzada, a trozos de unos 25 m.
  const cuantos = Math.round(LARGO / 25);
  const porTrozo = Array.from({ length: cuantos }, (_, i) => trozo((i * LARGO) / cuantos, ((i + 1) * LARGO) / cuantos, [-0.8, 0, 0.8]));
  let muebles = porTrozo[0];
  const elegir = (s: number) => (muebles = porTrozo[Math.floor(((((s % LARGO) + LARGO) % LARGO) / LARGO) * cuantos)]);
  const poner = (s: number, lado: number, hacer: () => void, giro = 0) => {
    const { x, z } = enCalle(s, lado);
    elegir(s);
    en(muebles, x, Math.abs(lado) > mitad(s) - ACERA.ancho ? ACERA.alto : 0, z, rumbo(s, lado) + giro, hacer);
  };
  const M = 8; // Aquí la calle mide siempre lo mismo.
  for (const s of [6, 17.5, 29]) poner(s, M - 1.95, () => farola(muebles));
  for (const s of [-6, 23]) poner(s, 1.95 - M, () => farola(muebles));
  for (const s of [3.4, 13.4, 15.2, 21, 31]) poner(s, 1.8 - M, () => bolardo(muebles));
  for (const s of [9, 14.5, 25, 32]) poner(s, M - 1.8, () => bolardo(muebles));
  poner(4.6, 1.25 - M, () => macetero(muebles, 0.95, 0.85, 3));
  poner(14.3, 0.95 - M, () => macetero(muebles, 0.6, 0.8, 4, 'mata'));
  poner(26.5, 1 - M, () => arbol(muebles, false, 11));
  poner(8.6, M - 0.95, () => arbol(muebles, true, 12));
  poner(11.4, M - 0.75, () => banco(muebles));
  poner(13.2, M - 0.75, () => macetero(muebles, 0.45, 0.62, 5, 'mata'));
  poner(21, M - 0.75, () => banco(muebles));
  poner(24.3, M - 0.95, () => arbol(muebles, false, 13));
  // Lo que da vida: la terraza de la pastelería, papeleras, tapas de alcantarilla y luces de lado a lado.
  poner(2.85, M - 1, () => velador(muebles, 5));
  poner(4.5, M - 0.95, () => velador(muebles, 6));
  for (const [s, lado] of [[15.7, M - 1.3], [12.3, 1.2 - M], [27.6, M - 1.4]]) poner(s, lado, () => papelera(muebles));
  for (const [s, lado] of [[7, -1.7], [18, 2.3], [27, -0.9], [40, 1.6]]) poner(s, lado, () => alcantarilla(muebles));
  for (const [i, s] of [9, 14.5, 20, 25.5, 31].entries()) poner(s, 0.01, () => guirnalda(muebles, M, 8.4, 1.1, i % 2 ? 3 : -3));
  const [bordillo, rosas, ocres] = [ACERA.ancho, [0xe88ab0, 0xf3a8c4, 0xf8c6d8, 0xd66f98], [0x6a7a2c, 0x8a6a24, 0x4a6a2c, 0xa07a30]];
  poner(8.6, M - 0.95, () => caidas(muebles, rosas, 150, bordillo - 0.95, ACERA.alto, 21));
  poner(24.3, M - 0.95, () => caidas(muebles, ocres, 45, bordillo - 0.95, ACERA.alto, 23, 0.06));
  poner(26.5, 1 - M, () => caidas(muebles, ocres, 45, bordillo - 1, ACERA.alto, 24, 0.06));
  // El resto de la vuelta: farolas a los dos lados y, entre una y otra, lo que toque. Nada delante de un escondite ni de una terraza.
  const libre = (s: number, lado: number, r: number) => {
    const p = enCalle(s, lado);
    return bloques.every((b) => Math.hypot(p.x - (b.x0 + b.x1) / 2, p.z - (b.z0 + b.z1) / 2) > r + Math.min(b.x1 - b.x0, b.z1 - b.z0) / 2 + 0.5) && terrazas.every((t) => t.lado !== Math.sign(lado) || Math.abs(tramo(t.s, s)) > 2.2 + r);
  };
  for (const { s, lado } of terrazas) for (const k of [-0.95, 0.95]) if (bloques.every((b) => Math.hypot(enCalle(s + k, lado * 7).x - b.x0, enCalle(s + k, lado * 7).z - b.z0) > 2)) poner(s + k, lado * (mitad(s) - 1), () => velador(muebles, Math.round(s * 3 + k)));
  // Entre una cosa y otra se pasa, o no cabe nadie: ni un hueco donde quedarse encajado.
  const puestos: { x: number; z: number; r: number }[] = [];
  const cabe = (s: number, lado: number, r: number) => {
    const p = enCalle(s, lado);
    if (salientes.some((q) => q.lado === Math.sign(lado) && s > q.s0 - r && s < q.s1 + r) && mitad(s) - Math.abs(lado) - r < 1.15) return false;
    if (puestos.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + r + 0.72)) return false;
    puestos.push({ ...p, r });
    return true;
  };
  const cosas = [
    { r: 0.7, d: 0.95, hacer: (n: number) => arbol(muebles, false, n) }, { r: 0.4, d: 1.4, hacer: () => papelera(muebles) }, { r: 1.2, d: 0.75, hacer: () => banco(muebles) },
    { r: 0.6, d: 0.95, hacer: (n: number) => macetero(muebles, 0.6, 0.8, n, 'mata') }, { r: 0.7, d: 0.95, hacer: (n: number) => arbol(muebles, true, n) }, { r: 0.3, d: 1.8, hacer: () => bolardo(muebles) },
    { r: 1, d: 1.25, hacer: (n: number) => macetero(muebles, 0.9, 0.85, n) }, { r: 1.2, d: 0.75, hacer: () => banco(muebles) }, { r: 0.3, d: 1.8, hacer: () => bolardo(muebles) },
  ];
  for (const lado of [-1, 1] as const) {
    let turno = lado > 0 ? 0 : 4;
    for (let s = lado > 0 ? 40.5 : 34.5; s < LARGO - 9; s += 11.5) if (libre(s, lado * (mitad(s) - 1.95), 0.3)) puestos.push({ ...enCalle(s, lado * (mitad(s) - 1.95)), r: 0.2 });
    for (let s = lado > 0 ? 40.5 : 34.5; s < LARGO - 9; s += 11.5) {
      if (libre(s, lado * (mitad(s) - 1.95), 0.3)) poner(s, lado * (mitad(s) - 1.95), () => farola(muebles));
      for (const mas of [2.9, 5.6, 8.4]) {
        const { r, d, hacer } = cosas[turno++ % cosas.length];
        const aqui = s + mas + (azar() - 0.5) * 0.7;
        if (aqui > LARGO - 9 || !libre(aqui, lado * (mitad(aqui) - d), r) || !cabe(aqui, lado * (mitad(aqui) - d), r)) continue;
        poner(aqui, lado * (mitad(aqui) - d), () => hacer(Math.round(aqui * 10)));
        if (turno % 9 === 5) poner(aqui, lado * (mitad(aqui) - d), () => caidas(muebles, rosas, 80, ACERA.ancho - d, ACERA.alto, turno));
      }
    }
  }
  for (const [i, s] of [66, 71.5, 77, 104, 109.5, 190, 195.5, 201, 206.5, 296, 301.5, 307, 334, 339.5].entries()) poner(s, 0.01, () => guirnalda(muebles, mitad(s), 8.4, 1.2, i % 2 ? 3 : -3));
  for (const [s, lado] of [[64, 1.4], [88, -2], [112, 0.6], [130, 2.2], [160, -1.2], [186, 1.8], [205, -2.2], [226, 1], [255, -0.6], [292, 1.6], [320, -1.4], [345, 0.8]]) poner(s, lado, () => alcantarilla(muebles));

  // Los escondites de siempre, hechos jardineras del mismo tamaño.
  // Las tarimas y sus peldaños, de losa: por ahí se anda.
  const siempre = [...bloques];
  siempre.forEach((b, i) => {
    const [w, f, alto] = [b.x1 - b.x0, b.z1 - b.z0, b.y1 - b.y0];
    const [x, z] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
    let s = 0;
    for (let k = 0; k < LARGO; k += 2) if (Math.hypot(enCalle(k).x - x, enCalle(k).z - z) < Math.hypot(enCalle(s).x - x, enCalle(s).z - z)) s = k;
    elegir(s);
    const suelo = b.tono === TONOS.tarima || b.tono === TONOS.peldano;
    en(muebles, x, b.y0, z, b.giro ?? 0, () => {
      if (!suelo) {
        // Las plantas suben por encima del bloque: la cámara no se mete en ellas.
        b.bulto = { r: (w + f) / 4 + 0.4, y0: b.y0, y1: b.y1 + 0.9 };
        return jardinera(muebles, w, alto, f, 40 + i, false);
      }
      estrado(muebles, w, f, alto);
      if (Math.min(w, f) > 6) quiosco(muebles, w, f, alto);
      else if (Math.abs(w - f) < 0.01 && alto > 1) monumento(muebles, alto);
    });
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
  const suyas = new Map<Obra, THREE.Object3D[]>();
  for (const o of obras) {
    const mallas: THREE.Object3D[] = [...o.mallas(materiales, focos), ...o.mallasBrotes(formas, materiales.verde, focos)];
    // El suelo del móvil no refleja la calle, sino esta copia sencilla.
    if (ligera) for (const copia of o.paraReflejo(materiales.copia, o === lejos)) {
      copia.layers.set(EN_REFLEJO);
      mallas.push(copia);
    }
    o.soltar();
    for (const m of mallas) entregar(m, renderer);
    suyas.set(o, mallas);
    await respira();
    escena.add(...mallas);
  }
  const rompibles = CON_ROMPIBLES ? crearRompibles(materiales, focos) : undefined;
  for (const r of rompibles?.todos ?? []) {
    bloques.push(r.bloque as (typeof bloques)[number]);
    escena.add(r.malla, ...r.copias);
  }
  const sol = new THREE.DirectionalLight(0xbfd0ee, 1.5);
  const desde = new THREE.Vector3(5, 14, 7);
  sol.castShadow = true;
  sol.shadow.mapSize.setScalar(CALIDAD.sombra);
  sol.shadow.normalBias = 0.04;
  Object.assign(sol.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: -25, far: 60 });
  const suelo = await crearSuelo(focos, sol);
  escena.add(...suelo.mallas, suelo.espejo);
  if (ligera) {
    // La vidriera y las pantallas ya son sencillas: valen las mismas.
    escena.traverse((m) => (m.name === 'ciudad-vista' || m.name === 'ciudad-vitral') && m.layers.enable(EN_REFLEJO));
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

  const rejillas = [[19, -5.35], [33, 5.35], [44, -5.35], [88, 5.35], [126, -5.35], [184, 5.35], [222, -5.35], [306, 5.35]].map(([s, lado]) => {
    const { x, z } = enCalle(s, lado);
    return new THREE.Vector3(x, 0.05, z);
  });
  escena.add(crearVapor(rejillas), crearLluvia(), crearHalos(focos.todos, brumas));

  // Las luces de los personajes: una con sombra, un contraluz que sigue a la cámara y las farolas que tengan más cerca.
  const contra = new THREE.DirectionalLight(0x9fc4ff, 2.2);
  const ambiente = new THREE.HemisphereLight(0x8ea6cc, 0x4a3a2c, 0.55);
  escena.add(sol, sol.target, contra, contra.target, ambiente);
  const farolas = focos.todos.filter((f) => f.fuerza > 20);
  const cercanas = Array.from({ length: CALIDAD.luces }, () => new THREE.PointLight(0xffc080, 0, 14, 1.6));
  escena.add(...cercanas);

  // Desde cada sitio de la calle, qué se ve: se mira una vez, tirando líneas hasta cada edificio.
  const ZONA = LARGO / Math.round(LARGO / 7);
  const zonas = Array.from({ length: Math.round(LARGO / ZONA) }, (_, i) => {
    const centro = i * ZONA;
    const ojos = [-4, 0, 4].flatMap((d) => [-0.75, 0, 0.75].map((l) => enCalle(centro + d, l * mitad(centro + d))));
    return trozos.map(({ s, sitios }) => (Math.abs(tramo(centro, s)) < 30 || sitios.some((q) => ojos.some((p) => {
      const l = Math.hypot(q.x - p.x, q.z - p.z);
      return libreHastaPared({ x: p.x, z: p.z }, (q.x - p.x) / l, (q.z - p.z) / l, l, 0) > l - 1.2;
    }))) && Math.min(...sitios.map((q) => Math.hypot(q.x - enCalle(centro).x, q.z - enCalle(centro).z))));
  });
  const centros = zonas.map((_, i) => enCalle(i * ZONA));
  let zona = -1;
  /** Hasta dónde se dibuja lo menudo, en metros. */
  const CERCA = ligera ? 24 : 40;
  /** Enciende lo que se ve desde donde está la cámara. */
  const mostrar = (p: THREE.Vector3) => {
    let suya = 0;
    centros.forEach((c, i) => { if (Math.hypot(c.x - p.x, c.z - p.z) < Math.hypot(centros[suya].x - p.x, centros[suya].z - p.z)) suya = i; });
    if (suya === zona) return;
    zona = suya;
    trozos.forEach(({ obra: o }, i) => { const d = zonas[suya][i]; for (const malla of suyas.get(o)!) malla.visible = d !== false && (d < CERCA || !malla.userData.menuda); });
  };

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
    prestar(cercanas.at(-1)!);
    mostrar(camara?.position ?? p);
    // El relámpago les da por detrás.
    contra.intensity = 2.2 + 9 * relampago.value;
    ambiente.intensity = 0.55 + 0.9 * relampago.value;
    if (camara) {
      camara.getWorldDirection(mira).setY(0).normalize();
      contra.target.position.copy(p);
      contra.position.copy(p).addScaledVector(mira, 8).add(new THREE.Vector3(mira.z * 4, 6, -mira.x * 4));
    }
    moverTren(tren, performance.now() / 1000);
  };
  if (import.meta.env.DEV) console.info('ciudad', ligera ? 'ligera' : 'alta', focos.todos.length, 'focos');
  return { escena, seguir, rompibles };
}
