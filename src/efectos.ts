import * as THREE from 'three/webgpu';
import { seVen } from './calle';
import { vibrarMando } from './entrada';
import type { Enemigo } from './enemigo';

/** Cuánto dura la estela, en segundos, y con cuántos trozos se dibuja. */
const ESTELA = 0.13;
const TRAMOS = 72;
const CHISPAS = 72;

interface Muestra {
  base: THREE.Vector3;
  punta: THREE.Vector3;
  edad: number;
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
    private readonly dura = ESTELA,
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
      if (corta) this.muestras.push({ base: base.clone().lerp(punta, 0.3), punta: punta.clone(), edad: 0 });
    }
    const n = this.muestras.length;
    // Se queda un punto sin tamaño cuando no hay estela, en vez de ocultarla: así no hay tirón la primera vez.
    for (let i = 0; i <= TRAMOS; i++) {
      const u = n > 1 ? (i / TRAMOS) * (n - 1) : 0;
      const k = Math.min(Math.floor(u), Math.max(0, n - 2));
      const brillo = n > 1 ? (1 - THREE.MathUtils.lerp(this.muestras[k].edad, this.muestras[k + 1].edad, u - k) / this.dura) ** 1.5 : 0;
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
    this.alto = THREE.MathUtils.damp(this.alto, estado !== 'vuelo' && estado !== 'suelo' ? 2.05 : 0.75, 5, dt);
    this.sitio.y += this.alto;
    this.sitio.project(camara);
    // Ni la barra ni la señal se ven a través de las casas.
    const seVe = vida > 0 && !escondido && seVen(camara.position, grupo.position) && this.sitio.z > 0 && this.sitio.z < 1 && Math.abs(this.sitio.x) < 1.1 && Math.abs(this.sitio.y) < 1.1;
    this.caja.style.opacity = seVe ? '1' : '0';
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

/** Todo lo que adorna un golpe: estela, chispas, fogonazo, temblor de cámara y barras de vida. */
export class Efectos {
  private readonly chispas = new Chispas(CHISPAS, new THREE.Color(4, 2.2, 0.8));
  private readonly fogonazo: THREE.Sprite;
  private readonly aviso: THREE.Sprite;
  private destello = 0;
  private readonly rojo = document.createElement('div');
  private readonly frio = document.createElement('div');
  private readonly barras: Barra[];
  private brillo = 0;
  private temblor = 0;

  constructor(private readonly escena: THREE.Scene, enemigos: readonly Enemigo[]) {
    this.fogonazo = new THREE.Sprite(new THREE.SpriteMaterial({ map: resplandor(), blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.fogonazo.scale.setScalar(0.0001);
    this.aviso = this.fogonazo.clone();
    this.aviso.material = this.fogonazo.material.clone();
    this.aviso.material.color.set(1, 0.45, 0.35);
    this.rojo.className = 'herida';
    this.frio.className = 'lento';
    document.body.append(this.frio, this.rojo);
    escena.add(this.chispas.malla, this.fogonazo, this.aviso);
    this.barras = enemigos.map((e) => new Barra(e));
  }

  impacto(sitio: THREE.Vector3, direccion: THREE.Vector3, fuerte: boolean) {
    this.chispas.lanzar(sitio, direccion, fuerte ? 34 : 18, fuerte ? 7 : 5);
    this.fogonazo.position.copy(sitio);
    this.fogonazo.material.rotation = Math.random() * Math.PI;
    this.brillo = fuerte ? 1.5 : 1;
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

  temblar(fuerza: number) {
    vibrarMando(fuerza * 5, 70 + fuerza * 900);
    this.temblor = Math.max(this.temblor, fuerza);
  }

  /** Con el tiempo real: las chispas siguen volando durante la pausa del impacto. */
  actualizar(camara: THREE.Camera, dt: number) {
    this.chispas.actualizar(dt);

    this.brillo = Math.max(0, this.brillo - dt / 0.11);
    this.fogonazo.scale.setScalar(0.0001 + 1.1 * Math.sqrt(this.brillo));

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
  }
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
