/**
 * La estela del teletransporte: dos alas de fénix que se abren al llegar, baten una vez y se queman en brasas, con hilos de fuego que se
 * trenzan por el camino (la eligió el usuario entre cuatro, el 29-12-2026). La calcula la gráfica: aquí solo se le dice de dónde sale, a
 * dónde va y cuánto hace.
 */
import * as THREE from 'three/webgpu';
import {
  Fn, abs, asin, attribute, cameraPosition, cameraWorldMatrix, cross, exp, float, length, max, min, mix, mx_noise_float, normalize, positionGeometry, select, sin,
  smoothstep, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

type F = Node<'float'>;
type V = Node<'vec3'>;

/** Lo que dura el viaje, en segundos (MAGIA, en jugador.ts), y lo que tarda en apagarse todo. */
const VIAJE = 0.17;
const DURA = 2.4;

const sale = uniform(new THREE.Vector3());
const llega = uniform(new THREE.Vector3());
/** Hacia dónde va, y su izquierda. */
const frente = uniform(new THREE.Vector3(0, 0, 1));
const lado = uniform(new THREE.Vector3(1, 0, 0));
const largo = uniform(1);
/** Segundos desde que salió. */
const t = uniform(99);
const ARRIBA = vec3(0, 1, 0);

/** Un punto del camino: `u`, de 0 a 1 de la salida a la llegada; a la izquierda y a lo alto, en metros. */
const sitio = (u: F, a: F | number, alto: F | number): V => mix(sale, llega, u).add(lado.mul(a)).add(ARRIBA.mul(alto));
/** Cuándo pasa él por ahí (el viaje arranca y frena suave), y por dónde va ahora. */
const pasa = (u: F): F => float(0.5).sub(sin(asin(float(1).sub(u.mul(2)).clamp(-1, 1)).div(3))).mul(VIAJE);
const va = t.div(VIAJE).clamp(0, 1);
const cabeza = va.mul(va).mul(float(3).sub(va.mul(2)));

/** Del rojo de la brasa al naranja de siempre, y a casi blanco donde más quema. */
const calor = (k: F): V => mix(mix(vec3(0.6, 0.045, 0.001), vec3(1.7, 0.4, 0.018), smoothstep(0, 0.65, k)), vec3(3, 1.25, 0.2), smoothstep(0.68, 1, k));

const COMUN = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide } as const;
const AZAR = attribute<'vec4'>('azar', 'vec4');
const OTRO = attribute<'vec4'>('otro', 'vec4');

function repetida(forma: THREE.BufferGeometry, cuantas: number, dato: (i: number) => number[] = () => [Math.random(), Math.random(), Math.random(), Math.random()]) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = forma.index;
  g.setAttribute('position', forma.attributes.position);
  const mezcla = Float32Array.from({ length: cuantas * 4 }, Math.random);
  g.setAttribute('azar', new THREE.InstancedBufferAttribute(mezcla, 4));
  g.setAttribute('otro', new THREE.InstancedBufferAttribute(Float32Array.from(Array.from({ length: cuantas }, (_, i) => dato(i)).flat()), 4));
  g.instanceCount = cuantas;
  return g;
}

/** Una tira de -1 a 1 de ancho y de 0 a 1 de largo. */
function tira(tramos: number, anchos = 2) {
  const g = new THREE.PlaneGeometry(2, 1, anchos, tramos).translate(0, 0.5, 0);
  return g;
}

const cuadro = () => new THREE.PlaneGeometry(2, 2);

function pieza(forma: THREE.BufferGeometry, posicion: V, color: V) {
  const m = new THREE.MeshBasicNodeMaterial(COMUN);
  m.positionNode = posicion;
  // Lo que pasa pegado a la cámara se desvanece: de tan cerca saldría enorme.
  m.colorNode = color.mul(smoothstep(0.9, 3, length(cameraPosition.sub(posicion))).toVarying());
  const malla = new THREE.Mesh(forma, m);
  malla.frustumCulled = false;
  return malla;
}

/** Un cuadrado de cara a la cámara. */
const cartel = (centro: V, ancho: F | number, alto: F | number = ancho): V =>
  centro.add(cameraWorldMatrix.mul(vec4(positionGeometry.x.mul(ancho), positionGeometry.y.mul(alto), 0, 0)).xyz);

/** Una cinta por una curva, de cara a la cámara y nunca más fina que un punto de la pantalla. */
function cinta(curva: (k: F) => V, ancho: F) {
  const k = positionGeometry.y;
  const p = curva(k).toVar();
  const tangente = curva(k.add(0.012)).sub(curva(k.sub(0.012)));
  const mira = cameraPosition.sub(p);
  const canto = normalize(cross(tangente, mira).add(vec3(0, 1e-6, 0)));
  return p.add(canto.mul(positionGeometry.x).mul(max(ancho, length(mira).mul(0.0009))));
}

/** Se enciende de golpe y se va apagando. */
const apaga = (edad: F, dura: F, curva = 1.6): F => select(edad.greaterThan(0).and(edad.lessThan(dura)), edad.div(dura).oneMinus().clamp(0, 1).pow(curva), float(0));

/** Motas con halo. `vuelo` dice dónde está cada una a los tantos segundos de nacer; `nace`, cuándo. */
function motas(cuantas: number, vuelo: (edad: F) => V, nace: F, dura: F, mide: F, cadaEstela = 3) {
  const edad = t.sub(nace);
  const vive = apaga(edad, dura, 1.3).toVarying();
  const enfria = edad.div(dura).clamp(0, 1).toVarying();
  const esquina = positionGeometry.xy.toVarying();
  const r = length(esquina);
  const titila = sin(t.mul(AZAR.x.mul(20).add(14)).add(AZAR.y.mul(40))).mul(0.3).add(0.8).toVarying();
  const punto = exp(r.mul(r).mul(-80)).mul(3.2);
  const halo = exp(r.mul(r).mul(-7)).mul(0.2).mul(smoothstep(1, 0.6, r));
  const visto = select(edad.greaterThan(0).and(edad.lessThan(dura)), float(1), float(0));
  const puntos = pieza(repetida(cuadro(), cuantas), cartel(vuelo(edad.max(0)), mide.mul(visto)), calor(enfria.oneMinus().mul(0.95)).mul(punto.add(halo)).mul(vive).mul(titila));
  // Las mismas motas, una de cada tantas, con la cinta de por dónde acaban de pasar.
  const forma = repetida(tira(10), Math.floor(cuantas / cadaEstela));
  for (const n of ['azar', 'otro']) forma.setAttribute(n, new THREE.InstancedBufferAttribute((puntos.geometry.attributes[n].array as Float32Array).slice(0, forma.instanceCount * 4), 4));
  const atras = positionGeometry.y.toVarying();
  const cola = pieza(
    forma,
    cinta((k) => vuelo(edad.sub(k.max(0).mul(AZAR.w.mul(0.16).add(0.09))).max(0)), mide.mul(0.1).mul(positionGeometry.y.oneMinus()).mul(visto)),
    calor(atras.oneMinus().mul(enfria.oneMinus()).mul(0.9)).mul(atras.oneMinus().pow(1.7)).mul(abs(positionGeometry.x.toVarying()).oneMinus()).mul(vive).mul(1.3),
  );
  return [puntos, cola];
}

/** El resplandor que va con él, el fogonazo al salir y al llegar, y la luz en el suelo. */
function resplandor() {
  const cual = OTRO.x;
  const nace = cual.sub(1).max(0).mul(VIAJE - 0.02);
  const edad = t.sub(nace);
  const dura = select(cual.lessThan(0.5), float(VIAJE + 0.12), float(0.34));
  const donde = select(cual.lessThan(0.5), cabeza, cual.sub(1));
  const mide = select(cual.lessThan(0.5), float(1.15), edad.max(0).mul(3.4).add(0.75));
  const luz = apaga(edad, dura, 2).toVarying();
  const r = length(positionGeometry.xy.toVarying());
  const brillos = pieza(repetida(cuadro(), 3, (i) => [i, 0, 0, 0]), cartel(sitio(donde, 0, 1.05), mide), vec3(1.6, 0.4, 0.03).mul(exp(r.mul(r).mul(-5.5)).sub(0.004).max(0)).mul(luz).mul(0.75));
  const u = positionGeometry.y;
  const suelo = min(u, cabeza);
  const x = positionGeometry.x.toVarying();
  const k = u.toVarying();
  const queda = apaga(t.sub(pasa(suelo)), float(0.85), 1.8).toVarying();
  const charco = pieza(
    tira(24, 8),
    sitio(suelo.mul(largo.add(1.6)).sub(0.8).div(largo), positionGeometry.x.mul(1.25), 0.035),
    vec3(1.1, 0.27, 0.01).mul(exp(x.mul(x).mul(-4.5)).sub(0.011).max(0)).mul(smoothstep(0, 0.14, k)).mul(smoothstep(1, 0.86, k)).mul(queda).mul(0.2),
  );
  charco.name = 'charco';
  return [brillos, charco];
}

/** El puñado que salta al llegar. */
function salpica(cuantas: number) {
  const gira = AZAR.x.mul(Math.PI * 2);
  const rumbo = lado.mul(gira.cos()).add(frente.mul(gira.sin().mul(0.7).add(0.45))).add(ARRIBA.mul(AZAR.y.mul(1.1)));
  const vuelo = (e: F) => {
    const frena = float(1).sub(exp(e.mul(-4.2)));
    return sitio(float(1), 0, AZAR.z.mul(1.1).add(0.25)).add(rumbo.mul(frena.mul(AZAR.w.mul(1.05).add(0.3)))).add(ARRIBA.mul(e.mul(0.3).sub(e.mul(e).mul(0.25))));
  };
  return motas(cuantas, vuelo, float(VIAJE - 0.01).add(OTRO.x.mul(0.04)), OTRO.y.mul(0.65).add(0.4), OTRO.z.pow(4).mul(0.07).add(0.03), 2);
}

/** Un hilo que se trenza alrededor del camino y se va abriendo. */
const trenza = Fn(([k, vuelta, radio, sentido, suerte]: [F, F, F, F, F]) => {
  const u = min(k.clamp(0, 1), cabeza);
  const e = t.sub(pasa(u)).max(0).toVar();
  const suave = float(1).sub(exp(e.mul(-2.6)));
  const gira = vuelta.mul(Math.PI * 2).add(u.mul(largo).mul(0.75).mul(sentido)).add(suave.mul(sentido).mul(1.3));
  // Nacen de él y acaban en él.
  const cierra = smoothstep(0, 0.2, u).mul(smoothstep(1, 0.86, u)).mul(0.75).add(0.25);
  const r = radio.mul(suave.mul(0.9).add(1)).mul(cierra);
  const s = u.mul(largo);
  const mece = vec2(sin(s.mul(1.7).add(suerte.mul(9)).add(e.mul(3))), sin(s.mul(1.3).add(suerte.mul(17)).sub(e.mul(2.4)))).mul(suave.mul(0.17));
  return sitio(u, gira.cos().mul(r).add(mece.x), gira.sin().mul(r).mul(1.25).add(1.02).add(mece.y).add(e.mul(e).mul(0.14)));
});

function hilos(cuantos: number) {
  const curva = (k: F) => trenza(k, AZAR.x, AZAR.y.mul(0.42).add(0.07), select(AZAR.z.greaterThan(0.35), float(1), float(-1)), AZAR.w);
  const k = positionGeometry.y;
  const edad = t.sub(pasa(min(k, cabeza)));
  const luz = apaga(edad, OTRO.x.mul(0.75).add(0.5), 1.8).toVarying();
  const joven = edad.div(0.7).clamp(0, 1).oneMinus().toVarying();
  const u = k.toVarying();
  const corre = sin(u.mul(largo).mul(OTRO.y.toVarying().mul(2).add(1.4)).sub(t.mul(9)).add(AZAR.w.toVarying().mul(30))).mul(0.5).add(0.5);
  return pieza(
    repetida(tira(72), cuantos),
    cinta(curva, OTRO.z.pow(3).mul(0.009).add(0.0032).mul(smoothstep(0, 0.08, k)).mul(smoothstep(1, 0.93, k))),
    calor(joven.mul(0.72).add(corre.mul(0.25))).mul(abs(positionGeometry.x.toVarying()).oneMinus()).mul(luz).mul(corre.mul(0.9).add(0.35)).mul(0.98),
  );
}

/**
 * Un punto de una pluma. `quien`: lado, sitio en el ala (0, hombro; 1, punta), capa (0, la larga; 1, la corta) y suerte. `x`, de lado a
 * lado de la pluma, e `y`, de la raíz a la punta. Las alas van con él, se abren al llegar y baten una vez.
 */
const pluma = Fn(([quien, x, y, cuando]: [Node<'vec4'>, F, F, F]) => {
  const s = cuando.div(VIAJE).clamp(0, 1);
  const donde = s.mul(s).mul(float(3).sub(s.mul(2)));
  const i = quien.y;
  const abre = smoothstep(0.02, 0.24, cuando).mul(0.75).add(0.25);
  const recoge = smoothstep(0.05, 0.27, cuando).oneMinus();
  const bate = smoothstep(0.02, 0.24, cuando).mul(0.62).sub(smoothstep(0.24, 0.62, cuando).mul(0.95)).sub(i.mul(smoothstep(0.24, 0.4, cuando).mul(smoothstep(0.8, 0.45, cuando))).mul(-0.3));
  const corta = quien.z;
  // El brazo del ala: sale del hombro, sube al codo y cae hacia la punta.
  const brazo = vec2(i.mul(1.12).mul(abre).add(0.1), sin(i.mul(2.3)).mul(0.46).mul(abre));
  const rumbo = normalize(mix(vec2(0.12, -1), vec2(1, 0.12), i.pow(1.25))).toVar();
  const mide = mix(float(0.62), float(1.3), sin(i.mul(1.9).add(0.35))).mul(corta.mul(-0.5).add(1)).mul(quien.w.mul(0.16).add(0.92)).mul(abre);
  const ancho = mide.mul(corta.mul(0.05).add(0.082)).mul(sin(y.mul(0.84).add(0.13).mul(Math.PI)).max(0).pow(0.65));
  const plano = brazo.add(rumbo.mul(mide).mul(y)).add(vec2(rumbo.y.negate(), rumbo.x).mul(x.mul(ancho).add(y.mul(y).mul(0.13).mul(mide))));
  const [c, d] = [bate.cos(), bate.sin()];
  const girado = vec2(plano.x.mul(c).sub(plano.y.mul(d)), plano.x.mul(d).add(plano.y.mul(c)));
  const atras = recoge.mul(1.5).add(0.22).mul(i.mul(0.55).add(y.mul(mide).mul(0.75))).add(corta.mul(-0.03)).add(0.14);
  return sitio(donde, girado.x.mul(quien.x), girado.y.add(1.38)).sub(frente.mul(atras));
});

const ALA = { largas: 17, cortas: 13 };
/** Dos alas de fénix, pluma a pluma, que se van en brasas. */
function fenix() {
  const de = (i: number) => {
    const { largas, cortas } = ALA;
    const n = i % (largas + cortas);
    const corta = n >= largas ? 1 : 0;
    return [i < largas + cortas ? 1 : -1, corta ? (n - largas) / (cortas - 1) : n / (largas - 1), corta, Math.random()];
  };
  const color = Fn(() => {
    const x = positionGeometry.x.toVarying();
    const y = positionGeometry.y.toVarying();
    const quien = OTRO.toVarying();
    const semilla = AZAR.x.toVarying().mul(50);
    const barba = sin(y.mul(95).sub(abs(x).mul(26)).add(semilla)).mul(0.5).add(0.5);
    const raja = mx_noise_float(vec3(y.mul(16).sub(abs(x).mul(4.5)), semilla, x.sign().mul(3)));
    const caña = exp(x.mul(x).mul(-90)).mul(y.oneMinus().mul(0.8).add(0.2));
    const arde = mx_noise_float(vec3(x.mul(2.2), y.mul(6).sub(t.mul(3.2)), semilla)).mul(0.5).add(0.5);
    // Se quema de la punta a la raíz.
    const gasta = smoothstep(0.3, 1.02, t).mul(1.45);
    const queda = arde.mul(0.62).add(y.oneMinus().mul(0.5)).sub(gasta).add(0.3);
    const filo = smoothstep(0.17, 0, queda).mul(smoothstep(0.001, 0.02, gasta));
    const hay = smoothstep(0, 0.035, queda);
    const borde = smoothstep(1, 0.86, abs(x).add(raja.max(0).mul(0.5)));
    const cuerpo = barba.mul(0.42).add(0.24).add(arde.mul(0.38)).add(caña.mul(0.9));
    const viva = calor(cuerpo.mul(0.5).add(y.oneMinus().mul(0.16)).add(filo.mul(0.6)).clamp(0, 1));
    return viva.mul(cuerpo.mul(0.62).add(filo.mul(1.5))).mul(hay).mul(borde).mul(smoothstep(0, 0.05, t)).mul(quien.z.mul(-0.2).add(0.54));
  })();
  const plumas = pieza(repetida(tira(14, 6), 2 * (ALA.largas + ALA.cortas), de), pluma(OTRO, positionGeometry.x, positionGeometry.y, t), color);
  // Las brasas en que se deshacen: nacen en un punto cualquiera de una pluma.
  const quien = vec4(select(AZAR.x.greaterThan(0.5), float(1), float(-1)), AZAR.y, select(AZAR.z.greaterThan(0.75), float(1), float(0)), 0.5);
  const y = OTRO.x.sqrt();
  const nace = float(1).sub(y).mul(0.42).add(0.34).add(OTRO.z.mul(0.12));
  const vuelo = (e: F) =>
    pluma(quien, OTRO.y.mul(2).sub(1), y, nace)
      .add(ARRIBA.mul(e.mul(AZAR.w.mul(0.55).add(0.12)).add(e.mul(e).mul(0.12))))
      .sub(frente.mul(e.mul(OTRO.w.mul(0.5))))
      .add(vec3(sin(e.mul(3.4).add(AZAR.w.mul(20))), 0, sin(e.mul(2.9).add(OTRO.w.mul(20)))).mul(e.mul(0.13)));
  return [...resplandor(), hilos(30), plumas, ...motas(620, vuelo, nace, OTRO.w.mul(0.9).add(0.45), OTRO.z.pow(4).mul(0.055).add(0.024)), ...salpica(80)];
}

export class Rastro extends THREE.Group {
  private readonly charco: THREE.Object3D;

  constructor() {
    super();
    this.add(...fenix());
    this.charco = this.getObjectByName('charco')!;
    this.visible = false;
  }

  /** `pisa`: sale y llega por el suelo, y se le ve la luz. */
  salir(origen: THREE.Vector3, pisa: boolean) {
    sale.value.copy(origen);
    llega.value.copy(origen);
    t.value = 0;
    this.charco.visible = pisa;
  }

  actualizar(dt: number, meta?: THREE.Vector3) {
    if (meta) {
      llega.value.copy(meta);
      frente.value.copy(meta).sub(sale.value);
      largo.value = Math.max(0.05, frente.value.length());
      if (largo.value > 0.06) {
        frente.value.divideScalar(largo.value);
        lado.value.set(frente.value.z, 0, -frente.value.x).normalize();
      }
    }
    t.value += dt;
    this.visible = t.value < DURA;
  }
}
