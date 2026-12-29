import * as THREE from 'three/webgpu';
import { hash, positionLocal, sin, time, uniform, uv, vec3, vertexIndex } from 'three/tsl';
import { MaterialPelo } from './vivo';

/** A partir de esta distancia, en metros, se dibujan menos mechones; nunca menos de `MINIMO`. */
const CERCA = 2.4;
const MINIMO = 0.3;
/** Lo más que se desplazan las puntas, en metros, y el muelle que las lleva. */
const TOPE = 0.016;
const MUELLE = { fuerza: 260, frena: 17 };

/** El pelo de Sofi: sedoso, con las puntas sueltas, y con menos mechones cuanto más lejos. */
export class Pelaje {
  /** Cuánto se quedan atrás las puntas, desde el cuerpo. */
  private readonly tira = uniform(new THREE.Vector3());
  /** Seno y coseno (menos uno) de lo que se levanta el pecho: el pelo largo cae siempre a plomo. */
  private readonly plomo = uniform(new THREE.Vector2());
  private readonly abre = uniform(0);
  private readonly retuerce = uniform(0);
  /** El suelo bajo ella: altura e inclinación. */
  private readonly suelo = uniform(new THREE.Vector2());
  private readonly sitio = new THREE.Vector3(NaN);
  private readonly velocidad = new THREE.Vector3();
  private readonly falta = new THREE.Vector3();
  private readonly giro = new THREE.Quaternion();

  vestir(material: MaterialPelo) {
    // Es blanco: con el brillo del pelo negro parecería alambre.
    material.hebras = 0.6;
    material.lustre = 0.25;
    // Los bordes a medio tapar no guardan su transparencia en la imagen: si no, se oscurecen y salen motas grises.
    Object.assign(material, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    // De la raíz (0) a la punta (1).
    const punta = uv().y.mul(uv().y);
    const suelto = sin(positionLocal.x.mul(70).add(positionLocal.z.mul(48)).add(time.mul(2.1)));
    // Lo que mide cada mechón, en metros; el primero, solo si cuelga del tronco.
    const largo = uv(1).mul(0.1);
    const caido = largo.x.mul(uv().y);
    const { x, y, z } = positionLocal;
    const mueve = this.tira.mul(punta).mul(suelto.mul(0.35).add(1)).mul(largo.y.mul(16).min(1.4));
    const cae = vec3(0, this.plomo.y, this.plomo.x.negate()).mul(caido);
    const sacudido = vec3(x.mul(this.abre).add(y.sub(0.2).mul(this.retuerce)), x.mul(this.retuerce).negate(), 0).mul(punta).mul(largo.y.mul(12).min(1));
    const sitio = positionLocal.add(mueve).add(cae).add(sacudido).add(vec3(suelto.mul(punta).mul(0.0011), 0, 0)).toVar();
    // Lo que arrastra se tumba en el suelo y se abre, en vez de atravesarlo.
    const piso = this.suelo.x.add(z.mul(this.suelo.y)).add(hash(vertexIndex.div(2)).mul(0.007)).add(0.003);
    const hondo = piso.sub(sitio.y).max(0);
    material.positionNode = sitio.add(vec3(x.sign().mul(hondo).mul(0.5), hondo, hondo.mul(-0.3)));
  }

  /** Baraja los mechones para poder dibujar solo unos cuantos sin que quede ninguna calva. */
  aclarar(malla: THREE.Mesh) {
    const indice = malla.geometry.index!;
    const total = indice.count;
    indice.array = barajar(indice.array as Uint32Array, malla.geometry.attributes.position.count);
    const aqui = new THREE.Vector3();
    malla.onBeforeRender = (_r, _e, camara) => {
      malla.parent!.getWorldPosition(aqui);
      const cuanto = Math.min(1, Math.max(MINIMO, CERCA / aqui.distanceTo(camara.position)));
      malla.geometry.setDrawRange(0, Math.floor((total * cuanto) / 3) * 3);
    };
  }

  /** Las puntas van con retraso detrás del cuerpo, como colgadas de un muelle. `sube`, la altura del tronco; `inclina`, lo que se levanta el pecho. */
  mover(dt: number, grupo: THREE.Object3D, { sube, sacude, tiempo, inclina, cuesta, cuelga }: { sube: number; sacude: number; tiempo: number; inclina: number; cuesta: number; cuelga: number }) {
    this.plomo.value.set(Math.sin(inclina), Math.cos(inclina) - 1).multiplyScalar(1 - cuelga);
    this.suelo.value.set(-cuelga, Math.tan(cuesta));
    this.abre.value = 0.3 * sacude;
    this.retuerce.value = 0.3 * sacude * Math.sin(tiempo * 42 - 1.9);
    const { sitio, velocidad, falta, tira } = this;
    falta.set(grupo.position.x, grupo.position.y + sube, grupo.position.z);
    // Recién puesta, o si la han cambiado de sitio de golpe.
    if (!(sitio.distanceToSquared(falta) < 1)) {
      sitio.copy(falta);
      velocidad.set(0, 0, 0);
    }
    for (let resta = Math.min(dt, 0.1); resta > 1e-6; resta -= 1 / 120) {
      const paso = Math.min(resta, 1 / 120);
      velocidad.addScaledVector(this.lleva.subVectors(falta, sitio), MUELLE.fuerza * paso).multiplyScalar(Math.exp(-MUELLE.frena * paso));
      sitio.addScaledVector(velocidad, paso);
    }
    tira.value.subVectors(sitio, falta).multiplyScalar(0.12).applyQuaternion(this.giro.copy(grupo.quaternion).invert());
    tira.value.clampLength(0, TOPE);
  }
  private readonly lleva = new THREE.Vector3();
}

/** Los triángulos, mechón a mechón y en desorden (siempre el mismo). */
function barajar(indice: Uint32Array, vertices: number) {
  const jefe = Uint32Array.from({ length: vertices }, (_, i) => i);
  const raiz = (i: number) => {
    while (jefe[i] !== i) i = jefe[i] = jefe[jefe[i]];
    return i;
  };
  for (let i = 0; i < indice.length; i += 3) {
    const a = raiz(indice[i]);
    jefe[raiz(indice[i + 1])] = a;
    jefe[raiz(indice[i + 2])] = a;
  }
  const mechones = new Map<number, number[]>();
  for (let i = 0; i < indice.length; i += 3) {
    const a = raiz(indice[i]);
    const suyos = mechones.get(a);
    if (suyos) suyos.push(i);
    else mechones.set(a, [i]);
  }
  const lista = [...mechones.values()];
  let azar = 7;
  for (let i = lista.length - 1; i > 0; i--) {
    azar = (azar * 48271) % 2147483647;
    const j = azar % (i + 1);
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  const nuevo = new Uint32Array(indice.length);
  let k = 0;
  for (const suyos of lista) for (const i of suyos) for (let c = 0; c < 3; c++) nuevo[k++] = indice[i + c];
  return nuevo;
}
