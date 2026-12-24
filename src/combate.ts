import * as THREE from 'three/webgpu';
import type { Efectos, Estela } from './efectos';
import type { Enemigo } from './enemigo';
import type { Jugador } from './jugador';
import * as sonido from './sonido';
import type { Tajo } from './tajos';

export interface Golpe {
  /** Hacia dónde sale empujado; horizontal y de largo 1. */
  direccion: THREE.Vector3;
  /** Hacia dónde iba la hoja; horizontal, de largo 1 como mucho. */
  corte: THREE.Vector3;
  empuje: number;
  dano: number;
  derriba: boolean;
  vertical?: number;
  lanza?: boolean;
}

/** Lo que tienen en común el jugador y los enemigos. */
export interface Luchador {
  readonly grupo: THREE.Group;
  readonly vida: number;
  /** Se le puede dar ahora mismo. */
  readonly golpeable: boolean;
  /** Va por los aires, medio tumbado: ocupa menos de alto y más de ancho. */
  readonly enElAire?: boolean;
  /** El tajo que está dando, y si la hoja hace daño en este momento. */
  readonly tajo?: Tajo;
  readonly cortando: boolean;
  /** Cuántos tajos ha empezado. */
  readonly ataques: number;
  hoja(base: THREE.Vector3, punta: THREE.Vector3): void;
  golpear(golpe: Golpe): void;
}

/** El cuerpo, para los golpes: una cápsula de pie. */
const DE_PIE = { bajo: 0.3, alto: 1.62, radio: 0.21 };
const EN_EL_AIRE = { bajo: 0.35, alto: 1.3, radio: 0.4 };
/** Trozos en que se reparte el recorrido de la hoja entre dos imágenes. */
const TROZOS = 10;
/** Vida que recupera el jugador al vencer a un enemigo. */
const PREMIO = 15;

const { clamp } = THREE.MathUtils;

/** Distancia entre los segmentos p-q y a-b; deja en `punto` el sitio más cercano de p-q. */
function separacion(p: THREE.Vector3, q: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, punto: THREE.Vector3) {
  const d1 = q.clone().sub(p);
  const d2 = b.clone().sub(a);
  const r = p.clone().sub(a);
  const [A, E, F, B, C] = [d1.dot(d1), d2.dot(d2), d2.dot(r), d1.dot(d2), d1.dot(r)];
  const divisor = A * E - B * B;
  let s = divisor > 1e-9 ? clamp((B * F - C * E) / divisor, 0, 1) : 0;
  const t = clamp((B * s + F) / E, 0, 1);
  s = clamp((B * t - C) / A, 0, 1);
  punto.copy(p).addScaledVector(d1, s);
  return punto.distanceTo(d2.multiplyScalar(t).add(a));
}

/** La espada de un luchador: sigue la hoja y dice a quién toca. */
class Filo {
  readonly base = new THREE.Vector3();
  readonly punta = new THREE.Vector3();
  readonly puntaPrevia = new THREE.Vector3();
  private readonly basePrevia = new THREE.Vector3();
  private readonly tocados = new Set<Luchador>();
  private ataque = 0;

  constructor(
    readonly dueno: Luchador,
    private readonly rivales: readonly Luchador[],
    private readonly estela: Estela,
  ) {
    dueno.hoja(this.base, this.punta);
  }

  /** Llama a `alTocar` una sola vez por rival y tajo. */
  actualizar(dt: number, alEmpezar: () => void, alTocar: (rival: Luchador, punto: THREE.Vector3) => void) {
    this.basePrevia.copy(this.base);
    this.puntaPrevia.copy(this.punta);
    this.dueno.hoja(this.base, this.punta);
    if (this.dueno.ataques !== this.ataque) {
      this.ataque = this.dueno.ataques;
      this.tocados.clear();
      alEmpezar();
    }
    const corta = this.dueno.cortando;
    this.estela.actualizar(corta, this.base, this.punta, dt);
    if (!corta || dt === 0) return;
    for (const rival of this.rivales) {
      if (!rival.golpeable || this.tocados.has(rival)) continue;
      const punto = this.tocar(rival.grupo.position, rival.enElAire ? EN_EL_AIRE : DE_PIE);
      if (!punto) continue;
      this.tocados.add(rival);
      alTocar(rival, punto);
    }
  }

  /** Recorre el camino de la hoja desde la imagen anterior: así no se salta a nadie aunque vaya muy rápida. */
  private tocar({ x, y, z }: THREE.Vector3, cuerpo: typeof DE_PIE) {
    const abajo = new THREE.Vector3(x, y + cuerpo.bajo, z);
    const arriba = new THREE.Vector3(x, y + cuerpo.alto, z);
    const [p, q, punto] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 1; i <= TROZOS; i++) {
      p.lerpVectors(this.basePrevia, this.base, i / TROZOS);
      q.lerpVectors(this.puntaPrevia, this.punta, i / TROZOS);
      if (separacion(p, q, abajo, arriba, punto) <= cuerpo.radio) return punto;
    }
    return undefined;
  }
}

/** Sigue todas las espadas y reparte los golpes. */
export class Combate {
  /** Segundos que le quedan al juego congelado por el último impacto. */
  pausa = 0;
  private readonly delJugador: Filo;
  private readonly deEnemigos: Filo[];

  constructor(
    private readonly jugador: Jugador,
    enemigos: readonly Enemigo[],
    private readonly efectos: Efectos,
  ) {
    this.delJugador = new Filo(jugador, enemigos, efectos.nuevaEstela(0.55, 0.8, 1.1));
    this.deEnemigos = enemigos.map((e) => new Filo(e, [jugador], efectos.nuevaEstela(1.2, 0.35, 0.2)));
    enemigos.forEach((enemigo, i) => {
      enemigo.alCaer = sonido.caida;
      enemigo.alAvisar = () => {
        efectos.avisar(this.deEnemigos[i].punta);
        sonido.aviso();
      };
      enemigo.alCortar = sonido.tajo;
    });
    jugador.alCaer = sonido.caida;
    jugador.alEsquivar = sonido.esquiva;
  }

  actualizar(dt: number) {
    const mio = this.delJugador;
    mio.actualizar(dt, () => sonido.tajo(this.jugador.tajo?.derriba ?? false), (rival, punto) => {
      const fuerte = this.impactar(mio, rival, punto);
      sonido.impacto(fuerte);
      if (rival.vida === 0) this.jugador.curar(PREMIO);
    });
    for (const filo of this.deEnemigos) {
      filo.actualizar(dt, () => {}, (rival, punto) => {
        sonido.herida(this.impactar(filo, rival, punto));
        this.efectos.herir();
      });
    }
  }

  /** Da el golpe, con su pausa, sus chispas y su temblor. Dice si ha sido de los fuertes. */
  private impactar({ dueno, punta, puntaPrevia }: Filo, rival: Luchador, punto: THREE.Vector3) {
    const tajo = dueno.tajo!;
    const corte = punta.clone().sub(puntaPrevia);
    const chispas = corte.clone().normalize();
    corte.y = 0;
    if (corte.length() > 1e-4) corte.normalize();
    if (tajo.derriba) corte.multiplyScalar(0.2); // De arriba abajo: apenas hay lado.
    const direccion = rival.grupo.position.clone().sub(dueno.grupo.position).setY(0);
    if (direccion.lengthSq() < 1e-6) direccion.set(0, 0, 1);
    direccion.normalize().addScaledVector(corte, 0.25).normalize();
    rival.golpear({ direccion, corte, empuje: tajo.empuje, dano: tajo.dano, derriba: tajo.derriba, vertical: tajo.vertical, lanza: tajo.lanza });

    const mortal = rival.vida === 0;
    const fuerte = tajo.derriba || mortal;
    this.pausa = mortal ? 0.16 : tajo.pausa;
    this.efectos.impacto(punto, chispas, fuerte);
    this.efectos.temblar(mortal ? 0.13 : tajo.temblor);
    return fuerte;
  }
}
