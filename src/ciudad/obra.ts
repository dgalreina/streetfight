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

/** Una lista de números que crece, ya apretada: con listas normales, la calle entera no cabía en el móvil. */
class Lista<T extends Float32Array | Uint32Array | Uint16Array | Uint8Array | Int8Array> {
  largo = 0;
  constructor(public datos: T) {}
  /** Hace sitio para `n` más y dice dónde empiezan. */
  mas(n: number) {
    const desde = this.largo;
    this.largo += n;
    if (this.largo > this.datos.length) {
      const otra = new (this.datos.constructor as new (n: number) => T)(Math.max(this.largo, Math.ceil(this.datos.length * 1.6)));
      otra.set(this.datos);
      this.datos = otra;
    }
    return desde;
  }
  justa() {
    return this.datos.slice(0, this.largo) as T;
  }
}

/** Lo que más brilla. El brillo y el color van en un byte, en raíz: así lo oscuro no hace escalones. */
export const BRILLO = 16;
/** La luz más fuerte que se apunta; va en dos bytes, también en raíz. */
export const LUZ_TOPE = 64;
const enByte = (x: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, x))) * 255);

class Monton {
  readonly sitios = new Lista(new Float32Array(3072));
  readonly normales = new Lista(new Int8Array(4096));
  readonly uvs = new Lista(new Float32Array(2048));
  /** Color y, en el cuarto, cuánto le llega de la luz de fuera. */
  readonly colores = new Lista(new Uint8Array(4096));
  /** Metal, aspereza, brillo y, en el cuarto, si su luz ya está puesta (`dentro`). */
  readonly acabados = new Lista(new Uint8Array(4096));
  readonly luces = new Lista(new Uint16Array(4096));
  readonly orden = new Lista(new Uint32Array(4096));
  constructor(readonly conDibujo: boolean) {}
}

const [O, U, Y, D, p, n, a, b, c, L] = Array.from({ length: 10 }, () => new THREE.Vector3());
const PASO = 0.02;
/** Lo que mide menos que esto, en metros, es menudo. */
const MENUDO = 0.36;
const [SITIOS, NORMALES] = [[], []] as number[][];

/** Lo que se repite miles de veces: se guarda una sola forma y dónde va cada una. */
export type Brote = 'hoja' | 'petalo' | 'boton';

export class Obra {
  readonly montones = new Map<string, Monton>();
  /** Lo pequeño, que de lejos no se distingue: va aparte y solo se dibuja de cerca. */
  readonly menudos = new Map<string, Monton>();
  private delgado = false;
  /** Que lo pequeño no vaya aparte: todo en la misma malla. */
  junto = false;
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
  tope(u: number, d: number, r: number, alto: number, bulto?: Bloque['bulto']) {
    this.topeCaja([u - r, u + r], [d - r, d + r], alto);
    const puesto = this.topes.at(-1)!;
    puesto.redondo = true;
    // Las alturas del bulto, desde la base de la pieza, como el alto.
    if (bulto) puesto.bulto = { r: bulto.r, y0: puesto.y1 - alto + bulto.y0, y1: puesto.y1 - alto + bulto.y1 };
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
    const { position, normal, uv, color: matiz } = forma.attributes;
    // A lo macizo no se le pega ningún dibujo: se ahorra decir dónde va.
    let donde = this.montones;
    if (material !== 'vista' && material !== 'vitral' && material !== 'torre' && brillo < 2) {
      forma.computeBoundingBox();
      forma.boundingBox!.getSize(L);
      if (!this.junto && (this.delgado || Math.max(L.x, L.y, L.z) < MENUDO)) donde = this.menudos;
    }
    const m = donde.get(material) ?? new Monton(material !== 'macizo');
    donde.set(material, m);
    const color = new THREE.Color(tono);
    const tinte = [enByte(color.r), enByte(color.g), enByte(color.b), Math.round(this.abierto * 255)];
    const pulido = [Math.round(metal * 255), Math.round(aspero * 255), enByte(brillo / BRILLO), this.propios ? 255 : 0];
    const cuantos = position.count;
    const base = m.sitios.largo / 3;
    const [iS, iN, iC, iA, iL] = [m.sitios.mas(cuantos * 3), m.normales.mas(cuantos * 4), m.colores.mas(cuantos * 4), m.acabados.mas(cuantos * 4), m.luces.mas(cuantos * 4)];
    const iU = m.conDibujo ? m.uvs.mas(cuantos * 2) : 0;
    let antes = NaN;
    for (let i = 0; i < cuantos; i++) {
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
      c.set(0, 0, 0).addScaledVector(U, n.x).addScaledVector(Y, n.y).addScaledVector(D, n.z).normalize();
      O.toArray(m.sitios.datos, iS + i * 3);
      O.toArray(SITIOS, i * 3);
      c.toArray(NORMALES, i * 3);
      for (let k = 0; k < 4; k++) {
        m.normales.datos[iN + i * 4 + k] = k < 3 ? Math.round(NORMALES[i * 3 + k] * 127) : 0;
        // Si la forma trae `color`, aclara u oscurece el suyo punto a punto.
        m.colores.datos[iC + i * 4 + k] = matiz && k < 3 ? Math.min(255, Math.round(tinte[k] * Math.sqrt(matiz.getComponent(i, k)))) : tinte[k];
        m.acabados.datos[iA + i * 4 + k] = pulido[k];
      }
      if (m.conDibujo && uv) {
        m.uvs.datos[iU + i * 2] = uv.getX(i);
        m.uvs.datos[iU + i * 2 + 1] = uv.getY(i);
      }
      if (this.propios) {
        this.propios.alumbrar(O, c, L);
        ponerLuz(m.luces.datos, iL + i * 4, L);
      }
    }
    const { index } = forma;
    const puntas = index ? index.count : cuantos;
    const iO = m.orden.mas(puntas);
    for (let i = 0; i < puntas; i += 3) {
      const [i0, i1, i2] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
      c.fromArray(SITIOS, i0 * 3);
      a.fromArray(SITIOS, i1 * 3).sub(c);
      b.fromArray(SITIOS, i2 * 3).sub(c);
      // En la acera de enfrente todo sale del revés: se le da la vuelta.
      const bien = a.cross(b).dot(n.fromArray(NORMALES, i0 * 3)) >= 0;
      m.orden.datos[iO + i] = base + i0;
      m.orden.datos[iO + i + 1] = base + (bien ? i1 : i2);
      m.orden.datos[iO + i + 2] = base + (bien ? i2 : i1);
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
    // De fábrica mide cada curva en 200 trozos: con miles de tubos, es lo que más tarda.
    curva.arcLengthDivisions = Math.max(16, pasos * 3);
    const forma = new THREE.TubeGeometry(curva, pasos, 1, lados, cerrado);
    const { position, normal } = forma.attributes;
    for (let i = 0; i < position.count; i++) {
      const t = Math.floor(i / (lados + 1)) / pasos;
      const r = typeof grueso === 'number' ? grueso : grueso(t);
      p.fromBufferAttribute(position, i).addScaledVector(n.fromBufferAttribute(normal, i), r - 1);
      position.setXYZ(i, p.x, p.y, p.z);
    }
    // Un hilo corto tampoco se ve de lejos.
    this.delgado = (typeof grueso === 'number' ? grueso : grueso(0)) < 0.022 && curva.getLength() < 2.5;
    this.poner('macizo', forma, acabado);
    this.delgado = false;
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

  /** Lo que se nota en un reflejo borroso: lo que da luz y lo grande, con su color ya hecho. Para el móvil; después de `mallas`. */
  paraReflejo(material: THREE.Material, soloLuces = false) {
    const [sitios, colores] = [new Lista(new Float32Array(3072)), new Lista(new Uint8Array(4096))];
    for (const nombre of ['macizo', 'piedra', 'torre']) {
      const m = this.montones.get(nombre);
      if (!m) continue;
      const [orden, acabados, tintes, luces] = [m.orden.datos, m.acabados.datos, m.colores.datos, m.luces.datos];
      for (let i = 0; i < m.orden.largo; i += 3) {
        const brillo = (acabados[orden[i] * 4 + 2] / 255) ** 2 * BRILLO;
        [a, b, c].forEach((q, k) => q.fromArray(m.sitios.datos, orden[i + k] * 3));
        // De las torres, solo lo que tiene ventanas.
        if (nombre === 'torre' && brillo < 0.1) continue;
        const area = O.subVectors(b, a).cross(U.subVectors(c, a)).length() / 2;
        if (nombre === 'macizo' && (soloLuces ? brillo < 1.6 || area < 0.4 : brillo < 1.95 && area < 0.12)) continue;
        const [iS, iC] = [sitios.mas(9), colores.mas(12)];
        [a, b, c].forEach((q, k) => {
          const j = orden[i + k] * 4;
          q.toArray(sitios.datos, iS + k * 3);
          const [propio, tinte] = nombre === 'torre' ? [0.35, 1] : nombre === 'piedra' ? [0.05, 0.12] : [brillo + 0.05, 1];
          const llega = 1 - 0.7 * (nombre === 'torre' ? 0 : acabados[j] / 255);
          for (let l = 0; l < 3; l++) colores.datos[iC + k * 4 + l] = enByte((((tintes[j + l] / 255) ** 2 * tinte) * ((luces[j + l] / 65535) ** 2 * LUZ_TOPE * llega + propio)) / BRILLO);
        });
      }
    }
    if (!sitios.largo) return [];
    const forma = new THREE.BufferGeometry();
    forma.setAttribute('position', new THREE.BufferAttribute(sitios.justa(), 3));
    forma.setAttribute('tono', new THREE.BufferAttribute(colores.justa(), 4, true));
    const malla = new THREE.Mesh(forma, material);
    malla.name = 'ciudad-reflejo';
    return [malla];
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
      malla.userData.menuda = true;
      return malla;
    });
  }

  /** Un foco, en las medidas de la fachada. Con `halo`, se ve la mancha de luz que deja en la lluvia. */
  foco(u: number, y: number, d: number, tono: number, fuerza: number, halo = false) {
    this.focos.push({ sitio: this.marco(u, y, d, new THREE.Vector3()), tono: new THREE.Color(tono), fuerza, halo });
  }

  /** Las mallas, con la luz de los focos ya apuntada en cada punto. */
  mallas(materiales: Record<string, THREE.Material>, focos: Focos) {
    return [this.montones, this.menudos].flatMap((grupo) => [...grupo].map(([nombre, m]) => {
      for (let i = 0; i < m.sitios.largo / 3; i++) {
        if (m.acabados.datos[i * 4 + 3]) continue;
        focos.alumbrar(p.fromArray(m.sitios.datos, i * 3), n.fromArray(m.normales.datos, i * 4).divideScalar(127), a).multiplyScalar(m.colores.datos[i * 4 + 3] / 255);
        ponerLuz(m.luces.datos, i * 4, a);
      }
      const forma = new THREE.BufferGeometry();
      forma.setAttribute('position', new THREE.BufferAttribute(m.sitios.justa(), 3));
      forma.setAttribute('normal', new THREE.BufferAttribute(m.normales.justa(), 4, true));
      if (m.conDibujo) forma.setAttribute('uv', new THREE.BufferAttribute(m.uvs.justa(), 2));
      forma.setAttribute('tono', new THREE.BufferAttribute(m.colores.justa(), 4, true));
      forma.setAttribute('acabado', new THREE.BufferAttribute(m.acabados.justa(), 4, true));
      forma.setAttribute('luz', new THREE.BufferAttribute(m.luces.justa(), 4, true));
      forma.setIndex(new THREE.BufferAttribute(m.orden.justa(), 1));
      const malla = new THREE.Mesh(forma, materiales[nombre]);
      malla.name = `ciudad-${nombre}`;
      malla.userData.menuda = grupo === this.menudos;
      return malla;
    }));
  }

  /** Suelta lo que ya está en las mallas. */
  soltar() {
    this.montones.clear();
    this.menudos.clear();
    this.brotes.clear();
  }
}

function ponerLuz(datos: Uint16Array, i: number, l: THREE.Vector3) {
  datos[i] = Math.sqrt(Math.min(1, l.x / LUZ_TOPE)) * 65535;
  datos[i + 1] = Math.sqrt(Math.min(1, l.y / LUZ_TOPE)) * 65535;
  datos[i + 2] = Math.sqrt(Math.min(1, l.z / LUZ_TOPE)) * 65535;
}

const CASILLA = 4;
/** Los focos, repartidos en casillas: cada sitio solo mira los que le llegan. */
export class Focos {
  private readonly casillas = new Map<number, number[]>();
  private readonly listas = new Map<number, Float32Array>();

  constructor(readonly todos: readonly Foco[]) {
    for (const foco of todos) {
      const alcance = Math.min(14, 2.5 + Math.sqrt(foco.fuerza) * 2.6);
      const suyo = [foco.sitio.x, foco.sitio.y, foco.sitio.z, foco.tono.r * foco.fuerza, foco.tono.g * foco.fuerza, foco.tono.b * foco.fuerza, alcance * alcance];
      const [x0, x1, z0, z1] = [foco.sitio.x - alcance, foco.sitio.x + alcance, foco.sitio.z - alcance, foco.sitio.z + alcance].map((n) => Math.floor(n / CASILLA));
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const casilla = this.casillas.get(x * 4096 + z);
          if (casilla) casilla.push(...suyo);
          else this.casillas.set(x * 4096 + z, [...suyo]);
        }
      }
    }
  }

  /** La luz que llega a un sitio, sin contar lo que se ponga en medio. */
  alumbrar(sitio: THREE.Vector3, normal: THREE.Vector3, sale: THREE.Vector3) {
    sale.set(0, 0, 0);
    const cual = Math.floor(sitio.x / CASILLA) * 4096 + Math.floor(sitio.z / CASILLA);
    let f = this.listas.get(cual);
    if (!f) {
      const casilla = this.casillas.get(cual);
      if (!casilla) return sale;
      this.listas.set(cual, (f = new Float32Array(casilla)));
    }
    for (let i = 0; i < f.length; i += 7) {
      const x = f[i] - sitio.x;
      const y = f[i + 1] - sitio.y;
      const z = f[i + 2] - sitio.z;
      const r2 = f[i + 6];
      const d2 = x * x + y * y + z * z;
      if (d2 > r2) continue;
      // Algo le llega también de lado: la luz rebota.
      const cara = Math.max(0, (x * normal.x + y * normal.y + z * normal.z) / Math.sqrt(d2 + 0.01)) * 0.8 + 0.2;
      const borde = 1 - d2 / r2;
      const cuanta = (cara * borde * borde) / (d2 + 0.6);
      sale.x += f[i + 3] * cuanta;
      sale.y += f[i + 4] * cuanta;
      sale.z += f[i + 5] * cuanta;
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
