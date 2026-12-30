/**
 * Con lo que se construye la ciudad: junta piezas sueltas en unas pocas mallas grandes, una por material. Las fachadas se dibujan derechas
 * (`u` a lo largo, `y` hacia arriba y `d` hacia la calle) y `marco` las dobla para que sigan la curva.
 */
import * as THREE from 'three/webgpu';
import type { Bloque } from '../colisiones';

export type Marco = (u: number, y: number, d: number, sale: THREE.Vector3) => THREE.Vector3;

/** Cómo es lo macizo: color, metal (0 a 1), aspereza y cuánta luz da. */
export interface Acabado {
  tono: number;
  metal?: number;
  aspero?: number;
  brillo?: number;
}

/** Un sitio que alumbra: lo que tiene cerca se aclara. */
export interface Foco {
  sitio: THREE.Vector3;
  tono: THREE.Color;
  fuerza: number;
  halo: boolean;
}

class Monton {
  sitios: number[] = [];
  normales: number[] = [];
  uvs: number[] = [];
  colores: number[] = [];
  acabados: number[] = [];
  /** Cuánto le llega de la luz de fuera, de 0 a 1. */
  abiertos: number[] = [];
  /** La luz de su propia sala, si la tiene (`dentro`): tres números por punto, o NaN. */
  propias: number[] = [];
}

const [O, U, Y, D, p, n, a, b, c, L] = Array.from({ length: 10 }, () => new THREE.Vector3());
const PASO = 0.02;

/** Lo que se repite miles de veces: se guarda una sola forma y dónde va cada una. */
export type Brote = 'hoja' | 'petalo' | 'boton';

export class Obra {
  readonly montones = new Map<string, Monton>();
  readonly brotes = new Map<Brote, { matriz: THREE.Matrix4; tono: THREE.Color }[]>();
  readonly focos: Foco[] = [];
  /** Con lo que se choca. */
  readonly topes: Bloque[] = [];
  /** Lo que se construya desde ahora, cuánto recibe de la luz de fuera: dentro de una sala, poca. */
  abierto = 1;
  marco: Marco = (u, y, d, sale) => sale.set(u, y, d);
  /** Lo finas que salen las curvas de los tubos, de 0 a 1: las piezas trabajadas (rico.ts) lo bajan en el móvil. */
  fino = 1;
  private propios?: Focos;

  /** Lo que se construya aquí lo alumbran solo esos focos ([u, y, d, tono, fuerza]), que no se cuelan en la calle. */
  dentro(focos: readonly (readonly [number, number, number, number, number])[], hacer: () => void) {
    this.propios = new Focos(focos.map(([u, y, d, tono, fuerza]) => ({ sitio: this.marco(u, y, d, new THREE.Vector3()), tono: new THREE.Color(tono), fuerza, halo: false })));
    hacer();
    this.propios = undefined;
  }

  /** Aquí se choca: algo redondo de ese radio y ese alto. */
  tope(u: number, d: number, r: number, alto: number) {
    this.topeCaja([u - r, u + r], [d - r, d + r], alto);
    this.topes.at(-1)!.redondo = true;
  }

  topeCaja([u0, u1]: readonly number[], [d0, d1]: readonly number[], alto: number) {
    const [u, d, w, f] = [(u0 + u1) / 2, (d0 + d1) / 2, Math.abs(u1 - u0) / 2, Math.abs(d1 - d0) / 2];
    this.marco(u, 0, d, O);
    this.marco(u + PASO, 0, d, U).sub(O);
    this.topes.push({ x0: O.x - w, x1: O.x + w, z0: O.z - f, z1: O.z + f, y0: 0, y1: O.y + alto, giro: Math.atan2(-U.z, U.x), mueble: true });
  }

  /** Añade una forma ya colocada en las medidas de la fachada. */
  poner(material: string, forma: THREE.BufferGeometry, { tono, metal = 0, aspero = 0.6, brillo = 0 }: Acabado, matriz?: THREE.Matrix4) {
    if (matriz) forma.applyMatrix4(matriz);
    const suelta = forma.index ? forma.toNonIndexed() : forma;
    const { position, normal, uv } = suelta.attributes;
    const m = this.montones.get(material) ?? new Monton();
    this.montones.set(material, m);
    const color = new THREE.Color(tono);
    const puntos: THREE.Vector3[] = [];
    const normales: THREE.Vector3[] = [];
    let antes = NaN;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      this.marco(p.x, p.y, p.z, O);
      // Hacia dónde queda cada lado en este sitio de la curva; solo cambia a lo largo.
      if (Math.abs(p.x - antes) > 0.2 || i === 0) {
        antes = p.x;
        this.marco(p.x + PASO, p.y, p.z, U).sub(O).normalize();
        this.marco(p.x, p.y + PASO, p.z, Y).sub(O).normalize();
        this.marco(p.x, p.y, p.z + PASO, D).sub(O).normalize();
      }
      puntos.push(O.clone());
      normales.push(new THREE.Vector3().addScaledVector(U, n.x).addScaledVector(Y, n.y).addScaledVector(D, n.z).normalize());
    }
    for (let i = 0; i < puntos.length; i += 3) {
      a.subVectors(puntos[i + 1], puntos[i]);
      b.subVectors(puntos[i + 2], puntos[i]);
      c.crossVectors(a, b);
      // En la acera de enfrente todo sale del revés: se le da la vuelta.
      const orden = c.dot(normales[i]) >= 0 ? [i, i + 1, i + 2] : [i, i + 2, i + 1];
      for (const j of orden) {
        m.sitios.push(...puntos[j].toArray());
        m.normales.push(...normales[j].toArray());
        m.uvs.push(uv ? uv.getX(j) : 0, uv ? uv.getY(j) : 0);
        m.colores.push(color.r, color.g, color.b);
        m.acabados.push(metal, aspero, brillo);
        m.abiertos.push(this.abierto);
        if (this.propios) m.propias.push(...this.propios.alumbrar(puntos[j], normales[j], L).toArray());
        else m.propias.push(NaN, NaN, NaN);
      }
    }
  }

  caja(material: string, [u0, u1]: readonly number[], [y0, y1]: readonly number[], [d0, d1]: readonly number[], acabado: Acabado) {
    const [w, h, f] = [u1 - u0, y1 - y0, d1 - d0];
    const forma = new THREE.BoxGeometry(w, h, f, Math.max(1, Math.ceil(w / 1.5)), Math.max(1, Math.ceil(h / 2.5)), 1);
    forma.translate((u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2);
    if (material === 'piedra') enMetros(forma);
    this.poner(material, forma, acabado);
  }

  /** Un tubo por esos puntos; `grueso` puede cambiar a lo largo (0 a 1). */
  tubo(puntos: readonly THREE.Vector3[], grueso: number | ((t: number) => number), acabado: Acabado, { lados = 6, pasos = puntos.length * 4, cerrado = false, recto = false } = {}) {
    if (this.fino < 1) {
      lados = Math.max(3, Math.round(lados * this.fino));
      pasos = recto ? pasos : Math.max(3, Math.round(pasos * this.fino));
    }
    let curva: THREE.Curve<THREE.Vector3>;
    if (recto) {
      const camino = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 0; i < puntos.length - 1; i++) camino.add(new THREE.LineCurve3(puntos[i], puntos[i + 1]));
      curva = camino;
    } else curva = new THREE.CatmullRomCurve3([...puntos], cerrado, 'centripetal');
    const forma = new THREE.TubeGeometry(curva, pasos, 1, lados, cerrado);
    const { position, normal } = forma.attributes;
    for (let i = 0; i < position.count; i++) {
      const t = Math.floor(i / (lados + 1)) / pasos;
      const r = typeof grueso === 'number' ? grueso : grueso(t);
      p.fromBufferAttribute(position, i).addScaledVector(n.fromBufferAttribute(normal, i), r - 1);
      position.setXYZ(i, p.x, p.y, p.z);
    }
    this.poner('macizo', forma, acabado);
  }

  /** Una plancha con esa planta (vista desde arriba: x a lo largo, y hacia la calle), de `y0` a `y1`. */
  planta(material: string, planta: THREE.Shape, [y0, y1]: readonly number[], acabado: Acabado, curvas = 8) {
    const forma = new THREE.ExtrudeGeometry(planta, { depth: y1 - y0, bevelEnabled: false, curveSegments: curvas });
    forma.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, y0, 0, 1, 0, 0, 0, 0, 0, 1));
    this.poner(material, forma, acabado);
  }

  /** Una pared con ese dibujo de frente, huecos incluidos, de `d0` a `d1`. */
  alzado(material: string, dibujo: THREE.Shape, [d0, d1]: readonly number[], acabado: Acabado, curvas = 12) {
    const forma = new THREE.ExtrudeGeometry(dibujo, { depth: d1 - d0, bevelEnabled: false, curveSegments: curvas });
    forma.translate(0, 0, d0);
    if (material === 'piedra') enMetros(forma);
    this.poner(material, forma, acabado);
  }

  /** Un cartel de frente con un trozo de imagen: `trozo` es [x, y, ancho, alto], de 0 a 1 desde arriba. */
  cartel(material: string, [u0, u1]: readonly number[], [y0, y1]: readonly number[], d: number, trozo: readonly number[], acabado: Acabado) {
    const forma = new THREE.PlaneGeometry(u1 - u0, y1 - y0, Math.max(1, Math.ceil((u1 - u0) / 2)), 1);
    recortar(forma, trozo);
    forma.translate((u0 + u1) / 2, (y0 + y1) / 2, d);
    this.poner(material, forma, acabado);
  }

  /** Lo que se nota en un reflejo borroso: lo que da luz y lo grande, con su color ya hecho. Para el móvil. */
  paraReflejo(focos: Focos, sitios: number[], colores: number[], soloLuces = false) {
    for (const nombre of ['macizo', 'piedra', 'torre']) {
      const m = this.montones.get(nombre);
      if (!m) continue;
      for (let i = 0; i < m.sitios.length; i += 9) {
        const brillo = m.acabados[i + 2];
        const [p0, p1, p2] = [0, 3, 6].map((k, j) => [a, b, c][j].fromArray(m.sitios, i + k));
        const area = O.subVectors(p1, p0).cross(U.subVectors(p2, p0)).length() / 2;
        if (nombre === 'macizo' && (soloLuces ? brillo < 1.6 || area < 0.4 : brillo < 2 && area < 0.12)) continue;
        for (let k = 0; k < 9; k += 3) {
          p.fromArray(m.sitios, i + k);
          focos.alumbrar(p, n.fromArray(m.normales, i + k), D).multiplyScalar(m.abiertos[(i + k) / 3] * (1 - 0.7 * (nombre === 'torre' ? 0 : m.acabados[i + k])));
          sitios.push(p.x, p.y, p.z);
          const [propio, tinte] = nombre === 'torre' ? [0.35, 1] : nombre === 'piedra' ? [0.05, 0.12] : [brillo + 0.05, 1];
          colores.push(...[D.x, D.y, D.z].map((l, j) => m.colores[i + k + j] * tinte * (l + propio)));
        }
      }
    }
  }

  /** Una hoja o un pétalo. Solo donde el marco no se dobla. */
  brote(cual: Brote, matriz: THREE.Matrix4, tono: number) {
    this.marco(0, 0, 0, O);
    const base = new THREE.Matrix4().makeBasis(this.marco(1, 0, 0, U).sub(O), this.marco(0, 1, 0, Y).sub(O), this.marco(0, 0, 1, D).sub(O)).setPosition(O);
    const lista = this.brotes.get(cual) ?? [];
    this.brotes.set(cual, lista);
    lista.push({ matriz: base.multiply(matriz), tono: new THREE.Color(tono) });
  }

  mallasBrotes(formas: Record<Brote, THREE.BufferGeometry>, material: THREE.Material, focos: Focos) {
    return [...this.brotes].map(([cual, lista]) => {
      const forma = formas[cual].clone();
      const malla = new THREE.InstancedMesh(forma, material, lista.length);
      const [tonos, luces] = [new Float32Array(lista.length * 3), new Float32Array(lista.length * 3)];
      lista.forEach(({ matriz, tono }, i) => {
        malla.setMatrixAt(i, matriz);
        tono.toArray(tonos, i * 3);
        focos.alumbrar(p.setFromMatrixPosition(matriz), n.set(matriz.elements[8], Math.abs(matriz.elements[9]), matriz.elements[10]).normalize(), a).toArray(luces, i * 3);
      });
      forma.setAttribute('tono', new THREE.InstancedBufferAttribute(tonos, 3));
      forma.setAttribute('luz', new THREE.InstancedBufferAttribute(luces, 3));
      malla.computeBoundingSphere();
      malla.name = `ciudad-${cual}`;
      return malla;
    });
  }

  /** Un foco, en las medidas de la fachada. Con `halo`, se ve la mancha de luz que deja en la lluvia. */
  foco(u: number, y: number, d: number, tono: number, fuerza: number, halo = false) {
    this.focos.push({ sitio: this.marco(u, y, d, new THREE.Vector3()), tono: new THREE.Color(tono), fuerza, halo });
  }

  /** Las mallas, con la luz de los focos ya apuntada en cada punto. */
  mallas(materiales: Record<string, THREE.Material>, focos: Focos) {
    return [...this.montones].map(([nombre, m]) => {
      const forma = new THREE.BufferGeometry();
      const luz = new Float32Array(m.sitios.length);
      for (let i = 0; i < m.sitios.length; i += 3) {
        if (Number.isNaN(m.propias[i])) focos.alumbrar(p.fromArray(m.sitios, i), n.fromArray(m.normales, i), a).multiplyScalar(m.abiertos[i / 3]).toArray(luz, i);
        else a.fromArray(m.propias, i).toArray(luz, i);
      }
      const poner = (cual: string, datos: ArrayLike<number>, de: number) => forma.setAttribute(cual, new THREE.Float32BufferAttribute(datos, de));
      poner('position', m.sitios, 3);
      poner('normal', m.normales, 3);
      poner('uv', m.uvs, 2);
      poner('tono', m.colores, 3);
      poner('acabado', m.acabados, 3);
      poner('luz', luz, 3);
      const malla = new THREE.Mesh(forma, materiales[nombre]);
      malla.name = `ciudad-${nombre}`;
      return malla;
    });
  }
}

const CASILLA = 4;
/** Los focos, repartidos en casillas: cada sitio solo mira los que le llegan. */
export class Focos {
  private readonly casillas = new Map<number, (Foco & { r2: number })[]>();

  constructor(readonly todos: readonly Foco[]) {
    for (const foco of todos) {
      const alcance = Math.min(14, 2.5 + Math.sqrt(foco.fuerza) * 2.6);
      const suyo = { ...foco, r2: alcance * alcance };
      const [x0, x1, z0, z1] = [foco.sitio.x - alcance, foco.sitio.x + alcance, foco.sitio.z - alcance, foco.sitio.z + alcance].map((n) => Math.floor(n / CASILLA));
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const casilla = this.casillas.get(x * 4096 + z);
          if (casilla) casilla.push(suyo);
          else this.casillas.set(x * 4096 + z, [suyo]);
        }
      }
    }
  }

  /** La luz que llega a un sitio, sin contar lo que se ponga en medio. */
  alumbrar(sitio: THREE.Vector3, normal: THREE.Vector3, sale: THREE.Vector3) {
    sale.set(0, 0, 0);
    const casilla = this.casillas.get(Math.floor(sitio.x / CASILLA) * 4096 + Math.floor(sitio.z / CASILLA));
    if (!casilla) return sale;
    for (const { sitio: s, tono, fuerza, r2 } of casilla) {
      const x = s.x - sitio.x;
      const y = s.y - sitio.y;
      const z = s.z - sitio.z;
      const d2 = x * x + y * y + z * z;
      if (d2 > r2) continue;
      // Algo le llega también de lado: la luz rebota.
      const cara = Math.max(0, (x * normal.x + y * normal.y + z * normal.z) / Math.sqrt(d2 + 0.01)) * 0.8 + 0.2;
      const borde = 1 - d2 / r2;
      const cuanta = (fuerza * cara * borde * borde) / (d2 + 0.6);
      sale.x += tono.r * cuanta;
      sale.y += tono.g * cuanta;
      sale.z += tono.b * cuanta;
    }
    return sale;
  }
}

/** Para la piedra: la imagen se reparte en metros, según hacia dónde mire cada cara. */
export function enMetros(forma: THREE.BufferGeometry) {
  const { position, normal, uv } = forma.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    uv.setXY(i, Math.abs(normal.getX(i)) > 0.6 ? z : x, Math.abs(normal.getY(i)) > 0.6 ? z : y);
  }
}

export function recortar(forma: THREE.BufferGeometry, [x, y, w, h]: readonly number[]) {
  const { uv } = forma.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x + uv.getX(i) * w, 1 - y - (1 - uv.getY(i)) * h);
}

/** Números al azar, siempre los mismos. */
export function dado(semilla: number) {
  let s = semilla;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
