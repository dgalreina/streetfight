/**
 * El soldado robot en movimiento: pone el cuerpo de src/robot.ts en las posturas de src/gestos-robot.ts. Manos y pies se dan por su sitio y los brazos
 * y las patas se doblan solos hasta ellos; lo que ya le falta no se mueve. En la partida lo mueve patrulla.ts; suelto, se ve en robot.html.
 */
import * as THREE from 'three/webgpu';
import { cameraPosition, normalWorld, positionLocal, positionWorld, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl';
import { GESTOS_ROBOT, type Gesto, muestra, type NombreGesto, type Postura, type Suceso } from './gestos-robot';
import { Robot } from './robot';

type Modelo = ConstructorParameters<typeof Robot>[0];
const { clamp, lerp } = THREE.MathUtils;

/** Más altos que la lámina, para que impongan (lo pidió el 02-01-2027). */
export const TALLA = 1.12;
/** Lo que tarda en pasar de un gesto a otro. */
const PASA = 0.2;
/** El retroceso de cada tiro: lo que se va atrás y arriba, y el muelle que lo devuelve. */
const COZ = { atras: 1.5, sube: 1.9, muelle: 1500, frena: 62 };
/** Del centro de la puntera al tobillo, con el pie plano; y lo alta que va la puntera. */
const TOBILLO = { i: new THREE.Vector3(-0.017, 0.0415, -0.1159), d: new THREE.Vector3(0.017, 0.0415, -0.1159) };
const PUNTERA = 0.0673;
/** El haz del ojo. */
const HAZ = { largo: 6, abre: 0.15, fuerza: 0.2 };
/** Lo que alumbra en el suelo, hasta dónde llega, y el halo del ojo (metros). */
const MANCHA = { fuerza: 0.5, abre: 0.2, largo: 2.8, lejos: 6.5 };
const HALO = { mide: 0.42, fuerza: 0.75 };

let haces: { forma: THREE.BufferGeometry; material: THREE.MeshBasicNodeMaterial } | undefined;
/** Un cono suave que nace en el ojo: más claro por el centro y deshecho hacia el final. Uno para todos. */
function haz() {
  if (!haces) {
    const forma = new THREE.CylinderGeometry(HAZ.largo * Math.tan(HAZ.abre), 0.02, HAZ.largo, 28, 1, true).translate(0, HAZ.largo / 2, 0).rotateX(Math.PI / 2);
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: false });
    const t = positionLocal.z.div(HAZ.largo);
    const borde = normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs();
    const suya = uniform(1).onObjectUpdate(({ object }) => (object?.userData.haz as number | undefined) ?? 1);
    material.colorNode = vec3(0.3, 0.68, 1);
    material.opacityNode = borde.pow(2.2).mul(t.oneMinus().pow(1.7)).mul(smoothstep(0, 0.02, t)).mul(suya).mul(HAZ.fuerza);
    haces = { forma, material };
  }
  const m = new THREE.Mesh(haces.forma, haces.material);
  m.renderOrder = 60;
  return m;
}

let manchas: { forma: THREE.PlaneGeometry; enSuelo: THREE.MeshBasicNodeMaterial; enOjo: THREE.MeshBasicNodeMaterial } | undefined;
/** Dos manchas de luz, sin luces de verdad: la del haz en el suelo y el halo del ojo. Un cuadrado cada una. */
function mancha(donde: 'enSuelo' | 'enOjo') {
  if (!manchas) {
    const hacer = (color: THREE.Vector3, k: number, cae: number) => {
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const suya = uniform(1).onObjectUpdate(({ object }) => (object?.userData.haz as number | undefined) ?? 1);
      m.colorNode = vec3(color.x, color.y, color.z);
      m.opacityNode = smoothstep(1, 0, vec2(uv().sub(0.5).mul(2)).length()).pow(cae).mul(suya).mul(k);
      return m;
    };
    manchas = { forma: new THREE.PlaneGeometry(1, 1), enSuelo: hacer(new THREE.Vector3(0.34, 0.72, 1), MANCHA.fuerza, 1.3), enOjo: hacer(new THREE.Vector3(0.25, 0.6, 1), HALO.fuerza, 2.6) };
  }
  const m = new THREE.Mesh(manchas.forma, manchas[donde]);
  m.renderOrder = 59;
  return m;
}

const v = Array.from({ length: 12 }, () => new THREE.Vector3());
const q = Array.from({ length: 10 }, () => new THREE.Quaternion());
const giro = new THREE.Euler(0, 0, 0, 'YXZ');
const m = new THREE.Matrix4();
const gira = (g: number[], sale: THREE.Quaternion) => sale.setFromEuler(giro.set(g[0], g[1], g[2]));
/** Con el eje Z hacia `z` y el Y lo más cerca de `y`. */
function haciaZ(z: THREE.Vector3, y: THREE.Vector3, sale: THREE.Quaternion) {
  const ez = z.clone().normalize();
  const ex = new THREE.Vector3().crossVectors(y, ez).normalize();
  return sale.setFromRotationMatrix(m.makeBasis(ex, new THREE.Vector3().crossVectors(ez, ex), ez));
}
/** Un hueso que cuelga hacia `baja`, con su X lo más cerca de `eje`. */
function cuelga(baja: THREE.Vector3, eje: THREE.Vector3, sale: THREE.Quaternion) {
  const ey = baja.clone().normalize().negate();
  const ex = eje.clone().addScaledVector(ey, -eje.dot(ey)).normalize();
  return sale.setFromRotationMatrix(m.makeBasis(ex, ey, new THREE.Vector3().crossVectors(ex, ey)));
}

export class Soldado {
  readonly robot: Robot;
  gesto: NombreGesto = 'guardia';
  tiempo = 0;
  /** Cuánto corre su reloj. */
  ritmo = 1;
  /** Si se queda en el sitio al andar (para verlo en el taller). */
  clavado = false;
  /** Lo fuerte que suena su voz ahora, de 0 a 1, y hacia dónde vuelve la cabeza para hablarle a otro (radianes). */
  voz = 0;
  vuelve = 0;
  private cuello = 0;
  alTirar?: (boca: THREE.Vector3, rumbo: THREE.Vector3) => void;
  alChispa?: (sitio: THREE.Vector3, rumbo: THREE.Vector3, k: number) => void;
  /** Lo que se ve ahora y lo que se veía al cambiar de gesto. */
  postura: Postura;
  private antes?: Postura;
  private pasa = 0;
  private hechos = 0;
  private readonly coz = { x: 0, v: 0 };
  private readonly haz = haz();
  private readonly charco = mancha('enSuelo');
  private readonly halo = mancha('enOjo');
  private readonly reposo: Map<string, { sitio: THREE.Vector3; giro: THREE.Quaternion }>;
  private readonly enMano: { sitio: THREE.Vector3; giro: THREE.Quaternion };
  private readonly dedos: Record<string, THREE.Quaternion>;

  constructor(modelo: Modelo) {
    this.robot = new Robot(modelo);
    this.robot.scale.setScalar(TALLA);
    this.reposo = new Map([...modelo.reposo].map(([n, { matriz }]) => [n, { sitio: new THREE.Vector3().setFromMatrixPosition(matriz), giro: new THREE.Quaternion().setFromRotationMatrix(matriz) }]));
    const arma = this.robot.huesos.get('metralleta')!;
    this.enMano = { sitio: arma.position.clone(), giro: arma.quaternion.clone() };
    this.dedos = Object.fromEntries(['dedos_i', 'yemas_i'].map((n) => [n, this.robot.huesos.get(n)!.quaternion.clone()]));
    this.robot.huesos.get('ojo')!.add(this.haz, this.halo);
    this.halo.scale.setScalar(HALO.mide);
    this.halo.position.z = 0.03;
    this.halo.onBeforeRender = (_, __, camara) => {
      // Siempre de cara a quien mira.
      this.halo.parent!.getWorldQuaternion(q[9]).invert();
      this.halo.quaternion.copy(camara.quaternion).premultiply(q[9]);
      this.halo.updateMatrixWorld();
      this.halo.modelViewMatrix.multiplyMatrices(camara.matrixWorldInverse, this.halo.matrixWorld);
    };
    this.robot.add(this.charco);
    this.postura = muestra(GESTOS_ROBOT.guardia, 0);
    this.posar();
  }

  /** Empieza un gesto. `deGolpe`, sin enlazar con lo que hacía. */
  hacer(nombre: NombreGesto, deGolpe = false) {
    const g: Gesto = GESTOS_ROBOT[this.gesto];
    const viene: Gesto = GESTOS_ROBOT[nombre];
    this.antes = deGolpe ? undefined : this.postura;
    if (this.antes && g.avance && this.tiempo >= g.dura) {
      // Ya está donde acabó: su sitio se corre y la postura, al revés.
      const [x, z] = g.avance;
      const r = this.robot;
      r.position.add(v[0].set(x, 0, z).multiply(r.scale).applyQuaternion(r.quaternion));
      const p = (this.antes = { ...this.antes });
      p.pel = [p.pel[0] - x, p.pel[1], p.pel[2] - z];
      for (const k of ['pi', 'pd'] as const) p[k] = [p[k][0] - x, p[k][1] - z, ...p[k].slice(2)];
    }
    this.pasa = 0;
    this.gesto = nombre;
    this.tiempo = 0;
    this.hechos = 0;
    for (const f of viene.falta ?? []) this.robot.romper(f, v[0].set(-0.5, 0.5, 0), v[1].set(0, 0, 1));
  }

  /** Entero otra vez, y en guardia. */
  reponer() {
    this.robot.recomponer();
    Object.assign(this.coz, { x: 0, v: 0 });
    this.hacer('guardia', true);
    this.actualizar(0);
  }

  actualizar(dt: number, suelo?: (x: number, z: number) => number): void {
    const d = dt * this.ritmo;
    const g: Gesto = GESTOS_ROBOT[this.gesto];
    this.tiempo += d;
    this.pasa += d;
    this.cuello = lerp(this.cuello, this.vuelve, 1 - Math.exp(-8 * dt));
    if (this.tiempo >= g.dura && !g.bucle && g.sigue) {
      const de = this.tiempo - g.dura;
      this.postura = muestra(g, g.dura);
      this.hacer(g.sigue as NombreGesto);
      this.tiempo = de;
      return this.actualizar(0, suelo);
    }
    const k = this.antes ? clamp(this.pasa / PASA, 0, 1) : 1;
    const nueva = muestra(g, this.tiempo);
    if (k < 1) {
      const s = k * k * (3 - 2 * k);
      for (const c of Object.keys(nueva) as (keyof Postura)[]) nueva[c] = nueva[c].map((x, i) => lerp(this.antes![c][i], x, s));
      // El pie que cambia de sitio se levanta.
      for (const c of ['pi', 'pd'] as const) {
        const va = Math.hypot(nueva[c][0] - this.antes![c][0], nueva[c][1] - this.antes![c][1]);
        nueva[c][2] += Math.min(0.06, va * 0.6) * Math.sin(Math.PI * k);
      }
    } else this.antes = undefined;
    this.postura = nueva;
    if (g.rapidez && !this.clavado) this.robot.position.add(v[0].set(0, 0, g.rapidez * d * Math.min(1, k) * TALLA).applyQuaternion(this.robot.quaternion));
    const c = this.coz;
    for (let n = 0; n < 4; n++) {
      c.v += (-COZ.muelle * c.x - COZ.frena * c.v) * (d / 4);
      c.x += c.v * (d / 4);
    }
    this.posar();
    this.alumbrar(suelo);
    for (const s of (g.sucesos ?? []) as Suceso[]) if (s.t <= this.tiempo && s.t > this.tiempo - d && d) this.pasar(s);
    this.robot.caer(dt, suelo); // Lo suelto cae a su paso, vaya el soldado como vaya.
  }

  /** Lo que pasa a mitad de un gesto: se le rompe algo, dispara o le salta una chispa. */
  private pasar(s: Suceso) {
    const r = this.robot;
    r.updateWorldMatrix(true, true);
    const enMundo = (a: number[]) => new THREE.Vector3(...(a as [number, number, number])).applyQuaternion(r.quaternion);
    if ('rompe' in s) {
      const sitio = r.huesos.get(s.rompe)!.getWorldPosition(new THREE.Vector3());
      if (r.romper(s.rompe, enMundo(s.va ?? [0, 0, 0]), enMundo(s.gira ?? [0, 0, 0])) && s.chispa) this.alChispa?.(sitio, enMundo(s.va ?? [0, 1, 0]).normalize(), s.chispa);
    } else if ('tiro' in s) {
      if (!r.tiene('metralleta')) return;
      const boca = r.huesos.get('boca_arma')!.getWorldPosition(new THREE.Vector3());
      const rumbo = new THREE.Vector3(0, 0, 1).applyQuaternion(r.huesos.get('metralleta')!.getWorldQuaternion(new THREE.Quaternion()));
      const abre = () => (Math.random() - 0.5) * 0.024;
      this.coz.v += COZ.atras;
      this.alTirar?.(boca, rumbo.add(new THREE.Vector3(abre(), abre(), abre())).normalize());
    } else this.alChispa?.(r.huesos.get(s.en)!.getWorldPosition(new THREE.Vector3()), enMundo(s.va ?? [0, 1, 0]).normalize(), s.chispa);
  }

  /** Un giro dicho como lo que se aparta del reposo. */
  private poner(nombre: string, g: THREE.Quaternion) {
    this.robot.orientar(nombre, g.clone().multiply(this.reposo.get(nombre)!.giro));
  }

  /** Lleva la mancha del haz a donde da en el suelo: redonda si mira hacia abajo, y larga y floja cuanto más lejos. */
  private alumbrar(suelo: (x: number, z: number) => number = () => 0) {
    const k = this.postura.luz[2];
    const m = this.charco;
    m.visible = false;
    if (k < 0.01 || !this.robot.tiene('cabeza')) return;
    this.robot.updateWorldMatrix(true, true);
    const ojo = this.robot.huesos.get('ojo')!;
    const de = ojo.getWorldPosition(v[0]);
    const mira = ojo.getWorldDirection(v[1]);
    const alto = de.y - suelo(de.x, de.z);
    const baja = Math.asin(clamp(-mira.y, -1, 1));
    if (baja + MANCHA.abre < 0.12) return;
    // El haz se abre: toca el suelo bastante antes que su centro, y ahí es donde más alumbra.
    const cerca = alto / Math.tan(Math.min(baja + MANCHA.abre, 1.5));
    const largo = Math.min(alto / Math.tan(clamp(baja - MANCHA.abre, 0.05, 1.5)) - cerca, MANCHA.largo);
    const medio = cerca * 0.9 + largo / 2;
    const rumbo = Math.atan2(mira.x, mira.z);
    const ancho = 2.4 * Math.hypot(medio, alto) * Math.tan(HAZ.abre);
    const x = de.x + Math.sin(rumbo) * medio, z = de.z + Math.cos(rumbo) * medio;
    m.visible = true;
    m.position.set(x, suelo(x, z) + 0.02, z);
    this.robot.worldToLocal(m.position);
    m.scale.set(ancho, Math.max(largo * 1.2, ancho), 1);
    const frente = v[2].set(0, 0, 1).applyQuaternion(this.robot.quaternion);
    m.quaternion.setFromEuler(giro.set(-Math.PI / 2, rumbo - Math.atan2(frente.x, frente.z) + Math.PI, 0));
    m.userData.haz = k * clamp(1.6 - medio / MANCHA.lejos, 0, 1);
  }

  private posar() {
    const r = this.robot;
    const p = this.postura;
    r.encender(p.luz[1] * (1 + 2 * this.voz), p.luz[0] * 1.5 * (1 + this.voz)); // Al hablar le laten las luces.
    this.haz.userData.haz = p.luz[2];
    this.halo.userData.haz = p.luz[0];
    this.haz.visible = p.luz[2] > 0.01;
    this.halo.visible = p.luz[0] > 0.01;
    const conArma = r.tiene('metralleta');
    const coz = this.coz.x;

    // El tronco.
    if (r.tiene('pelvis')) r.huesos.get('pelvis')!.position.copy(this.reposo.get('pelvis')!.sitio).add(v[0].fromArray(p.pel));
    const pel = gira(p.gp, q[0]);
    this.poner('pelvis', pel);
    const cin = gira(p.cin, q[1]).premultiply(pel);
    this.poner('cintura', cin);
    const pec = gira([p.pec[0] - coz * 0.55, p.pec[1], p.pec[2]], q[2]).premultiply(cin);
    this.poner('pecho', pec);
    const libre = this.gesto === 'guardia' || this.gesto === 'patrulla' || this.gesto === 'corre';
    const cab = gira([p.cab[0] + 0.06 * this.voz, p.cab[1] + this.cuello * (libre ? 1 : 0), p.cab[2]], q[3]);
    this.poner('cuello', q[4].copy(pec).slerp(cab, 0.45));
    this.poner('cabeza', cab);

    // El arma y la mano que la lleva.
    const base = r.sitio('pecho', v[1]).multiplyScalar(1 - p.suelo[0]);
    const cañon = v[2].fromArray(p.dir).normalize();
    const alza = v[3].fromArray(p.alza);
    cañon.addScaledVector(alza, (coz * COZ.sube) / COZ.atras).normalize();
    const arma = haciaZ(cañon, alza, q[5]);
    const sitio = v[4].fromArray(p.ar).add(base).addScaledVector(cañon, -coz);
    const mano = q[6].copy(arma).multiply(q[7].copy(this.enMano.giro).invert());
    this.brazo('d', v[5].copy(sitio).sub(v[6].copy(this.enMano.sitio).applyQuaternion(mano)), mano, v[7].fromArray(p.codo));

    // La otra: bajo el guardamanos, con la palma hacia arriba, o suelta.
    const coge = conArma && r.tiene('brazo_d') ? p.coge[0] : 0;
    const palma = v[8].fromArray(p.ni);
    const dedos = v[9].fromArray(p.di);
    const suelta = q[8].copy(this.palma(dedos, palma));
    const va = v[10].fromArray(p.mi).add(base);
    let puño = p.puño[0];
    if (coge > 0) {
      const su = (x: number, y: number, z: number, sale: THREE.Vector3) => sale.set(x, y, z).applyQuaternion(arma);
      const agarra = this.palma(su(-1, 0.18, 0.5, v[9]), su(0.15, 1, 0, v[8]));
      suelta.slerp(agarra, coge);
      va.lerp(su(0.082, -0.045, 0.235, v[11]).add(sitio), coge);
      puño = lerp(puño, 0.72, coge);
    }
    this.brazo('i', va, suelta, v[7].fromArray(p.codi));
    for (const [n, abre, cierra] of [['dedos_i', -0.35, 0.62], ['yemas_i', -0.45, 0.95]] as const) r.huesos.get(n)!.quaternion.copy(this.dedos[n]).multiply(q[9].setFromAxisAngle(v[0].set(0, 0, 1), -lerp(abre, cierra, puño)));

    // Las patas.
    for (const l of ['i', 'd'] as const) {
      const [x, z, alto, rumbo, talon] = l === 'i' ? p.pi : p.pd;
      const pie = q[9].setFromEuler(giro.set(talon, rumbo, 0));
      const tobillo = v[0].copy(TOBILLO[l]).applyQuaternion(pie).add(v[1].set(x, PUNTERA + alto, z));
      const rod = l === 'i' ? p.rodi : p.rodd;
      const largo = Math.hypot(...rod);
      let frente: THREE.Vector3 | undefined;
      if (largo > 0.01) frente = new THREE.Vector3(Math.sin(rumbo), 0, Math.cos(rumbo)).lerp(new THREE.Vector3(...(rod as [number, number, number])).divideScalar(largo), Math.min(1, largo));
      r.pisar(l, tobillo, rumbo, talon, frente);
      // La puntera se queda plana en el suelo; en el aire, acompaña.
      r.huesos.get(`punta_${l}`)!.quaternion.setFromAxisAngle(v[1].set(1, 0, 0), -talon * (talon > 0 ? 1 - 0.6 * clamp(alto / 0.08, 0, 1) : 0));
    }
  }

  /** Giro de la mano izquierda con los dedos hacia ahí y la palma mirando allá. */
  private palma(dedos: THREE.Vector3, palma: THREE.Vector3) {
    return cuelga(dedos, palma.clone().negate(), new THREE.Quaternion());
  }

  /** El hombro queda quieto; el codo sale hacia donde se le diga. Si no llega, se queda corto. */
  private brazo(l: 'i' | 'd', hasta: THREE.Vector3, mano: THREE.Quaternion, codo: THREE.Vector3) {
    const r = this.robot;
    const s = (n: string) => this.reposo.get(`${n}_${l}`)!.sitio;
    const a = s('brazo').distanceTo(s('antebrazo'));
    const b = s('antebrazo').distanceTo(s('mano'));
    this.poner(`hombro_${l}`, q[2]);
    const hombro = r.sitio(`brazo_${l}`, new THREE.Vector3());
    const d = hasta.clone().sub(hombro);
    const largo = clamp(d.length(), Math.abs(a - b) + 0.1, a + b - 0.003);
    const eje = new THREE.Vector3().crossVectors(d, codo).normalize();
    d.normalize();
    const abre = Math.acos(clamp((a * a + largo * largo - b * b) / (2 * a * largo), -1, 1));
    const medio = d.clone().applyAxisAngle(eje, abre).multiplyScalar(a);
    r.orientar(`brazo_${l}`, cuelga(medio, eje, new THREE.Quaternion()));
    r.orientar(`antebrazo_${l}`, cuelga(d.multiplyScalar(largo).sub(medio), eje, new THREE.Quaternion()));
    r.orientar(`mano_${l}`, mano);
  }
}
