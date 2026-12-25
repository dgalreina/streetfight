import * as THREE from 'three/webgpu';
import { tocaPared } from './calle';
import { dentroDeBloque, type Bloque } from './colisiones';
import { Chispas } from './efectos';
import type { Enemigo } from './enemigo';
import type { Jugador } from './jugador';

const CUANTOS = 6;
const RAPIDEZ = 11;
/** Devuelto con la espada, va más deprisa y persigue a quien lo lanzó. */
const DEVUELTO = 24;
const VIDA = 3;
const RADIO = 0.15;
/** Alto del jugador para los disparos, de pie y agachado. */
const ALTO = [1.62, 0.95];
/** Hasta dónde alcanza la espada para devolverlo. */
const ALCANCE = 1.9;
const TRAMO = 0.15;
const MALO = new THREE.Color(3.2, 0.5, 4);
const BUENO = new THREE.Color(0.8, 2.6, 5);

interface Disparo {
  sitio: THREE.Vector3;
  rumbo: THREE.Vector3;
  vida: number;
  fuerza: number;
  devuelto: boolean;
  dueno?: Enemigo;
  bola: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

/** Lo que lanzan los tiradores. Se esquiva, se tapa con una esquina o se devuelve de un tajo. */
export class Disparos {
  alDar?: (sitio: THREE.Vector3, rumbo: THREE.Vector3, fuerza: number, dueno?: Enemigo) => void;
  alDevolver?: (sitio: THREE.Vector3) => void;
  /** Uno devuelto le da a un enemigo. */
  alVolver?: (sitio: THREE.Vector3, rumbo: THREE.Vector3, tocado: Enemigo) => void;
  readonly todos: Disparo[];
  private readonly chispas = new Chispas(48, new THREE.Color(3, 0.8, 4));
  private readonly quiere = new THREE.Vector3();

  constructor(
    escena: THREE.Scene,
    private readonly bloques: readonly Bloque[],
    private readonly jugador: Jugador,
    private readonly enemigos: readonly Enemigo[],
  ) {
    const esfera = new THREE.IcosahedronGeometry(1, 2);
    this.todos = Array.from({ length: CUANTOS }, () => {
      const bola = new THREE.Mesh(esfera, new THREE.MeshBasicMaterial({ fog: false }));
      const halo = new THREE.Mesh(esfera, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      bola.scale.setScalar(0.0001);
      halo.scale.setScalar(0.0001);
      escena.add(bola, halo);
      return { sitio: new THREE.Vector3(), rumbo: new THREE.Vector3(), vida: 0, fuerza: 1, devuelto: false, bola, halo };
    });
    escena.add(this.chispas.malla);
  }

  lanzar(dueno: Enemigo, sitio: THREE.Vector3) {
    const d = this.todos.find((t) => t.vida === 0);
    if (!d) return;
    Object.assign(d, { dueno, vida: VIDA, fuerza: dueno.fuerza, devuelto: false });
    d.sitio.copy(sitio);
    // Apunta a donde cree que está.
    d.rumbo.copy(dueno.pista).setY(dueno.pista.y + (this.jugador.agachado ? 0.6 : 1)).sub(sitio).normalize();
    this.pintar(d, MALO);
  }

  reiniciar() {
    for (const d of this.todos) d.vida = 0;
  }

  /** Hay uno a punto de dar en ese sitio. */
  amenaza(sitio: THREE.Vector3, distancia: number) {
    this.quiere.copy(sitio).y += 1;
    return this.todos.some((d) => d.vida > 0 && !d.devuelto && d.sitio.distanceTo(this.quiere) < distancia);
  }

  /** `dt` es el tiempo de los enemigos; los devueltos van con el del jugador, `dtJugador`. */
  actualizar(dt: number, dtJugador: number, real: number) {
    for (const d of this.todos) {
      if (d.vida > 0) this.volar(d, d.devuelto ? dtJugador : dt);
      const pulso = 1 + 0.18 * Math.sin(d.vida * 40);
      d.bola.position.copy(d.sitio);
      d.halo.position.copy(d.sitio);
      d.bola.scale.setScalar(d.vida > 0 ? RADIO * 0.8 : 0.0001);
      d.halo.scale.setScalar(d.vida > 0 ? RADIO * 2 * pulso : 0.0001);
    }
    this.chispas.actualizar(real);
  }

  private volar(d: Disparo, dt: number) {
    d.vida = Math.max(0, d.vida - dt);
    const { jugador } = this;
    const pecho = this.quiere.copy(jugador.grupo.position);
    pecho.y += 1;
    if (!d.devuelto && jugador.cortando && d.sitio.distanceTo(pecho) < ALCANCE) return this.devolver(d);
    if (d.devuelto && d.dueno && d.dueno.vida > 0) {
      this.quiere.copy(d.dueno.grupo.position).y += 1;
      d.rumbo.copy(this.quiere).sub(d.sitio).normalize();
    }
    const largo = (d.devuelto ? DEVUELTO : RAPIDEZ) * dt;
    const tramos = Math.max(1, Math.ceil(largo / TRAMO));
    for (let i = 0; i < tramos && d.vida > 0; i++) {
      d.sitio.addScaledVector(d.rumbo, largo / tramos);
      if (d.devuelto) {
        const tocado = this.enemigos.find((e) => e.golpeable && this.toca(d, e.grupo.position));
        if (tocado) this.alVolver?.(d.sitio, d.rumbo, tocado);
        if (tocado) this.apagar(d);
      } else if (jugador.golpeable && this.toca(d, jugador.grupo.position, ALTO[jugador.agachado ? 1 : 0])) {
        this.alDar?.(d.sitio, d.rumbo, d.fuerza, d.dueno);
        this.apagar(d);
      }
      if (d.vida > 0 && (d.sitio.y < 0.1 || tocaPared(d.sitio, 0.1) || dentroDeBloque(this.bloques, d.sitio))) this.apagar(d);
    }
  }

  private devolver(d: Disparo) {
    d.devuelto = true;
    d.vida = VIDA;
    this.pintar(d, BUENO);
    this.alDevolver?.(d.sitio);
  }

  private apagar(d: Disparo) {
    d.vida = 0;
    this.chispas.lanzar(d.sitio, d.rumbo.clone().negate(), 14, 4);
  }

  private pintar({ bola, halo }: Disparo, color: THREE.Color) {
    bola.material.color.copy(color);
    halo.material.color.copy(color).multiplyScalar(0.5);
  }

  private toca({ sitio }: Disparo, { x, y, z }: THREE.Vector3, mide = ALTO[0]) {
    const alto = THREE.MathUtils.clamp(sitio.y, y + 0.3, y + mide);
    return Math.hypot(sitio.x - x, sitio.y - alto, sitio.z - z) < 0.24 + RADIO;
  }
}
