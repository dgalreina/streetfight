import * as THREE from 'three/webgpu';
import type { Efectos } from './efectos';
import type { Enemigo } from './enemigo';
import type { Jugador } from './jugador';
import * as sonido from './sonido';

/** El cuerpo del enemigo, para los golpes: una cápsula de pie. */
const CUERPO = { bajo: 0.3, alto: 1.62, radio: 0.21 };
/** Trozos en que se reparte el recorrido de la hoja entre dos imágenes. */
const TROZOS = 10;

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

/** Sigue la hoja de la espada y reparte los golpes. */
export class Combate {
  /** Segundos que le quedan al juego congelado por el último impacto. */
  pausa = 0;
  private readonly base = new THREE.Vector3();
  private readonly punta = new THREE.Vector3();
  private readonly basePrevia = new THREE.Vector3();
  private readonly puntaPrevia = new THREE.Vector3();
  private readonly tocados = new Set<Enemigo>();
  private ataque = 0;

  constructor(
    private readonly jugador: Jugador,
    private readonly enemigos: readonly Enemigo[],
    private readonly efectos: Efectos,
  ) {
    jugador.hoja(this.base, this.punta);
    for (const enemigo of enemigos) enemigo.alCaer = (fuerza) => sonido.caida(fuerza);
  }

  actualizar(dt: number) {
    this.basePrevia.copy(this.base);
    this.puntaPrevia.copy(this.punta);
    this.jugador.hoja(this.base, this.punta);
    if (this.jugador.ataques !== this.ataque) {
      this.ataque = this.jugador.ataques;
      this.tocados.clear();
      sonido.tajo(this.jugador.tajo?.derriba ?? false);
    }
    const corta = this.jugador.cortando;
    this.efectos.estela.actualizar(corta, this.base, this.punta, dt);
    if (!corta || dt === 0) return;
    for (const enemigo of this.enemigos) if (enemigo.golpeable && !this.tocados.has(enemigo)) this.probar(enemigo);
  }

  /** Recorre el camino de la hoja desde la imagen anterior: así no se salta a nadie aunque vaya muy rápida. */
  private probar(enemigo: Enemigo) {
    const pies = enemigo.grupo.position;
    const abajo = new THREE.Vector3(pies.x, pies.y + CUERPO.bajo, pies.z);
    const arriba = new THREE.Vector3(pies.x, pies.y + CUERPO.alto, pies.z);
    const [p, q, punto] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 1; i <= TROZOS; i++) {
      p.lerpVectors(this.basePrevia, this.base, i / TROZOS);
      q.lerpVectors(this.puntaPrevia, this.punta, i / TROZOS);
      if (separacion(p, q, abajo, arriba, punto) > CUERPO.radio) continue;
      this.impactar(enemigo, punto);
      return;
    }
  }

  private impactar(enemigo: Enemigo, punto: THREE.Vector3) {
    const tajo = this.jugador.tajo;
    if (!tajo) return;
    this.tocados.add(enemigo);
    const corte = this.punta.clone().sub(this.puntaPrevia);
    const chispas = corte.clone().normalize();
    corte.y = 0;
    if (corte.length() > 1e-4) corte.normalize();
    if (tajo.derriba) corte.multiplyScalar(0.2); // De arriba abajo: apenas hay lado.
    const direccion = enemigo.grupo.position.clone().sub(this.jugador.grupo.position).setY(0);
    if (direccion.lengthSq() < 1e-6) direccion.set(0, 0, 1);
    direccion.normalize().addScaledVector(corte, 0.25).normalize();
    enemigo.golpear({ direccion, corte, empuje: tajo.empuje, dano: tajo.dano, derriba: tajo.derriba });

    const mortal = enemigo.vida === 0;
    this.pausa = mortal ? 0.16 : tajo.pausa;
    this.efectos.impacto(punto, chispas, tajo.derriba || mortal);
    this.efectos.temblar(mortal ? 0.13 : tajo.temblor);
    sonido.impacto(tajo.derriba || mortal);
  }
}
