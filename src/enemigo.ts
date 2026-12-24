import * as THREE from 'three/webgpu';
import { alturaSuelo, desplazar, type Bloque } from './colisiones';
import { Muneco } from './muneco';

const RADIO = 0.3;
const GRAVEDAD = 20;
const VIDA = 100;
/** Hasta dónde sigue al jugador con la mirada. */
const VISTA = 9;
const EN_SUELO = 0.8;
const LEVANTARSE = 0.75;
const REAPARECER = 2.6;

export interface Golpe {
  /** Hacia dónde sale empujado; horizontal y de largo 1. */
  direccion: THREE.Vector3;
  /** Hacia dónde iba la hoja; horizontal, de largo 1 como mucho. */
  corte: THREE.Vector3;
  empuje: number;
  dano: number;
  derriba: boolean;
}

/** Enemigo de prueba: recibe golpes, retrocede, cae y se levanta. Todavía no ataca. */
export class Enemigo {
  readonly grupo = new THREE.Group();
  /** Lo que ocupa; se mueve con él y desaparece cuando está en el suelo. */
  readonly cuerpo: Bloque = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0, dejaVer: true };
  readonly vidaMaxima = VIDA;
  vida = VIDA;
  estado: 'pie' | 'vuelo' | 'suelo' | 'levanta' = 'pie';
  /** Avisa de que ha dado contra el suelo, con la velocidad a la que caía. */
  alCaer?: (fuerza: number) => void;
  private readonly muneco = new Muneco(0x3f5f8a);
  private readonly velocidad = new THREE.Vector3();
  private readonly local = new THREE.Vector3();
  private readonly corte = new THREE.Vector3();
  private tiempo = 0;
  private tumbado = 0;
  private boca: 1 | -1 = -1;
  private temblor = 0;

  constructor(private readonly bloques: readonly Bloque[], x: number, z: number) {
    this.grupo.add(this.muneco.grupo);
    this.grupo.position.set(x, 0, z);
    this.ocupar();
  }

  get golpeable() {
    return this.estado === 'pie' && this.vida > 0;
  }

  golpear({ direccion, corte, empuje, dano, derriba }: Golpe) {
    this.vida = Math.max(0, this.vida - dano);
    const cae = derriba || this.vida === 0;
    this.velocidad.copy(direccion).multiplyScalar(cae ? Math.max(empuje, 5) : empuje);
    this.temblor = 1;

    const alReves = this.grupo.quaternion.clone().invert();
    this.local.copy(direccion).applyQuaternion(alReves);
    this.corte.copy(corte).applyQuaternion(alReves);
    this.muneco.encajar(this.local.x * 0.6 + this.corte.x * 0.7, this.local.z * 0.8, this.corte.x, cae ? 0.7 : 1);
    if (!cae) return;
    this.boca = this.local.z <= 0 ? -1 : 1;
    this.velocidad.y = 4;
    this.estado = 'vuelo';
  }

  actualizar(jugador: THREE.Vector3, dt: number) {
    const posicion = this.grupo.position;
    this.tiempo += dt;
    const x = posicion.x;
    const z = posicion.z;
    desplazar(this.bloques, posicion, this.velocidad.x * dt, this.velocidad.z * dt, RADIO);
    const suelo = alturaSuelo(this.bloques, posicion);
    let agachar = 0;

    if (this.estado === 'vuelo') {
      this.tumbado = Math.min(1, this.tumbado + dt / 0.36);
      this.velocidad.y -= GRAVEDAD * dt;
      posicion.y += this.velocidad.y * dt;
      // Cae a favor del empujón: de espaldas si le dan de frente y de bruces si le dan por detrás.
      this.encarar(Math.atan2(this.velocidad.x * this.boca, this.velocidad.z * this.boca), 16, dt);
      if (this.velocidad.y < 0 && posicion.y <= suelo) {
        posicion.y = suelo;
        this.alCaer?.(-this.velocidad.y);
        this.velocidad.y *= -0.3;
        if (this.velocidad.y < 1) this.pasar('suelo');
      }
    } else {
      posicion.y = THREE.MathUtils.damp(posicion.y, suelo, 20, dt);
      this.velocidad.multiplyScalar(Math.exp((this.estado === 'suelo' ? -7 : -5.5) * dt));
      this.velocidad.y = 0;
      if (this.estado === 'suelo') {
        this.tumbado = Math.min(1, this.tumbado + dt / 0.2);
        if (this.vida > 0 && this.tiempo > EN_SUELO) this.pasar('levanta');
        // Vencido: se hunde en el suelo y vuelve entero en otro sitio.
        if (this.vida === 0) {
          posicion.y = suelo - Math.max(0, this.tiempo - 1.4) * 0.45;
          if (this.tiempo > REAPARECER) this.reaparecer(jugador);
        }
      } else if (this.estado === 'levanta') {
        const s = Math.min(1, this.tiempo / LEVANTARSE);
        this.tumbado = 1 - THREE.MathUtils.smoothstep(s, 0, 0.8);
        agachar = 0.4 * Math.sin(Math.PI * s);
        if (s === 1) this.pasar('pie');
      } else {
        const lejos = Math.hypot(jugador.x - posicion.x, jugador.z - posicion.z);
        if (lejos < VISTA && lejos > 0.1) this.encarar(Math.atan2(jugador.x - posicion.x, jugador.z - posicion.z), 5, dt);
      }
    }

    // Con el empujón da pasos hacia atrás (o hacia delante, si le dan por la espalda).
    const giro = this.grupo.rotation.y;
    const avance = dt > 0 ? ((posicion.x - x) * Math.sin(giro) + (posicion.z - z) * Math.cos(giro)) / dt : 0;
    const enPie = this.estado === 'pie' || this.estado === 'levanta';
    this.muneco.animar(dt, { rapidez: enPie ? avance : 0, enSuelo: true, subida: 0, giro: 0, tumbado: this.tumbado, boca: this.boca, agachar, volando: this.estado === 'vuelo' });
    this.ocupar();
  }

  /** Vibra en el sitio mientras dura la pausa del impacto; usa el tiempo real, no el del juego. */
  vibrar(dt: number) {
    this.temblor = Math.max(0, this.temblor - dt / 0.14);
    this.muneco.grupo.position.x = this.temblor > 0 ? (Math.random() - 0.5) * 0.07 * this.temblor : 0;
    this.muneco.destellar(this.temblor ** 2);
  }

  private pasar(estado: Enemigo['estado']) {
    this.estado = estado;
    this.tiempo = 0;
  }

  private encarar(rumbo: number, prisa: number, dt: number) {
    const actual = this.grupo.rotation.y;
    this.grupo.rotation.y = actual + Math.atan2(Math.sin(rumbo - actual), Math.cos(rumbo - actual)) * (1 - Math.exp(-prisa * dt));
  }

  private ocupar() {
    const { x, y, z } = this.grupo.position;
    const alto = this.estado === 'pie' || this.estado === 'levanta' ? y + 1.8 : -1;
    Object.assign(this.cuerpo, { x0: x - RADIO, x1: x + RADIO, z0: z - RADIO, z1: z + RADIO, y0: alto > 0 ? y : -2, y1: alto });
  }

  private reaparecer(jugador: THREE.Vector3) {
    const posicion = this.grupo.position;
    for (let i = 0; i < 60; i++) {
      const giro = Math.random() * Math.PI * 2;
      const lejos = 5 + Math.random() * 3;
      posicion.set(jugador.x + Math.sin(giro) * lejos, 0, jugador.z + Math.cos(giro) * lejos);
      const { x, z } = posicion;
      const dentro = Math.max(Math.abs(x), Math.abs(z)) < 18;
      if (dentro && !this.bloques.some((b) => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1)) break;
    }
    this.vida = VIDA;
    this.tumbado = 0;
    this.velocidad.set(0, 0, 0);
    this.grupo.rotation.y = Math.atan2(jugador.x - posicion.x, jugador.z - posicion.z);
    this.pasar('pie');
  }
}
