/**
 * Lo que se rompe de camino a Xemini (lo pidió el 30-12-2026, para que andar hasta ella tenga gracia): pilas de cajas de fruta, jarrones con lirios y
 * faroles de pie. Cada uno es una sola malla del material de la calle, hecha de piezas que encajan: al darle, cada pieza cae por su cuenta y ahí
 * se queda hasta que se vuelve a empezar.
 */
import * as THREE from 'three/webgpu';
import { alturaCalle, apartarDeParedes, enCalle } from '../calle';
import type { Bloque } from '../colisiones';
import { EN_REFLEJO, ligera } from './calidad';
import { en } from './mobiliario';
import { dado, Obra, v, type Acabado, type Focos } from './obra';
import { BASTO, bola, BRONCE, conFinura, ESMALTE, HIERRO, hojaViva, lirio, NACAR, ORO, torno, trozos } from './rico';

export type Clase = 'cajas' | 'jarron' | 'farol';

/** Dónde van: metros del recorrido y a qué lado del centro. Xemini sale pasados los 40. */
const PUESTOS: readonly (readonly [Clase, number, number])[] = [
  ['jarron', 8, -4.6], ['cajas', 8.7, -3.5],
  ['cajas', 12.4, 4.4], ['farol', 11.9, 3.3], ['jarron', 13.6, 4.6],
  ['farol', 19, -4.5], ['jarron', 19.8, -3.4], ['cajas', 20.7, -4.5],
  ['cajas', 25, 3.2], ['cajas', 25.7, 4.4], ['farol', 26.9, 3.7],
  ['jarron', 32, -3], ['farol', 31.1, -4.2], ['cajas', 33, -4.1],
  ['jarron', 37, 3.3], ['cajas', 37.8, 4.5], ['farol', 38.8, 3.8],
];
const MEDIDAS: Record<Clase, { r: number; alto: number }> = { cajas: { r: 0.46, alto: 1.16 }, jarron: { r: 0.42, alto: 1.06 }, farol: { r: 0.25, alto: 1.42 } };
const PESO = 11;
/** Más lejos no se dibujan. */
const SE_VE = 48;
/** Segundos que tarda en apagarse el farol. */
const APAGA = 0.7;

interface Pieza {
  desde: number;
  hasta: number;
  centro: THREE.Vector3;
  /** Sus medidas, a la mitad, a lo largo de los tres ejes de `base`. */
  base: THREE.Quaternion;
  medio: THREE.Vector3;
  rueda: boolean;
  sitio: THREE.Vector3;
  giro: THREE.Quaternion;
  va: THREE.Vector3;
  vueltas: THREE.Vector3;
  quieta: boolean;
}

const [EJE, P, N] = [v(0, 0, 0), v(0, 0, 0), v(0, 0, 0)];
const [Q, R] = [new THREE.Quaternion(), new THREE.Quaternion()];

/** Construye por piezas y apunta de dónde a dónde va cada una. */
class Taller extends Obra {
  readonly piezas: Pieza[] = [];
  private get cuantos() {
    return (this.montones.get('macizo')?.sitios.largo ?? 0) / 3;
  }
  /** `cara`, hacia dónde mira si es plana; si no, va derecha como el objeto. */
  pieza(hacer: () => void, cara?: THREE.Vector3, rueda = false) {
    const desde = this.cuantos;
    hacer();
    const hasta = this.cuantos;
    const datos = this.montones.get('macizo')!.sitios.datos;
    const O = this.marco(0, 0, 0, v(0, 0, 0));
    const [x, y, z] = [v(1, 0, 0), v(0, 1, 0), v(0, 0, 1)].map((e) => this.marco(e.x, e.y, e.z, v(0, 0, 0)).sub(O));
    const base = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    if (cara) base.multiply(Q.setFromUnitVectors(v(0, 1, 0), cara.clone().normalize()));
    const [caja, suya] = [new THREE.Box3(), base.clone().invert()];
    for (let i = desde; i < hasta; i++) caja.expandByPoint(P.fromArray(datos, i * 3).applyQuaternion(suya));
    this.piezas.push({
      desde, hasta, base, rueda, centro: caja.getCenter(v(0, 0, 0)).applyQuaternion(base), medio: caja.getSize(v(0, 0, 0)).multiplyScalar(0.5),
      sitio: v(0, 0, 0), giro: new THREE.Quaternion(), va: v(0, 0, 0), vueltas: v(0, 0, 0), quieta: true,
    });
  }
}

const MADERAS = [0x4a3c31, 0x574638, 0x3e332a, 0x5f4f40];
const FRUTAS = [0x7a4a2c, 0x85602f, 0x552c36, 0x66633a];

/** Dos cajas de listones, una encima de otra y mal puesta, con fruta. */
function cajas(o: Taller, azar: () => number) {
  const [W, F, H] = [0.37, 0.27, 0.5];
  const caja = (y0: number, llena: number) => {
    const madera = (): Acabado => ({ tono: MADERAS[Math.floor(azar() * 4)], aspero: 0.5 });
    const tono = FRUTAS[Math.floor(azar() * 4)];
    o.pieza(() => o.caja('macizo', [-W, W], [y0 + 0.02, y0 + 0.045], [-F, F], madera()));
    for (const a of [-1, 1]) for (const b of [-1, 1]) o.pieza(() => {
      const [x, z] = [a * (W - 0.025), b * (F - 0.025)];
      o.caja('macizo', [x - 0.025, x + 0.025], [y0, y0 + H], [z - 0.025, z + 0.025], { ...madera(), tono: 0x3f2c20 });
      if (!BASTO) o.caja('macizo', [x - 0.03, x + 0.03], [y0 + H - 0.03, y0 + H + 0.004], [z - 0.03, z + 0.03], BRONCE);
    });
    for (const [i, y] of [0.03, 0.185, 0.34].entries()) {
      const t = (azar() - 0.5) * 0.012;
      for (const s of [-1, 1]) {
        o.pieza(() => {
          o.caja('macizo', [-W - 0.01, W + 0.01], [y0 + y + t, y0 + y + t + 0.12], [s * (F + 0.009) - 0.009, s * (F + 0.009) + 0.009], madera());
          // Una hoja de lirio marcada a fuego en la tabla del medio.
          if (i === 1) for (const k of [-1, 0, 1]) hojaViva(o, v(k * 0.012, y0 + y + 0.02, s * (F + 0.021)), v(k * 0.55, 1, 0), v(0, 0, s), 0.09, 0.034, BRONCE, 0.3);
        });
        o.pieza(() => o.caja('macizo', [s * (W + 0.009) - 0.009, s * (W + 0.009) + 0.009], [y0 + y - t, y0 + y - t + 0.12], [-F, F], madera()));
      }
    }
    for (let i = 0; i < llena; i++) {
      const r = 0.062 + azar() * 0.014;
      const [c, f] = [i % 4, Math.floor(i / 4) % 3];
      const piso = Math.floor(i / 12);
      o.pieza(() => {
        const p = v((c - 1.5) * 0.165 + (piso ? 0.05 : 0), y0 + H - 0.1 + piso * 0.09, (f - 1) * 0.16 + (piso ? 0.05 : 0));
        bola(o, p, r, { tono, aspero: 0.34 }, 'macizo', 12);
        o.tubo([p.clone().setY(p.y + r - 0.006), p.clone().add(v(0.008, r + 0.022, 0.004))], 0.005, { tono: 0x3a2a1a }, { lados: 3, pasos: 1, recto: true });
      }, undefined, true);
    }
  };
  caja(0, BASTO ? 0 : 5);
  const antes = o.marco;
  const [s, c] = [Math.sin(0.24), Math.cos(0.24)];
  o.marco = (u, y, d, sale) => antes(u * c + d * s + 0.03, y, d * c - u * s, sale);
  caja(0.515, BASTO ? 12 : 16);
  o.marco = antes;
}

/** Un jarrón de esmalte azul noche con el borde de oro: por fuera, cascos que casan; dentro, tierra, hojas y lirios. */
function jarron(o: Taller, azar: () => number) {
  const perfil = new THREE.CatmullRomCurve3([[0.2, 0], [0.235, 0.035], [0.205, 0.09], [0.31, 0.26], [0.405, 0.5], [0.385, 0.7], [0.27, 0.86], [0.245, 0.92], [0.3, 1.0]].map(([r, y]) => v(r, y)), false, 'centripetal');
  const [FILAS, COLS] = [[0, 0.11, 0.33, 0.54, 0.75, 0.93, 1], BASTO ? 6 : 8];
  // Las esquinas de los cascos, movidas al azar pero compartidas: enteros, no se nota la junta.
  const nudos = FILAS.map((t, f) => Array.from({ length: COLS }, (_, c) => {
    const fijo = f < 2 || f > 4;
    return [((c + (f % 2) * 0.5 + (azar() - 0.5) * (fijo ? 0.2 : 0.5)) / COLS) * 2 * Math.PI, t + (fijo ? 0 : (azar() - 0.5) * 0.12)] as const;
  }));
  const nudo = (f: number, c: number) => {
    const [g, t] = nudos[f][((c % COLS) + COLS) % COLS];
    return [g + Math.floor(c / COLS) * 2 * Math.PI, t] as const;
  };
  const cascara = ([g, t]: readonly [number, number], dentro: number) => {
    const [p, va] = [perfil.getPoint(t), perfil.getTangent(t)];
    const n = v(va.y * Math.sin(g), -va.x, va.y * Math.cos(g)).normalize();
    return { p: v(p.x * Math.sin(g), p.y, p.x * Math.cos(g)).addScaledVector(n, -dentro), n };
  };
  const M = BASTO ? 2 : 4;
  const [ESMALTADO, BARRO]: Acabado[] = [{ tono: 0x2b3d5e, metal: 0.35, aspero: 0.1 }, { tono: 0x6a5140, aspero: 0.8 }];
  for (let f = 0; f < FILAS.length - 1; f++) for (let c = 0; c < COLS; c++) {
    const k = f % 2; // Las filas van al tresbolillo.
    const [a, b, d, e] = [nudo(f, c), nudo(f, c + 1), nudo(f + 1, c + k), nudo(f + 1, c + k + 1)];
    const en = (x: number, y: number) => [0, 1].map((i) => (a[i] + (b[i] - a[i]) * x) * (1 - y) + (d[i] + (e[i] - d[i]) * x) * y) as unknown as readonly [number, number];
    const medio = cascara(en(0.5, 0.5), 0);
    o.pieza(() => {
      const plancha = (punto: (x: number, y: number) => { p: THREE.Vector3; n: THREE.Vector3 }, nx: number, ny: number, acabado: Acabado) => {
        const forma = new THREE.PlaneGeometry(1, 1, nx, ny);
        const { position, normal } = forma.attributes;
        for (let i = 0; i < position.count; i++) {
          const { p, n } = punto(position.getX(i) + 0.5, position.getY(i) + 0.5);
          position.setXYZ(i, p.x, p.y, p.z);
          normal.setXYZ(i, n.x, n.y, n.z);
        }
        o.poner('macizo', forma, acabado);
      };
      const G = 0.022;
      plancha((x, y) => cascara(en(x, y), 0), M, M, f === 5 ? ORO : f === 0 ? BRONCE : ESMALTADO);
      plancha((x, y) => { const q = cascara(en(x, y), G); return { p: q.p, n: q.n.negate() }; }, M, M, BARRO);
      // El canto, que es lo que se ve roto.
      for (const [borde, fuera] of [[(t: number) => en(t, 0), -1], [(t: number) => en(t, 1), 1]] as const) plancha((x, y) => ({ p: cascara(borde(x), y * G).p, n: v(0, fuera, 0) }), M, 1, f === 5 ? ORO : BARRO);
      for (const [borde, fuera] of [[(t: number) => en(0, t), -1], [(t: number) => en(1, t), 1]] as const) plancha((x, y) => {
        const [g, t] = borde(x);
        return { p: cascara([g, t], y * G).p, n: v(Math.cos(g) * fuera, 0, -Math.sin(g) * fuera) };
      }, M, 1, BARRO);
      // En la panza, hojas de oro en relieve.
      if ((f === 2 || f === 3) && (c + f) % 2 === 0) for (const s of [-1, 0, 1]) {
        const { p, n } = cascara(en(0.5 + s * 0.05, f === 2 ? 0.25 : 0.2), -0.004);
        hojaViva(o, p, v(Math.cos(en(0.5, 0.5)[0]) * s * 0.6, 1, -Math.sin(en(0.5, 0.5)[0]) * s * 0.6), n, 0.15, 0.05, ORO, 0.25);
      }
    }, medio.n);
  }
  o.pieza(() => torno(o, [[0, 0.9], [0.2, 0.89], [0.24, 0.84], [0.2, 0.75], [0, 0.73]], { tono: 0x2a1d14, aspero: 0.95 }, v(0, 0, 0), 14));
  for (let i = 0; i < 4; i++) {
    const g = (i / 4) * 2 * Math.PI + azar();
    o.pieza(() => conFinura(o, () => {
      const nace = v(Math.sin(g) * 0.07, 0.86, Math.cos(g) * 0.07);
      for (const k of [-0.5, 0.1, 0.6]) hojaViva(o, nace, v(Math.sin(g + k) * 0.75, 1.1 + azar() * 0.5, Math.cos(g + k) * 0.75), v(Math.sin(g + k) * -0.5, 1, Math.cos(g + k) * -0.5), 0.42 + azar() * 0.14, 0.1, ESMALTE, 0.9);
      if (i === 3) return;
      const flor = nace.clone().add(v(Math.sin(g) * 0.14, 0.4 + azar() * 0.14, Math.cos(g) * 0.14));
      o.tubo([nace, nace.clone().lerp(flor, 0.5).add(v(0, 0.05, 0)), flor], 0.008, { tono: 0x35602a }, { lados: 4, pasos: 5 });
      lirio(o, flor, v(Math.sin(g), 0.8, Math.cos(g)), 0.115, NACAR, azar());
    }));
  }
}

/** Un farol de hierro de pie, con cuatro cristales encendidos. */
function farol(o: Taller, azar: () => number) {
  const [R0, R1, Y0, Y1] = [0.13, 0.17, 0.44, 1.02];
  const esquina = (i: number, t: number, sale = 0) => {
    const [g, r] = [(i / 4) * 2 * Math.PI + Math.PI / 4, (R0 + (R1 - R0) * t + sale) * Math.SQRT2];
    return v(Math.sin(g) * r, Y0 + (Y1 - Y0) * t, Math.cos(g) * r);
  };
  o.pieza(() => torno(o, [[0, 0.06], [0.05, 0.06], [0.16, 0.045], [0.2, 0.02], [0.2, 0]], HIERRO, v(0, 0, 0), 24));
  o.pieza(() => {
    torno(o, [[0.024, 0.4], [0.018, 0.25], [0.03, 0.2], [0.022, 0.15], [0.05, 0.06]], HIERRO, v(0, 0, 0), 12);
    for (let i = 0; i < 4; i++) {
      const g = (i / 4) * 2 * Math.PI;
      o.tubo([v(0, 0.13, 0), v(Math.sin(g) * 0.1, 0.17, Math.cos(g) * 0.1), v(Math.sin(g) * 0.13, 0.3, Math.cos(g) * 0.13), v(Math.sin(g) * 0.1, 0.42, Math.cos(g) * 0.1)], (t) => 0.013 - t * 0.005, HIERRO, { lados: 5, pasos: trozos(12, 5) });
    }
  });
  o.pieza(() => torno(o, [[0, Y0], [0.19, Y0], [0.2, Y0 - 0.02], [0.16, Y0 - 0.045], [0, Y0 - 0.05]], HIERRO, v(0, 0, 0), 24));
  for (let i = 0; i < 4; i++) {
    o.pieza(() => o.tubo([esquina(i, 0), esquina(i, 1)], 0.014, i % 2 ? HIERRO : BRONCE, { lados: 5, pasos: 1, recto: true }));
    // Cada cristal, en cuatro o seis trozos alrededor de un punto: por ahí se quiebra.
    const [a, b, c, d] = [esquina(i, 0, -0.004), esquina(i + 1, 0, -0.004), esquina(i + 1, 1, -0.004), esquina(i, 1, -0.004)];
    const cara = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    if (cara.dot(v(a.x + b.x, 0, a.z + b.z)) < 0) cara.negate();
    const en = (x: number, y: number) => a.clone().lerp(b, x).lerp(d.clone().lerp(c, x), y);
    const centro = en(0.35 + azar() * 0.3, 0.35 + azar() * 0.3);
    const vuelta = [en(0, 0), en(0.5, 0), en(1, 0), en(1, 0.55), en(1, 1), en(0.4, 1), en(0, 1), en(0, 0.45)];
    const salto = BASTO ? 2 : 1;
    for (let k = 0; k < 8; k += salto) o.pieza(() => {
      const puntas = [centro, vuelta[k], vuelta[(k + salto) % 8]];
      if (salto === 2) puntas.splice(2, 0, vuelta[k + 1]);
      const [sitios, normales]: number[][] = [[], []];
      for (const s of [1, -1]) for (let j = 1; j < puntas.length - 1; j++) for (const p of [puntas[0], puntas[j], puntas[j + 1]]) {
        sitios.push(...p.clone().addScaledVector(cara, s * 0.003).toArray());
        normales.push(...cara.clone().multiplyScalar(s).toArray());
      }
      const forma = new THREE.BufferGeometry();
      forma.setAttribute('position', new THREE.Float32BufferAttribute(sitios, 3));
      forma.setAttribute('normal', new THREE.Float32BufferAttribute(normales, 3));
      o.poner('macizo', forma, { tono: 0xf0a860, metal: 0.1, aspero: 0.1, brillo: 1.25 });
    }, cara);
    // Por delante, un tallo que se abre en dos: hierro sobre la luz.
    o.pieza(() => conFinura(o, () => {
      for (const s of [-1, 1]) o.tubo([en(0.5, 0), en(0.5 + s * 0.05, 0.35), en(0.5 + s * 0.32, 0.6), en(0.5 + s * 0.3, 0.8), en(0.5 + s * 0.16, 0.74)].map((p) => p.addScaledVector(cara, 0.012)), 0.007, HIERRO, { lados: 4, pasos: 14 });
      hojaViva(o, en(0.5, 0.3).addScaledVector(cara, 0.014), v(0, 1, 0), cara, 0.17, 0.06, BRONCE, 0.3);
    }), cara);
  }
  o.pieza(() => {
    torno(o, [[0, 1.27], [0.03, 1.26], [0.05, 1.2], [0.12, 1.14], [0.2, 1.08], [0.265, Y1 + 0.02], [0.265, Y1], [0, Y1]], HIERRO, v(0, 0, 0), 24);
    torno(o, [[0.267, Y1 + 0.02], [0.276, Y1 + 0.01], [0.267, Y1]], ORO, v(0, 0, 0), 24);
  });
  o.pieza(() => {
    bola(o, v(0, 1.29, 0), 0.032, ORO, 'macizo', 10);
    torno(o, [[0, 1.42], [0.012, 1.36], [0.02, 1.31]], ORO, v(0, 0, 0), 8);
  });
}

const HACER: Record<Clase, (o: Taller, azar: () => number) => void> = { cajas, jarron, farol };

export class Rompible {
  roto = false;
  readonly bloque: Bloque;
  readonly alto: number;
  readonly r: number;
  private readonly entera: { sitios: Float32Array; normales: Int8Array; acabados: Uint8Array; tonos: Uint8Array };
  private tiempo = 0;
  private moviendo = false;

  constructor(readonly clase: Clase, readonly sitio: THREE.Vector3, readonly malla: THREE.Mesh, readonly copias: readonly THREE.Object3D[], private readonly piezas: readonly Pieza[]) {
    ({ r: this.r, alto: this.alto } = MEDIDAS[clase]);
    const { x, y, z } = sitio;
    this.bloque = { x0: x - this.r, x1: x + this.r, z0: z - this.r, z1: z + this.r, y0: y, y1: y + this.alto, mueble: true, redondo: true, rompible: true };
    const { position, normal, acabado, tono } = malla.geometry.attributes;
    this.entera = { sitios: (position.array as Float32Array).slice(), normales: (normal.array as Int8Array).slice(), acabados: (acabado.array as Uint8Array).slice(), tonos: (tono.array as Uint8Array).slice() };
  }

  /** `rumbo`, hacia dónde iba el golpe: horizontal y de largo 1. */
  romper(rumbo: THREE.Vector3, fuerza: number) {
    if (this.roto) return;
    this.roto = this.moviendo = true;
    this.tiempo = 0;
    this.bloque.y0 = this.bloque.y1 = -9;
    for (const c of this.copias) c.visible = false;
    for (const p of this.piezas) {
      p.sitio.copy(p.centro);
      p.giro.identity();
      p.quieta = false;
      // Lo de arriba sale más; y todo, hacia fuera.
      const alto = (p.centro.y - this.sitio.y) / this.alto;
      const empuja = fuerza * (0.35 + 0.9 * alto) * (0.6 + 0.8 * Math.random());
      p.va.copy(rumbo).multiplyScalar(2.6 * empuja);
      p.va.add(P.copy(p.centro).sub(this.sitio).setY(0).multiplyScalar(3.2 * fuerza));
      p.va.x += (Math.random() - 0.5) * 1.3;
      p.va.z += (Math.random() - 0.5) * 1.3;
      p.va.y = (0.3 + 2.1 * alto * Math.random()) * fuerza;
      p.vueltas.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(17 * fuerza);
    }
  }

  reiniciar() {
    if (!this.roto) return;
    this.roto = this.moviendo = false;
    Object.assign(this.bloque, { y0: this.sitio.y, y1: this.sitio.y + this.alto });
    const { position, normal, acabado, tono } = this.malla.geometry.attributes;
    (position.array as Float32Array).set(this.entera.sitios);
    (normal.array as Int8Array).set(this.entera.normales);
    (acabado.array as Uint8Array).set(this.entera.acabados);
    (tono.array as Uint8Array).set(this.entera.tonos);
    position.needsUpdate = normal.needsUpdate = acabado.needsUpdate = tono.needsUpdate = true;
    this.malla.geometry.computeBoundingSphere();
    for (const c of this.copias) c.visible = true;
  }

  actualizar(dt: number, ojo: THREE.Vector3) {
    const seVe = ojo.distanceTo(this.sitio) < SE_VE;
    this.malla.visible = seVe;
    for (const c of this.copias) c.visible = seVe && !this.roto;
    if (!this.moviendo || dt === 0) return;
    this.tiempo += dt;
    const { position, normal, acabado, tono } = this.malla.geometry.attributes;
    const [sitios, normales] = [position.array as Float32Array, normal.array as Int8Array];
    this.moviendo = false;
    for (const p of this.piezas) {
      if (p.quieta) continue;
      this.caer(p, dt);
      this.moviendo ||= !p.quieta;
      for (let i = p.desde; i < p.hasta; i++) {
        P.fromArray(this.entera.sitios, i * 3).sub(p.centro).applyQuaternion(p.giro).add(p.sitio).toArray(sitios, i * 3);
        N.set(this.entera.normales[i * 4], this.entera.normales[i * 4 + 1], this.entera.normales[i * 4 + 2]).applyQuaternion(p.giro);
        [normales[i * 4], normales[i * 4 + 1], normales[i * 4 + 2]] = [Math.round(N.x), Math.round(N.y), Math.round(N.z)];
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
    if (this.clase === 'farol' && this.tiempo - dt < APAGA) {
      // Parpadea y se apaga.
      const queda = Math.max(0, 1 - this.tiempo / APAGA) * (Math.sin(this.tiempo * 70) > -0.3 ? 1 : 0.35);
      const [a, t] = [acabado.array as Uint8Array, tono.array as Uint8Array];
      for (let i = 0; i < a.length; i += 4) {
        if (!this.entera.acabados[i + 2]) continue;
        a[i + 2] = this.entera.acabados[i + 2] * queda;
        for (let k = 0; k < 3; k++) t[i + k] = this.entera.tonos[i + k] * (0.45 + 0.55 * queda);
      }
      acabado.needsUpdate = tono.needsUpdate = true;
    }
    this.malla.geometry.computeBoundingSphere();
  }

  private caer(p: Pieza, dt: number) {
    p.va.y -= PESO * dt;
    p.sitio.addScaledVector(p.va, dt);
    const gira = p.vueltas.length();
    if (gira > 1e-3) p.giro.premultiply(Q.setFromAxisAngle(EJE.copy(p.vueltas).divideScalar(gira), gira * dt)).normalize();
    // Lo que baja desde su centro, tal como está girada; y cuál de sus ejes es el más fino, que es sobre el que se tumba.
    const medio = [p.medio.x, p.medio.y, p.medio.z];
    const fino = medio.indexOf(Math.min(...medio));
    R.copy(p.giro).multiply(p.base);
    let baja = 0;
    for (let k = 0; k < 3; k++) {
      EJE.set(0, 0, 0).setComponent(k, 1).applyQuaternion(R);
      baja += Math.abs(EJE.y) * medio[k];
      if (k === fino) N.copy(EJE);
    }
    if (p.rueda) baja = p.medio.x;
    const suelo = alturaCalle(p.sitio);
    if (p.sitio.y - baja > suelo) return;
    p.sitio.y = suelo + baja;
    if (p.va.y < -1.1) {
      p.va.set(p.va.x * 0.62, p.va.y * -0.27, p.va.z * 0.62);
      p.vueltas.multiplyScalar(0.55);
      return;
    }
    p.va.y = 0;
    const frena = Math.exp(-(p.rueda ? 1.1 : 6) * dt);
    p.va.multiplyScalar(frena);
    if (p.rueda) {
      apartarDeParedes(p.sitio, p.medio.x);
      p.vueltas.set(p.va.z, 0, -p.va.x).divideScalar(p.medio.x);
      p.quieta = p.va.length() < 0.06;
      return;
    }
    p.vueltas.multiplyScalar(Math.exp(-14 * dt));
    const tumbada = Math.abs(N.y);
    if (tumbada < 0.9995) {
      Q.setFromUnitVectors(N, EJE.set(0, N.y < 0 ? -1 : 1, 0));
      p.giro.premultiply(R.identity().slerp(Q, 1 - Math.exp(-11 * dt))).normalize();
    }
    p.quieta = tumbada > 0.999 && p.va.length() < 0.05 && p.vueltas.length() < 0.1;
  }
}

export class Rompibles {
  /** Se ha roto uno. */
  alRomper?: (cual: Clase, sitio: THREE.Vector3, rumbo: THREE.Vector3) => void;

  constructor(readonly todos: readonly Rompible[]) {}

  /** Rompe los que toque; `desde`, de dónde viene el golpe. Dice cuántos. */
  golpear(toca: (r: Rompible) => boolean, desde: THREE.Vector3, fuerza = 1) {
    let cuantos = 0;
    for (const r of this.todos) {
      if (r.roto || !toca(r)) continue;
      const rumbo = r.sitio.clone().sub(desde).setY(0);
      if (rumbo.lengthSq() < 1e-4) rumbo.set(0, 0, 1);
      r.romper(rumbo.normalize(), fuerza);
      cuantos++;
      this.alRomper?.(r.clase, r.sitio, rumbo);
    }
    return cuantos;
  }

  actualizar(dt: number, ojo: THREE.Vector3) {
    for (const r of this.todos) r.actualizar(dt, ojo);
  }

  reiniciar() {
    for (const r of this.todos) r.reiniciar();
  }
}

/** Los pone en la calle, con la luz que les toca a cada uno donde está. */
export function crearRompibles(materiales: Record<string, THREE.Material>, focos: Focos) {
  return new Rompibles(PUESTOS.map(([clase, s, lado], i) => {
    const o = new Taller();
    o.junto = true;
    const azar = dado(900 + i * 37);
    const { x, z } = enCalle(s, lado);
    const sitio = v(x, alturaCalle({ x, z }), z);
    en(o, x, sitio.y, z, azar() * 6.28, () => conFinura(o, () => HACER[clase](o, azar)));
    const [malla] = o.mallas(materiales, focos);
    malla.name = `rompible-${clase}`;
    malla.geometry.computeBoundingSphere();
    const copias = ligera ? o.paraReflejo(materiales.copia) : [];
    for (const c of copias) c.layers.set(EN_REFLEJO);
    o.soltar();
    return new Rompible(clase, sitio, malla, copias, o.piezas);
  }));
}
