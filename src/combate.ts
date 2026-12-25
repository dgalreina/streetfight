import * as THREE from 'three/webgpu';
import { seVen } from './calle';
import type { Disparos } from './disparos';
import type { Efectos, Estela } from './efectos';
import type { Enemigo } from './enemigo';
import type { Estilo } from './estilo';
import type { Jugador } from './jugador';
import { radioOnda } from './fuego';
import type { Suceso } from './piques';
import { vibrarMando } from './entrada';
import * as sonido from './sonido';
import { DISPARO, REMATE, type Tajo } from './tajos';

export interface Golpe {
  /** Hacia dónde sale empujado; horizontal y de largo 1. */
  direccion: THREE.Vector3;
  /** Hacia dónde iba la hoja; horizontal, de largo 1 como mucho. */
  corte: THREE.Vector3;
  empuje: number;
  dano: number;
  derriba: boolean;
  aparta?: boolean;
  vertical?: number;
  lanza?: boolean;
  /** No lo ha visto venir: ni el escudo le vale. */
  sorpresa?: boolean;
}

/** Lo que tienen en común el jugador y los enemigos. */
export interface Luchador {
  readonly grupo: THREE.Group;
  readonly vida: number;
  /** Sabe dónde está el jugador. */
  readonly sabe?: boolean;
  /** Por cuánto se multiplica el daño que hace. */
  readonly fuerza?: number;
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
  /** Está de espaldas y sin enterarse de nada: se le puede rematar desde ahí. */
  aTiro?(desde: THREE.Vector3): boolean;
  /** Lo agarran por detrás; lo llevan a ese sitio; y lo sueltan. */
  sujetar?(): void;
  colgar?(x: number, z: number, giro: number): void;
  soltarse?(): void;
  /** Tiene un escudo por delante. */
  readonly cubierto?: boolean;
  /** Dice si lo ha parado con el escudo, o si el golpe se lo ha apartado: en los dos casos, sin daño. */
  golpear(golpe: Golpe): 'parado' | 'abierto' | undefined;
}

/** El primer tajo a quien no sabe que estás ahí: por cuánto se multiplica, y puntos de estilo. */
const SORPRESA = { dano: 3, puntos: 120 };

/** El salto del Patrón: si se está saltando más alto que esto, no da. */
const ESTAMPIDA = { dano: 28, empuje: 8, alto: 0.45, temblor: 0.3 };

/** El remate por la espalda: puntos de estilo. */
const REMATADO = 160;

/** El cuerpo, para los golpes: una cápsula de pie. */
const DE_PIE = { bajo: 0.3, alto: 1.62, radio: 0.21 };
/** Un pie es más gordo que una hoja: se le da este margen. */
const PIE = 0.1;
const EN_EL_AIRE = { bajo: 0.35, alto: 1.3, radio: 0.4 };
/** Trozos en que se reparte el recorrido de la hoja entre dos imágenes. */
const TROZOS = 10;
/** Vida que recupera el jugador al vencer a un enemigo. */
const PREMIO = 4;
/** Esquiva perfecta: a qué distancia vale (de un enemigo o de un disparo), cuánto dura la cámara lenta, puntos de estilo que da y lo que le quita de guardia al Patrón. */
const PERFECTA = { distancia: 3.4, disparo: 2.4, dura: 1.2, puntos: 80, guardia: 45 };
/** Bola de fuego: daño sin cargar y cargada del todo, y qué parte llega a los de alrededor. Cargada, lanza hacia arriba. */
const FUEGO = { dano: [14, 44], onda: 0.6, sube: 7.4 };
/** Disparo devuelto a quien lo lanzó. */
const DEVUELTO = { dano: 40, puntos: 40 };
/** Puntos de estilo por apartar un escudo. */
const APARTAR = 20;
/** Un tajo al aire cuenta como fallo si había alguien a menos de estos metros; la nota desde la que impresiona. */
const AL_ALCANCE = 4;
const IMPRESIONA = 4;
/** Puntos de estilo por vencer a uno. */
const VENCER = 25;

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
  private cortaba = false;
  private anterior?: Tajo;

  constructor(
    readonly dueno: Luchador,
    private readonly rivales: readonly Luchador[],
    private readonly estela: Estela,
  ) {
    dueno.hoja(this.base, this.punta);
  }

  /** Llama a `alTocar` una sola vez por rival y tajo, y a `alFallar` si acaba sin tocar a nadie. */
  actualizar(dt: number, alEmpezar: () => void, alTocar: (rival: Luchador, punto: THREE.Vector3) => void, alFallar?: () => void) {
    const otro = this.dueno.ataques !== this.ataque;
    if (this.cortaba && (otro || !this.dueno.cortando)) {
      this.cortaba = false;
      if (!this.tocados.size) alFallar?.();
    }
    this.basePrevia.copy(this.base);
    this.puntaPrevia.copy(this.punta);
    this.dueno.hoja(this.base, this.punta);
    if (otro) {
      this.ataque = this.dueno.ataques;
      this.tocados.clear();
      // La hoja puede haber cambiado de sitio de golpe (de la espada al pie): no hay camino que recorrer.
      this.basePrevia.copy(this.base);
      this.puntaPrevia.copy(this.punta);
      if (this.dueno.tajo !== this.anterior) this.estela.cortar();
      this.anterior = this.dueno.tajo;
      alEmpezar();
    }
    const corta = this.dueno.cortando;
    this.estela.actualizar(corta, this.base, this.punta, dt);
    if (!corta || dt === 0) return;
    this.cortaba = true;
    for (const rival of this.rivales) {
      if (!rival.golpeable || this.tocados.has(rival)) continue;
      const punto = this.tocar(rival.grupo.position, rival.enElAire ? EN_EL_AIRE : DE_PIE, rival.grupo.scale.y);
      if (!punto) continue;
      this.tocados.add(rival);
      alTocar(rival, punto);
    }
  }

  /** Recorre el camino de la hoja desde la imagen anterior: así no se salta a nadie aunque vaya muy rápida. */
  private tocar({ x, y, z }: THREE.Vector3, cuerpo: typeof DE_PIE, talla: number) {
    const abajo = new THREE.Vector3(x, y + cuerpo.bajo * talla, z);
    const arriba = new THREE.Vector3(x, y + cuerpo.alto * talla, z);
    const radio = cuerpo.radio * talla + (this.dueno.tajo?.pierna || this.dueno.tajo?.pivote ? PIE : 0);
    const [p, q, punto] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 1; i <= TROZOS; i++) {
      p.lerpVectors(this.basePrevia, this.base, i / TROZOS);
      q.lerpVectors(this.puntaPrevia, this.punta, i / TROZOS);
      if (separacion(p, q, abajo, arriba, punto) <= radio) return punto;
    }
    return undefined;
  }
}

/** Sigue todas las espadas y reparte los golpes. */
export class Combate {
  /** Segundos que le quedan al juego congelado por el último impacto. */
  pausa = 0;
  /** Segundos de cámara lenta que les quedan a los enemigos. */
  lento = 0;
  /** Avisa de una esquiva perfecta. */
  alEsquivarPerfecto?: () => void;
  /** Pilla a uno por sorpresa. */
  alSorprender?: () => void;
  /** Le han dado a un enemigo: ya sabe dónde está el jugador. */
  alTocar?: (quien: Enemigo) => void;
  /** Avisa de lo que da que hablar; `quien` es el enemigo al que le ha pasado. */
  alPasar?: (suceso: Suceso, quien?: Enemigo) => void;
  /** El jugador empieza un movimiento. */
  alAtacar?: (tajo: Tajo) => void;
  private movimiento = 0;
  private empezado = 0;
  private readonly delJugador: Filo;
  private readonly deEnemigos: Filo[];

  constructor(
    private readonly jugador: Jugador,
    private readonly enemigos: readonly Enemigo[],
    private readonly efectos: Efectos,
    private readonly estilo: Estilo,
    disparos: Disparos,
  ) {
    this.delJugador = new Filo(jugador, enemigos, efectos.nuevaEstela(0.55, 0.8, 1.1));
    this.deEnemigos = enemigos.map((e) => new Filo(e, [jugador], efectos.nuevaEstela(1.2, 0.35, 0.2)));
    enemigos.forEach((enemigo, i) => {
      enemigo.alCaer = sonido.caida;
      enemigo.alAvisar = () => {
        const { base, punta } = this.deEnemigos[i];
        efectos.avisar(enemigo.clase === 'tirador' ? base : punta);
        sonido.aviso();
      };
      enemigo.alCortar = sonido.tajo;
      enemigo.alDisparar = (sitio) => {
        disparos.lanzar(enemigo, sitio);
        sonido.disparo();
      };
    });
    jugador.alRematar = (rival) => {
      const quien = rival as Enemigo;
      quien.rematar();
      const { x, y, z } = quien.grupo.position;
      const rumbo = new THREE.Vector3(Math.sin(quien.grupo.rotation.y), 0, Math.cos(quien.grupo.rotation.y));
      efectos.impacto(new THREE.Vector3(x, y + 1.1, z), rumbo, false);
      efectos.temblar(REMATE.temblor);
      this.pausa = REMATE.pausa;
      sonido.remate();
      estilo.sumar(REMATADO);
      if (quien.vida > 0) this.alTocar?.(quien); // El que aguanta se entera, claro.
      this.premiar(quien);
    };
    jugador.alCaer = sonido.caida;
    jugador.alDobleSalto = sonido.esquiva;
    jugador.alEsquivar = () => {
      sonido.esquiva();
      if (this.lento > 0 || !(disparos.amenaza(jugador.grupo.position, PERFECTA.disparo) || enemigos.some((e) => e.amenaza(jugador.grupo.position, PERFECTA.distancia)))) return;
      for (const e of enemigos) if (e.amenaza(jugador.grupo.position, PERFECTA.distancia)) e.desequilibrar(PERFECTA.guardia);
      this.lento = PERFECTA.dura;
      estilo.sumar(PERFECTA.puntos);
      sonido.perfecta();
      this.alEsquivarPerfecto?.();
    };
    estilo.alSubir = (nota) => {
      sonido.subir(nota);
      if (nota >= IMPRESIONA) this.alPasar?.('combo');
    };
    estilo.alRepetir = () => this.alPasar?.('repite');
    disparos.alDar = (sitio, rumbo, fuerza, dueno) => {
      const { dano, empuje, pausa, temblor } = DISPARO;
      const direccion = rumbo.clone().setY(0).normalize();
      jugador.golpear({ direccion, corte: direccion, empuje, dano: Math.round(dano * fuerza), derriba: false });
      this.efectos.impacto(sitio, rumbo, false);
      this.efectos.temblar(temblor);
      this.pausa = pausa;
      this.lamentar(false, dueno);
    };
    disparos.alDevolver = (sitio) => {
      this.efectos.impacto(sitio, new THREE.Vector3(0, 1, 0), false);
      this.pausa = 0.06;
      estilo.sumar(DEVUELTO.puntos);
      sonido.devuelve();
    };
    disparos.alVolver = (sitio, rumbo, tocado) => {
      const direccion = rumbo.clone().setY(0).normalize();
      const respuesta = tocado.golpear({ direccion, corte: direccion, empuje: 5, dano: DEVUELTO.dano, derriba: true });
      this.efectos.impacto(sitio, rumbo, true);
      if (respuesta) return this.parar(respuesta);
      this.pausa = 0.08;
      sonido.impacto(true);
      estilo.golpe('devuelto', DEVUELTO.dano, true);
      this.premiar(tocado);
    };
  }

  /** `dt` es el tiempo del jugador, y `dtEnemigos`, el suyo. */
  actualizar(dt: number, dtEnemigos: number) {
    const mio = this.delJugador;
    mio.actualizar(dt, () => {
      const { tajo, movimientos } = this.jugador;
      if (tajo !== REMATE) sonido.tajo(tajo?.derriba ?? false);
      if (tajo && movimientos !== this.empezado) this.alAtacar?.(tajo);
      this.empezado = movimientos;
    }, (rival, punto) => {
      const fuerte = this.impactar(mio, rival, punto);
      if (fuerte === undefined) return;
      sonido.impacto(fuerte);
      const { nombre, dano } = this.jugador.tajo!;
      this.estilo.golpe(nombre, dano, this.movimiento !== this.jugador.movimientos);
      this.movimiento = this.jugador.movimientos;
      this.premiar(rival);
    }, () => {
      const { x, z } = this.jugador.grupo.position;
      const cerca = this.enemigos.some(({ vida, grupo: { position: p } }) => vida > 0 && Math.hypot(p.x - x, p.z - z) < AL_ALCANCE);
      if (cerca && this.jugador.vida > 0) this.alPasar?.('falla');
    });
    for (const filo of this.deEnemigos) {
      filo.actualizar(dtEnemigos, () => {}, (rival, punto) => {
        this.lamentar(this.impactar(filo, rival, punto) ?? false, filo.dueno as Enemigo);
      });
    }
  }

  /** El Patrón cae del salto y revienta el suelo: da a quien tenga los pies en él y esté dentro del círculo. */
  estampar(quien: Enemigo, sitio: THREE.Vector3, radio: number) {
    const { position } = this.jugador.grupo;
    const direccion = position.clone().sub(sitio).setY(0);
    const cerca = Math.max(0, 1 - direccion.length() / 14);
    this.efectos.impacto(sitio.clone().setY(sitio.y + 0.15), new THREE.Vector3(0, 1, 0), true);
    this.efectos.temblar(ESTAMPIDA.temblor * cerca);
    sonido.estampida(cerca);
    if (direccion.length() > radio || Math.abs(position.y - sitio.y) > ESTAMPIDA.alto || !this.jugador.golpeable) return;
    if (direccion.lengthSq() < 1e-4) direccion.set(0, 0, 1);
    direccion.normalize();
    this.jugador.golpear({ direccion, corte: direccion, empuje: ESTAMPIDA.empuje, dano: Math.round(ESTAMPIDA.dano * quien.fuerza), derriba: true });
    this.pausa = 0.1;
    this.lamentar(true, quien);
  }

  /** Le han dado al jugador. */
  private lamentar(fuerte: boolean, quien?: Enemigo) {
    sonido.herida(fuerte);
    vibrarMando(fuerte ? 1 : 0.75, fuerte ? 380 : 220);
    this.efectos.herir();
    this.estilo.recibir();
    this.lento = 0;
    this.alPasar?.('acierta', quien);
  }

  /** El golpe ha dado en el escudo. */
  private parar(respuesta: 'parado' | 'abierto') {
    const abierto = respuesta === 'abierto';
    this.pausa = abierto ? 0.11 : 0.05;
    this.efectos.temblar(abierto ? 0.07 : 0.02);
    sonido.escudo(abierto);
    if (abierto) this.estilo.sumar(APARTAR);
  }

  private premiar(rival: Luchador) {
    if (rival.vida > 0) return this.alPasar?.('duele', rival as Enemigo);
    this.alPasar?.('compi', rival as Enemigo);
    this.estilo.sumar(VENCER);
    this.jugador.curar(PREMIO);
  }

  /** Estalla una bola de fuego: da de lleno a `tocado` y algo menos a los que estén cerca. */
  estallar(sitio: THREE.Vector3, rumbo: THREE.Vector3, carga: number, tocado?: Luchador) {
    const llena = carga === 1;
    const lleno = Math.round(THREE.MathUtils.lerp(FUEGO.dano[0], FUEGO.dano[1], carga));
    const centro = new THREE.Vector3();
    let nuevo = true;
    let toca = false;
    let muere = false;
    for (const rival of this.enemigos) {
      if (!rival.golpeable) continue;
      centro.copy(rival.grupo.position).y += 0.9;
      if (rival !== tocado && (centro.distanceTo(sitio) > radioOnda(carga) || !seVen(centro, sitio))) continue;
      toca = true;
      this.alTocar?.(rival);
      const direccion = (rival === tocado ? rumbo.clone() : centro.clone().sub(sitio)).setY(0);
      if (direccion.lengthSq() < 1e-6) direccion.set(0, 0, 1);
      direccion.normalize();
      const dano = rival === tocado ? lleno : Math.round(lleno * FUEGO.onda);
      const respuesta = rival.golpear({ direccion, corte: direccion, empuje: llena ? 1.6 : 3 + 3 * carga, dano, derriba: llena, vertical: llena ? FUEGO.sube : undefined, lanza: llena });
      if (respuesta) {
        this.parar(respuesta);
        continue;
      }
      this.estilo.golpe('fuego', dano, nuevo);
      nuevo = false;
      muere ||= rival.vida === 0;
      this.premiar(rival);
    }
    if (!nuevo) this.pausa = muere ? 0.16 : 0.05 + 0.07 * carga;
    this.efectos.impacto(sitio, rumbo.clone().negate(), carga > 0.5);
    this.efectos.temblar(0.04 + 0.1 * carga);
    sonido.fuegoEstalla(carga);
    if (!toca) this.alPasar?.('fallafuego');
  }

  /** Da el golpe, con su pausa, sus chispas y su temblor. Dice si ha sido de los fuertes; nada, si lo ha parado un escudo. */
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
    const enemigo = dueno === this.jugador ? (rival as Enemigo) : undefined;
    const sorpresa = enemigo?.desprevenido ?? false;
    const dano = Math.round(tajo.dano * (dueno.fuerza ?? 1) * (sorpresa ? SORPRESA.dano : 1));
    const respuesta = rival.golpear({ direccion, corte, empuje: tajo.empuje, dano, derriba: tajo.derriba, aparta: tajo.aparta, vertical: tajo.vertical, lanza: tajo.lanza, sorpresa });
    if (enemigo) this.alTocar?.(enemigo);
    if (respuesta) {
      this.efectos.impacto(punto, direccion.negate(), respuesta === 'abierto');
      this.parar(respuesta);
      return undefined;
    }

    if (sorpresa) {
      this.estilo.sumar(SORPRESA.puntos);
      this.alSorprender?.();
    }
    const mortal = rival.vida === 0;
    const fuerte = tajo.derriba || mortal || sorpresa;
    this.pausa = mortal || sorpresa ? 0.16 : tajo.pausa;
    this.efectos.impacto(punto, chispas, fuerte);
    this.efectos.temblar(mortal ? 0.13 : tajo.temblor);
    return fuerte;
  }
}
