/**
 * El choque de espadas: si el jugador ataca justo cuando le van a dar, las dos hojas se encuentran. Contra un tajo flojo lo para y
 * el otro se queda vendido; contra uno fuerte se quedan empujando, espada contra espada, y gana quien más apriete el botón.
 */
import * as THREE from 'three/webgpu';
import { separacion } from './combate';
import type { Enemigo } from './enemigo';
import type { Jugador } from './jugador';

/** A qué distancia se quedan, y la diferencia de altura con la que aún pueden chocar. */
const HUECO = 1.46;
const DESNIVEL = 0.5;
/** Lo que se tarda en poner a cada uno en su sitio. */
const COLOCA = 0.09;
/** Parada: lo que se quedan las espadas juntas. */
const PARADA = 0.2;
/** Empujando: con cuánto empieza el jugador (gana en 1 y pierde en 0), lo que suma cada pulsación, lo que aprieta el otro por segundo, y lo que dura como mucho. */
const PULSO = { empieza: 0.45, suma: 0.13, aprieta: 0.24, patron: 0.4, tope: 2.4 };
/** Segundos entre chispa y chispa. */
const CHISPEA = 0.05;

export class Choque {
  /** Con quién, si lo hay. */
  rival?: Enemigo;
  /** Se quedan empujando. */
  largo = false;
  /** De 0, pierde el jugador, a 1, gana. */
  fuerza = 0;
  alEmpezar?: (rival: Enemigo, sitio: THREE.Vector3, largo: boolean) => void;
  /** Saltan chispas donde se cruzan las hojas. */
  alRozar?: (sitio: THREE.Vector3, fuerza: number) => void;
  alAcabar?: (rival: Enemigo, sitio: THREE.Vector3, gana: boolean, largo: boolean) => void;
  private tiempo = 0;
  private pulsos = 0;
  private chispa = 0;
  private readonly cruce = new THREE.Vector3();
  private readonly puntos = [0, 1, 2, 3].map(() => new THREE.Vector3());

  constructor(private readonly jugador: Jugador) {}

  /** Si se dan las condiciones, chocan. Dice si ha pasado. */
  probar(rival: Enemigo) {
    const { jugador } = this;
    const tajo = rival.tajo;
    if (this.rival || !tajo || !rival.chocable || !jugador.chocable) return false;
    const [a, b] = [jugador.grupo.position, rival.grupo.position];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const lejos = Math.hypot(dx, dz);
    const giro = jugador.grupo.rotation.y;
    // De espaldas no hay choque que valga.
    if (Math.abs(b.y - a.y) > DESNIVEL || (dx * Math.sin(giro) + dz * Math.cos(giro)) / (lejos || 1) < 0.1) return false;
    this.rival = rival;
    this.largo = tajo.derriba;
    this.fuerza = this.largo ? PULSO.empieza : 0.7;
    this.tiempo = this.chispa = 0;
    this.pulsos = jugador.pulsos;
    const rumbo = Math.atan2(dx, dz);
    jugador.chocar(rumbo);
    rival.chocar(rumbo + Math.PI);
    this.alEmpezar?.(rival, this.donde(), this.largo);
    return true;
  }

  /** Con el tiempo real. */
  actualizar(dt: number) {
    const { rival, jugador } = this;
    if (!rival || dt === 0) return;
    if (rival.estado !== 'choque' || jugador.estado !== 'choque') return this.soltar();
    this.tiempo += dt;
    this.juntar(rival, dt);
    if (this.largo) {
      this.fuerza += (jugador.pulsos - this.pulsos) * PULSO.suma - (rival.clase === 'patron' ? PULSO.patron : PULSO.aprieta) * dt;
      this.pulsos = jugador.pulsos;
    }
    this.fuerza = THREE.MathUtils.clamp(this.fuerza, 0, 1);
    jugador.pulso = this.fuerza;
    rival.pulso = 1 - this.fuerza;
    if ((this.chispa -= dt) <= 0) {
      this.chispa = CHISPEA;
      this.alRozar?.(this.donde(), this.fuerza);
    }
    const acaba = this.largo ? this.fuerza === 0 || this.fuerza === 1 || this.tiempo > PULSO.tope : this.tiempo > PARADA;
    if (!acaba) return;
    const gana = this.fuerza >= 0.5;
    const { largo } = this;
    const direccion = rival.grupo.position.clone().sub(jugador.grupo.position).setY(0).normalize();
    this.rival = undefined;
    // Primero los dos quedan sueltos, y luego se cuenta lo que ha pasado.
    rival.trasChoque(direccion, gana, largo);
    jugador.trasChoque(direccion.clone().negate(), gana);
    this.alAcabar?.(rival, this.donde(rival), gana, largo);
  }

  soltar() {
    if (this.rival?.estado === 'choque') this.rival.trasChoque(new THREE.Vector3(), false, false);
    if (this.jugador.estado === 'choque') this.jugador.trasChoque(new THREE.Vector3(), true);
    this.rival = undefined;
  }

  /** Los deja a la distancia justa para que se crucen las hojas, sin meterlos en ningún muro. */
  private juntar(rival: Enemigo, dt: number) {
    const [a, b] = [this.jugador.grupo.position, rival.grupo.position];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const lejos = Math.hypot(dx, dz) || 0.01;
    const falta = ((HUECO * rival.grupo.scale.y - lejos) / lejos / 2) * (1 - Math.exp((-3 * dt) / COLOCA));
    rival.apartar(dx * falta, dz * falta);
    this.jugador.apartar(-dx * falta, -dz * falta);
  }

  /** Dónde se cruzan las hojas. */
  private donde(rival = this.rival) {
    const [a, b, c, d] = this.puntos;
    this.jugador.hoja(a, b);
    rival?.hoja(c, d);
    separacion(a, b, c, d, this.cruce);
    return this.cruce;
  }
}
