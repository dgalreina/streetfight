import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { lerp, damp, clamp, smoothstep } = THREE.MathUtils;

/** Es un westy blanco, de momento esquemático, como los muñecos: piezas lisas y las articulaciones más oscuras. */
const PELO = { blanco: 0xf3f0e8, junta: 0xb9b4a8, negro: 0x17110e, collar: 0xb03a2e };

/** Medidas en metros: un westy de unos 8 kg, 28 cm hasta el lomo. */
const LARGO = 0.27;
const ALTO = 0.225;
/** Tramos de cada pata, de arriba abajo; y hacia dónde dobla: la rodilla, adelante; el codo, atrás. */
const DELANTERA = { a: 0.092, b: 0.107, c: 0.03, dobla: -1, lado: 0.06 };
const TRASERA = { a: 0.095, b: 0.1, c: 0.068, dobla: 1, lado: 0.057 };
const PATA = 0.018;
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
  private readonly orejas: THREE.Group[] = [];
  private readonly cola: THREE.Group[] = [];
  private readonly patas: Pata[] = [];
  private fase = 0;
  private tiempo = 0;
  private aire = 0;
  private cuesta = 0;
  private readonly cara = [0, 0, 0];
  private oreja = 0;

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
    this.cabeza.position.z = 0.115;
    this.cabeza.rotation.order = 'YXZ';
    this.cuello.add(this.cabeza);
    const cara = new Piezas().bola(0, 0.012, 0.008, 0.073, 0.067, 0.068, blanco).bola(0, -0.01, 0.066, 0.036, 0.029, 0.044, blanco).bola(0, 0.004, 0.109, 0.016, 0.013, 0.011, negro);
    for (const l of [1, -1]) cara.bola(l * 0.03, 0.024, 0.066, 0.0105, 0.0115, 0.008, negro);
    cara.colgar(this.cabeza, pelo);
    this.mandibula.position.set(0, -0.028, 0.028);
    this.cabeza.add(this.mandibula);
    new Piezas().bola(0, -0.004, 0.03, 0.027, 0.012, 0.038, blanco).bola(0, 0.004, 0.032, 0.017, 0.006, 0.034, 0xd9727a).colgar(this.mandibula, pelo);
    for (const l of [1, -1]) {
      // Pequeñas, de punta y separadas.
      const raiz = new THREE.Group();
      raiz.position.set(l * 0.042, 0.06, -0.004);
      new Piezas().poner(new THREE.ConeGeometry(0.026, 0.06, 14).scale(1, 1, 0.5).rotateZ(-l * 0.2).translate(l * 0.004, 0.022, 0), blanco).colgar(raiz, pelo);
      this.cabeza.add(raiz);
      this.orejas.push(raiz);
    }

    let de: THREE.Object3D = this.lomo;
    for (let i = 0; i < 4; i++) {
      const tramo = new THREE.Group();
      if (i === 0) tramo.position.set(0, 0.052, -0.07);
      else tramo.position.z = -0.034;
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
    const zancada = (0.36 + 0.13 * v + 0.55 * galopa * smoothstep(v, 4.4, 8)) * lerp(1, 0.72, sigilo);
    const apoyo = clamp(BARRE / zancada, 0.15, 0.64);
    this.fase = (this.fase + (v / zancada) * dt) % 1;
    const onda = (n: number, desde = 0) => Math.cos(2 * Math.PI * (n * this.fase - desde));
    const bajo = Math.max(sentado, tumbado);
    const respira = Math.sin(tiempo * (2.4 + 5 * smoothstep(v, 1, 5)));

    // El tronco: a qué altura va la cadera, cuánto se levanta de delante y cuánto dobla el lomo.
    const agacha = 0.055 * sigilo + 0.022 * alerta + 0.02 * galopa * marcha + 0.06 * agazapa + 0.03 * miedo;
    let alto = ALTO - agacha + 0.003 * respira + marcha * (0.006 * onda(2) * (1 - galopa) + 0.022 * onda(1, 0.32) * galopa);
    const tira = Math.sin(tiempo * 34);
    let levanta = (-0.3 + 0.05 * tira) * muerde + 0.12 * agazapa - 0.05 * alerta - 0.12 * husmea + marcha * galopa * 0.15 * onda(1, 0.16);
    const arquea = marcha * galopa * -0.3 * onda(1, 0.93);
    let atras = -LARGO / 2;
    alto = lerp(lerp(alto, 0.085, sentado), 0.08, tumbado);
    levanta = lerp(lerp(levanta, 0.6, sentado), 0.04, tumbado);
    atras = lerp(atras, -0.1, sentado * (1 - tumbado));
    const mece = Math.sin(2 * Math.PI * this.fase) * 0.035 * marcha * (1 - galopa) + sacude * 0.42 * Math.sin(tiempo * 42);
    this.base.rotation.set(-this.cuesta - this.aire * clamp(e.subida * 0.075, -0.55, 0.6) - 1.2 * cuelga, 0.1 * tira * muerde, 0.24 * Math.sin(tiempo * 23) * cuelga);
    this.lomo.position.set(0, alto, atras);
    this.lomo.rotation.set(-levanta, 0, mece);
    this.pecho.rotation.x = -arquea;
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
      const reposo = p.detras ? -LARGO / 2 - 0.02 : LARGO / 2 + 0.005;
      const vuela = pisa ? 0 : Math.sin(Math.PI * s);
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
      else pone(reposo + 0.05 + 0.045 * Math.sin(tiempo * 27 + i * 3), PATA + 0.03, -0.3, cuelga);
      if (p.detras) {
        pone(atras + 0.09, PATA, 1.4, bajo);
        // Se rasca la oreja con una de atrás, muy deprisa.
        if (p.lado > 0) pone(hombro[0] - 0.005 + 0.02 * Math.sin(tiempo * 38), hombro[1] - 0.05 + 0.035 * Math.sin(tiempo * 38), 0.9, rasca);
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
      p.raiz.rotation.set(-uno, 0, p.lado * (p.detras ? 0.05 + 0.3 * bajo : 0.02 + 0.06 * alerta));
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
    const yergue = lerp(lerp(lerp(lerp(lerp(0.98, 0.42, corre), 0.12, sigilo), 0.38, alerta), -0.95 + 0.07 * Math.sin(tiempo * 9), husmea * (1 - bajo)), -0.5, Math.max(muerde, cuelga));
    const cabeceo = marcha * (0.04 * onda(2, 0.1) * (1 - galopa) + 0.1 * onda(1, 0.3) * galopa);
    this.cuello.rotation.set(-(yergue + 0.25 * sube + cabeceo) + pecho, 0.45 * mira, 0.5 * rasca);
    this.cabeza.rotation.set(yergue + 0.25 * sube - (0.75 * sube - 0.55 * husmea) - 0.5 * cabeceo, 0.55 * mira + 0.35 * tira * muerde, ladea + 0.35 * rasca + 0.35 * Math.sin(tiempo * 31) * Math.max(muerde, 0.6 * cuelga) + sacude * 0.5 * Math.sin(tiempo * 42 - 0.9));
    // Jadea cuando corre y cuando está contento.
    const jadea = Math.max(corre, 0.55 * e.contento * (1 - sigilo) * (1 - alerta));
    this.mandibula.rotation.x = 0.06 * alerta + 0.3 * agazapa + 0.42 * this.aire * alerta + 0.14 * Math.max(muerde, cuelga) + jadea * (0.26 + 0.07 * Math.sin(tiempo * 21)) * (1 - husmea);

    const plegada = Math.max(corre * 0.9, sigilo, miedo, 0.35 * alerta, 0.8 * muerde);
    this.oreja = damp(this.oreja, plegada, 10, dt);
    this.orejas.forEach((o, i) => {
      const l = i === 0 ? 1 : -1;
      o.rotation.set(-0.85 * this.oreja + 0.12 * marcha * onda(galopa > 0.5 ? 1 : 2, 0.2), 0, l * (-0.25 * this.oreja + sacude * 0.9 * Math.sin(tiempo * 42 - 1.4) * l + 0.1 * marcha * onda(2, 0.3)));
    });

    // La cola: en alto y en arco; corriendo, tendida; en sigilo, entre las patas.
    const alza = lerp(lerp(lerp(1.2, 0.75, corre), -0.95, Math.max(sigilo, miedo)), 1.35, alerta * (1 - miedo)) - 0.65 * bajo - 0.4 * this.aire;
    const menea = (0.1 + 0.62 * e.contento) * (1 - sigilo) * (1 - alerta);
    const ritmo = tiempo * lerp(7, 17, e.contento);
    this.cola.forEach((t, i) => {
      const arco = lerp(0.05, 0.1, sigilo);
      t.rotation.set(i === 0 ? alza + levanta * (1 - 0.4 * bajo) : arco * (1 - 0.7 * bajo), (i === 0 ? 0.75 : 0.14) * menea * Math.sin(ritmo - i * 0.7), 0);
    });
  }
}
