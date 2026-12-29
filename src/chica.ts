/**
 * La chica del látigo: su cuerpo (blender/chica.py) y cómo se coloca en una postura. A diferencia de la banda, no va sobre el muñeco:
 * tiene sus medidas, sus tacones y sus movimientos (src/gestos-chica.ts).
 */
import * as THREE from 'three/webgpu';
import { type Claves, EMPUÑA, muestra, type Postura } from './gestos-chica';
import { deshacible } from './deshacer';
import { Latigo } from './latigo';
import { abrirModelo } from './modelos';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** Cuánto se inclina el mango dentro del puño, y por dónde pasa: hacia la palma y hacia los dedos. Ajustado a su mano. */
const CRUZA = -0.32;
const PUÑO = { palma: 0.035, baja: -0.1014 };
/** Lo más que se dobla la muñeca, y lo que gira la cabeza desde el pecho (radianes). */
const MUÑECA = 1.1;
/** Lo más que gira el antebrazo sobre sí mismo, lo que gira sin forzarse contando la muñeca, y lo más deprisa (por segundo). */
const TUERCE = { tope: 1.35, total: 1.3, rapidez: 22 };
const CUELLO = { gira: 1.25, cabecea: 0.7 };
/** Lo que gira la mandíbula con la boca abierta del todo (radianes), y qué parte acompañan las comisuras; y lo que aprieta cerrada, que los labios se toquen. */
const ABRE = { mandibula: 0.19, comisura: 0.42, aprieta: 0.024 };
/** Al dolerle enseña los dientes: lo que sube el labio, lo que se van las comisuras (fuera, arriba y atrás, en metros), y lo que abre. */
const MUECA = { labio: [0, 0.0055, 0.001], comisura: [0.0045, 0.0015, -0.003], abre: 0.3 };
/** Qué parte de lo que se tuercen brazo y antebrazo lleva cada hueso (como en blender/luchador.py). */
const REPARTE = { brazo: { brazoS: 0.2, brazoT: 0.47, brazoU: 0.73 }, antebrazo: { antebrazoT: 0.33, antebrazoU: 0.67 } };

interface Modelo {
  geometria: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  nombres: string[];
  reposo: Map<string, THREE.Matrix4>;
}

/** Desde sus datos, ya descargados. */
export async function montarChica(datos: ArrayBuffer): Promise<Modelo> {
  const scene = await abrirModelo(datos);
  let apuntado = '{}';
  let malla: THREE.SkinnedMesh | undefined;
  scene.traverse((o) => {
    if (typeof o.userData.reposo === 'string') apuntado = o.userData.reposo;
    if (o instanceof THREE.SkinnedMesh) malla = o;
  });
  const reposo = new Map(Object.entries(JSON.parse(apuntado) as Record<string, number[]>).map(([nombre, [x, y, z, ...g]]) => [nombre, new THREE.Matrix4().set(g[0], g[3], g[6], x, g[1], g[4], g[7], y, g[2], g[5], g[8], z, 0, 0, 0, 1)]));
  const material = deshacible(malla!.material as THREE.MeshStandardMaterial);
  for (const t of [material.map, material.normalMap, material.roughnessMap]) if (t) t.anisotropy = 4;
  return { geometria: malla!.geometry, material, nombres: malla!.skeleton.bones.map((b) => b.name), reposo };
}

const [va, vb, vc, vx, vy, vz] = Array.from({ length: 6 }, () => new THREE.Vector3());
const [q, r] = [new THREE.Quaternion(), new THREE.Quaternion()];
const local = new THREE.Matrix4();
const angulos = new THREE.Euler();
const IGUAL = new THREE.Vector3(1, 1, 1);
const EJE = new THREE.Vector3(0, 1, 0);
const DE_LADO = new THREE.Vector3(1, 0, 0);

/** Giro de un hueso que cuelga hacia `baja` (su -Y), con `eje` como su X, más o menos. */
function marco(baja: THREE.Vector3, eje: THREE.Vector3, sale: THREE.Quaternion) {
  vy.copy(baja).normalize().negate();
  vx.copy(eje).addScaledVector(vy, -eje.dot(vy)).normalize();
  vz.crossVectors(vx, vy);
  return sale.setFromRotationMatrix(local.makeBasis(vx, vy, vz));
}

/** Lo que se tuerce sobre su eje, sin saltar de media vuelta a menos media. */
class Vuelta {
  private va = 0;
  seguir({ y, w }: THREE.Quaternion) {
    const entera = 2 * Math.PI;
    let a = 2 * Math.atan2(y, w);
    a += entera * Math.round((this.va - a) / entera);
    if (Math.abs(a) > 4) a -= entera * Math.sign(a);
    return (this.va = a);
  }

  olvidar() {
    this.va = 0;
  }
}

interface Pieza {
  sitio: THREE.Vector3;
  giro: THREE.Quaternion;
}
const pieza = (): Pieza => ({ sitio: new THREE.Vector3(), giro: new THREE.Quaternion() });

export class Chica extends THREE.Group {
  /** Va suelto en la escena, no dentro de ella: se mueve en el mundo. */
  readonly latigo = new Latigo();
  readonly malla: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly huesos = new Map<string, THREE.Matrix4>();
  private readonly suyo: Record<string, THREE.Vector3> = {};
  private readonly largo: { brazo: number; ante: number; muslo: number; pierna: number };
  private readonly nudillos = new Map<string, THREE.Vector3>();
  private readonly giraReposo = new Map<string, THREE.Quaternion>();
  private readonly vueltas = { i: [new Vuelta(), new Vuelta()], d: [new Vuelta(), new Vuelta()] };
  private readonly empuña = new THREE.Matrix4();
  /** Lo que lleva girado el antebrazo de la espada; nada, recién puesta. */
  private gira: number | null = null;
  readonly pose: Postura = {} as Postura;
  /** La boca, de 0 a 1: abierta, y con mueca de dolor. */
  readonly cara = { abre: 0, duele: 0 };

  constructor({ geometria, material, nombres, reposo }: Modelo) {
    super();
    const huesos = nombres.map((name) => Object.assign(new THREE.Bone(), { name, matrixAutoUpdate: false, matrixWorldAutoUpdate: false }));
    for (const h of huesos) this.huesos.set(h.name, h.matrixWorld);
    // Los que no llevan carne, pero hacen de padre.
    for (const n of reposo.keys()) if (!this.huesos.has(n)) this.huesos.set(n, new THREE.Matrix4());
    this.malla = new THREE.SkinnedMesh(geometria, material);
    this.malla.castShadow = this.malla.receiveShadow = true;
    this.malla.frustumCulled = false;
    this.malla.bind(new THREE.Skeleton(huesos, nombres.map((n) => reposo.get(n)!.clone().invert())), new THREE.Matrix4());
    this.add(this.malla);
    for (const [n, m] of reposo) {
      this.suyo[n] = new THREE.Vector3().setFromMatrixPosition(m);
      this.giraReposo.set(n, new THREE.Quaternion().setFromRotationMatrix(m));
      const [, k, j, s] = /^dedo(\d)(\d)_(.)$/.exec(n) ?? [];
      if (k) this.nudillos.set(n, new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(reposo.get(j === '0' ? `mano_${s}` : `dedo${k}${+j - 1}_${s}`)!.clone().invert()));
    }
    const entre = (a: string, b: string) => this.suyo[a].distanceTo(this.suyo[b]);
    this.largo = { brazo: entre('brazo_i', 'antebrazo_i'), ante: entre('antebrazo_i', 'mano_i'), muslo: entre('muslo_i', 'pierna_i'), pierna: entre('pierna_i', 'pie_i') };
    const [s, c] = [Math.sin(CRUZA), Math.cos(CRUZA)];
    this.empuña.makeRotationX(-CRUZA).setPosition(PUÑO.palma, PUÑO.baja * c, -PUÑO.baja * s);
  }

  /** La pone como diga ese gesto en ese momento. `mezcla`, para pasar de la postura que tenga: 1, del todo. */
  posar(claves: Claves, t: number, mezcla = 1) {
    const nueva = muestra(claves, t);
    for (const [k, v] of Object.entries(nueva) as [keyof Postura, number[]][]) {
      const antes = this.pose[k];
      this.pose[k] = antes && mezcla < 1 ? antes.map((a, i) => lerp(a, v[i], mezcla)) : [...v];
    }
  }

  /** De golpe a otra postura, sin arrastrar nada de la de antes. */
  parar() {
    this.latigo.parar();
    this.gira = null;
    for (const v of [...this.vueltas.i, ...this.vueltas.d]) v.olvidar();
  }

  /** Coloca los huesos y mueve el látigo. */
  colocar(dt: number) {
    const p = this.pose;
    this.updateWorldMatrix(true, false);
    const mundo = this.matrixWorld;
    const poner = (nombre: string, { sitio, giro }: Pieza) => this.huesos.get(nombre)?.compose(sitio, giro, IGUAL).premultiply(mundo);
    const girar = ([x, y, z]: number[]) => new THREE.Quaternion().setFromEuler(angulos.set(x, y, z, 'YXZ'));
    const cuelga = (padre: Pieza, desde: string, hasta: string, giro: THREE.Quaternion): Pieza => ({
      sitio: va.copy(this.suyo[hasta]).sub(this.suyo[desde]).applyQuaternion(padre.giro).add(padre.sitio).clone(),
      giro: padre.giro.clone().multiply(giro),
    });

    // El tronco.
    const pelvis: Pieza = { sitio: new THREE.Vector3(p.cad[0], p.cad[1], p.cad[2]), giro: girar(p.gc) };
    const cintura = cuelga(pelvis, 'pelvis', 'cintura', girar(p.cin));
    const pecho = cuelga(cintura, 'cintura', 'pecho', girar(p.pec));
    const cuello = cuelga(pecho, 'pecho', 'cuello', q.identity());
    // La cabeza mira a donde diga la postura, no a donde vaya el pecho, hasta donde da el cuello.
    r.copy(pecho.giro).invert().multiply(girar(p.cab));
    angulos.setFromQuaternion(r, 'YXZ');
    r.setFromEuler(angulos.set(clamp(angulos.x, -CUELLO.cabecea, CUELLO.cabecea), clamp(angulos.y, -CUELLO.gira, CUELLO.gira), clamp(angulos.z, -0.5, 0.5), 'YXZ'));
    cuello.giro.copy(pecho.giro).multiply(r);
    const nuca: Pieza = { sitio: cuello.sitio, giro: pecho.giro.clone().multiply(q.identity().slerp(r, 0.5)) };
    for (const [n, x] of Object.entries({ pelvis, cintura, pecho, nuca, cuello })) poner(n, x);

    this.boca(cuello, poner);

    for (const s of ['i', 'd'] as const) {
      const lado = s === 'i' ? 1 : -1;
      this.brazo(s, lado, pecho, cuello, poner, dt);
      this.pierna(s, pelvis, poner);
    }
    this.latigo.suelto = clamp(p.suelto[0], 0, 1);
    this.latigo.tensa = clamp(p.suelto[1], 0, 1);
    this.latigo.presa.coge = clamp(p.coge[0], 0, 1);
    this.latigo.dueño.set(p.cad[0], 0, p.cad[2]).applyMatrix4(mundo);
    this.latigo.mover(dt, local.multiplyMatrices(this.huesos.get('mano_d')!, this.empuña).clone());
  }

  /** Mandíbula, labio de arriba y comisuras (blender/boca_chica.py), colgados de la cabeza. */
  private boca(cuello: Pieza, poner: (n: string, p: Pieza) => void) {
    const { mandibula } = this.suyo;
    if (!mandibula) return;
    const { abre, duele } = this.cara;
    const gira = ABRE.mandibula * Math.min(1.1, abre + MUECA.abre * duele) - ABRE.aprieta;
    const pon = (n: string, cuanto: number, [x, y, z]: number[]) => {
      q.setFromAxisAngle(DE_LADO, gira * cuanto);
      const sitio = this.suyo[n].clone().sub(mandibula).applyQuaternion(q).add(mandibula).add(va.set(x, y, z).multiplyScalar(duele));
      poner(n, { sitio: sitio.sub(this.suyo.cuello).applyQuaternion(cuello.giro).add(cuello.sitio), giro: cuello.giro.clone().multiply(q) });
    };
    const [fuera, sube, atras] = MUECA.comisura;
    pon('mandibula', 1, [0, 0, 0]);
    pon('labioS', 0, MUECA.labio);
    pon('comisura_i', ABRE.comisura, [fuera, sube, atras]);
    pon('comisura_d', ABRE.comisura, [-fuera, sube, atras]);
  }

  /** Dónde está su cadera, en el mundo. */
  cadera(sitio: THREE.Vector3) {
    return sitio.setFromMatrixPosition(this.huesos.get('pelvis')!);
  }

  /** Dónde está ese hueso, en el mundo. */
  hueso(nombre: string) {
    return this.huesos.get(nombre)!;
  }

  private brazo(s: 'i' | 'd', lado: 1 | -1, pecho: Pieza, cuello: Pieza, poner: (n: string, p: Pieza) => void, dt: number) {
    const p = this.pose;
    const [mano, haciaCodo] = s === 'd' ? [p.md, p.codo] : [p.mi, p.codi];
    const meta = new THREE.Vector3(mano[0], mano[1], mano[2]).add(cuello.sitio);
    // La clavícula acompaña: sube con la mano y se adelanta con ella.
    const nace = va.copy(this.suyo[`hombro_${s}`]).sub(this.suyo.pecho).applyQuaternion(pecho.giro).add(pecho.sitio).clone();
    const dentro = vb.copy(meta).sub(nace).applyQuaternion(q.copy(pecho.giro).invert());
    const alza = 0.42 * smoothstep(dentro.y, -0.12, 0.42);
    const adelanta = clamp(dentro.z * 0.75, -0.32, 0.34);
    const hombro: Pieza = { sitio: nace, giro: pecho.giro.clone().multiply(q.setFromEuler(angulos.set(0, -lado * adelanta, lado * alza, 'YXZ'))) };
    poner(`hombro_${s}`, hombro);
    const raiz: Pieza = { sitio: va.copy(this.suyo[`brazo_${s}`]).sub(this.suyo[`hombro_${s}`]).applyQuaternion(hombro.giro).add(nace).clone(), giro: new THREE.Quaternion() };
    const { brazo, ante } = this.largo;
    const polo = new THREE.Vector3(haciaCodo[0], haciaCodo[1], haciaCodo[2]);
    const medio: Pieza = { sitio: new THREE.Vector3(), giro: new THREE.Quaternion() };
    const baja = new THREE.Vector3();
    const ponerCodo = () => {
      const codo = doblar(raiz.sitio, meta, brazo, ante, polo);
      const [alto, bajo] = [codo.clone().sub(raiz.sitio), meta.clone().sub(codo)];
      const eje = new THREE.Vector3().crossVectors(alto, bajo).negate();
      marco(alto, eje, raiz.giro);
      marco(bajo, eje, medio.giro);
      medio.sitio.copy(codo);
      baja.copy(bajo).normalize();
    };
    ponerCodo();
    const giroMano = new THREE.Quaternion();
    const ponerMano = () => {
      if (s === 'd') {
        // El puño: de todo lo que puede girar el antebrazo, lo que lleve la hoja más cerca de donde se pide forzando menos la muñeca.
        const hoja = vb.set(p.bl[0], p.bl[1], p.bl[2]).normalize().clone();
        const lleva = new THREE.Vector3();
        const probar = (gira: number) => {
          giroMano.copy(medio.giro).multiply(q.setFromAxisAngle(EJE, gira));
          return lleva.set(0, Math.sin(CRUZA), Math.cos(CRUZA)).applyQuaternion(giroMano).angleTo(hoja);
        };
        const cuesta = (gira: number) => {
          const falta = probar(gira);
          const dobla = Math.min(falta, MUÑECA);
          // Al doblarse, la muñeca también gira algo: cuenta el total.
          const eje = lleva.cross(hoja);
          if (eje.lengthSq() > 1e-6) giroMano.premultiply(q.setFromAxisAngle(eje.normalize(), dobla));
          q.copy(medio.giro).invert().multiply(giroMano);
          const total = Math.abs(2 * Math.atan2(q.y * Math.sign(q.w || 1), Math.abs(q.w)));
          return 2.2 * (falta - dobla) + 0.3 * dobla * dobla + 0.12 * gira * gira + 3 * Math.max(0, total - TUERCE.total) ** 2;
        };
        let mejor = 0;
        for (let i = -6; i <= 6; i++) if (cuesta((i * TUERCE.tope) / 6) < cuesta(mejor)) mejor = (i * TUERCE.tope) / 6;
        for (let salto = TUERCE.tope / 12; salto > 0.01; salto /= 2) for (const lado of [-1, 1]) if (Math.abs(mejor + lado * salto) <= TUERCE.tope && cuesta(mejor + lado * salto) < cuesta(mejor)) mejor += lado * salto;
        const paso = this.gira === null ? 9 : TUERCE.rapidez * dt;
        this.gira = clamp(mejor, (this.gira ?? 0) - paso, (this.gira ?? 0) + paso);
        const falta = probar(this.gira);
        const eje = lleva.cross(hoja);
        if (eje.lengthSq() > 1e-6) giroMano.premultiply(q.setFromAxisAngle(eje.normalize(), Math.min(falta, MUÑECA)));
      } else {
        const y = vb.set(p.di[0], p.di[1], p.di[2]).normalize().negate().clone();
        const palma = vc.set(p.ni[0], p.ni[1], p.ni[2]);
        const x = palma.clone().addScaledVector(y, -palma.dot(y)).normalize().negate();
        giroMano.setFromRotationMatrix(local.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
      }
      // La muñeca no se dobla más de lo que puede.
      va.set(0, -1, 0).applyQuaternion(giroMano);
      const dobla = va.angleTo(baja);
      if (dobla > MUÑECA) giroMano.premultiply(q.setFromAxisAngle(vb.crossVectors(va, baja).normalize(), dobla - MUÑECA));
    };
    ponerMano();
    poner(`brazo_${s}`, raiz);
    const punta: Pieza = { sitio: meta, giro: giroMano };
    poner(`mano_${s}`, punta);
    this.torcer(s, hombro, raiz, medio, punta, poner);
    // Los dedos.
    const g = s === 'd' ? EMPUÑA : p.hi;
    const mundo = this.huesos.get(`mano_${s}`)!;
    for (let k = 0; k < 5; k++) {
      const pulgar = k === 4;
      const giros = pulgar ? [g[10], g[11], g[12]] : [g[2 * k], g[2 * k + 1], g[2 * k + 1] * 0.65];
      for (let j = 0; j < 3; j++) {
        const n = `dedo${k}${j}_${s}`;
        q.setFromEuler(angulos.set(j ? 0 : pulgar ? -g[9] : -g[8] * (1.5 - k), 0, -lado * giros[j], 'XYZ'));
        this.huesos.get(n)?.multiplyMatrices(j ? this.huesos.get(`dedo${k}${j - 1}_${s}`)! : mundo, local.compose(this.nudillos.get(n)!, q, IGUAL));
      }
    }
  }

  /** Lo que se tuerce el brazo, repartido entre varios huesos: junto en uno, la manga se retuerce como un caramelo. */
  private torcer(s: 'i' | 'd', hombro: Pieza, raiz: Pieza, medio: Pieza, punta: Pieza, poner: (n: string, p: Pieza) => void) {
    const deReposo = (n: string) => this.giraReposo.get(`${n}_${s}`)!;
    const [delBrazo, deLaMano] = this.vueltas[s];
    const giraHombro = hombro.giro.clone().invert();
    const suelto = giraHombro.clone().multiply(raiz.giro);
    const nace = deReposo('brazo');
    const base = new THREE.Quaternion().setFromUnitVectors(va.set(0, -1, 0).applyQuaternion(nace), vb.set(0, -1, 0).applyQuaternion(suelto)).multiply(nace);
    let vuelta = delBrazo.seguir(base.clone().invert().multiply(suelto));
    const tramo = (parte: number) => hombro.giro.clone().multiply(base).multiply(q.setFromAxisAngle(EJE, vuelta * parte));
    for (const [n, parte] of Object.entries(REPARTE.brazo)) poner(`${n}_${s}`, { sitio: raiz.sitio, giro: tramo(parte) });
    const media = (padre: THREE.Quaternion, dePadre: string, hijo: THREE.Quaternion, deHijo: string) => padre.clone().multiply(deReposo(dePadre).clone().invert().multiply(deReposo(deHijo))).slerp(hijo, 0.5);
    poner(`brazoM_${s}`, { sitio: raiz.sitio, giro: media(hombro.giro, 'hombro', tramo(REPARTE.brazo.brazoS), 'brazoS') });
    poner(`antebrazoM_${s}`, { sitio: medio.sitio, giro: media(raiz.giro, 'brazo', medio.giro, 'antebrazo') });
    const deMano = medio.giro.clone().invert().multiply(punta.giro);
    vuelta = deLaMano.seguir(deMano);
    for (const [n, parte] of [['antebrazo', 0] as const, ...Object.entries(REPARTE.antebrazo), ['antebrazoG', 1] as const]) poner(`${n}_${s}`, { sitio: medio.sitio, giro: medio.giro.clone().multiply(q.setFromAxisAngle(EJE, vuelta * parte)) });
  }

  private pierna(s: 'i' | 'd', pelvis: Pieza, poner: (n: string, p: Pieza) => void) {
    const [x, z, alto, gira, talon] = s === 'd' ? this.pose.pd : this.pose.pi;
    // El pie se da por la puntera, y al levantar el talón gira sobre ella: así pisa bien con el tacón.
    const pie: Pieza = { sitio: new THREE.Vector3(), giro: q.setFromEuler(angulos.set(talon, gira, 0, 'YXZ')).clone() };
    const [bola, tobillo] = [this.suyo[`punta_${s}`], this.suyo[`pie_${s}`]];
    pie.sitio.copy(tobillo).sub(bola).applyQuaternion(pie.giro).add(va.set(x, bola.y + alto, z));
    const cadera = va.copy(this.suyo[`muslo_${s}`]).sub(this.suyo.pelvis).applyQuaternion(pelvis.giro).add(pelvis.sitio).clone();
    const { muslo, pierna } = this.largo;
    const lejos = cadera.distanceTo(pie.sitio);
    const da = (muslo + pierna) * 0.9985;
    if (lejos > da) pie.sitio.sub(cadera).multiplyScalar(da / lejos).add(cadera); // No llega: el pie se queda por el camino.
    // La rodilla se dobla sobre un eje que va de lado a lado, entre lo que mira el pie y lo que mira la cadera: vale también con la pierna en alto.
    const eje = vc.set(Math.cos(gira), 0, -Math.sin(gira)).add(vb.set(1.2, 0, 0).applyQuaternion(pelvis.giro)).normalize().clone();
    const rodilla = doblar(cadera, pie.sitio, muslo, pierna, vb.copy(pie.sitio).sub(cadera).cross(eje).clone());
    const [arriba, abajo] = [rodilla.clone().sub(cadera), pie.sitio.clone().sub(rodilla)];
    const raiz: Pieza = { sitio: cadera, giro: marco(arriba, eje, new THREE.Quaternion()) };
    poner(`muslo_${s}`, raiz);
    poner(`pierna_${s}`, { sitio: rodilla, giro: marco(abajo, eje, new THREE.Quaternion()) });
    poner(`pie_${s}`, pie);
    // Arriba, el muslo no se tuerce: gira con la cadera.
    const suelto = pelvis.giro.clone().invert().multiply(raiz.giro);
    r.set(0, suelto.y, 0, suelto.w).normalize();
    const recto = pelvis.giro.clone().multiply(suelto.multiply(r.invert()));
    poner(`musloS_${s}`, { sitio: cadera, giro: recto });
    poner(`musloM_${s}`, { sitio: cadera, giro: pelvis.giro.clone().multiply(this.giraReposo.get(`musloS_${s}`)!).slerp(recto, 0.5) });
    // Con el talón en alto y la puntera en el suelo, la puntera se queda plana.
    const plana = clamp(talon, 0, 0.75) * (1 - smoothstep(alto, 0.03, 0.12));
    poner(`punta_${s}`, { sitio: vb.copy(bola).sub(tobillo).applyQuaternion(pie.giro).add(pie.sitio).clone(), giro: pie.giro.clone().multiply(q.setFromEuler(angulos.set(-plana, 0, 0))) });
  }
}

/** Dónde queda el codo o la rodilla: de `desde` a `hasta` (que se acerca si no llega), doblado hacia `polo`. */
function doblar(desde: THREE.Vector3, hasta: THREE.Vector3, a: number, b: number, polo: THREE.Vector3) {
  const recta = hasta.clone().sub(desde);
  const lejos = clamp(recta.length(), Math.abs(a - b) + 0.02, (a + b) * 0.9985);
  recta.normalize();
  hasta.copy(desde).addScaledVector(recta, lejos);
  const x = (a * a - b * b + lejos * lejos) / (2 * lejos);
  const sale = polo.clone().addScaledVector(recta, -polo.dot(recta)).normalize();
  return desde.clone().addScaledVector(recta, x).addScaledVector(sale, Math.sqrt(Math.max(0, a * a - x * x)));
}
