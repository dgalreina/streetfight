import * as THREE from 'three/webgpu';

const { lerp, smoothstep, damp, clamp } = THREE.MathUtils;

/** Medidas en metros. En total, 1,80 m. */
const MUSLO = 0.44;
const PANTORRILLA = 0.42;
const TOBILLO = 0.08;
const CADERA = MUSLO + PANTORRILLA + TOBILLO;
const BRAZO = 0.29;
const ANTEBRAZO = 0.26;

/** Lo que el muñeco necesita saber para moverse. */
export interface Estado {
  /** Metros por segundo sobre el suelo. */
  rapidez: number;
  enSuelo: boolean;
  /** Velocidad vertical; positiva hacia arriba. */
  subida: number;
  /** Radianes por segundo; se inclina hacia dentro de la curva. */
  giro: number;
}

const QUIETO: Estado = { rapidez: 0, enSuelo: true, subida: 0, giro: 0 };

interface Miembro {
  raiz: THREE.Group;
  medio: THREE.Group;
  punta: THREE.Group;
}

const mezclar = (a: number[], b: number[], t: number) => a.map((v, i) => lerp(v, b[i], t));

/** Ángulos de cadera, rodilla y tobillo para llevar el tobillo a (`z`, `y`), con la cadera a `alto`. */
function pierna(alto: number, z: number, y: number, punta: number) {
  const largo = clamp(Math.hypot(z, alto - y), 0.2, MUSLO + PANTORRILLA - 0.002);
  const rodilla = Math.PI - Math.acos((MUSLO ** 2 + PANTORRILLA ** 2 - largo ** 2) / (2 * MUSLO * PANTORRILLA));
  const adelanto = Math.acos((MUSLO ** 2 + largo ** 2 - PANTORRILLA ** 2) / (2 * MUSLO * largo));
  const muslo = -(Math.atan2(z, alto - y) + adelanto);
  return [muslo, rodilla, punta - muslo - rodilla];
}

/** Sitio del tobillo y giro del pie en un momento del paso (de 0 a 1). `c` va de andar (0) a correr (1). */
function paso(fase: number, apoyo: number, zancada: number, c: number) {
  const medio = (zancada * apoyo) / 2;
  const talon = lerp(0.09, 0.13, c);
  const empuje = lerp(0.6, 0.9, c);
  if (fase < apoyo) {
    // En el suelo: va hacia atrás a la misma velocidad a la que avanza el cuerpo, y así no patina.
    const s = fase / apoyo;
    const despegue = smoothstep(s, 0.5, 1);
    return [lerp(medio, -medio, s), TOBILLO + talon * despegue, lerp(-0.25, 0, smoothstep(s, 0, 0.25)) + empuje * despegue];
  }
  const s = (fase - apoyo) / (1 - apoyo);
  const arco = Math.sin(Math.PI * s ** 0.8);
  return [
    lerp(-medio, medio, (1 - Math.cos(Math.PI * s)) / 2),
    TOBILLO + talon * (1 - smoothstep(s, 0, 0.6)) + lerp(0.07, 0.36, c) * arco,
    lerp(empuje, -0.25, smoothstep(s, 0.1, 0.9)) + 0.5 * c * arco,
  ];
}

/** Muñeco articulado provisional, con los pies en el origen y mirando hacia +Z (su derecha es -X). */
export class Muneco {
  readonly grupo = new THREE.Group();
  private readonly cadera = new THREE.Group();
  private readonly pelvis = new THREE.Group();
  private readonly cintura = new THREE.Group();
  private readonly pecho = new THREE.Group();
  private readonly cuello = new THREE.Group();
  private readonly brazos: Miembro[];
  private readonly piernas: Miembro[];
  private readonly piel: THREE.Material;
  private readonly junta: THREE.Material;
  private fase = 0;
  private tiempo = Math.random() * 6;
  private aire = 0;
  private agachado = 0;
  private ladeo = 0;
  private volaba = false;
  private subidaPrevia = 0;

  constructor(color: number, conEspada = false) {
    this.piel = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
    this.junta = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.3), roughness: 0.5 });

    this.grupo.add(this.cadera);
    this.cadera.add(this.pelvis);
    this.elipsoide(this.pelvis, 0, 0.03, 0, 0.155, 0.11, 0.11);
    this.cintura.position.y = 0.12;
    this.pelvis.add(this.cintura);
    this.elipsoide(this.cintura, 0, 0.03, 0, 0.128, 0.15, 0.092);
    this.pecho.position.y = 0.13;
    this.cintura.add(this.pecho);
    this.elipsoide(this.pecho, 0, 0.1, 0, 0.172, 0.21, 0.112);
    this.elipsoide(this.pecho, 0, 0.2, 0, 0.215, 0.085, 0.09); // Los hombros.
    this.cuello.position.y = 0.32;
    this.pecho.add(this.cuello);
    this.hueso(this.cuello, 0.05, 0.062, -0.1);
    this.elipsoide(this.cuello, 0, 0.175, 0.01, 0.085, 0.118, 0.1);
    this.elipsoide(this.cuello, 0, 0.16, 0.112, 0.014, 0.024, 0.02); // La nariz: se ve hacia dónde mira.

    // Primero el lado izquierdo (+X) y luego el derecho.
    this.brazos = [1, -1].map((lado) => {
      const m = this.miembro(this.pecho, lado * 0.215, 0.22, [BRAZO, 0.05, 0.04], [ANTEBRAZO, 0.04, 0.03], 0.058);
      this.elipsoide(m.punta, 0, -0.045, 0, 0.032, 0.055, 0.042);
      return m;
    });
    this.piernas = [1, -1].map((lado) => {
      const m = this.miembro(this.cadera, lado * 0.095, 0, [MUSLO, 0.082, 0.055], [PANTORRILLA, 0.058, 0.036], 0.08);
      const pie = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.15, 6, 14).rotateX(Math.PI / 2), this.piel);
      this.poner(m.punta, pie, 0, TOBILLO * -0.5, 0.055);
      return m;
    });
    if (conEspada) this.brazos[1].punta.add(this.espada());
    this.animar(0);
  }

  animar(dt: number, { rapidez, enSuelo, subida, giro }: Estado = QUIETO) {
    this.tiempo += dt;
    const marcha = smoothstep(rapidez, 0, 1.2);
    const c = smoothstep(rapidez, 2.2, 7);
    const zancada = lerp(1.35, 3.6, c);
    const apoyo = lerp(0.6, 0.22, c);
    if (enSuelo) this.fase = (this.fase + (rapidez / zancada) * dt) % 1;

    // Al caer se encoge, más cuanto más fuerte es la caída, y se recupera enseguida.
    if (enSuelo && this.volaba) this.agachado = clamp(-this.subidaPrevia * 0.035, 0, 0.26);
    this.volaba = !enSuelo;
    this.subidaPrevia = subida;
    this.agachado = damp(this.agachado, 0, 9, dt);
    this.aire = damp(this.aire, enSuelo ? 0 : 1, enSuelo ? 22 : 16, dt);
    this.ladeo = damp(this.ladeo, clamp(-giro * rapidez * 0.006, -0.3, 0.3), 8, dt);

    const vaiven = Math.cos(2 * Math.PI * this.fase);
    const bote = Math.cos(4 * Math.PI * (this.fase - apoyo / 2));
    const respira = Math.sin(this.tiempo * 1.9);
    const enMarcha = CADERA - lerp(0.055, 0.1, c) + lerp(0.018, -0.045, c) * bote;
    const alto = lerp(CADERA - 0.035 + 0.004 * respira, enMarcha, marcha) - this.agachado;

    // Piernas: en el suelo mandan los pies; en el aire, la postura de salto.
    const cae = smoothstep(-subida, -3, 5);
    this.piernas.forEach((p, i) => {
      const quieto = i === 0 ? [0.12, TOBILLO, 0] : [-0.13, TOBILLO, 0];
      const pie = mezclar(quieto, paso((this.fase + i * 0.5) % 1, apoyo, zancada, c), marcha);
      const suelo = pierna(alto, pie[0], pie[1], pie[2]);
      const salto = i === 0 ? mezclar([-1.35, 1.6, 0.35], [-0.65, 0.75, 0.1], cae) : mezclar([0.35, 0.75, 0.6], [-0.05, 0.6, 0.3], cae);
      const [muslo, rodilla, tobillo] = mezclar(suelo, salto, this.aire);
      p.raiz.rotation.set(muslo, 0, (i === 0 ? 1 : -1) * lerp(0.07 * (1 - marcha), 0.05, this.aire));
      p.medio.rotation.x = rodilla;
      p.punta.rotation.x = tobillo;
    });
    this.cadera.position.y = alto;

    // Tronco: los hombros giran al revés que la cadera, y la cabeza sigue mirando al frente.
    const torsion = lerp(0.1, 0.2, c) * marcha * (1 - this.aire) * vaiven;
    const inclina = lerp(lerp(0.03, lerp(0.05, 0.27, c), marcha), lerp(0.18, 0.08, cae), this.aire) + this.agachado * 1.6;
    this.grupo.rotation.z = this.ladeo * (1 - this.aire);
    this.pelvis.rotation.set(inclina * 0.3, -torsion * 0.6, 0);
    this.cintura.rotation.set(inclina * 0.35, torsion, 0);
    this.pecho.rotation.set(inclina * 0.35 + 0.012 * respira, torsion * 0.7, 0);
    this.cuello.rotation.set(-inclina * 0.75, -torsion * 1.1, 0);

    // Brazos: el izquierdo bracea con la pierna contraria; el derecho lleva la espada atrás al correr.
    const [izquierdo, derecho] = this.brazos;
    const libre = mezclar([0.05, 0.16, -0.3], [lerp(0.4, 0.95, c) * vaiven + 0.1 * c, 0.14, lerp(-0.35, -1.55, c)], marcha);
    const armado = mezclar([0.02, -0.2, -0.35], [lerp(-0.25, -0.22, c) * vaiven + 0.55 * c, lerp(-0.2, -0.38, c), lerp(-0.4, -0.5, c)], marcha);
    const [ix, iz, ie] = mezclar(libre, mezclar([-0.9, 0.5, -0.8], [-0.5, 1.15, -0.5], cae), this.aire);
    const [dx, dz, de] = mezclar(armado, mezclar([0.6, -0.55, -0.5], [0.2, -1.0, -0.6], cae), this.aire);
    izquierdo.raiz.rotation.set(ix, 0, iz + 0.015 * respira);
    izquierdo.medio.rotation.x = ie;
    derecho.raiz.rotation.set(dx, 0, dz - 0.015 * respira);
    derecho.medio.rotation.x = de;

    // La hoja apunta a donde se le dice, sin que la arrastre el vaivén del brazo.
    const [baja, abre] = mezclar(mezclar([0.62, -0.3], [0.5, -0.45], marcha), mezclar([0.2, -2.45], [0.15, -2.1], this.aire), Math.max(c, this.aire));
    this.orientarMano(derecho, baja - this.agachado * 1.6, abre);
  }

  private readonly giroMano = new THREE.Quaternion();
  private readonly postura = new THREE.Euler(0, 0, 0, 'YXZ');

  private orientarMano({ medio, punta }: Miembro, baja: number, abre: number) {
    punta.quaternion.identity();
    for (let o: THREE.Object3D | null = medio; o && o !== this.grupo; o = o.parent) punta.quaternion.premultiply(o.quaternion);
    punta.quaternion.invert().multiply(this.giroMano.setFromEuler(this.postura.set(baja, abre, 0, 'YXZ')));
  }

  private poner(padre: THREE.Object3D, malla: THREE.Mesh, x: number, y: number, z: number) {
    malla.position.set(x, y, z);
    malla.castShadow = malla.receiveShadow = true;
    padre.add(malla);
  }

  private bola(padre: THREE.Object3D, radio: number) {
    this.poner(padre, new THREE.Mesh(new THREE.SphereGeometry(radio, 20, 14), this.junta), 0, 0, 0);
  }

  private elipsoide(padre: THREE.Object3D, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
    this.poner(padre, new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20).scale(rx, ry, rz), this.piel), x, y, z);
  }

  /** Tramo que se estrecha, desde la articulación hacia abajo (o hacia arriba si `largo` es negativo). */
  private hueso(padre: THREE.Object3D, arriba: number, abajo: number, largo: number) {
    this.poner(padre, new THREE.Mesh(new THREE.CylinderGeometry(arriba, abajo, Math.abs(largo), 20), this.piel), 0, -largo / 2, 0);
  }

  private miembro(padre: THREE.Object3D, x: number, y: number, alto: number[], bajo: number[], hombro: number): Miembro {
    const [raiz, medio, punta] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    raiz.position.set(x, y, 0);
    padre.add(raiz);
    this.bola(raiz, hombro);
    this.hueso(raiz, alto[1], alto[2], alto[0]);
    medio.position.y = -alto[0];
    raiz.add(medio);
    this.bola(medio, alto[2] * 1.12);
    this.hueso(medio, bajo[1], bajo[2], bajo[0]);
    punta.position.y = -bajo[0];
    medio.add(punta);
    this.bola(punta, bajo[2] * 1.1);
    return { raiz, medio, punta };
  }

  /** Espada recta, empuñada por el origen y con la hoja hacia +Z. */
  private espada() {
    const espada = new THREE.Group();
    espada.position.y = -0.05;
    const acero = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.3, metalness: 0.35 });
    const cuero = new THREE.MeshStandardMaterial({ color: 0x2a1d16, roughness: 0.8 });
    const laton = new THREE.MeshStandardMaterial({ color: 0xc09a4a, roughness: 0.4, metalness: 0.4 });
    // Sección en rombo, que se afila hacia la punta.
    const hoja = new THREE.CylinderGeometry(0.024, 0.032, 0.82, 4).rotateX(Math.PI / 2).scale(0.3, 1, 1);
    const punta = new THREE.ConeGeometry(0.024, 0.11, 4).rotateX(Math.PI / 2).scale(0.3, 1, 1);
    this.poner(espada, new THREE.Mesh(hoja, acero), 0, 0, 0.49);
    this.poner(espada, new THREE.Mesh(punta, acero), 0, 0, 0.955);
    this.poner(espada, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), laton), 0, 0, 0.075);
    this.poner(espada, new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 12).rotateX(Math.PI / 2), cuero), 0, 0, -0.04);
    this.poner(espada, new THREE.Mesh(new THREE.SphereGeometry(0.025, 14, 10), laton), 0, 0, -0.16);
    return espada;
  }
}
