import * as THREE from 'three/webgpu';
import { seVen } from './calle';
import { Chisporroteo } from './chispas';
import { apagarDestello } from './destello';
import { vibrarMando } from './entrada';
import { Estela, reloj } from './estelas';
import type { Enemigo } from './enemigo';
import { REMATE_DE_COMBO } from './tajos';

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

/** Todo lo que adorna un golpe: estela (estelas.ts), chispas (chispas.ts), temblor de cámara y barras de vida. */
export class Efectos {
  private readonly chispas = new Chisporroteo();
  private readonly rojo = document.createElement('div');
  private readonly frio = document.createElement('div');
  private readonly barras: Barra[];
  private readonly cifras = new Cifras();
  private temblor = 0;
  private readonly sombra = document.createElement('div');

  constructor(private readonly escena: THREE.Scene, enemigos: readonly Enemigo[]) {
    this.rojo.className = 'herida';
    this.frio.className = 'lento';
    this.sombra.className = 'sombra';
    document.body.append(this.sombra, this.frio, this.rojo);
    escena.add(this.chispas);
    this.barras = enemigos.map((e) => new Barra(e));
    for (const e of enemigos) {
      e.alDanar = (dano, hacia) => {
        const { x, y, z } = e.grupo.position;
        this.cifras.poner(dano, new THREE.Vector3(x, y + (e.enElAire ? 0.8 : 1.2 * e.grupo.scale.y), z), hacia);
      };
    }
  }

  /** Un golpe contra el suelo: salta el agua y, si arde, corre el fuego. */
  onda(sitio: THREE.Vector3, radio: number, arde = false) {
    this.chispas.reventar(sitio, radio, arde);
  }

  /** Las brasas que suelta la magia. */
  humear(sitio: THREE.Vector3, rumbo: THREE.Vector3, cuantas: number) {
    this.chispas.humear(sitio, rumbo, cuantas);
  }

  /** En los golpes grandes, los bordes de la pantalla se oscurecen un momento. */
  oscurecer(fuerza: number, dura = 420) {
    this.sombra.getAnimations().forEach((a) => a.cancel());
    this.sombra.animate([{ opacity: fuerza }, { opacity: 0 }], { duration: dura, easing: 'ease-out' });
  }

  /** Dos espadas que se encuentran. */
  chocar(sitio: THREE.Vector3, direccion: THREE.Vector3) {
    this.chispas.estallar(sitio, direccion, 1);
    this.chispas.deslumbrar(sitio);
  }

  /** Dos espadas empujando: un chorro hacia ese lado de la pantalla. */
  raspar(sitio: THREE.Vector3, fuerza: number, lado: number) {
    this.chispas.raspar(sitio, fuerza, lado);
  }

  /** Unas pocas, donde roza el metal. */
  rozar(sitio: THREE.Vector3, direccion: THREE.Vector3, cuantas: number) {
    this.chispas.estallar(sitio, direccion, Math.min(0.5, cuantas / 90));
  }

  impacto(sitio: THREE.Vector3, direccion: THREE.Vector3, fuerte: boolean, gala = 0) {
    this.chispas.estallar(sitio, direccion, (fuerte ? 0.4 : 0.2) + 0.35 * gala);
    if (gala >= REMATE_DE_COMBO) this.chispas.arder(sitio, direccion);
  }

  nuevaEstela() {
    const estela = new Estela();
    estela.alArder = (de, a, base, dt) => this.chispas.desprender(de, a, base, dt);
    this.escena.add(estela);
    return estela;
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
  actualizar(camara: THREE.Camera, dt: number, suelo = 0) {
    reloj.value += dt;
    apagarDestello(dt);
    this.chispas.actualizar(camara, dt, suelo);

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
