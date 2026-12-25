import * as THREE from 'three/webgpu';
import { seVen } from './calle';
import type { Enemigo } from './enemigo';

/** Más lejos que esto no se fija a nadie, y el que se aleja más se suelta. */
const ALCANCE = 30;
const SUELTA = 36;
/** A menos de esto, está peleando con él. */
const PELEA = 7;
/** Metros de más que cuentan los que están detrás de una pared: antes van los que se ven. */
const TAPADO = 40;
/** Margen alrededor del cuerpo, en píxeles, para acertar con el dedo. */
const DEDO = 34;

/** Enemigo al que sigue la cámara y al que van los golpes. */
export class Fijado {
  objetivo?: Enemigo;
  /** Ha caído el fijado y no quedaba nadie más: se fijará al primero que llegue. */
  private pendiente = false;
  private readonly mira = document.createElement('div');
  private readonly sitio = new THREE.Vector3();

  constructor(
    private readonly jugador: THREE.Object3D,
    private readonly enemigos: readonly Enemigo[],
  ) {
    this.mira.className = 'mira';
    document.body.appendChild(this.mira);
  }

  /** Fija al más cercano; si ya era ese, lo suelta. */
  alternar() {
    const cercano = this.mejor((e) => this.cercania(e));
    this.objetivo = cercano === this.objetivo ? undefined : cercano;
    this.pendiente = false;
  }

  soltar() {
    this.objetivo = undefined;
    this.pendiente = false;
  }

  /** Fija al enemigo que se ha tocado en la pantalla; si ya estaba fijado, lo suelta. */
  tocar({ x, y }: { x: number; y: number }, camara: THREE.Camera) {
    const pantalla = (e: Enemigo, alto: number) => {
      this.sitio.copy(e.grupo.position);
      this.sitio.y += alto;
      this.sitio.project(camara);
      return { x: ((this.sitio.x + 1) / 2) * window.innerWidth, y: ((1 - this.sitio.y) / 2) * window.innerHeight, delante: this.sitio.z > 0 && this.sitio.z < 1 };
    };
    const tocado = this.mejor((e) => {
      const [pies, cabeza] = [pantalla(e, 0), pantalla(e, 1.8)];
      if (!pies.delante || !cabeza.delante) return Infinity;
      // El cuerpo es una línea de los pies a la cabeza, con un ancho en proporción a su altura en pantalla.
      const [dx, dy] = [cabeza.x - pies.x, cabeza.y - pies.y];
      const largo = Math.hypot(dx, dy) || 1;
      const t = THREE.MathUtils.clamp(((x - pies.x) * dx + (y - pies.y) * dy) / largo ** 2, 0, 1);
      const falta = Math.hypot(x - pies.x - dx * t, y - pies.y - dy * t);
      // Si dos se tapan, gana el de delante.
      return falta > Math.max(DEDO, largo * 0.17) ? Infinity : falta + this.lejos(e) * 4;
    });
    if (!tocado) return;
    this.objetivo = tocado === this.objetivo ? undefined : tocado;
    this.pendiente = false;
  }

  /** Pasa al siguiente hacia ese lado de la pantalla: 1, derecha; -1, izquierda. */
  cambiar(lado: number, giroCamara: number) {
    const actual = this.objetivo;
    if (!actual) return;
    const desde = this.desvio(actual, giroCamara);
    const otro = this.mejor((e) => {
      const salto = (this.desvio(e, giroCamara) - desde) * lado;
      return e === actual ? Infinity : salto > 0 ? salto : salto + Math.PI * 2;
    });
    if (otro) this.objetivo = otro;
  }

  /** Si el fijado cae, pasa al más cercano; si era el último, al primero de la oleada siguiente. */
  actualizar() {
    const { objetivo } = this;
    if (objetivo?.vida === 0) this.pendiente = true;
    if (objetivo && (objetivo.vida === 0 || this.lejos(objetivo) > SUELTA)) this.objetivo = undefined;
    if (!this.pendiente) return;
    this.objetivo = this.mejor((e) => (seVen(e.grupo.position, this.jugador.position) ? this.lejos(e) : Infinity));
    this.pendiente = !this.objetivo;
  }

  /** El más cercano de los que saben dónde está el jugador, si lo hay a mano: con ese está peleando. */
  cercano() {
    return this.mejor((e) => (e.sabe && !e.tranquilo && this.lejos(e) < PELEA && seVen(e.grupo.position, this.jugador.position) ? this.lejos(e) : Infinity));
  }

  /** Coloca la marca en pantalla. */
  dibujar(camara: THREE.Camera) {
    let seVe = false;
    if (this.objetivo) {
      this.sitio.copy(this.objetivo.grupo.position);
      this.sitio.y += 1.2;
      this.sitio.project(camara);
      seVe = this.sitio.z > 0 && this.sitio.z < 1;
      if (seVe) this.mira.style.transform = `translate(${((this.sitio.x + 1) / 2) * window.innerWidth}px, ${((1 - this.sitio.y) / 2) * window.innerHeight}px) translate(-50%, -50%) rotate(45deg)`;
    }
    this.mira.style.opacity = seVe ? '1' : '0';
  }

  private cercania(e: Enemigo) {
    return this.lejos(e) + (seVen(e.grupo.position, this.jugador.position) ? 0 : TAPADO);
  }

  private lejos(e: Enemigo) {
    return e.grupo.position.distanceTo(this.jugador.position);
  }

  /** Ángulo respecto al centro de la pantalla; positivo hacia la derecha. */
  private desvio(e: Enemigo, giroCamara: number) {
    const { x, z } = this.jugador.position;
    const rumbo = Math.atan2(x - e.grupo.position.x, z - e.grupo.position.z);
    return Math.atan2(Math.sin(giroCamara - rumbo), Math.cos(giroCamara - rumbo));
  }

  private mejor(nota: (e: Enemigo) => number) {
    let elegido: Enemigo | undefined;
    let menor = Infinity;
    for (const e of this.enemigos) {
      if (e.vida === 0 || this.lejos(e) > ALCANCE) continue;
      const n = nota(e);
      if (n < menor) [menor, elegido] = [n, e];
    }
    return elegido;
  }
}
