/**
 * Un cuerpo de verdad (blender/luchador.py) puesto sobre las articulaciones del muñeco: se mueve con todas sus animaciones. Los huesos
 * no están en la escena: cada fotograma se ponen donde está la pieza del muñeco que siguen.
 */
import * as THREE from 'three/webgpu';
import { cameraProjectionMatrix, materialRoughness, mix, normalViewGeometry, positionGeometry, positionView, positionViewDirection, smoothstep, uniform, vec4, vertexColor } from 'three/tsl';
import { doblarPierna, doblarTorso, juntar, normales, plegar } from './arrugas';
import { anotar, bajar, empezarA } from './carga';
import { compartir } from './compartir';
import { type Animo, arrugar, esconderAxila, Expresion, gesticular, type Musculo, type Pliegue } from './expresion';
import type { Mano } from './manos';
import { abrirModelo } from './modelos';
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
  /** La media funda, a la espalda. */
  funda?: THREE.Object3D;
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

/** La espada, de blender/espada.py: la mano, en el origen, y la hoja hacia +Z. */
export async function cargarEspada(url: string) {
  const scene = await abrirModelo(await bajar(url));
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return scene;
}

/** Lo descarga una sola vez. */
export function cargarCuerpo(url: string) {
  return (modelo ??= bajar(url).then((datos) => abrirModelo(datos, () => empezarA('Montando el protagonista'))).then((scene) => {
    anotar('Protagonista descomprimido');
    empezarA('Vistiendo al protagonista');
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
const EJE = new THREE.Vector3(0, 1, 0);
const local = new THREE.Matrix4();
const sitio = new THREE.Vector3();
const puntos = [0, 1, 2, 3].map(() => new THREE.Vector3());
const ejes = [0, 1, 2].map(() => new THREE.Vector3());

/** Deja en `giro` solo esa parte de lo que se tuerce sobre su propio eje, que es el Y. */
function torcer(giro: THREE.Quaternion, cuanto: number) {
  r.set(0, giro.y, 0, giro.w).normalize();
  if (r.w < 0) r.set(0, -r.y, 0, -r.w);
  giro.multiply(q.copy(r).invert());
  return giro.multiply(q.identity().slerp(r, cuanto));
}

/** El color de cada vértice de la piel viene dividido por esto, para poder también aclarar (en blender/luchador.py). */
const CLAREA = 1.5;
/** Qué parte de lo que se tuercen el brazo y la muñeca lleva cada hueso, de arriba abajo (también en luchador.py). */
const REPARTE = { brazo: { brazoS: 0.2, brazoT: 0.47, brazoU: 0.73 }, antebrazo: { antebrazoT: 0.33, antebrazoU: 0.67 } };
/** Desde dónde se mide lo que se tuerce el brazo izquierdo: por delante, a media altura. Desde el brazo colgando, al subir el codo salía casi media vuelta que no era. */
const A_MEDIAS = new THREE.Vector3(0.4, 0, 1).normalize();
/** Con el brazo en alto, cuánto más se queda el hombro, y entre qué alturas del codo (de -1, colgando, a 1). */
const EN_ALTO = { hombro: 0.35, desde: -0.1, hasta: 0.5 };
/** En la postura de victoria, lo que se gira la carne del brazo derecho para que se le vea el bíceps, como en la lámina (radianes). */
const ENSEÑA = { brazoS: 0.5, brazoT: 0.9, brazoU: 1.2 };
/** Lo más que se le deja torcido un brazo, y lo que se desenrosca por fotograma si se pasa (radianes). */
const ENROSCA = 4;
const DESENROSCA = 0.45;
/** Al torcer la muñeca: pasado `codo`, parte de lo que se tuerce se lo queda el codo: todo en el antebrazo, la carne se estruja. */
const MUÑECA = { codo: 1.3, cede: 0.45 };

/** Lo que se tuerce sobre su eje, sin saltar de media vuelta a menos media: sigue por donde iba. */
class Vuelta {
  private va = 0;
  seguir({ y, w }: THREE.Quaternion) {
    const entera = 2 * Math.PI;
    let a = 2 * Math.atan2(y, w);
    a += entera * Math.round((this.va - a) / entera);
    if (Math.abs(a) > ENROSCA) a -= entera * Math.sign(a);
    const falta = a - this.va;
    this.va = Math.abs(falta) > Math.PI ? this.va + DESENROSCA * Math.sign(falta) : a;
    return this.va;
  }
}

/** La funda vacía, tumbada en la correa: cuánto baja por ella, a qué distancia de su medio se mira por dónde va la correa, y su medio y lo que ocupa hacia el cuerpo (FUNDA, en blender/correas.py). Metros. */
const TUMBADA = { baja: 0.065, mira: 0.045, medio: 0.149, gorda: 0.0185 } as const;

/** Lo mate que es la piel del cuerpo, y a qué distancia por encima de la costura del cuello empieza a mandar el brillo de la cara. */
const MATE = 0.72;
const BRILLA = [0.005, 0.085] as const;

/** La piel deja pasar algo de luz y el pelo brilla a lo largo. Lo demás se queda como viene. */
export function avivar(original: THREE.MeshStandardMaterial): Material {
  const pelo = original.name === 'pelo' || original.name.startsWith('vello');
  if (original.name === 'ojo') {
    // A la sombra de la ceja, el marrón se vería negro.
    const ojo = original.clone();
    ojo.color.setRGB(1.9, 2.15, 2.3);
    return ojo;
  }
  if (!pelo && !/^cara|^piel/.test(original.name)) {
    const otro = original.clone();
    if (original.name === 'boca') otro.color.multiplyScalar(CLAREA); // Va en la misma malla que la cara.
    return otro;
  }
  const material = pelo ? new MaterialPelo() : new MaterialPiel();
  THREE.MeshStandardMaterial.prototype.copy.call(material, original);
  if (pelo) {
    // Recortado y no transparente: así no hay que ordenar miles de mechones. Los bordes los suaviza el antidentado.
    Object.assign(material, { transparent: false, depthWrite: true, alphaTest: original.name.startsWith('vello') ? 0.2 : 0.35, alphaToCoverage: true, side: THREE.DoubleSide });
    // La luz, la de la piel de debajo, se mire la tira por donde se mire.
    material.normalNode = normalViewGeometry;
    material.map!.anisotropy = 4;
    if (original.name.startsWith('vello')) material.color.setRGB(0.05, 0.032, 0.024);
    if (original.name === 'vello') {
      // De frente ya lo lleva pintado la piel, y encima se vería a puntos: solo asoma en el contorno.
      material.opacityNode = smoothstep(0.5, 0.12, normalViewGeometry.dot(positionViewDirection).abs());
    }
  } else {
    // La luz de la calle lo deja oscuro y rojizo: con esto se acerca a la piel de las láminas.
    material.color.setRGB(1.38, 1.33, 1.52).multiplyScalar(CLAREA);
    if (original.name.startsWith('piel-cuerpo')) esconderAxila(material as MaterialPiel);
    // El cuello de la cabeza se funde con el del cuerpo: su transparencia viene con el color de cada vértice.
    if (original.name.startsWith('cara')) {
      Object.assign(material, { transparent: true, depthWrite: true, forceSinglePass: true });
      // Y va perdiendo el brillo hasta quedar igual de mate. La altura sobre la costura, como `raya_del_cuello` en blender/luchador.py.
      const { x, y, z } = positionGeometry;
      const sobre = y.sub(1.592).add(z.mul(0.25)).sub(x.abs().sub(0.055).max(0).mul(1.5)).sub(smoothstep(0.045, 0, z).mul(0.021));
      (material as MaterialPiel).roughnessNode = mix(MATE, original.name === 'cara' ? arrugar(material as MaterialPiel) : materialRoughness, smoothstep(...BRILLA, sobre));
      (material as MaterialPiel).maskShadowNode = vertexColor().a.greaterThan(0.99); // Y esa franja no da sombra a la que tiene debajo.
    }
  }
  return material;
}

/** Mientras sube o baja el brazo derecho, lo que la piel del tronco cede ante la camiseta y la correa (metros). */
const cede = uniform(0);
const CEDE = 0.035;

/**
 * Al levantar el brazo la piel resbala por debajo de la tela, y a medio camino la cruzaba: se dibuja como si estuviera algo más lejos, sin moverla de su
 * sitio. Cede la piel y no se adelanta la tela, que taparía la espada y el cinturón. Solo el tronco: ni los brazos ni el cuello.
 */
function bajoLaTela(material: THREE.MeshStandardNodeMaterial) {
  const { x, y } = positionGeometry;
  const tronco = smoothstep(0.3, 0.2, x.abs()).mul(smoothstep(1.56, 1.5, y));
  const aqui = cameraProjectionMatrix.mul(vec4(positionView, 1));
  const detras = cameraProjectionMatrix.mul(vec4(positionView.xy, positionView.z.sub(cede.mul(tronco)), 1));
  material.vertexNode = vec4(aqui.xy, detras.z.div(detras.w).mul(aqui.w), aqui.w);
}

/**
 * Los huesos del brazo derecho que llevan tela, celebrando y respecto al pecho: sitio y giro. Con ellos y su forma esculpida, la camiseta queda con el
 * arco de la celebración, quieta sobre las costillas. Si cambia esa postura (VICTORIA, en muneco.ts), hay que volver a sacarlos del juego.
 */
const TELA_QUIETA: Record<string, number[]> = {
  hombro_d: [-0.045, 0.215, 0, -0.001, 0.025, -0.04, 0.9989],
  brazoM_d: [-0.2218, 0.2342, 0.0088, -0.2899, 0.0893, -0.5788, 0.757],
  brazoS_d: [-0.2218, 0.2342, 0.0088, 0.52, -0.1498, 0.684, -0.4892],
  brazoT_d: [-0.2218, 0.2342, 0.0088, 0.4633, -0.1887, 0.7236, -0.4755],
  brazoU_d: [-0.2218, 0.2342, 0.0088, 0.4378, -0.2051, 0.7393, -0.4687],
};

/** Las pasadas con que se alisa esa tela: por delante y en la sisa, ninguna; por detrás, donde la de la celebración hace un pliegue, todas. */
const ALISA_TELA = 60;

/**
 * La camiseta de la celebración, pasada a una forma que va pegada al pecho: con el brazo derecho de la tela en reposo, queda igual que celebrando,
 * mueva él el suyo como lo mueva. Va detrás de las demás formas.
 */
function aquietar(g: THREE.BufferGeometry, nombres: string[], inversas: THREE.Matrix4[]) {
  const { position, skinIndex, skinWeight } = g.attributes as Record<string, THREE.BufferAttribute>;
  const gloria = g.morphAttributes.position![(g.userData.gestos as number) - 1];
  const delPecho = inversas[nombres.indexOf('pecho')].clone().invert();
  const lleva = nombres.map((n, i) => (TELA_QUIETA[n] ? delPecho.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3().fromArray(TELA_QUIETA[n]), new THREE.Quaternion().fromArray(TELA_QUIETA[n], 3).normalize(), IGUAL)).multiply(inversas[i]) : undefined));
  const iguales = juntar(position);
  const d = new Float32Array(position.count * 3);
  const [p, v, w] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).add(v.fromBufferAttribute(gloria, i));
    v.copy(p);
    for (let j = 0; j < 4; j++) {
      const hueso = lleva[skinIndex.getComponent(i, j)];
      if (hueso) v.addScaledVector(w.copy(p).applyMatrix4(hueso).sub(p), skinWeight.getComponent(i, j));
    }
    v.sub(w.fromBufferAttribute(position, i)).toArray(d, i * 3);
  }
  // Por la espalda se alisa lo que se mueve, no la tela.
  const vecinos = new Map<number, Set<number>>();
  const caras = g.index!.array;
  for (let f = 0; f < caras.length; f += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [iguales[caras[f + k]], iguales[caras[f + ((k + 1) % 3)]]];
      if (!vecinos.has(a)) vecinos.set(a, new Set());
      if (!vecinos.has(b)) vecinos.set(b, new Set());
      vecinos.get(a)!.add(b);
      vecinos.get(b)!.add(a);
    }
  const { smoothstep } = THREE.MathUtils;
  const detras = [...vecinos].map(([i, suyos]) => ({ i, suyos: [...suyos], cuanto: smoothstep(-position.getZ(i), 0.0, 0.05) })).filter((x) => x.cuanto > 0);
  for (let pasada = 0; pasada < ALISA_TELA; pasada++) {
    const antes = d.slice();
    for (const { i, suyos, cuanto } of detras)
      for (let k = 0; k < 3; k++) {
        let suma = 0;
        for (const j of suyos) suma += antes[j * 3 + k];
        d[i * 3 + k] += 0.5 * cuanto * (suma / suyos.length - antes[i * 3 + k]);
      }
  }
  for (let i = 0; i < position.count; i++) for (let k = 0; k < 3; k++) d[i * 3 + k] = d[iguales[i] * 3 + k];
  const recta = normales(position.array, undefined, caras, iguales);
  g.morphAttributes.position!.push(new THREE.BufferAttribute(d, 3));
  g.morphAttributes.normal?.push(new THREE.BufferAttribute(normales(position.array, d, caras, iguales).map((n, i) => n - recta[i]), 3));
  g.userData.quieta = g.morphAttributes.position!.length - 1;
}

/** Lo que no da sombra, porque no se vería: lo de dentro de la boca y los ojos, el vello y las canas, que ya van entre la barba. */
const SIN_SOMBRA = /^(boca|encias|dientes|lengua|ojo|pestañas|vello.*)$/;

/** Pone al final las caras que tapa la camiseta (`_tapa`, de blender/camiseta.py): con ella puesta no se dibujan, y así no asoma la piel. */
function apartar(g: THREE.BufferGeometry) {
  const tapa = g.getAttribute('_tapa');
  if (!tapa) return;
  const caras = g.index!.array;
  const [ve, esconde]: number[][] = [[], []];
  for (let f = 0; f < caras.length; f += 3) {
    const tres = [caras[f], caras[f + 1], caras[f + 2]];
    (tres.every((i) => tapa.getX(i) > 0.5) ? esconde : ve).push(...tres);
  }
  g.setIndex([...ve, ...esconde]);
  g.deleteAttribute('_tapa');
  g.userData.ve = ve.length;
}

export class Cuerpo extends THREE.Group {
  readonly materiales: Material[] = [];
  private readonly huesos: THREE.Bone[];
  private readonly expresion: Expresion;
  private readonly cabeza: THREE.Object3D;
  private readonly mueve: (() => void)[] = [];
  private readonly quietos: { hueso: THREE.Bone; suyo: THREE.Bone; quieto: THREE.Matrix4 }[];

  constructor({ mallas, nombres, inversas, nudillos, punteras }: Modelo, private readonly piezas: Piezas) {
    super();
    this.huesos = nombres.map((name) => Object.assign(new THREE.Bone(), { name, matrixAutoUpdate: false, matrixWorldAutoUpdate: false }));
    const esqueleto = new THREE.Skeleton(this.huesos, inversas);
    // La tela tiene su propio brazo derecho, que puede quedarse quieto mientras el de verdad sube.
    this.quietos = this.huesos
      .filter((h) => h.name in TELA_QUIETA)
      .map((hueso) => ({
        hueso,
        suyo: Object.assign(new THREE.Bone(), { name: hueso.name, matrixAutoUpdate: false, matrixWorldAutoUpdate: false }),
        quieto: inversas[nombres.indexOf('pecho')].clone().multiply(inversas[nombres.indexOf(hueso.name)].clone().invert()),
      }));
    const deTela = new THREE.Skeleton(this.huesos.map((h) => this.quietos.find((x) => x.hueso === h)?.suyo ?? h), inversas);
    const vistos = new Map<THREE.Material, Material>();
    for (const m of mallas) {
      const original = m.material as THREE.MeshStandardMaterial;
      const esTela = m.name === 'camiseta' || m.name === 'correa';
      if (!vistos.has(original)) {
        vistos.set(original, avivar(original));
        if (/^piel-cuerpo|^vello/.test(original.name)) bajoLaTela(vistos.get(original) as THREE.MeshStandardNodeMaterial);
      }
      const malla = new THREE.SkinnedMesh(m.geometry, vistos.get(original)!);
      malla.name = m.name;
      malla.castShadow = !SIN_SOMBRA.test(original.name) && m.name !== 'barba-canas';
      malla.receiveShadow = true;
      malla.frustumCulled = false;
      if (!gesticular(malla)) plegar(malla);
      else if (esTela) {
        // El modelo se abre una vez y puede servir para varios: la forma se añade solo la primera.
        if (malla.geometry.userData.quieta === undefined) aquietar(malla.geometry, nombres, inversas);
        malla.morphTargetInfluences = malla.geometry.morphAttributes.position!.map(() => 0);
      }
      apartar(malla.geometry);
      malla.bind(esTela ? deTela : esqueleto, new THREE.Matrix4());
      this.add(malla);
    }
    this.materiales.push(...vistos.values());
    this.expresion = new Expresion(this.children as THREE.SkinnedMesh[]);
    compartir(this.children as THREE.SkinnedMesh[]);
    this.cabeza = piezas.cuello;
    this.vestir(true);

    for (const prenda of this.children.filter((m) => m.name === 'camiseta' || m.name === 'correa') as THREE.SkinnedMesh[]) this.mueve.push(() => doblarTorso(prenda, piezas.pelvis.matrixWorld, piezas.pecho.matrixWorld));

    const hueso = new Map(this.huesos.map((h) => [h.name, h.matrixWorld]));
    const igual = (nombre: string, pieza: THREE.Object3D) => this.mueve.push(() => hueso.get(nombre)?.copy(pieza.matrixWorld));
    /** Como la pieza, pero con solo parte de lo que se tuerce: así la carne no se retuerce como un caramelo. */
    const tuerce = (nombre: string, pieza: THREE.Object3D, giro: () => THREE.Quaternion, cuanto: number) =>
      this.mueve.push(() => {
        local.compose(pieza.position, torcer(giro(), cuanto), IGUAL);
        hueso.get(nombre)?.multiplyMatrices(pieza.parent!.matrixWorld, local);
      });
    /** Está donde el hijo y gira a medias entre el padre y él: en el hombro y el codo guarda el volumen. */
    const media = (nombre: string, padre: string, hijo: string) => {
      const [m, p, h] = [nombre, padre, hijo].map((n) => hueso.get(n)!);
      const reposo = (n: string) => new THREE.Quaternion().setFromRotationMatrix(inversas[nombres.indexOf(n)].clone().invert());
      const suelto = reposo(padre).invert().multiply(reposo(hijo));
      this.mueve.push(() => {
        q.setFromRotationMatrix(p).multiply(suelto).slerp(r.setFromRotationMatrix(h), 0.5);
        m.compose(sitio.setFromMatrixPosition(h), q, IGUAL);
      });
    };
    igual('pelvis', piezas.pelvis);
    igual('cintura', piezas.cintura);
    igual('pecho', piezas.pecho);
    igual('cuello', piezas.cuello);
    if (piezas.funda) igual('funda', piezas.funda);
    const giro = new THREE.Quaternion();
    // La nuca gira la mitad que la cabeza.
    this.mueve.push(() => {
      local.compose(piezas.cuello.position, giro.identity().slerp(piezas.cuello.quaternion, 0.5), IGUAL);
      hueso.get('nuca')?.multiplyMatrices(piezas.pecho.matrixWorld, local);
    });
    ['i', 'd'].forEach((s, i) => {
      const [brazo, pierna, mano] = [piezas.brazos[i], piezas.piernas[i], piezas.manos[i]];
      const codo = new THREE.Quaternion();
      igual(`hombro_${s}`, brazo.hombro!);
      igual(`brazo_${s}`, brazo.raiz);
      const deMedias = A_MEDIAS.clone().setX(A_MEDIAS.x * (i ? -1 : 1));
      const enReposo = (n: string) => new THREE.Quaternion().setFromRotationMatrix(inversas[nombres.indexOf(n)].clone().invert());
      const nace = enReposo(`hombro_${s}`).invert().multiply(enReposo(`brazo_${s}`));
      const base = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0).applyQuaternion(nace), deMedias).multiply(nace);
      const [delBrazo, deLaMano] = [new Vuelta(), new Vuelta()];
      this.mueve.push(() => {
        codo.setFromUnitVectors(deMedias, sitio.set(0, -1, 0).applyQuaternion(brazo.raiz.quaternion)).multiply(base);
        const vuelta = delBrazo.seguir(q.copy(codo).invert().multiply(brazo.raiz.quaternion));
        // Con el brazo en alto, lo que se tuerce se lo queda el hombro: el bíceps y el tríceps van rectos.
        const alza = EN_ALTO.hombro * THREE.MathUtils.smoothstep(sitio.set(0, -1, 0).applyQuaternion(brazo.raiz.quaternion).y, EN_ALTO.desde, EN_ALTO.hasta);
        // Primero se gira la carne y luego, ya con el brazo arriba, entra lo esculpido: a la vez, a medio camino se pellizcaba.
        const gana = i ? THREE.MathUtils.smoothstep(this.victoria, 0, 0.75) : 0;
        for (const [nombre, normal] of Object.entries(REPARTE.brazo)) {
          const parte = normal + (1 - normal) * alza * (1 - gana);
          local.compose(brazo.raiz.position, giro.copy(codo).multiply(r.setFromAxisAngle(EJE, vuelta * parte + ENSEÑA[nombre as keyof typeof ENSEÑA] * gana)), IGUAL);
          hueso.get(`${nombre}_${s}`)?.multiplyMatrices(brazo.raiz.parent!.matrixWorld, local);
        }
      });
      media(`brazoM_${s}`, `hombro_${s}`, `brazoS_${s}`);
      // La parte de la muñeca se tuerce con la mano, pero no se dobla con ella.
      this.mueve.push(() => {
        const vuelta = deLaMano.seguir(brazo.punta.quaternion);
        const cede = Math.sign(vuelta) * MUÑECA.cede * Math.max(0, Math.abs(vuelta) - MUÑECA.codo);
        for (const [nombre, parte] of [['antebrazo', 0] as const, ...Object.entries(REPARTE.antebrazo)]) {
          local.compose(brazo.medio.position, codo.copy(brazo.medio.quaternion).multiply(r.setFromAxisAngle(EJE, THREE.MathUtils.lerp(cede, vuelta, parte))), IGUAL);
          hueso.get(`${nombre}_${s}`)?.multiplyMatrices(brazo.raiz.matrixWorld, local);
        }
        r.set(0, brazo.punta.quaternion.y, 0, brazo.punta.quaternion.w).normalize();
        local.compose(brazo.medio.position, codo.copy(brazo.medio.quaternion).multiply(r), IGUAL);
        hueso.get(`antebrazoG_${s}`)?.multiplyMatrices(brazo.raiz.matrixWorld, local);
      });
      media(`antebrazoM_${s}`, `brazo_${s}`, `antebrazo_${s}`);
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
      if (hueso.has(`musloM_${s}`)) media(`musloM_${s}`, 'pelvis', `musloS_${s}`);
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

  /** Cuánto está la funda vacía tumbada en la correa, de 0 a 1. Solo sin camiseta: si no, asomaba suelta sobre el hombro. */
  vacia = 0;
  /** Los cantos de la correa de la piel por encima y por debajo de donde se tumba la funda. */
  private cantos?: { correa: THREE.SkinnedMesh; cuales: number[] };

  private arrimar() {
    const hueso = this.huesos.find((h) => h.name === 'funda')?.matrixWorld;
    const correa = this.children.find((m) => m.name === 'correa-piel') as THREE.SkinnedMesh | undefined;
    if (!hueso || !correa) return;
    if (!this.cantos) {
      const { position, normal } = correa.geometry.attributes;
      const deFunda = correa.skeleton.boneInverses[this.huesos.findIndex((h) => h.name === 'funda')];
      const cuales = [-1, 1].flatMap((lado) => {
        const fila: [number, number][] = [];
        for (let i = 0; i < position.count; i++) {
          const fuera = sitio.fromBufferAttribute(normal as THREE.BufferAttribute, i).transformDirection(deFunda).x < -0.5;
          sitio.fromBufferAttribute(position as THREE.BufferAttribute, i).applyMatrix4(deFunda);
          if (fuera && Math.abs(sitio.z - TUMBADA.medio - TUMBADA.baja - lado * TUMBADA.mira) < 0.006 && Math.abs(sitio.y) < 0.08 && Math.abs(sitio.x) < 0.1) fila.push([sitio.y, i]);
        }
        fila.sort((a, b) => a[0] - b[0]);
        return fila.length ? [fila[0][1], fila[fila.length - 1][1]] : [];
      });
      this.cantos = { correa, cuales };
    }
    if (this.cantos.cuales.length < 4) return;
    const [a, b, c, d] = this.cantos.cuales.map((i, k) => correa.getVertexPosition(i, puntos[k]).applyMatrix4(correa.matrixWorld));
    const [x, y, z] = ejes;
    z.copy(c).add(d).sub(a).sub(b).normalize();
    y.copy(b).add(d).sub(a).sub(c).addScaledVector(z, -y.dot(z)).normalize();
    local.makeBasis(x.crossVectors(y, z), y, z);
    a.add(b).add(c).add(d).multiplyScalar(0.25).addScaledVector(x, -TUMBADA.gorda).addScaledVector(z, -TUMBADA.medio);
    r.setFromRotationMatrix(local);
    hueso.decompose(sitio, q, y);
    hueso.compose(sitio.lerp(a, this.vacia), q.slerp(r, this.vacia), IGUAL);
  }

  /** Le pone o le quita la camiseta. La correa va sobre ella; sin camiseta sale otra, apoyada en la piel (blender/correas.py). */
  vestir(puesta: boolean) {
    for (const m of this.children as THREE.SkinnedMesh[]) {
      if (m.name === 'camiseta' || m.name === 'correa') m.visible = puesta;
      if (m.name === 'correa-piel') m.visible = !puesta;
      const ve = m.geometry.userData.ve as number | undefined;
      if (ve !== undefined) m.geometry.setDrawRange(0, puesta ? ve : Infinity);
    }
  }

  /** Cuánto deja la camiseta de seguir al brazo derecho, de 0 a 1: se queda sobre las costillas como celebrando, y es la piel la que sube. */
  tela = 0;
  /** Lo que hay de `victoria` por celebrar, y no por guardar o sacar la espada. */
  celebra = 0;
  /** Cuánto está en la postura de victoria, de 0 a 1. */
  victoria = 0;
  /** Y cuánto tiene arriba el pulgar de la izquierda. */
  pulgar = 0;
  private readonly fuerza = {} as Record<Musculo, number>;
  private readonly pliegues = {} as Record<Pliegue, number>;
  /** Lo que tenía estirado cada codo: el tríceps trabaja al estirarlo de golpe. */
  private readonly codos = [0, 0];

  /** Cada músculo, según lo que hace el brazo: doblarlo, estirarlo, levantarlo o cruzarlo por delante. `empeño`, de 0 a 1, es la fuerza con que pega. */
  private tensar(dt: number, empeño: number) {
    const { smoothstep: sube, clamp } = THREE.MathUtils;
    ['i', 'd'].forEach((s, i) => {
      const { raiz, medio } = this.piezas.brazos[i];
      const codo = 2 * Math.acos(Math.min(1, Math.abs(medio.quaternion.w)));
      const estira = dt > 0 ? (this.codos[i] - codo) / dt : 0;
      this.codos[i] = codo;
      sitio.set(0, -1, 0).applyQuaternion(raiz.quaternion);
      this.pliegues[`codo_${s}` as Pliegue] = sube(codo, 0.7, 1.75);
      this.pliegues[`axila_${s}` as Pliegue] = sube(sitio.y, -0.9, -0.3);
      const cruza = sitio.x * (i ? 1 : -1);
      const pon = (musculo: string, v: number) => (this.fuerza[`${musculo}_${s}` as Musculo] = clamp(v, 0, 1));
      pon('dobla', sube(codo, 0.5, 1.9) * 0.85 + empeño * 0.45);
      pon('estira', sube(estira, 2, 9) + empeño * 0.75 * (1 - sube(codo, 0.4, 1.4)) + 0.6 * sube(-sitio.z, 0.35, 0.8));
      pon('hombro', sube(sitio.y, -0.85, 0.1) * 0.9 + empeño * 0.35);
      pon('pecho', sube(cruza + 0.5 * Math.max(sitio.z, 0), 0.05, 0.75) * 0.8 + empeño * 0.5);
    });
    this.fuerza.vientre = clamp(empeño + sube(Math.abs(this.piezas.cintura.rotation.x) + Math.abs(this.piezas.cintura.rotation.y), 0.25, 0.8) * 0.5, 0, 1);
    cede.value = CEDE * Math.max(sube(this.victoria, 0.1, 0.4) * (1 - sube(this.victoria, 0.92, 1)), sube(this.tela, 0, 0.1));
    this.expresion.tensar(dt, this.fuerza, this.pliegues, THREE.MathUtils.smoothstep(this.victoria, 0.4, 1), this.pulgar, THREE.MathUtils.smoothstep(this.celebra, 0.4, 1), this.tela);
  }

  /** La cara que pone, lo que le falta el aire y con cuánta fuerza pega (de 0 a 1), y a dónde mira. */
  expresar(dt: number, animo: Animo, cansa: number, empeño: number, mira?: THREE.Vector3) {
    this.tensar(dt, empeño);
    this.expresion.actualizar(dt, animo, cansa, this.cabeza.matrixWorld, mira);
  }

  /** Va la última en el muñeco: para entonces sus piezas ya están en su sitio. */
  override updateMatrixWorld(fuerza?: boolean) {
    super.updateMatrixWorld(fuerza);
    for (const mover of this.mueve) mover();
    if (this.vacia > 0.001) this.arrimar();
    const pecho = this.piezas.pecho.matrixWorld;
    for (const { hueso, suyo, quieto } of this.quietos) {
      const [a, b] = [hueso.matrixWorld.elements, local.multiplyMatrices(pecho, quieto).elements];
      for (let k = 0; k < 16; k++) suyo.matrixWorld.elements[k] = THREE.MathUtils.lerp(a[k], b[k], this.tela);
    }
  }

  /** Puntos repartidos por lo que puede tocar el suelo: cabeza, tronco, vaqueros y botas. Las manos, no: se apoyan solas. */
  private tactos?: { malla: THREE.SkinnedMesh; cuales: number[] }[];

  /** La altura de lo que más cuelga. Las piezas del muñeco tienen que estar ya en su sitio. */
  bajo() {
    this.updateMatrixWorld(true);
    this.tactos ??= (this.children as THREE.SkinnedMesh[])
      .filter((m) => /^cabeza_[12]$|body|botas|vaqueros/.test(m.name))
      .map((malla) => {
        const { position, skinIndex, skinWeight } = malla.geometry.attributes;
        const salto = Math.ceil(position.count / 160);
        const cuales: number[] = [];
        for (let i = 0; i < position.count; i += salto) {
          let brazo = 0;
          for (let j = 0; j < 4; j++) if (/mano|dedo|antebrazo/.test(this.huesos[skinIndex.getComponent(i, j)].name)) brazo += skinWeight.getComponent(i, j);
          if (brazo < 0.3) cuales.push(i);
        }
        return { malla, cuales };
      });
    let bajo = Infinity;
    for (const { malla, cuales } of this.tactos)
      for (const i of cuales) bajo = Math.min(bajo, malla.applyBoneTransform(i, sitio.fromBufferAttribute(malla.geometry.attributes.position as THREE.BufferAttribute, i)).applyMatrix4(malla.matrixWorld).y);
    return bajo;
  }

  destellar(r: number, g: number, b: number) {
    for (const m of this.materiales) m.emissive.setRGB(r, g, b);
  }
}
