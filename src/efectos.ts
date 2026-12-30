import * as THREE from 'three/webgpu';
import { seVen } from './calle';
import { vibrarMando } from './entrada';
import { aro } from './fuego';
import type { Enemigo } from './enemigo';

/** Cuánto dura la estela, en segundos, y con cuántos trozos se dibuja. */
const ESTELA = 0.13;
const TRAMOS = 72;
/** Metros por segundo a los que empieza a verse y a los que brilla del todo. */
const VELOZ = [8, 16] as const;
const CHISPAS = 130;
/** Colores de la estela del protagonista: de un golpe flojo a uno que cierra el combo. */
const FRIO = new THREE.Color(0.5, 0.75, 1.1);
const FUEGO = new THREE.Color(1.25, 0.4, 0.07);
/** Cuántas ondas puede haber a la vez en el suelo y en el aire, y lo que duran. */
const ONDAS = 3;
const ONDA = 0.42;

interface Muestra {
  base: THREE.Vector3;
  punta: THREE.Vector3;
  edad: number;
  /** De 0 a 1: despacio no deja luz. */
  brillo: number;
}

/** Cinta de luz que deja la hoja al cortar. */
export class Estela {
  readonly malla: THREE.Mesh;
  private muestras: Muestra[] = [];
  private readonly sitios = new THREE.BufferAttribute(new Float32Array((TRAMOS + 1) * 6), 3);
  private readonly colores = new THREE.BufferAttribute(new Float32Array((TRAMOS + 1) * 6), 3);
  private readonly punto = new THREE.Vector3();
  /** Ya se ha dibujado sin nada: no hay que tocarla. */
  private vacia = false;

  constructor(
    private readonly tono: THREE.Color,
    private dura = ESTELA,
  ) {
    const forma = new THREE.BufferGeometry();
    for (const datos of [this.sitios, this.colores]) datos.setUsage(THREE.DynamicDrawUsage);
    forma.setAttribute('position', this.sitios);
    forma.setAttribute('color', this.colores);
    const caras: number[] = [];
    for (let i = 0; i < TRAMOS; i++) caras.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    forma.setIndex(caras);
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.malla = new THREE.Mesh(forma, material);
    this.malla.frustumCulled = false;
  }

  private alarga = 0;
  /** Desde qué parte de la hoja empieza: cuanto más vistosa, más hacia la punta, para que no sea una sábana. */
  private nace = 0.3;

  /** De 0 a 1, lo vistosa que tiene que ser: más ancha, más larga y del azul al fuego. */
  lucir(gala: number, ancha = false, fina = false) {
    this.tono.copy(FRIO).lerp(FUEGO, THREE.MathUtils.smoothstep(gala, 0.3, 0.95)).multiplyScalar(1 + 0.5 * gala);
    this.dura = ESTELA * (0.9 + (fina ? 0.35 : 1.1) * gala);
    this.alarga = ancha || fina ? 0.05 : 0.4 * gala;
    this.nace = fina ? 0.78 : ancha ? 0.72 : 0.3 + 0.35 * gala;
  }

  /** Olvida lo anterior, para que no se una con lo que viene. */
  cortar() {
    this.muestras = [];
  }

  actualizar(corta: boolean, base: THREE.Vector3, punta: THREE.Vector3, dt: number) {
    if (!corta && this.muestras.length === 0 && this.vacia) return;
    this.vacia = !corta && this.muestras.length === 0;
    if (dt > 0) {
      for (const m of this.muestras) m.edad += dt;
      this.muestras = this.muestras.filter((m) => m.edad < this.dura);
      if (corta) {
        const muestra = { base: base.clone().lerp(punta, this.nace), punta: base.clone().lerp(punta, 1 + this.alarga), edad: 0, brillo: 0 };
        const antes = this.muestras.at(-1);
        if (antes) muestra.brillo = THREE.MathUtils.smoothstep(antes.punta.distanceTo(muestra.punta) / dt, ...VELOZ);
        this.muestras.push(muestra);
      }
    }
    const n = this.muestras.length;
    // Se queda un punto sin tamaño cuando no hay estela, en vez de ocultarla: así no hay tirón la primera vez.
    for (let i = 0; i <= TRAMOS; i++) {
      const u = n > 1 ? (i / TRAMOS) * (n - 1) : 0;
      const k = Math.min(Math.floor(u), Math.max(0, n - 2));
      const brillo = n > 1 ? (1 - THREE.MathUtils.lerp(this.muestras[k].edad, this.muestras[k + 1].edad, u - k) / this.dura) ** 1.5 * THREE.MathUtils.lerp(this.muestras[k].brillo, this.muestras[k + 1].brillo, u - k) : 0;
      this.colocar(i * 2, 'base', k, u - k, n);
      this.colocar(i * 2 + 1, 'punta', k, u - k, n);
      this.colores.setXYZ(i * 2, this.tono.r * 0.05 * brillo, this.tono.g * 0.05 * brillo, this.tono.b * 0.05 * brillo);
      this.colores.setXYZ(i * 2 + 1, this.tono.r * brillo, this.tono.g * brillo, this.tono.b * brillo);
    }
    this.sitios.needsUpdate = this.colores.needsUpdate = true;
  }

  /** Curva por las muestras, para que el arco salga redondo. */
  private colocar(indice: number, lado: 'base' | 'punta', k: number, s: number, n: number) {
    if (n < 2) return this.sitios.setXYZ(indice, 0, -5, 0);
    const m = (i: number) => this.muestras[THREE.MathUtils.clamp(i, 0, n - 1)][lado];
    const [a, b, c, d] = [m(k - 1), m(k), m(k + 1), m(k + 2)];
    const eje = (x: 'x' | 'y' | 'z') =>
      0.5 * (2 * b[x] + (c[x] - a[x]) * s + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * s * s + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * s ** 3);
    this.punto.set(eje('x'), eje('y'), eje('z'));
    this.sitios.setXYZ(indice, this.punto.x, this.punto.y, this.punto.z);
  }
}

/** Puñado de chispas que saltan, caen y se apagan. */
export class Chispas {
  readonly malla: THREE.InstancedMesh;
  private readonly vuelos;
  private siguiente = 0;
  private readonly pieza = new THREE.Object3D();
  private readonly mira = new THREE.Vector3();

  constructor(cuantas: number, color: THREE.Color) {
    this.vuelos = Array.from({ length: cuantas }, () => ({ sitio: new THREE.Vector3(), velocidad: new THREE.Vector3(), vida: 0, dura: 1 }));
    this.malla = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.014, 1), new THREE.MeshBasicMaterial({ color, fog: false }), cuantas);
    this.malla.frustumCulled = false;
    // Sin esto, antes de la primera chispa se ven de pie en el centro del mundo: una raya a sus pies en la portada.
    this.actualizar(0);
  }

  lanzar(sitio: THREE.Vector3, direccion: THREE.Vector3, cuantas: number, fuerza: number, dura = 0.44) {
    for (let i = 0; i < cuantas; i++) {
      const v = this.vuelos[this.siguiente++ % this.vuelos.length];
      v.sitio.copy(sitio);
      v.velocidad.randomDirection().multiplyScalar(0.75).add(direccion).multiplyScalar(2 + Math.random() * fuerza);
      v.velocidad.y += 1.5;
      v.vida = v.dura = dura * (0.36 + Math.random() * 0.64);
    }
  }

  actualizar(dt: number) {
    this.vuelos.forEach((v, i) => {
      v.vida = Math.max(0, v.vida - dt);
      v.velocidad.y -= 14 * dt;
      v.sitio.addScaledVector(v.velocidad, dt);
      if (v.sitio.y < 0.02 && v.velocidad.y < 0) v.velocidad.y *= -0.4;
      const queda = v.vida / v.dura;
      this.pieza.position.copy(v.sitio);
      this.pieza.lookAt(this.mira.copy(v.sitio).add(v.velocidad));
      if (queda > 0) this.pieza.scale.set(queda, queda, 0.03 + v.velocidad.length() * 0.022);
      else this.pieza.scale.setScalar(0);
      this.pieza.updateMatrix();
      this.malla.setMatrixAt(i, this.pieza.matrix);
    });
    this.malla.instanceMatrix.needsUpdate = true;
  }
}

/** Segundos que se ve el «!». */
const SUSTO = 1;

/** Barra de vida que flota sobre la cabeza. */
class Barra {
  private readonly caja = document.createElement('div');
  private readonly sitio = new THREE.Vector3();
  private alto = 2.05;
  /** Un «?» si anda buscando al jugador, y un «!» un momento cuando lo descubre. */
  private readonly alerta = document.createElement('div');
  private susto = 0;

  constructor(readonly enemigo: Enemigo) {
    this.caja.className = 'vida';
    this.caja.innerHTML = '<i></i><b></b>';
    this.alerta.className = 'alerta';
    document.body.append(this.caja, this.alerta);
  }

  descubrir() {
    this.susto = SUSTO;
  }

  actualizar(camara: THREE.Camera, dt: number) {
    const { vida, vidaMaxima, estado, grupo, escondido } = this.enemigo;
    this.sitio.copy(grupo.position);
    this.alto = THREE.MathUtils.damp(this.alto, estado !== 'vuelo' && estado !== 'suelo' ? 2.05 * grupo.scale.y : 0.75, 5, dt);
    this.sitio.y += this.alto;
    this.sitio.project(camara);
    // Ni la barra ni la señal se ven a través de las casas.
    // La del Patrón va en grande, en el marcador.
    const sinBarra = this.enemigo.clase === 'patron';
    const seVe = vida > 0 && !escondido && seVen(camara.position, grupo.position) && this.sitio.z > 0 && this.sitio.z < 1 && Math.abs(this.sitio.x) < 1.1 && Math.abs(this.sitio.y) < 1.1;
    this.caja.style.opacity = seVe && !sinBarra ? '1' : '0';
    if (seVe) this.caja.style.transform = `translate(${((this.sitio.x + 1) / 2) * window.innerWidth}px, ${((1 - this.sitio.y) / 2) * window.innerHeight}px) translate(-50%, -100%)`;
    this.caja.style.setProperty('--vida', String(vida / vidaMaxima));
    this.susto = Math.max(0, this.susto - dt);
    const texto = this.enemigo.marcado ? '▼' : this.susto > 0 ? '!' : this.enemigo.curando ? '+' : this.enemigo.sabe || this.enemigo.tranquilo ? '' : this.enemigo.disimula ? '…' : '?';
    this.caja.classList.toggle('cura', this.enemigo.curando);
    this.alerta.style.opacity = seVe && texto ? '1' : '0';
    if (!seVe || !texto) return;
    this.alerta.textContent = texto;
    this.alerta.classList.toggle('visto', texto === '!');
    this.alerta.classList.toggle('remate', texto === '▼');
    this.alerta.classList.toggle('cura', texto === '+');
    const salto = 1 + 0.6 * Math.max(0, this.susto / SUSTO - 0.75) * 4;
    this.alerta.style.transform = `${this.caja.style.transform} translateY(-10px) scale(${salto})`;
  }
}

/** Los números de vida quitada: cuántos caben a la vez, segundos que duran, metros a un lado (el de cada una de una tanda) y hacia arriba, y daño desde el que van en dorado y en naranja. */
const CIFRAS = { cuantas: 16, dura: 0.85, lado: [0.45, 0.85, 0.5, 0.9], sube: 0.25, fuerte: 20, enorme: 40 };

/** Los puntos que quita cada golpe: saltan junto al enemigo, como en Final Fantasy XVI. */
class Cifras {
  private readonly todas = Array.from({ length: CIFRAS.cuantas }, () => {
    const caja = document.createElement('div');
    caja.className = 'cifra';
    document.body.append(caja);
    return { caja, sitio: new THREE.Vector3(), queda: 0, lado: 1, talla: 1 };
  });
  private turno = 0;
  private readonly punto = new THREE.Vector3();
  private readonly derecha = new THREE.Vector3();

  poner(dano: number, sitio: THREE.Vector3, hacia?: THREE.Vector3) {
    if (dano <= 0) return;
    const cifra = this.todas[this.turno++ % this.todas.length];
    cifra.queda = CIFRAS.dura;
    // Hacia donde va el golpe, para no tapar al que lo da, y escalonadas: en una ráfaga no se pisan.
    const puesto = this.turno % CIFRAS.lado.length;
    cifra.lado = (hacia && hacia.dot(this.derecha) < 0 ? -1 : 1) * CIFRAS.lado[puesto];
    cifra.sitio.copy(sitio).y += 0.2 - 0.25 * puesto;
    cifra.talla = THREE.MathUtils.clamp(0.85 + dano / 50, 0.85, 1.8);
    cifra.caja.textContent = String(Math.round(dano));
    cifra.caja.classList.toggle('fuerte', dano >= CIFRAS.fuerte && dano < CIFRAS.enorme);
    cifra.caja.classList.toggle('enorme', dano >= CIFRAS.enorme);
  }

  actualizar(camara: THREE.Camera, dt: number) {
    this.derecha.setFromMatrixColumn(camara.matrixWorld, 0);
    for (const cifra of this.todas) {
      if (cifra.queda <= 0) continue;
      cifra.queda = Math.max(0, cifra.queda - dt);
      const t = 1 - cifra.queda / CIFRAS.dura;
      const { x, y, z } = this.punto.copy(cifra.sitio).addScaledVector(this.derecha, cifra.lado).setY(cifra.sitio.y + CIFRAS.sube * (1 - (1 - t) ** 3)).project(camara);
      const seVe = cifra.queda > 0 && z > 0 && z < 1;
      cifra.caja.style.opacity = seVe ? String(Math.min(1, (1 - t) / 0.3)) : '0';
      // Nace grande y se encoge de golpe.
      const salta = 1 + 0.9 * Math.max(0, 1 - t / 0.14) ** 2;
      // En vertical, el enemigo puede quedar junto al borde: que no se corten.
      const borde = 26 * cifra.talla;
      if (seVe) cifra.caja.style.transform = `translate(${Math.abs(x) < 1.3 ? THREE.MathUtils.clamp(((x + 1) / 2) * window.innerWidth, borde, window.innerWidth - borde) : -999}px, ${((1 - y) / 2) * window.innerHeight}px) translate(-50%, -50%) scale(${cifra.talla * salta})`;
    }
  }
}

/** Todo lo que adorna un golpe: estela, chispas, fogonazo, temblor de cámara y barras de vida. */
export class Efectos {
  private readonly chispas = new Chispas(CHISPAS, new THREE.Color(4, 2.2, 0.8));
  private readonly fogonazo: THREE.Sprite;
  private readonly aviso: THREE.Sprite;
  private destello = 0;
  private readonly rojo = document.createElement('div');
  private readonly frio = document.createElement('div');
  private readonly barras: Barra[];
  private readonly cifras = new Cifras();
  private brillo = 0;
  private temblor = 0;
  /** Dónde va a caer el Patrón: el borde, y lo que se va llenando. */
  private readonly cerco: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private readonly ondas: { malla: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | THREE.Sprite; llano: boolean; queda: number; radio: number; color: THREE.Color }[];
  private turno = 0;
  private tamano = 1;
  private readonly rayas = document.createElement('div');
  private readonly caida = { radio: 1, dura: 1, queda: 0, onda: 0 };

  constructor(private readonly escena: THREE.Scene, enemigos: readonly Enemigo[]) {
    this.fogonazo = new THREE.Sprite(new THREE.SpriteMaterial({ map: resplandor(), blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.fogonazo.scale.setScalar(0.0001);
    this.aviso = this.fogonazo.clone();
    this.aviso.material = this.fogonazo.material.clone();
    this.aviso.material.color.set(1, 0.45, 0.35);
    this.rojo.className = 'herida';
    this.frio.className = 'lento';
    this.rayas.className = 'rayas';
    document.body.append(this.rayas, this.frio, this.rojo);
    escena.add(this.chispas.malla, this.fogonazo, this.aviso);
    const plano = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.cerco = [aro(), aro()].map((map) => new THREE.Mesh(plano, new THREE.MeshBasicMaterial({ map, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
    for (const c of this.cerco) c.scale.setScalar(0.0001);
    escena.add(...this.cerco);
    const fino = anillo();
    this.ondas = Array.from({ length: ONDAS * 2 }, (_, i) => {
      const llano = i < ONDAS;
      const comun = { map: fino, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false } as const;
      const malla = llano ? new THREE.Mesh(plano, new THREE.MeshBasicMaterial(comun)) : new THREE.Sprite(new THREE.SpriteMaterial(comun));
      malla.scale.setScalar(0.0001);
      escena.add(malla);
      return { malla, llano, queda: 0, radio: 1, color: new THREE.Color() };
    });
    this.barras = enemigos.map((e) => new Barra(e));
    for (const e of enemigos) {
      e.alDanar = (dano, hacia) => {
        const { x, y, z } = e.grupo.position;
        this.cifras.poner(dano, new THREE.Vector3(x, y + (e.enElAire ? 0.8 : 1.2 * e.grupo.scale.y), z), hacia);
      };
    }
  }

  /** Un anillo de luz que se abre, en el suelo o de cara a la cámara. */
  onda(sitio: THREE.Vector3, radio: number, llano: boolean, color = FUEGO) {
    const o = this.ondas[(llano ? 0 : ONDAS) + (this.turno++ % ONDAS)];
    o.malla.position.copy(sitio);
    if (llano) o.malla.position.y += 0.06;
    Object.assign(o, { queda: 1, radio });
    o.color.copy(color);
  }

  /** Rayas de velocidad en los bordes de la pantalla. */
  rasgar(fuerza: number, dura = 420) {
    this.rayas.getAnimations().forEach((a) => a.cancel());
    this.rayas.animate([{ opacity: fuerza, scale: 1.25 }, { opacity: 0, scale: 1 }], { duration: dura, easing: 'ease-out' });
  }

  /** Solo chispas, donde se rozan dos espadas. */
  rozar(sitio: THREE.Vector3, direccion: THREE.Vector3, cuantas: number) {
    this.chispas.lanzar(sitio, direccion, cuantas, 5, 0.34);
    this.fogonazo.position.copy(sitio);
    this.fogonazo.material.rotation = Math.random() * Math.PI;
    this.tamano = 0.55;
    this.brillo = Math.max(this.brillo, 0.8);
  }

  impacto(sitio: THREE.Vector3, direccion: THREE.Vector3, fuerte: boolean, gala = 0) {
    this.chispas.lanzar(sitio, direccion, (fuerte ? 34 : 18) + Math.round(26 * gala), (fuerte ? 7 : 5) + 3 * gala);
    this.tamano = 1 + 0.25 * gala;
    if (gala > 0.55) this.onda(sitio, 0.5 + 0.7 * gala, false);
    this.fogonazo.position.copy(sitio);
    this.fogonazo.material.rotation = Math.random() * Math.PI;
    this.brillo = fuerte ? 1.1 : 0.9;
  }

  /** Marca en el suelo dónde va a caer un golpe, y cuánto falta. */
  marcar(sitio: THREE.Vector3, radio: number, dura: number) {
    for (const c of this.cerco) c.position.set(sitio.x, sitio.y + 0.18, sitio.z);
    Object.assign(this.caida, { radio, dura, queda: dura, onda: 0 });
  }

  nuevaEstela(r: number, g: number, b: number) {
    const estela = new Estela(new THREE.Color(r, g, b));
    this.escena.add(estela.malla);
    return estela;
  }

  /** Brillo en la punta de la espada: el enemigo va a cortar. */
  avisar(sitio: THREE.Vector3) {
    this.aviso.position.copy(sitio);
    this.destello = 1;
  }

  /** Un «!» sobre el que acaba de descubrir al jugador. */
  descubrir(quien: Enemigo) {
    this.barras.find((b) => b.enemigo === quien)?.descubrir();
  }

  /** Borde rojo en la pantalla: le han dado al jugador. */
  herir() {
    this.rojo.getAnimations().forEach((a) => a.cancel());
    this.rojo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' });
  }

  /** Borde azul mientras dura la cámara lenta. */
  frenar(activo: boolean) {
    this.frio.classList.toggle('visible', activo);
  }

  private dibujarCerco(dt: number) {
    const { caida, cerco: [borde, dentro] } = this;
    if (caida.queda > 0 && (caida.queda -= dt) <= 0) caida.onda = 1;
    caida.onda = Math.max(0, caida.onda - dt / 0.35);
    const viene = caida.queda > 0;
    const lleno = viene ? 1 - caida.queda / caida.dura : 1;
    const late = 0.75 + 0.25 * Math.sin(lleno * 30);
    // El borde del aro está a 0,91 de su radio.
    borde.scale.setScalar(viene ? caida.radio / 0.91 : caida.onda > 0 ? (caida.radio / 0.91) * (1.35 - 0.35 * caida.onda) : 0.0001);
    borde.material.color.setRGB(1.1, 0.12, 0.05).multiplyScalar(viene ? late : 2 * caida.onda);
    dentro.scale.setScalar(viene ? 0.01 + (caida.radio / 0.91) * lleno : 0.0001);
    dentro.material.color.setRGB(0.6, 0.08, 0.03);
  }

  /** Olvida la marca del suelo. */
  borrarCerco() {
    this.caida.queda = this.caida.onda = 0;
  }

  temblar(fuerza: number) {
    vibrarMando(fuerza * 5, 70 + fuerza * 900);
    this.temblor = Math.max(this.temblor, fuerza);
  }

  /** Con el tiempo real: las chispas siguen volando durante la pausa del impacto. */
  actualizar(camara: THREE.Camera, dt: number) {
    this.chispas.actualizar(dt);
    this.dibujarCerco(dt);

    this.brillo = Math.max(0, this.brillo - dt / 0.07);
    this.fogonazo.scale.setScalar(0.0001 + 1.1 * this.tamano * Math.sqrt(this.brillo));

    for (const o of this.ondas) {
      if (o.queda === 0) continue;
      o.queda = Math.max(0, o.queda - dt / ONDA);
      const abierto = o.radio * (1 - o.queda ** 3);
      // Las que miran a la cámara miden el ancho entero, y las del suelo, la mitad.
      o.malla.scale.setScalar(o.queda > 0 ? 0.01 + abierto * (o.llano ? 1 : 2) : 0.0001);
      o.malla.material.color.copy(o.color).multiplyScalar(1.6 * o.queda ** 2);
    }

    this.destello = Math.max(0, this.destello - dt / 0.3);
    this.aviso.scale.setScalar(0.0001 + 1.3 * Math.sin(Math.PI * this.destello));
    this.aviso.material.rotation = this.destello * 1.6;

    if (this.temblor > 0.001) {
      camara.position.x += (Math.random() - 0.5) * 2 * this.temblor;
      camara.position.y += (Math.random() - 0.5) * 2 * this.temblor;
      camara.position.z += (Math.random() - 0.5) * 2 * this.temblor;
      this.temblor *= Math.exp(-11 * dt);
    }
    camara.updateMatrixWorld();
    for (const barra of this.barras) barra.actualizar(camara, dt);
    this.cifras.actualizar(camara, dt);
  }
}

/** Un anillo fino, dibujado una vez. */
function anillo() {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 256;
  const c = lienzo.getContext('2d')!;
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [donde, a] of [[0, 0], [0.72, 0], [0.88, 0.22], [0.95, 1], [1, 0]]) g.addColorStop(donde, `rgba(255,255,255,${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(lienzo);
}

/** Destello en estrella, dibujado una vez. */
function resplandor() {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 128;
  const c = lienzo.getContext('2d')!;
  c.translate(64, 64);
  const bola = c.createRadialGradient(0, 0, 0, 0, 0, 40);
  bola.addColorStop(0, 'rgba(255,250,235,1)');
  bola.addColorStop(0.35, 'rgba(255,200,110,0.55)');
  bola.addColorStop(1, 'rgba(255,140,40,0)');
  c.fillStyle = bola;
  c.fillRect(-64, -64, 128, 128);
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = 'rgba(255,235,200,0.9)';
  for (let i = 0; i < 6; i++) {
    c.rotate(Math.PI / 6 + 0.2);
    const largo = i % 2 ? 36 : 62;
    c.beginPath();
    c.moveTo(-largo, 0);
    c.lineTo(0, 2.6);
    c.lineTo(largo, 0);
    c.lineTo(0, -2.6);
    c.fill();
  }
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}
