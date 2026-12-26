/**
 * Un cuerpo de verdad (blender/luchador.py) puesto sobre las articulaciones del muñeco: se mueve con todas sus animaciones. Los huesos
 * no están en la escena: cada fotograma se ponen donde está la pieza del muñeco que siguen.
 */
import * as THREE from 'three/webgpu';
import { normalViewGeometry, positionViewDirection, smoothstep } from 'three/tsl';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { doblarPierna, doblarTorso, plegar } from './arrugas';
import { bajar } from './carga';
import type { Mano } from './manos';
import { MaterialPelo, MaterialPiel } from './vivo';

type Material = THREE.MeshStandardMaterial | THREE.MeshStandardNodeMaterial;

/** Lo que mueve a cada hueso: la pieza del muñeco. */
export interface Piezas {
  pelvis: THREE.Object3D;
  cintura: THREE.Object3D;
  pecho: THREE.Object3D;
  cuello: THREE.Object3D;
  /** Izquierdo y derecho. */
  brazos: readonly { hombro?: THREE.Object3D; raiz: THREE.Object3D; medio: THREE.Object3D; punta: THREE.Object3D }[];
  piernas: readonly { raiz: THREE.Object3D; medio: THREE.Object3D; punta: THREE.Object3D }[];
  manos: readonly Mano[];
}

interface Modelo {
  mallas: THREE.SkinnedMesh[];
  nombres: string[];
  inversas: THREE.Matrix4[];
  /** Dónde nace cada tramo de los dedos, desde el anterior. */
  nudillos: Map<string, THREE.Vector3>;
  /** Dónde se dobla la puntera, desde el tobillo; izquierda y derecha. */
  punteras: THREE.Vector3[];
}

let modelo: Promise<Modelo> | undefined;

/** Lo descarga una sola vez. */
export function cargarCuerpo(url: string) {
  const lector = () => new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`));
  return (modelo ??= bajar(url).then((datos) => lector().parseAsync(datos, '')).then(({ scene }) => {
    scene.updateMatrixWorld(true);
    let apuntado = '';
    const mallas: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => {
      if (typeof o.userData.reposo === 'string') apuntado = o.userData.reposo;
      if (o instanceof THREE.SkinnedMesh) mallas.push(o);
    });
    const reposo = new Map(Object.entries(JSON.parse(apuntado) as Record<string, number[]>).map(([nombre, [x, y, z, ...g]]) => [nombre, new THREE.Matrix4().set(g[0], g[3], g[6], x, g[1], g[4], g[7], y, g[2], g[5], g[8], z, 0, 0, 0, 1)]));
    const nombres = mallas[0].skeleton.bones.map((b) => b.name);
    const inversas = nombres.map((n) => reposo.get(n)!.clone().invert());
    const nudillos = new Map<string, THREE.Vector3>();
    for (const [nombre, m] of reposo) {
      const [, k, j, s] = /^dedo(\d)(\d)_(.)$/.exec(nombre) ?? [];
      if (!k) continue;
      const padre = reposo.get(j === '0' ? `mano_${s}` : `dedo${k}${Number(j) - 1}_${s}`)!;
      nudillos.set(nombre, new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(padre.clone().invert()));
    }
    const punteras = ['i', 'd'].map((s) => new THREE.Vector3().setFromMatrixPosition(reposo.get(`punta_${s}`)!).sub(new THREE.Vector3().setFromMatrixPosition(reposo.get(`pie_${s}`)!)));
    return { mallas, nombres, inversas, nudillos, punteras };
  }));
}

const [q, r] = [new THREE.Quaternion(), new THREE.Quaternion()];
const IGUAL = new THREE.Vector3(1, 1, 1);
const local = new THREE.Matrix4();
const sitio = new THREE.Vector3();

/** Deja en `giro` solo esa parte de lo que se tuerce sobre su propio eje, que es el Y. */
function torcer(giro: THREE.Quaternion, cuanto: number) {
  r.set(0, giro.y, 0, giro.w).normalize();
  if (r.w < 0) r.set(0, -r.y, 0, -r.w);
  giro.multiply(q.copy(r).invert());
  return giro.multiply(q.identity().slerp(r, cuanto));
}

/** La piel deja pasar algo de luz y el pelo brilla a lo largo. Lo demás se queda como viene. */
function avivar(original: THREE.MeshStandardMaterial): Material {
  const pelo = original.name === 'pelo' || original.name === 'vello';
  if (original.name === 'ojo') {
    // A la sombra de la ceja, el marrón se vería negro.
    const ojo = original.clone();
    ojo.color.setRGB(1.9, 2.15, 2.3);
    return ojo;
  }
  if (!pelo && !/^cara|^piel/.test(original.name)) return original.clone();
  const material = pelo ? new MaterialPelo() : new MaterialPiel();
  THREE.MeshStandardMaterial.prototype.copy.call(material, original);
  if (pelo) {
    // Recortado y no transparente: así no hay que ordenar miles de mechones. Los bordes los suaviza el antidentado.
    Object.assign(material, { transparent: false, depthWrite: true, alphaTest: original.name === 'vello' ? 0.2 : 0.35, alphaToCoverage: true, side: THREE.DoubleSide });
    // La luz, la de la piel de debajo, se mire la tira por donde se mire.
    material.normalNode = normalViewGeometry;
    material.map!.anisotropy = 4;
    if (original.name === 'vello') {
      // De frente ya lo lleva pintado la piel, y encima se vería a puntos: solo asoma en el contorno.
      material.color.setRGB(3, 2.4, 2);
      material.opacityNode = smoothstep(0.5, 0.12, normalViewGeometry.dot(positionViewDirection).abs());
    }
  } else {
    // La luz de la calle lo deja oscuro y rojizo: con esto se acerca a la piel de las láminas.
    material.color.setRGB(1.32, 1.42, 1.46);
  }
  return material;
}

export class Cuerpo extends THREE.Group {
  readonly materiales: Material[] = [];
  private readonly huesos: THREE.Bone[];
  private readonly mueve: (() => void)[] = [];

  constructor({ mallas, nombres, inversas, nudillos, punteras }: Modelo, piezas: Piezas) {
    super();
    this.huesos = nombres.map((name) => Object.assign(new THREE.Bone(), { name, matrixAutoUpdate: false, matrixWorldAutoUpdate: false }));
    const esqueleto = new THREE.Skeleton(this.huesos, inversas);
    const vistos = new Map<THREE.Material, Material>();
    for (const m of mallas) {
      const original = m.material as THREE.MeshStandardMaterial;
      if (!vistos.has(original)) vistos.set(original, avivar(original));
      const malla = new THREE.SkinnedMesh(m.geometry, vistos.get(original));
      malla.name = m.name;
      malla.castShadow = malla.receiveShadow = true;
      malla.frustumCulled = false;
      plegar(malla);
      malla.bind(esqueleto, new THREE.Matrix4());
      this.add(malla);
    }
    this.materiales.push(...vistos.values());

    for (const prenda of this.children.filter((m) => m.name === 'camiseta' || m.name === 'correa') as THREE.SkinnedMesh[]) this.mueve.push(() => doblarTorso(prenda, piezas.pelvis.matrixWorld, piezas.pecho.matrixWorld, piezas.brazos.map((b) => b.raiz.matrixWorld)));

    const hueso = new Map(this.huesos.map((h) => [h.name, h.matrixWorld]));
    const igual = (nombre: string, pieza: THREE.Object3D) => this.mueve.push(() => hueso.get(nombre)?.copy(pieza.matrixWorld));
    /** Como la pieza, pero con solo parte de lo que se tuerce: así la carne no se retuerce como un caramelo. */
    const tuerce = (nombre: string, pieza: THREE.Object3D, giro: () => THREE.Quaternion, cuanto: number) =>
      this.mueve.push(() => {
        local.compose(pieza.position, torcer(giro(), cuanto), IGUAL);
        hueso.get(nombre)?.multiplyMatrices(pieza.parent!.matrixWorld, local);
      });
    igual('pelvis', piezas.pelvis);
    igual('cintura', piezas.cintura);
    igual('pecho', piezas.pecho);
    igual('cuello', piezas.cuello);
    const giro = new THREE.Quaternion();
    // La nuca gira la mitad que la cabeza.
    this.mueve.push(() => {
      local.compose(piezas.cuello.position, giro.identity().slerp(piezas.cuello.quaternion, 0.5), IGUAL);
      hueso.get('nuca')?.multiplyMatrices(piezas.pecho.matrixWorld, local);
    });
    ['i', 'd'].forEach((s, i) => {
      const [brazo, pierna, mano] = [piezas.brazos[i], piezas.piernas[i], piezas.manos[i]];
      igual(`hombro_${s}`, brazo.hombro!);
      igual(`brazo_${s}`, brazo.raiz);
      tuerce(`brazoS_${s}`, brazo.raiz, () => giro.copy(brazo.raiz.quaternion), 0);
      igual(`antebrazo_${s}`, brazo.medio);
      // La parte de la muñeca se tuerce con la mano, pero no se dobla con ella.
      const codo = new THREE.Quaternion();
      this.mueve.push(() => {
        r.set(0, brazo.punta.quaternion.y, 0, brazo.punta.quaternion.w).normalize();
        local.compose(brazo.medio.position, codo.copy(brazo.medio.quaternion).multiply(r), IGUAL);
        hueso.get(`antebrazoG_${s}`)?.multiplyMatrices(brazo.raiz.matrixWorld, local);
      });
      igual(`mano_${s}`, mano.malla);
      this.mueve.push(() => {
        mano.doblar((k, j, g) => {
          const nombre = `dedo${k}${j}_${s}`;
          const padre = hueso.get(j ? `dedo${k}${j - 1}_${s}` : `mano_${s}`)!;
          hueso.get(nombre)?.multiplyMatrices(padre, local.compose(nudillos.get(nombre)!, g, IGUAL));
        });
      });
      // Los muslos cuelgan de la cadera, no de la pelvis.
      igual(`muslo_${s}`, pierna.raiz);
      tuerce(`musloS_${s}`, pierna.raiz, () => giro.copy(pierna.raiz.quaternion), 0);
      igual(`pierna_${s}`, pierna.medio);
      igual(`pie_${s}`, pierna.punta);
      const vaqueros = this.children.find((m) => m.name === 'vaqueros') as THREE.SkinnedMesh | undefined;
      if (vaqueros) this.mueve.push(() => doblarPierna(vaqueros, i as 0 | 1, piezas.pelvis.matrixWorld, pierna.raiz.matrixWorld, pierna.medio.matrixWorld));
      // Con el talón en alto y la puntera en el suelo, la puntera se queda plana.
      this.mueve.push(() => {
        const pie = pierna.punta.matrixWorld;
        const cae = Math.asin(THREE.MathUtils.clamp(-pie.elements[9], -1, 1));
        const alto = sitio.copy(punteras[i]).applyMatrix4(pie).y - (this.parent?.matrixWorld.elements[13] ?? 0);
        const dobla = THREE.MathUtils.clamp(cae, 0, 0.8) * (1 - THREE.MathUtils.smoothstep(alto, 0.07, 0.2));
        hueso.get(`punta_${s}`)?.multiplyMatrices(pie, local.compose(punteras[i], giro.set(-Math.sin(dobla / 2), 0, 0, Math.cos(dobla / 2)), IGUAL));
      });
    });
  }

  /** Va la última en el muñeco: para entonces sus piezas ya están en su sitio. */
  override updateMatrixWorld(fuerza?: boolean) {
    super.updateMatrixWorld(fuerza);
    for (const mover of this.mueve) mover();
  }

  destellar(r: number, g: number, b: number) {
    for (const m of this.materiales) m.emissive.setRGB(r, g, b);
  }
}
