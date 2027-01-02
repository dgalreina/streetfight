/**
 * El soldado robot: su cuerpo (blender/robot.py), en piezas rígidas que se rompen. Las cinco copias comparten forma, texturas y programa, y
 * cada una se dibuja de una vez: las piezas son huesos, y soltar una es soltar su hueso. Qué nombres hay, en PERSONAJES.md.
 * Aún no está en la partida: se ve en taller.html?robot.
 */
import { avance, deshacible } from './deshacer';
import * as THREE from 'three/webgpu';
import { attribute, smoothstep, texture, uint, uniform, varying, vec3, positionGeometry } from 'three/tsl';
import { ligera } from './ciudad/calidad';
import { abrirModelo } from './modelos';

const { clamp } = THREE.MathUtils;

/** Lo que salta de un espadazo y deja el armazón a la vista. */
export const PLACAS = [
  'placa_pecho', 'placa_espalda_i', 'placa_espalda_d', 'placa_costado_i', 'placa_costado_d', 'placa_vientre_i', 'placa_vientre_d', 'placa_pelvis', 'placa_sacro', 'placa_casco',
  'placa_hombro_i', 'placa_hombro_d', 'placa_antebrazo_i', 'placa_antebrazo_d', 'placa_mano_i', 'placa_mano_d', 'placa_muslo_i', 'placa_muslo_d', 'placa_corva_i', 'placa_corva_d',
  'placa_rodilla_i', 'placa_rodilla_d', 'placa_espinilla_i', 'placa_espinilla_d', 'placa_cana_i', 'placa_cana_d', 'placa_empeine_i', 'placa_empeine_d',
] as const;
/** Lo que se corta, con muñón en los dos lados. */
export const MIEMBROS = ['cabeza', 'brazo_i', 'brazo_d', 'antebrazo_i', 'antebrazo_d', 'muslo_i', 'muslo_d', 'pierna_i', 'pierna_d'] as const;
export type Placa = (typeof PLACAS)[number];
export type Miembro = (typeof MIEMBROS)[number];
/** El tronco y la cadera solo se sueltan al morir. */
export type Pieza = Placa | Miembro | 'metralleta' | 'cintura' | 'pelvis';

/** Lo que brillan el ojo y las luces. Lo que se enciende es lo azul del dibujo, y su halo va pintado en él: no cuesta nada. */
const BRILLO = 4.6;
/** El rojo que se les quita a las luces: muy fuertes, el revelado de la imagen (ACES) las deja casi blancas. */
const TIÑE = 0.05;
/** Las dos marcas ámbar de las clavículas. */
const AMBAR = 1.1;
const PESA = 9.8;
/** Lo que rebota una pieza en el suelo y lo que se agarra a él. */
const [REBOTA, ROZA] = [0.28, 0.5];
/** Cuánto más se tumba la caña por cada metro que se encoge la pierna (radianes). */
const PLIEGA = 1.5;

/** Hacia todos lados, 98: con menos, un brazo caído se hundía 8 cm en el suelo. */
const LADOS = Array.from({ length: 125 }, (_, i) => new THREE.Vector3((i % 5) - 2, (Math.floor(i / 5) % 5) - 2, Math.floor(i / 25) - 2)).filter((v) => Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) === 2);
/** De muchos puntos, los que llegan más lejos hacia cada lado. */
const salientes = (puntos: THREE.Vector3[]) => [...new Set(puntos.length ? LADOS.map((l) => puntos.reduce((a, b) => (b.dot(l) > a.dot(l) ? b : a))) : [])];

interface Modelo {
  geometria: THREE.BufferGeometry;
  material: THREE.MeshStandardNodeMaterial;
  nombres: string[];
  /** Padre y sitio de cada hueso con el robot en reposo, en sus ejes. */
  reposo: Map<string, { padre: string | null; matriz: THREE.Matrix4 }>;
  /** Lo que más sobresale de cada pieza hacia cada lado, en los ejes de su hueso: con eso se apoya en el suelo. */
  picos: Map<string, THREE.Vector3[]>;
}

/** La del PC o la del móvil. */
export const ROBOT = `modelos/${ligera ? 'robot_ligero' : 'robot'}.glb`;

/** Desde sus datos, ya descargados: se abre una vez para todos. `abrir`, otro modo de abrirlo: pruebas/robot_ciudad.mjs llega con los hilos ya cerrados. */
export async function montarRobot(datos: ArrayBuffer, abrir: typeof abrirModelo = abrirModelo): Promise<Modelo> {
  const scene = await abrir(datos);
  let apuntado = '{}';
  let malla: THREE.SkinnedMesh | undefined;
  scene.traverse((o) => {
    if (typeof o.userData.reposo === 'string') apuntado = o.userData.reposo;
    if (o instanceof THREE.SkinnedMesh) malla = o;
  });
  const reposo = new Map(
    Object.entries(JSON.parse(apuntado) as Record<string, [string | null, ...number[]]>).map(([nombre, [padre, x, y, z, ...g]]) => [
      nombre,
      { padre, matriz: new THREE.Matrix4().set(g[0], g[3], g[6], x, g[1], g[4], g[7], y, g[2], g[5], g[8], z, 0, 0, 0, 1) },
    ]),
  );
  const { map, normalMap, roughnessMap } = malla!.material as THREE.MeshStandardMaterial;
  for (const t of [map, normalMap, roughnessMap]) t!.anisotropy = 4;
  const mapas = { map, normalMap, roughnessMap, metalnessMap: roughnessMap, roughness: 1, metalness: 1 };
  const color = texture(map!);
  let material: THREE.MeshStandardNodeMaterial;
  if (ligera) material = new THREE.MeshStandardNodeMaterial(mapas);
  else {
    // En el PC, lo blanco va barnizado, como un coche.
    const barnizado = new THREE.MeshPhysicalNodeMaterial({ ...mapas, clearcoatRoughness: 0.06 });
    barnizado.clearcoatNode = smoothstep(0.15, 0.3, color.g).mul(smoothstep(0.5, 0.2, texture(roughnessMap!).b));
    material = barnizado;
  }
  const geometria = malla!.geometry;
  const nombres = malla!.skeleton.bones.map((b) => b.name);
  // Cada robot, con sus luces: el ojo por un lado y las del cuerpo por otro (`encender`).
  const suya = (cual: 'ojo' | 'cuerpo') => uniform(1).onObjectUpdate(({ object }) => (object?.userData[cual] as number | undefined) ?? 1);
  const enLaCabeza = attribute<'uvec4'>('skinIndex', 'uvec4').x.equal(uint(nombres.indexOf('cabeza')));
  const fuerza = varying(enLaCabeza.select(suya('ojo'), suya('cuerpo'))).mul(BRILLO);
  const azul = smoothstep(0.1, 1, color.b.sub(color.r));
  const ambar = smoothstep(0.75, 0.92, color.r.sub(color.b));
  material.emissiveNode = color.rgb.sub(vec3(color.b.mul(TIÑE), 0, 0)).mul(azul).mul(fuerza).add(color.rgb.mul(ambar).mul(AMBAR));
  // Muerto, se deshace como Xemini, pero sin motas; cada uno a su ritmo, con sus piezas, que son la misma malla.
  deshacible(material, positionGeometry, uniform(new THREE.Vector4(0, 1, 0, 0)).onObjectUpdate(({ object }) => (object?.userData.deshace as THREE.Vector4 | undefined) ?? ENTERO));
  const alReves = nombres.map((n) => reposo.get(n)!.matriz.clone().invert());
  const { position, skinIndex } = geometria.attributes;
  const puntos = new Map<string, THREE.Vector3[]>(nombres.map((n) => [n, []]));
  for (let i = 0; i < position.count; i++) {
    const h = skinIndex.getX(i);
    puntos.get(nombres[h])!.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(alReves[h]));
  }
  const picos = new Map([...puntos].map(([n, lista]) => [n, salientes(lista)]));
  return { geometria, material, nombres, reposo, picos };
}

const [va, vb, vc, vx, vy, vz] = Array.from({ length: 6 }, () => new THREE.Vector3());
const q = new THREE.Quaternion();
const mat = new THREE.Matrix4();

/** Giro de un hueso que cuelga hacia `baja` (su -Y), con su X lo más cerca posible de `eje`: como en blender/robot.py y en chica.ts. */
function marco(baja: THREE.Vector3, eje: THREE.Vector3, sale: THREE.Quaternion) {
  vy.copy(baja).normalize().negate();
  vx.copy(eje).addScaledVector(vy, -eje.dot(vy)).normalize();
  return sale.setFromRotationMatrix(mat.makeBasis(vx, vy, vz.crossVectors(vx, vy)));
}

/** Una pieza por el aire o por el suelo. */
interface Suelta {
  hueso: THREE.Object3D;
  va: THREE.Vector3;
  gira: THREE.Vector3;
  centro: THREE.Vector3;
  picos: THREE.Vector3[];
  /** Lo que ocupa, si es de las grandes: entre ellas se apartan. */
  ocupa: number;
  /** Lo que le cuesta girar: el cuadrado de su radio. */
  inercia: number;
  quieta: number;
}

/** Sin deshacer; y lo que levanta del suelo, más o menos, lo que queda de un robot caído. */
const ENTERO = new THREE.Vector4(0, 1, 0, 0);
const CAIDO = 0.6;

export class Robot extends THREE.Group {
  readonly malla: THREE.SkinnedMesh;
  /** Lo que se le ha roto. Va suelto en la escena, no dentro de él. */
  readonly sueltos = new THREE.Group();
  readonly huesos = new Map<string, THREE.Object3D>();
  private readonly vuelan: Suelta[] = [];
  private readonly largo: { muslo: number; pierna: number; cana: number; recta: number };

  constructor(readonly modelo: Modelo) {
    super();
    const { geometria, material, nombres, reposo } = modelo;
    for (const [n] of reposo) this.huesos.set(n, Object.assign(new THREE.Bone(), { name: n }));
    this.malla = new THREE.SkinnedMesh(geometria, material);
    this.malla.castShadow = this.malla.receiveShadow = true;
    this.malla.frustumCulled = false; // Sus piezas pueden estar lejos de él.
    this.malla.bind(new THREE.Skeleton(nombres.map((n) => this.huesos.get(n) as THREE.Bone), nombres.map((n) => reposo.get(n)!.matriz.clone().invert())), new THREE.Matrix4());
    this.add(this.malla);
    this.recomponer();
    const entre = (a: string, b: string) => va.setFromMatrixPosition(reposo.get(a)!.matriz).distanceTo(vb.setFromMatrixPosition(reposo.get(b)!.matriz));
    this.largo = { muslo: entre('muslo_i', 'pierna_i'), pierna: entre('pierna_i', 'cana_i'), cana: entre('cana_i', 'pie_i'), recta: entre('muslo_i', 'pie_i') };
  }

  /** Lo que queda de él y sus piezas en el suelo se va en líneas de luz: `t`, los segundos que lleva. */
  deshacer(t: number, suelo: number) {
    avance((this.malla.userData.deshace ??= new THREE.Vector4()) as THREE.Vector4, t, suelo, CAIDO);
  }

  /** Entero y en la postura de la lámina. */
  recomponer() {
    delete this.malla.userData.deshace;
    this.vuelan.length = 0;
    for (const [n, { padre, matriz }] of this.modelo.reposo) {
      const h = this.huesos.get(n)!;
      (padre ? this.huesos.get(padre)! : this).add(h);
      mat.copy(matriz);
      if (padre) mat.premultiply(this.modelo.reposo.get(padre)!.matriz.clone().invert());
      mat.decompose(h.position, h.quaternion, h.scale);
      if (n.startsWith('roto_')) h.scale.setScalar(0);
    }
  }

  /** ¿La lleva todavía puesta? */
  tiene(pieza: Pieza) {
    for (let o: THREE.Object3D | null = this.huesos.get(pieza)!; o; o = o.parent) if (o === this) return true;
    return false;
  }

  /** Se le rompe esa pieza, con lo que cuelgue de ella, y sale a `va` metros por segundo (en el mundo). Devuelve si aún la tenía. */
  romper(pieza: Pieza, va = new THREE.Vector3(), gira = new THREE.Vector3()): boolean {
    if (!this.tiene(pieza) || !this.sueltos.parent) return false;
    const hueso = this.huesos.get(pieza)!;
    hueso.updateWorldMatrix(true, true);
    this.sueltos.attach(hueso);
    const [, cual, lado] = /^(cabeza|brazo|antebrazo|muslo|pierna)(_[id])?$/.exec(pieza) ?? [];
    if (cual) for (const d of ['dentro', 'fuera']) this.huesos.get(`roto_${cual}_${d}${lado ?? ''}`)!.scale.setScalar(1);
    // Por dónde se apoya, con todo lo que se lleva.
    const suyo = hueso.matrixWorld.clone().invert();
    hueso.updateWorldMatrix(false, true);
    const todos: THREE.Vector3[] = [];
    hueso.traverse((o) => {
      if (!o.scale.x) return;
      mat.multiplyMatrices(suyo, o.matrixWorld);
      for (const p of this.modelo.picos.get(o.name) ?? []) todos.push(p.clone().applyMatrix4(mat));
    });
    const centro = todos.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(todos.length);
    const picos = salientes(todos).map((p) => p.clone().sub(centro));
    const inercia = this.scale.x ** 2 * todos.reduce((a, p) => a + p.distanceToSquared(centro), 0) / todos.length / 2;
    // Con el robot agrandado, lo que se mide en el hueso hay que agrandarlo igual.
    const k = this.scale.x;
    centro.multiplyScalar(k);
    for (const p of picos) p.multiplyScalar(k);
    this.vuelan.push({ hueso, va: va.clone(), gira: gira.clone(), centro, picos, inercia, ocupa: pieza.startsWith('placa') ? 0 : Math.sqrt(inercia), quieta: 0 });
    return true;
  }

  /** Mueve lo que se ha roto, hasta que se queda quieto. `suelo`, su altura ahí. */
  caer(dt: number, suelo: (x: number, z: number) => number = () => 0) {
    const h = Math.min(dt, 0.05) / 2;
    for (let n = 0; n < 2; n++) {
      for (const s of this.vuelan) {
        if (s.quieta > 0.35) continue;
        const { hueso, va: v, gira: w } = s;
        v.y -= PESA * h;
        const centro = vc.copy(s.centro).applyQuaternion(hueso.quaternion).add(hueso.position);
        centro.addScaledVector(v, h);
        const a = w.length() * h;
        if (a > 1e-6) hueso.quaternion.premultiply(q.setFromAxisAngle(va.copy(w).normalize(), a)).normalize();
        const piso = suelo(centro.x, centro.z);
        let hondo = 0;
        let toca = false;
        for (const p of s.picos) {
          const r = va.copy(p).applyQuaternion(hueso.quaternion);
          const baja = centro.y + r.y - piso;
          if (baja > 0) continue;
          toca = true;
          hondo = Math.max(hondo, -baja);
          // A qué velocidad va ese pico; el golpe la corta y le da giro.
          const u = vb.crossVectors(w, r).add(v);
          if (u.y >= 0) continue;
          const j = (-(1 + (u.y < -0.6 ? REBOTA : 0)) * u.y) / (1 + (r.x * r.x + r.z * r.z) / s.inercia);
          const llano = Math.hypot(u.x, u.z);
          const f = Math.min(ROZA * j, llano * 0.5) / Math.max(llano, 1e-4);
          const golpe = vy.set(-u.x * f, j, -u.z * f);
          v.add(golpe);
          w.addScaledVector(vx.crossVectors(r, golpe), 1 / s.inercia);
        }
        centro.y += hondo;
        if (toca) w.multiplyScalar(1 - 2.5 * h);
        hueso.position.copy(centro).sub(va.copy(s.centro).applyQuaternion(hueso.quaternion));
        if (s.ocupa)
          for (const o of this.vuelan) {
            if (o === s || !o.ocupa) continue;
            const d = va.copy(o.centro).applyQuaternion(o.hueso.quaternion).add(o.hueso.position).sub(centro).setY(0);
            const mete = (s.ocupa + o.ocupa) * 0.75 - d.length();
            if (mete > 0) hueso.position.addScaledVector(d.normalize(), -Math.min(mete, 0.6 * h));
          }
        s.quieta = toca && v.lengthSq() < 0.03 && w.lengthSq() < 0.5 ? s.quieta + h : 0;
      }
    }
  }

  /** Deja un hueso con ese giro, dicho en los ejes del robot. Lo que ya no lleva puesto no se toca. */
  orientar(nombre: string, giro: THREE.Quaternion) {
    const h = this.huesos.get(nombre)!;
    const arriba = new THREE.Quaternion();
    let o = h.parent;
    for (; o && o !== this; o = o.parent) arriba.premultiply(o.quaternion);
    if (!o) return;
    h.quaternion.copy(arriba.invert()).multiply(giro);
  }

  /** Dónde está un hueso en los ejes del robot. */
  sitio(nombre: string, sale: THREE.Vector3) {
    sale.set(0, 0, 0);
    for (let o: THREE.Object3D | null = this.huesos.get(nombre)!; o && o !== this; o = o.parent) sale.multiply(o.scale).applyQuaternion(o.quaternion).add(o.position);
    return sale;
  }

  /**
   * Lleva un tobillo a un sitio (en los ejes del robot). Estas patas tienen un tramo más que las de src/muneco.ts: la caña, del corvejón al
   * tobillo. Se tumba sola cuanto más se encoge la pierna, y el muslo y la espinilla se resuelven como los de una persona: así basta con
   * dar cadera y tobillo, como en los demás. `rumbo`: hacia dónde mira la rodilla y el pie. `punta`: lo que baja la puntera. `frente`: hacia dónde sale la rodilla, si no es hacia
   * donde mira el pie (tumbado).
   */
  pisar(lado: 'i' | 'd', tobillo: THREE.Vector3, rumbo = 0, punta = 0, frente?: THREE.Vector3) {
    const { muslo, pierna, cana, recta } = this.largo;
    const cadera = this.sitio(`muslo_${lado}`, new THREE.Vector3());
    const baja = tobillo.clone().sub(cadera);
    const eje = new THREE.Vector3().crossVectors(frente ?? vz.set(Math.sin(rumbo), 0, Math.cos(rumbo)), baja).normalize(); // Frente por cadera abajo: su izquierda.
    if (!frente && eje.x < 0) eje.negate();
    const lejos = baja.length();
    // La caña, desde el tobillo hacia arriba y atrás.
    const tumba = 0.37 + PLIEGA * clamp(recta - lejos, -0.1, 0.45);
    const corvejon = baja.clone().normalize().negate().applyAxisAngle(eje, -tumba).multiplyScalar(cana).add(tobillo);
    const d = corvejon.clone().sub(cadera);
    const largo = clamp(d.length(), Math.abs(muslo - pierna) + 0.02, muslo + pierna - 0.004);
    const abre = Math.acos(clamp((muslo ** 2 + largo ** 2 - pierna ** 2) / (2 * muslo * largo), -1, 1));
    const rodilla = d.normalize().applyAxisAngle(eje, -abre).multiplyScalar(muslo).add(cadera);
    const giro = new THREE.Quaternion();
    this.orientar(`muslo_${lado}`, marco(rodilla.clone().sub(cadera), eje, giro));
    this.orientar(`pierna_${lado}`, marco(corvejon.clone().sub(rodilla), eje, giro));
    this.orientar(`cana_${lado}`, marco(tobillo.clone().sub(corvejon), eje, giro));
    this.orientar(`pie_${lado}`, giro.setFromAxisAngle(vy.set(0, 1, 0), rumbo).multiply(q.setFromAxisAngle(vx.set(1, 0, 0), punta)));
  }

  /** Cuánto brillan sus luces y su ojo: 1, lo normal. */
  encender(cuerpo: number, ojo = cuerpo) {
    Object.assign(this.malla.userData, { cuerpo, ojo });
  }
}
