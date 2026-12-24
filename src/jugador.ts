import * as THREE from 'three/webgpu';
import { alturaSuelo, desplazar, ESCALON, type Bloque } from './colisiones';
import type { Golpe, Luchador } from './combate';
import { leerAtaque, leerEsquiva, leerLanzar, leerMovimiento, leerSalto } from './entrada';
import { Muneco, pasos } from './muneco';
import { AEREOS, LANZAR, TAJOS, type Tajo } from './tajos';

const ANDAR = 2;
const CORRER = 8;
const RADIO = 0.3;
const GRAVEDAD = 22;
/** Impulso del salto: sube unos 1,4 m. */
const SALTO = 7.8;
/** Se puede saltar un instante después de dejar el borde, y pulsar un poco antes de tocar suelo. */
const MARGEN_BORDE = 0.1;
const MARGEN_PULSACION = 0.14;
/** Pulsar atacar un poco antes de que toque también cuenta, y el combo sigue si se tarda poco. */
const MARGEN_ATAQUE = 0.28;
const MARGEN_COMBO = 0.3;
const MARGEN_ESQUIVA = 0.2;
/** Hasta dónde busca un enemigo al que encararse, y a qué distancia se planta de él. */
const ALCANCE = 4;
const DISTANCIA = 1.2;
/** Para lanzarlo se mete más cerca: suele venir de recibir un tajo y aún va hacia atrás. */
const DISTANCIA_LANZAR = 0.65;
/** Paso que da en cada tajo: sin nadie delante y como mucho. */
const PASO = 0.55;
const PASO_MAXIMO = 1.9;
/** En el aire: diferencia de altura a la que aún va a por alguien, y velocidad a la que se deja caer con el último tajo. */
const ALTURA = 2.6;
const PICADO = -15;
/** Con un enemigo fijado y más cerca que esto, anda mirándolo. */
const CARA_A_CARA = 8;
const VIDA = 100;
/** Voltereta: lo que dura, a qué velocidad empieza, y entre qué momentos no le pueden dar. */
const ESQUIVA = { dura: 0.42, rapidez: 11, segura: [0.02, 0.34] };
/** Sin dirección, un brinco hacia atrás. */
const BRINCO = { subida: 2.8, rapidez: 8 };
/** Descanso entre dos esquivas, para que no sea un escudo continuo. */
const DESCANSO = 0.16;
const HERIDO = 0.34;
const EN_SUELO = 0.4;
const LEVANTARSE = 0.55;
/** Respiro sin que le puedan dar: tras un golpe y al levantarse. */
const RESPIRO = { golpe: 0.55, caida: 0.7 };

/** El protagonista, de momento un muñeco. El origen del grupo está en los pies y mira hacia +Z. */
export class Jugador implements Luchador {
  readonly vidaMaxima = VIDA;
  vida = VIDA;
  estado: 'libre' | 'esquiva' | 'herido' | 'vuelo' | 'suelo' | 'levanta' = 'libre';
  /** Avisan de que ha dado contra el suelo (con qué velocidad) y de que esquiva. */
  alCaer?: (fuerza: number) => void;
  alEsquivar?: () => void;
  readonly grupo = new THREE.Group();
  enSuelo = true;
  /** Velocidad vertical; positiva hacia arriba. */
  subida = 0;
  private readonly muneco = new Muneco(0xb03a2e, true);
  /** Lo que se ve; se separa del grupo para suavizar los escalones. */
  private readonly modelo = new THREE.Group();
  private readonly velocidad = new THREE.Vector3();
  private readonly pedida = new THREE.Vector3();
  private sinSuelo = 0;
  private desdePulsacion = Infinity;
  /** Cuántos tajos ha empezado; cambia con cada uno. */
  ataques = 0;
  /** Enemigo al que van los golpes, si se ha fijado uno. */
  fijado?: Luchador;
  private actual?: Tajo;
  private desdeLanzar = Infinity;
  /** Tajos dados en este salto. */
  private aereos = 0;
  private indice = -1;
  private tiempo = 0;
  private desdeAtaque = Infinity;
  private desdeTajo = Infinity;
  private rumboTajo = 0;
  private impulso = 0;

  constructor(
    private readonly bloques: readonly Bloque[],
    private readonly enemigos: readonly Luchador[] = [],
  ) {
    this.modelo.add(this.muneco.grupo);
    this.grupo.add(this.modelo);
  }

  /** El tajo que está dando, si está dando alguno. */
  get tajo() {
    return this.actual;
  }

  /** La hoja hace daño en este momento. */
  get cortando() {
    const tajo = this.tajo;
    return tajo !== undefined && this.tiempo >= tajo.activo[0] && this.tiempo <= tajo.activo[1];
  }

  hoja(base: THREE.Vector3, punta: THREE.Vector3) {
    this.muneco.hoja(base, punta);
  }

  private ultimo = -1;
  private reloj = 0;
  private respiro = 0;
  private desdeEsquiva = Infinity;
  private descanso = 0;
  private brinco = false;
  private tumbado = 0;
  private boca: 1 | -1 = -1;
  private temblor = 0;

  get golpeable() {
    if (this.vida === 0 || this.respiro > 0) return false;
    if (this.estado === 'esquiva') return this.reloj < ESQUIVA.segura[0] || this.reloj > ESQUIVA.segura[1];
    return this.estado === 'libre' || this.estado === 'herido';
  }

  /** Vencido y ya tendido. */
  get vencido() {
    return this.vida === 0 && this.estado === 'suelo' && this.reloj > 0.7;
  }

  curar(cuanto: number) {
    if (this.vida > 0) this.vida = Math.min(VIDA, this.vida + cuanto);
  }

  golpear({ direccion, corte, empuje, dano, derriba }: Golpe) {
    this.vida = Math.max(0, this.vida - dano);
    const cae = derriba || this.vida === 0;
    if (this.tajo) this.soltar();
    this.ultimo = -1;
    this.desdeLanzar = Infinity;
    this.desdeAtaque = this.desdePulsacion = this.desdeEsquiva = Infinity;
    this.velocidad.copy(direccion).multiplyScalar(cae ? Math.max(empuje, 5) : empuje);
    this.temblor = 1;
    this.respiro = RESPIRO.golpe;
    const alReves = this.grupo.quaternion.clone().invert();
    const [hacia, filo] = [direccion.clone().applyQuaternion(alReves), corte.clone().applyQuaternion(alReves)];
    this.muneco.encajar(hacia.x * 0.6 + filo.x * 0.7, hacia.z * 0.8, filo.x, cae ? 0.7 : 0.9);
    this.pasar(cae ? 'vuelo' : 'herido');
    if (!cae) return;
    this.boca = hacia.z <= 0 ? -1 : 1;
    this.subida = 4.2;
    this.enSuelo = false;
  }

  /** Vuelve al centro, entero. */
  reiniciar() {
    this.grupo.position.set(0, 0, 0);
    this.grupo.rotation.y = Math.PI;
    this.modelo.position.y = 0;
    this.velocidad.set(0, 0, 0);
    this.vida = VIDA;
    this.subida = this.tumbado = 0;
    this.enSuelo = true;
    this.respiro = 1;
    this.desdeAtaque = this.desdePulsacion = this.desdeEsquiva = Infinity;
    this.pasar('libre');
  }

  /** Destello y vibración al recibir; con el tiempo real, también durante la pausa. */
  vibrar(dt: number) {
    this.temblor = Math.max(0, this.temblor - dt / 0.16);
    this.muneco.grupo.position.x = this.temblor > 0 ? (Math.random() - 0.5) * 0.07 * this.temblor : 0;
    this.muneco.destellar(this.temblor ** 2);
  }

  private pasar(estado: Jugador['estado']) {
    this.estado = estado;
    this.reloj = 0;
  }

  /** Lleva la esquiva, el aturdimiento y las caídas. */
  private seguirEstado(dt: number) {
    this.reloj += dt;
    this.respiro -= dt;
    this.descanso -= dt;
    this.desdeEsquiva = leerEsquiva() ? 0 : this.desdeEsquiva + dt;
    if (this.estado === 'libre' && this.enSuelo && this.descanso <= 0 && this.desdeEsquiva <= MARGEN_ESQUIVA) this.esquivar();
    else if (this.estado === 'esquiva' && (this.brinco ? this.enSuelo && this.reloj > 0.1 : this.reloj >= ESQUIVA.dura)) {
      this.descanso = DESCANSO;
      this.pasar('libre');
    } else if (this.estado === 'herido' && this.reloj >= HERIDO) this.pasar('libre');
    else if (this.estado === 'vuelo' && this.enSuelo) this.pasar('suelo');
    else if (this.estado === 'suelo' && this.vida > 0 && this.reloj >= EN_SUELO) this.pasar('levanta');
    else if (this.estado === 'levanta' && this.reloj >= LEVANTARSE) {
      this.respiro = RESPIRO.caida;
      this.pasar('libre');
    }
    if (this.estado === 'vuelo') this.tumbado = Math.min(1, this.tumbado + dt / 0.34);
    else if (this.estado === 'suelo') this.tumbado = Math.min(1, this.tumbado + dt / 0.15);
    else if (this.estado === 'levanta') this.tumbado = 1 - THREE.MathUtils.smoothstep(this.reloj / LEVANTARSE, 0, 0.8);
    else this.tumbado = 0;
  }

  /** Voltereta hacia donde se pide; si no se pide nada, brinco atrás. Corta el tajo que se esté dando. */
  private esquivar() {
    if (this.tajo) this.soltar();
    this.desdeEsquiva = Infinity;
    this.brinco = this.pedida.lengthSq() < 0.01;
    this.rumboTajo = this.brinco ? this.grupo.rotation.y : Math.atan2(this.pedida.x, this.pedida.z);
    if (this.brinco) {
      this.subida = BRINCO.subida;
      this.enSuelo = false;
      this.sinSuelo = Infinity;
    } else this.grupo.rotation.y = this.rumboTajo;
    this.pasar('esquiva');
    this.alEsquivar?.();
  }

  /** Empieza, encadena o termina los tajos. */
  private atacar(dt: number, quiereMoverse: boolean) {
    this.desdeAtaque = leerAtaque() ? 0 : this.desdeAtaque + dt;
    this.tiempo += dt;
    this.desdeTajo += dt;
    const tajo = this.tajo;
    this.desdeLanzar = leerLanzar() ? 0 : this.desdeLanzar + dt;
    if (this.enSuelo) this.aereos = 0;
    const libre = this.estado === 'libre';
    const pide = this.desdeAtaque <= MARGEN_ATAQUE && libre;
    // Mantener pulsado convierte el primer tajo en el que lanza hacia arriba.
    if (this.desdeLanzar <= MARGEN_ATAQUE && libre && this.enSuelo && tajo !== LANZAR && (!tajo || tajo === TAJOS[0] || this.tiempo >= tajo.encadena)) {
      this.empezar(LANZAR, -1);
      return;
    }
    const aereo = this.enElAireConTajo;
    if (!this.enSuelo && (!tajo || aereo)) {
      if (tajo && this.tiempo >= tajo.fin) this.soltar();
      else if (pide && this.aereos < AEREOS.length && (!tajo || this.tiempo >= tajo.encadena)) this.empezar(AEREOS[this.aereos], this.aereos++);
      return;
    }
    // Al tocar suelo se corta el tajo aéreo, menos el último, que acaba clavado.
    if (tajo && aereo && tajo !== AEREOS[2]) return this.soltar();
    if (tajo) {
      if (pide && this.tiempo >= tajo.encadena) this.seguirCombo(aereo ? 0 : (this.indice + 1) % TAJOS.length);
      else if (!this.enSuelo || this.tiempo >= tajo.fin || (quiereMoverse && this.tiempo >= tajo.encadena + 0.06)) this.soltar();
    } else if (pide) {
      this.seguirCombo(this.desdeTajo <= MARGEN_COMBO ? (this.ultimo + 1) % TAJOS.length : 0);
    }
  }

  private seguirCombo(indice: number) {
    this.empezar(TAJOS[indice], indice);
  }

  /** El tajo que está dando es de los aéreos. */
  private get enElAireConTajo() {
    return this.actual !== undefined && AEREOS.includes(this.actual);
  }

  private soltar() {
    this.ultimo = this.enElAireConTajo ? -1 : this.indice;
    this.indice = -1;
    this.actual = undefined;
    this.desdeTajo = 0;
  }

  private empezar(tajo: Tajo, indice: number) {
    this.actual = tajo;
    this.indice = indice;
    this.desdeLanzar = Infinity;
    this.tiempo = 0;
    this.desdeAtaque = Infinity;
    this.ataques++;
    const aqui = this.grupo.position;
    const { x, z } = this.pedida;
    const empuja = Math.hypot(x, z) > 0.1;
    this.rumboTajo = empuja ? Math.atan2(x, z) : this.grupo.rotation.y;
    let paso = PASO + 0.06 * this.velocidad.length();
    let mejor = ALCANCE;
    let altura: number | undefined;
    const margen = this.enSuelo ? 1.2 : ALTURA;
    // Si hay uno fijado y está a mano, va a por él; si no, a por el más cercano.
    const aMano = (e: Luchador) => e.golpeable && Math.hypot(e.grupo.position.x - aqui.x, e.grupo.position.z - aqui.z) < ALCANCE && Math.abs(e.grupo.position.y - aqui.y) <= margen;
    const fijado = this.fijado && aMano(this.fijado) ? this.fijado : undefined;
    for (const { golpeable, grupo } of fijado ? [fijado] : this.enemigos) {
      const [dx, dz] = [grupo.position.x - aqui.x, grupo.position.z - aqui.z];
      const lejos = Math.hypot(dx, dz);
      if (!golpeable || lejos >= mejor || Math.abs(grupo.position.y - aqui.y) > margen) continue;
      // Si se pide ir hacia otro lado, no se le lleva la contraria.
      if (!fijado && empuja && (dx * x + dz * z) / (lejos * Math.hypot(x, z) || 1) < -0.2) continue;
      mejor = lejos;
      this.rumboTajo = Math.atan2(dx, dz);
      paso = Math.max(0, lejos - (tajo === LANZAR ? DISTANCIA_LANZAR : DISTANCIA));
      altura = grupo.position.y - aqui.y;
    }
    this.impulso = Math.min(paso, PASO_MAXIMO) / tajo.impacto;
    // En el aire se queda flotando a la altura del enemigo.
    if (!this.enSuelo) this.subida = altura === undefined ? Math.max(this.subida * 0.4, 0.6) : THREE.MathUtils.clamp(altura / tajo.impacto, -5, 6);
  }

  actualizar(giroCamara: number, dt: number) {
    const { lado, frente, deprisa } = leerMovimiento();
    const sen = Math.sin(giroCamara);
    const cos = Math.cos(giroCamara);
    this.pedida
      .set(lado * cos - frente * sen, 0, -lado * sen - frente * cos)
      .clampLength(0, 1)
      .multiplyScalar(deprisa ? CORRER : ANDAR);
    this.seguirEstado(dt);
    this.atacar(dt, this.pedida.lengthSq() > 0);
    const libre = this.estado === 'libre';
    const tajo = this.tajo;
    // En el aire se puede corregir el rumbo, pero menos.
    if (tajo) {
      const v = this.tiempo < tajo.impacto ? this.impulso : 0;
      this.velocidad.set(Math.sin(this.rumboTajo) * v, 0, Math.cos(this.rumboTajo) * v);
    } else if (this.estado === 'esquiva') {
      const v = this.brinco ? -BRINCO.rapidez : ESQUIVA.rapidez * (1 - 0.55 * (this.reloj / ESQUIVA.dura) ** 2);
      this.velocidad.set(Math.sin(this.rumboTajo) * v, 0, Math.cos(this.rumboTajo) * v);
    } else if (!libre) {
      if (this.estado !== 'vuelo') this.velocidad.multiplyScalar(Math.exp(-6.5 * dt));
    } else this.velocidad.lerp(this.pedida, 1 - Math.exp((this.enSuelo ? -11 : -3.5) * dt));

    this.desdePulsacion = leerSalto() ? 0 : this.desdePulsacion + dt;
    const ocupado = tajo !== undefined && this.tiempo < tajo.activo[1];
    if (this.desdePulsacion <= MARGEN_PULSACION && this.sinSuelo <= MARGEN_BORDE && !ocupado && libre) {
      if (tajo) this.soltar();
      this.subida = SALTO;
      this.enSuelo = false;
      this.sinSuelo = this.desdePulsacion = Infinity;
    }

    const posicion = this.grupo.position;
    const [x, y, z] = posicion.toArray();
    desplazar(this.bloques, posicion, this.velocidad.x * dt, this.velocidad.z * dt, RADIO);
    if (!this.enSuelo) posicion.y = y; // En el aire no se suben escalones: se cae sobre ellos.
    const caia = this.subida;
    this.apoyar(y, dt);
    if (this.estado === 'vuelo' && this.enSuelo) this.alCaer?.(-caia);
    // Contra un muro no se avanza: que las piernas no corran en el sitio.
    if (dt > 0) this.velocidad.set((posicion.x - x) / dt, 0, (posicion.z - z) / dt).clampLength(0, PASO_MAXIMO / 0.15);

    let giro = 0;
    const cara = this.caraAlFijado();
    const vuela = this.estado === 'vuelo' && this.velocidad.lengthSq() > 0.1;
    if (this.tajo || vuela || (libre && (this.pedida.lengthSq() > 0 || cara))) {
      const rumbo = this.tajo ? this.rumboTajo : vuela ? Math.atan2(this.velocidad.x * this.boca, this.velocidad.z * this.boca) : cara ? cara.rumbo : Math.atan2(this.pedida.x, this.pedida.z);
      const actual = this.grupo.rotation.y;
      // Diferencia llevada a [-π, π] para girar siempre por el lado corto.
      const diferencia = Math.atan2(Math.sin(rumbo - actual), Math.cos(rumbo - actual));
      const vuelta = diferencia * (1 - Math.exp((this.tajo ? -28 : -14) * dt));
      this.grupo.rotation.y = actual + vuelta;
      if (dt > 0) giro = vuelta / dt;
    }
    // Empujado hacia atrás, los pasos van hacia atrás.
    const avance = this.velocidad.x * Math.sin(this.grupo.rotation.y) + this.velocidad.z * Math.cos(this.grupo.rotation.y);
    const derribado = this.estado === 'vuelo' || this.estado === 'suelo';
    this.muneco.animar(dt, {
      ...(derribado ? { rapidez: 0 } : this.estado === 'herido' ? { rapidez: avance } : cara && libre && !this.tajo ? pasos(this.velocidad.x, this.velocidad.z, this.grupo.rotation.y) : { rapidez: this.velocidad.length() }),
      enSuelo: this.enSuelo || derribado,
      subida: derribado ? 0 : this.subida,
      giro,
      tajo: this.tajo && { cual: this.tajo, tiempo: this.tiempo },
      tumbado: this.tumbado,
      boca: this.boca,
      agachar: this.estado === 'levanta' ? 0.4 * Math.sin(Math.PI * Math.min(1, this.reloj / LEVANTARSE)) : 0,
      volando: this.estado === 'vuelo',
      voltereta: this.estado === 'esquiva' && !this.brinco ? Math.min(1, this.reloj / ESQUIVA.dura) : 0,
    });
  }

  /** Rumbo hacia el enemigo fijado, si toca andar mirándolo: corriendo se mira hacia donde se corre. */
  private caraAlFijado() {
    if (!this.fijado || this.pedida.length() > ANDAR + 0.1) return undefined;
    const { x, z } = this.fijado.grupo.position;
    const [dx, dz] = [x - this.grupo.position.x, z - this.grupo.position.z];
    const lejos = Math.hypot(dx, dz);
    return lejos > CARA_A_CARA || lejos < 0.2 ? undefined : { rumbo: Math.atan2(dx, dz) };
  }

  /** Baja escalones andando; si el desnivel es mayor, o al saltar, vuela hasta caer. */
  private apoyar(alturaPrevia: number, dt: number) {
    const posicion = this.grupo.position;
    const suelo = alturaSuelo(this.bloques, posicion);
    if (this.enSuelo && posicion.y - suelo <= ESCALON) {
      posicion.y = suelo;
      this.subida = 0;
      this.modelo.position.y -= posicion.y - alturaPrevia;
    } else {
      this.enSuelo = false;
      const aereo = this.enElAireConTajo;
      if (aereo && this.actual === AEREOS[2]) this.subida = this.tiempo < this.actual.activo[0] ? 0.8 : PICADO;
      else if (aereo && this.tiempo >= this.actual!.impacto) this.subida = THREE.MathUtils.damp(this.subida, 0.2, 18, dt);
      else if (!aereo) this.subida -= GRAVEDAD * dt;
      posicion.y += this.subida * dt;
      if (this.subida <= 0 && posicion.y <= suelo) {
        this.modelo.position.y -= suelo - posicion.y;
        posicion.y = suelo;
        this.enSuelo = true;
      }
    }
    this.sinSuelo = this.enSuelo ? 0 : this.sinSuelo + dt;
    this.modelo.position.y = THREE.MathUtils.damp(this.modelo.position.y, 0, 16, dt);
  }
}
