import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bajar } from './carga';
import { avivar } from './cuerpo';
import { abrirModelo } from './modelos';
import { Pelaje } from './pelaje';
import { MaterialPelo } from './vivo';

const { lerp, damp, clamp, smoothstep } = THREE.MathUtils;

/** El esquema, por si no llega el cuerpo de verdad (blender/sofi.py): piezas lisas y las articulaciones más oscuras. */
const PELO = { blanco: 0xf3f0e8, junta: 0xb9b4a8, negro: 0x17110e, collar: 0xb03a2e };

/** Medidas en metros: un westy de unos 8 kg, 28 cm hasta el lomo. */
const LARGO = 0.29;
const ALTO = 0.215;
/** Tramos de cada pata, de arriba abajo; y hacia dónde dobla: la rodilla, adelante; el codo, atrás. */
const DELANTERA = { a: 0.082, b: 0.091, c: 0.028, dobla: -1, lado: 0.055 };
const TRASERA = { a: 0.085, b: 0.086, c: 0.06, dobla: 1, lado: 0.055 };
const PATA = 0.018;
/** Los westies son cabezones: lo que crece la cabeza del cuerpo de verdad. */
const CABEZON = 1.1;
/** Cuánto recorre como mucho una pata apoyada. */
const BARRE = 0.28;
/** En qué momento del paso pisa cada pata (tras. izq., tras. der., del. izq., del. der.): andando, al trote y al galope. */
const ANDA = [0, 0.5, 0.25, 0.75];
const TROTA = [0, 0.5, 0.5, 0];
const GALOPA = [0, 0.09, 0.46, 0.57];

/** Lo que Sofi puede estar haciendo; todo de 0 a 1 salvo lo que se dice. */
export interface PosturaPerro {
  /** Metros por segundo. */
  rapidez: number;
  /** Va más bajo y en silencio. */
  sigilo: number;
  sentado: number;
  tumbado: number;
  rasca: number;
  husmea: number;
  /** Se sacude, como al salir del agua. */
  sacude: number;
  /** Muerde un tobillo y tira de él. */
  muerde: number;
  /** Cuelga de una cara: de pie, con las patas en el pecho del otro. */
  cuelga: number;
  /** Se encoge para saltar. */
  agazapa: number;
  /** Le han dado: cola entre las patas y orejas atrás. */
  miedo: number;
  /** Tenso, mirando a un enemigo. */
  alerta: number;
  aire: boolean;
  subida: number;
  /** Hacia dónde mira la cabeza desde el cuerpo, en radianes: de lado (positivo, a su izquierda) y hacia arriba. */
  mira: readonly [number, number];
  /** Ladea la cabeza, en radianes. */
  ladea: number;
  /** Lo contento que está: mueve la cola. */
  contento: number;
  /** Inclinación del suelo, en radianes: positiva, cuesta arriba. */
  cuesta: number;
}

interface Pata {
  raiz: THREE.Group;
  medio: THREE.Group;
  bajo: THREE.Group;
  pie: THREE.Group;
  lado: number;
  detras: boolean;
}

/** Las piezas de un mismo hueso se juntan en una sola malla, con el color en los vértices. */
class Piezas {
  private readonly lista: THREE.BufferGeometry[] = [];

  poner(g: THREE.BufferGeometry, color: number) {
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const colores = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colores, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colores, 3));
    this.lista.push(g);
    return this;
  }

  bola(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, giro = 0) {
    return this.poner(new THREE.SphereGeometry(1, 18, 14).scale(rx, ry, rz).rotateX(giro).translate(x, y, z), color);
  }

  /** Un tramo de pata, desde el origen hacia abajo. */
  tramo(largo: number, arriba: number, abajo: number, color: number) {
    this.bola(0, 0, 0, arriba, arriba, arriba, color);
    return this.poner(new THREE.CylinderGeometry(arriba, abajo, largo, 12, 1, true).translate(0, -largo / 2, 0), color).bola(0, -largo, 0, abajo, abajo, abajo, color);
  }

  colgar(de: THREE.Object3D, material: THREE.Material) {
    const malla = new THREE.Mesh(mergeGeometries(this.lista), material);
    malla.castShadow = malla.receiveShadow = true;
    de.add(malla);
  }
}

/** Ángulos de los dos tramos de arriba para llegar a (`z`, `y`) desde el hombro. Positivo, hacia delante. */
function doblar(z: number, y: number, a: number, b: number, dobla: number) {
  const d = clamp(Math.hypot(z, y), Math.abs(a - b) + 0.004, a + b - 0.002);
  const rumbo = Math.atan2(z, -y);
  const uno = rumbo + dobla * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  return [uno, Math.atan2(d * Math.sin(rumbo) - a * Math.sin(uno), d * Math.cos(rumbo) - a * Math.cos(uno))];
}

/** El cuerpo de Sofi: el origen está en el suelo, entre las cuatro patas, y mira hacia +Z. */
export class Perro {
  readonly grupo = new THREE.Group();
  private readonly base = new THREE.Group();
  private readonly lomo = new THREE.Group();
  private readonly pecho = new THREE.Group();
  private readonly cuello = new THREE.Group();
  private readonly cabeza = new THREE.Group();
  private readonly mandibula = new THREE.Group();
  /** Solo la mueve el cuerpo de verdad: asoma al jadear. */
  private readonly lengua = new THREE.Group();
  private readonly orejas: THREE.Group[] = [];
  private readonly cola: THREE.Group[] = [];
  private readonly patas: Pata[] = [];
  private fase = 0;
  private tiempo = 0;
  private aire = 0;
  private cuesta = 0;
  private readonly cara = [0, 0, 0];
  private oreja = 0;
  private readonly pelaje = new Pelaje();

  constructor() {
    const pelo = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const { blanco, junta, negro, collar } = PELO;
    this.grupo.add(this.base);
    this.base.add(this.lomo);
    this.lomo.add(this.pecho);
    this.pecho.position.z = LARGO / 2;
    new Piezas().bola(0, 0, 0, 0.078, 0.082, 0.09, blanco).bola(0, 0, 0.09, 0.071, 0.073, 0.1, blanco).colgar(this.lomo, pelo);
    new Piezas().bola(0, 0, 0.085, 0.084, 0.092, 0.115, blanco).colgar(this.pecho, pelo);

    this.cuello.position.set(0, 0.035, LARGO / 2 + 0.005);
    this.cuello.rotation.order = 'YXZ';
    this.pecho.add(this.cuello);
    new Piezas()
      .poner(new THREE.CylinderGeometry(0.046, 0.06, 0.11, 16).rotateX(Math.PI / 2).translate(0, 0, 0.045), blanco)
      .poner(new THREE.TorusGeometry(0.052, 0.009, 8, 22).translate(0, 0, 0.05), collar)
      .colgar(this.cuello, pelo);

    // La cabeza, redonda y grande para su tamaño, con el hocico corto.
    this.cabeza.position.z = 0.1;
    this.cabeza.rotation.order = 'YXZ';
    this.cuello.add(this.cabeza);
    const cara = new Piezas().bola(0, 0.012, 0.008, 0.073, 0.067, 0.068, blanco).bola(0, -0.01, 0.066, 0.036, 0.029, 0.044, blanco).bola(0, 0.004, 0.109, 0.016, 0.013, 0.011, negro);
    for (const l of [1, -1]) cara.bola(l * 0.03, 0.024, 0.066, 0.0105, 0.0115, 0.008, negro);
    cara.colgar(this.cabeza, pelo);
    this.mandibula.position.set(0, -0.028, 0.028);
    this.cabeza.add(this.mandibula);
    this.lengua.position.set(0, 0.005, 0.005);
    this.mandibula.add(this.lengua);
    new Piezas().bola(0, -0.004, 0.03, 0.027, 0.012, 0.038, blanco).bola(0, 0.004, 0.032, 0.017, 0.006, 0.034, 0xd9727a).colgar(this.mandibula, pelo);
    for (const l of [1, -1]) {
      // Pequeñas, de punta y separadas.
      const raiz = new THREE.Group();
      raiz.position.set(l * 0.042, 0.052, -0.006);
      new Piezas().poner(new THREE.ConeGeometry(0.026, 0.06, 14).scale(1, 1, 0.5).rotateZ(-l * 0.2).translate(l * 0.004, 0.022, 0), blanco).colgar(raiz, pelo);
      this.cabeza.add(raiz);
      this.orejas.push(raiz);
    }

    let de: THREE.Object3D = this.lomo;
    for (let i = 0; i < 4; i++) {
      const tramo = new THREE.Group();
      if (i === 0) tramo.position.set(0, 0.052, -0.07);
      else tramo.position.z = -0.026;
      const r = [0.021, 0.019, 0.016, 0.012][i];
      new Piezas().bola(0, 0, -0.016, r, r, 0.027, blanco).colgar(tramo, pelo);
      de.add(tramo);
      this.cola.push(tramo);
      de = tramo;
    }

    for (const [detras, lado] of [[true, 1], [true, -1], [false, 1], [false, -1]] as const) {
      const [raiz, medio, bajo, pie] = Array.from({ length: 4 }, () => new THREE.Group());
      const { a, b, c } = detras ? TRASERA : DELANTERA;
      const muslo = new Piezas().tramo(a, detras ? 0.044 : 0.037, 0.026, blanco);
      if (detras) muslo.bola(0, -0.028, 0.004, 0.037, 0.054, 0.048, blanco);
      muslo.colgar(raiz, pelo);
      new Piezas().tramo(b, 0.024, 0.02, blanco).bola(0, 0, 0, 0.0265, 0.0265, 0.0265, junta).colgar(medio, pelo);
      new Piezas().tramo(c, 0.02, 0.019, blanco).colgar(bajo, pelo);
      new Piezas().bola(0, 0, 0.01, 0.024, PATA, 0.031, blanco).colgar(pie, pelo);
      medio.position.y = -a;
      bajo.position.y = -b;
      pie.position.y = -c;
      raiz.add(medio);
      medio.add(bajo);
      bajo.add(pie);
      this.base.add(raiz);
      this.patas.push({ raiz, medio, bajo, pie, lado, detras });
    }
  }

  /** Los huesos del cuerpo de verdad: las mismas piezas que mueve `animar`. */
  private huesos() {
    const { lomo, pecho, cuello, cabeza, mandibula, lengua } = this;
    const todos: Record<string, THREE.Object3D> = { lomo, pecho, cuello, cabeza, mandibula, lengua, oreja_i: this.orejas[0], oreja_d: this.orejas[1] };
    this.cola.forEach((t, i) => (todos[`cola${i}`] = t));
    this.patas.forEach((p, i) => (['raiz', 'medio', 'bajo', 'pie'] as const).forEach((k) => (todos[`pata${i}_${k}`] = p[k])));
    return todos;
  }

  /** Cambia el esquema por el cuerpo de verdad, que hace blender/sofi.py sobre la postura quieta de aquí (`reposo`). */
  async encarnar(url: string) {
    const scene = await abrirModelo(await bajar(url));
    let apuntado = '';
    const mallas: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => {
      if (typeof o.userData.reposo === 'string') apuntado = o.userData.reposo;
      if (o instanceof THREE.SkinnedMesh) mallas.push(o);
    });
    const reposo = JSON.parse(apuntado) as Record<string, number[]>;
    const huesos = this.huesos();
    const nuevas = mallas.map((m) => {
      const nombres = m.skeleton.bones.map((b) => b.name);
      const material = avivar(m.material as THREE.MeshStandardMaterial);
      if (material instanceof MaterialPelo) this.pelaje.vestir(material);
      const malla = new THREE.SkinnedMesh(m.geometry, material);
      malla.name = `sofi-${m.name}`;
      // El pelo no da sombra: la del cuerpo ya tiene la misma forma.
      malla.castShadow = m.name === 'piel';
      malla.receiveShadow = true;
      malla.frustumCulled = false;
      malla.bind(new THREE.Skeleton(nombres.map((n) => huesos[n] as THREE.Bone), nombres.map((n) => new THREE.Matrix4().fromArray(reposo[n]).invert())), new THREE.Matrix4());
      return malla;
    });
    for (const pieza of Object.values(huesos)) pieza.remove(...pieza.children.filter((h) => h instanceof THREE.Mesh));
    this.grupo.add(...nuevas);
    this.cabeza.scale.setScalar(CABEZON);
    for (const malla of nuevas) if (malla.material instanceof MaterialPelo) this.pelaje.aclarar(malla);
  }

  animar(dt: number, e: PosturaPerro) {
    this.tiempo += dt;
    const { tiempo } = this;
    const { rapidez: v, sigilo, sentado, tumbado, rasca, husmea, sacude, alerta, muerde, cuelga, agazapa, miedo } = e;
    this.aire = damp(this.aire, e.aire ? 1 : 0, 18, dt);
    this.cuesta = damp(this.cuesta, e.aire ? 0 : e.cuesta, 12, dt);
    const marcha = smoothstep(v, 0.05, 0.45) * (1 - this.aire);
    const trota = smoothstep(v, 1.7, 2.6);
    const galopa = smoothstep(v, 4.4, 6);
    // Más deprisa, pasos más largos: andando, 45 cm; al galope, casi dos metros.
    const zancada = (0.36 + 0.13 * v + 0.55 * galopa * smoothstep(v, 4.4, 8)) * lerp(1, 0.95, sigilo);
    const apoyo = clamp(lerp(BARRE, 0.31, sigilo) / zancada, 0.15, lerp(0.64, 0.7, sigilo));
    this.fase = (this.fase + (v / zancada) * dt) % 1;
    const onda = (n: number, desde = 0) => Math.cos(2 * Math.PI * (n * this.fase - desde));
    const bajo = Math.max(sentado, tumbado);
    const respira = Math.sin(tiempo * (2.4 + 5 * smoothstep(v, 1, 5)));

    // El tronco: a qué altura va la cadera, cuánto se levanta de delante y cuánto dobla el lomo.
    const agacha = 0.055 * sigilo + 0.022 * alerta + 0.02 * galopa * marcha + 0.06 * agazapa + 0.03 * miedo;
    let alto = ALTO - agacha + 0.003 * respira + marcha * (lerp(0.006, 0.01, trota) * onda(2) * (1 - galopa) + 0.012 * onda(2, 0.75) * galopa);
    const tira = Math.sin(tiempo * 34);
    let levanta = (-0.2 + 0.04 * tira) * muerde + 0.12 * agazapa - 0.05 * alerta - 0.12 * husmea + marcha * galopa * 0.08 * onda(1, 0.16);
    const arquea = marcha * galopa * -(0.1 + 0.2 * onda(1, 0.93));
    levanta -= arquea / 2; // El lomo se dobla por el medio: si solo se hundiera el pecho, la cabeza daría botes.
    // Al morder tira hacia atrás, a tirones.
    let atras = -LARGO / 2 - (0.035 + 0.015 * Math.sin(tiempo * 16)) * muerde;
    alto = lerp(lerp(alto - 0.03 * muerde, 0.07, sentado), 0.08, tumbado) + 0.002 * respira * bajo;
    levanta = lerp(lerp(levanta, lerp(0.55, 0.46, rasca), sentado), 0.04, tumbado) + 0.012 * respira * bajo;
    atras = lerp(atras, -0.1, sentado * (1 - tumbado));
    const mece = Math.sin(2 * Math.PI * this.fase) * 0.035 * marcha * (1 - galopa) + sacude * 0.24 * Math.sin(tiempo * 42 - 1.2);
    this.base.rotation.set(-this.cuesta - this.aire * clamp(e.subida * 0.075, -0.55, 0.6) - 1.2 * cuelga, 0.1 * tira * muerde, 0.24 * Math.sin(tiempo * 23) * cuelga);
    this.lomo.position.set(0, alto, atras);
    const serpentea = Math.sin(2 * Math.PI * this.fase) * marcha * (1 - galopa);
    this.lomo.rotation.set(-levanta, 0.03 * serpentea, mece);
    this.pecho.rotation.set(-arquea, -0.05 * serpentea + 0.25 * rasca, sacude * 0.2 * Math.sin(tiempo * 42 - 0.6));
    const pecho = levanta + arquea;
    const hombro = [atras + (LARGO / 2) * (Math.cos(levanta) + Math.cos(pecho)), alto + (LARGO / 2) * (Math.sin(levanta) + Math.sin(pecho)) - 0.018];

    this.patas.forEach((p, i) => {
      const { a, b, c, dobla, lado } = p.detras ? TRASERA : DELANTERA;
      const [hz, hy] = p.detras ? [atras, alto - 0.012] : hombro;
      // Andando: apoyada, la pata va hacia atrás a la velocidad del cuerpo; luego se levanta y vuelve.
      const cuando = lerp(lerp(ANDA[i], ANDA[i] === 0.75 ? 1 : TROTA[i], trota), GALOPA[i] + (ANDA[i] === 0.75 ? 1 : 0), galopa);
      const f = (((this.fase - cuando) % 1) + 1) % 1;
      const medio = (zancada * apoyo) / 2;
      const s = (f - apoyo) / (1 - apoyo);
      const pisa = f < apoyo;
      const reposo = p.detras ? -LARGO / 2 - 0.02 : LARGO / 2 - 0.012;
      const vuela = pisa ? 0 : Math.sin(Math.PI * (p.detras ? s : s ** 0.7)); // Las manos se recogen antes de lo que se estiran.
      const paso = [
        reposo + (pisa ? lerp(medio, -medio, f / apoyo) : lerp(-medio, medio, smoothstep(s, 0, 1)) + (p.detras ? 1 : -1) * 0.05 * galopa * Math.sin(2 * Math.PI * s)),
        PATA + vuela * lerp(lerp(0.035, 0.055, trota), 0.085, galopa),
        p.detras ? (pisa ? -0.75 * smoothstep(f / apoyo, 0.4, 1) : lerp(-0.75, 0, s) - 0.5 * vuela) : pisa ? 0.25 - 0.5 * smoothstep(f / apoyo, 0.6, 1) : -1.5 * vuela + 0.15,
      ];
      const pone = (z: number, y: number, giro: number, cuanto: number) => {
        paso[0] = lerp(paso[0], z, cuanto);
        paso[1] = lerp(paso[1], y, cuanto);
        paso[2] = lerp(paso[2], giro, cuanto);
      };
      pone(reposo + (alerta * (p.detras ? -0.035 : 0.03)), PATA, p.detras ? 0 : 0.25, 1 - marcha);
      if (!p.detras) pone(hombro[0] + 0.07, PATA, 0.5, muerde);
      // Colgado, patalea con las de atrás.
      else pone(reposo + 0.03, PATA, 0, muerde);
      if (p.detras) pone(reposo + 0.05 + 0.045 * Math.sin(tiempo * 27 + i * 3), PATA + 0.03, -0.3, cuelga);
      if (p.detras) {
        pone(atras + 0.09, PATA, 1.4, bajo);
        // Se rasca detrás de la oreja con una de atrás, a tandas; la cabeza baja a buscar el pie.
        if (p.lado > 0) {
          const rumbo = Math.atan2(hombro[1] + 0.06 - hy, hombro[0] + 0.01 - hz);
          const golpe = 0.026 * Math.sin(tiempo * 38) * smoothstep(Math.sin(tiempo * 5.2), -0.85, -0.6);
          pone(hz + 0.205 * Math.cos(rumbo) - golpe * Math.sin(rumbo), hy + 0.205 * Math.sin(rumbo) + golpe * Math.cos(rumbo), 2.3, rasca);
        }
      } else {
        pone(hombro[0] + 0.02, PATA, 0.2, sentado);
        pone(hombro[0] + 0.16, PATA, 1.35, tumbado);
      }
      // En el aire: al subir recoge las de delante y estira las de atrás; al bajar, al revés.
      const cae = smoothstep(-e.subida, -2.5, 2.5);
      if (p.detras) pone(lerp(atras - 0.13, atras + 0.05, cae), alto - lerp(0.14, 0.12, cae), lerp(-1.2, -0.6, cae), this.aire);
      else pone(lerp(hombro[0] + 0.04, hombro[0] + 0.11, cae), hombro[1] - lerp(0.1, 0.17, cae), lerp(-1.6, 0.3, cae), this.aire);

      const [z, y, giro] = paso;
      // El hombro acompaña a la pata: así da de sí la zancada.
      const sigue = clamp((z - reposo) * 0.28, -0.045, 0.045) * marcha;
      const [uno, dos] = doblar(z - c * Math.sin(giro) - hz - sigue, y + c * Math.cos(giro) - hy, a, b, dobla);
      p.raiz.position.set(p.lado * lado, hy, hz + sigue);
      p.raiz.rotation.set(-uno, 0, p.lado * (p.detras ? 0.05 + 0.3 * bajo + (p.lado > 0 ? 0.12 * rasca : 0) : 0.02 + 0.06 * alerta) + p.lado * 0.1 * sacude);
      p.medio.rotation.x = uno - dos;
      p.bajo.rotation.x = dos - giro;
      p.pie.rotation.x = giro + 0.9 * vuela * marcha + 0.7 * this.aire;
    });

    // El cuello y la cabeza no se inclinan con el lomo: miran donde quiere.
    const [lado, arriba] = e.mira;
    this.cara[0] = damp(this.cara[0], clamp(lado, -1.35, 1.35), 9, dt);
    this.cara[1] = damp(this.cara[1], clamp(arriba, -0.6, 0.95), 9, dt);
    this.cara[2] = damp(this.cara[2], e.ladea, 10, dt);
    const [mira, sube, ladea] = this.cara;
    const corre = marcha * smoothstep(v, 2, 6);
    const yergue = lerp(lerp(lerp(lerp(lerp(lerp(lerp(0.98, 0.42, corre), 0.3, sigilo), 0.38, alerta), -0.95 + 0.07 * Math.sin(tiempo * 9), husmea * (1 - bajo)), -0.38, muerde), lerp(0.55, 0.35, rasca), Math.max(sacude, rasca)), -0.5, cuelga);
    const cabeceo = marcha * (0.04 * onda(2, 0.1) * (1 - galopa) + 0.1 * onda(1, 0.3) * galopa);
    this.cuello.rotation.set(-(yergue + 0.25 * sube + cabeceo) + pecho, 0.45 * mira + 0.4 * rasca, -0.35 * rasca);
    this.cabeza.rotation.set(yergue + 0.25 * sube - (0.75 * sube - 0.55 * husmea) - 0.5 * cabeceo, 0.55 * mira + 0.35 * tira * muerde, ladea - 0.45 * rasca + 0.35 * Math.sin(tiempo * 31) * Math.max(muerde, 0.6 * cuelga) + sacude * 0.65 * Math.sin(tiempo * 42));
    // Jadea cuando corre y cuando está contento.
    const jadea = Math.max(corre, 0.55 * e.contento * (1 - sigilo) * (1 - alerta));
    this.mandibula.rotation.x = 0.06 * alerta + 0.3 * agazapa + 0.42 * this.aire * alerta + 0.36 * Math.max(muerde, 0.6 * cuelga) + jadea * (0.36 + 0.06 * Math.sin(tiempo * 21)) * (1 - husmea);
    this.lengua.position.z = 0.005 + jadea * (0.026 + 0.002 * Math.sin(tiempo * 21)) * (1 - husmea);
    this.lengua.position.y = 0.005 + 0.0055 * jadea * (1 - husmea);
    this.lengua.rotation.x = 0.24 * jadea * (1 - husmea);
    this.pelaje.mover(dt, this.grupo, { sube: alto, sacude, tiempo, inclina: levanta + arquea / 2, cuesta: this.cuesta, cuelga });

    const plegada = Math.max(corre * 0.9, sigilo, miedo, 0.35 * alerta, 0.8 * muerde);
    this.oreja = damp(this.oreja, plegada, 10, dt);
    this.orejas.forEach((o, i) => {
      const l = i === 0 ? 1 : -1;
      o.rotation.set(-0.85 * this.oreja + 0.12 * marcha * onda(galopa > 0.5 ? 1 : 2, 0.2), 0, l * (-0.25 * this.oreja + sacude * 0.9 * Math.sin(tiempo * 42 - 0.5) * l + 0.1 * marcha * onda(2, 0.3)));
    });

    // La cola: en alto y en arco; corriendo, tendida; en sigilo, baja; con miedo, entre las patas.
    const alza = lerp(lerp(lerp(1.2, 0.75, corre), lerp(-0.95, -0.2, sigilo * (1 - miedo)), Math.max(sigilo, miedo)), 1.35, alerta * (1 - miedo)) - 0.65 * bajo - 0.4 * this.aire;
    const menea = (0.1 + 0.62 * e.contento) * (1 - sigilo) * (1 - alerta);
    const ritmo = tiempo * lerp(7, 17, e.contento);
    this.cola.forEach((t, i) => {
      const arco = lerp(0.13, 0.1, sigilo);
      t.rotation.set(i === 0 ? alza + levanta * (1 - 0.4 * bajo) : arco * (1 - 0.7 * bajo), (i === 0 ? 0.75 : 0.14) * menea * Math.sin(ritmo - i * 0.7) + (i === 0 ? 0.4 : 0.15) * sacude * Math.sin(tiempo * 42 - 1.8 - i * 0.5), 0);
    });
  }
}
