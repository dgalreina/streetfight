import * as THREE from 'three/webgpu';
import { seVen } from './calle';
import type { Disparos } from './disparos';
import type { Rompibles } from './ciudad/rompibles';
import { Choque } from './choque';
import type { TOMAS } from './camara';
import type { Efectos } from './efectos';
import type { Estela } from './estelas';
import type { Enemigo } from './enemigo';
import type { Estilo } from './estilo';
import type { Jugador } from './jugador';
import { Latigadora } from './latigadora';
import { Patrullero } from './patrulla';
import { radioOnda } from './fuego';
import type { Suceso } from './solista';
import type { Sofi } from './sofi';
import { vibrarMando } from './entrada';
import * as sonido from './sonido';
import { DISPARO, lucimiento, PICADO, REMATE, REMATE_DE_COMBO, REVIENTA, type Tajo } from './tajos';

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
  /** No lo para una guardia. */
  rompe?: boolean;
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
  /** Aún se está alzando sobre la espada: no deja luz, que se quedaría colgada en el aire durante la pausa del golpe. */
  readonly alzandose?: boolean;
  /** Dónde está rozando la hoja una pared o una caja. */
  readonly roce?: THREE.Vector3;
  /** Cuántos tajos ha empezado. */
  readonly ataques: number;
  hoja(base: THREE.Vector3, punta: THREE.Vector3): void;
  /** Por dónde corta: como `hoja`, que es lo que se ve, pero sin apartarse de los cuerpos. */
  filo(base: THREE.Vector3, punta: THREE.Vector3): void;
  /** Si lo que lleva es un látigo suelto, por dónde va: entonces corta todo él. */
  readonly cuerda?: readonly THREE.Vector3[];
  /** Lo gordo que cuenta lo que lleva, además del cuerpo del otro. */
  readonly margen?: number;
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
/** Qué parte del camino de la empuñadura al cuerpo cuenta como hoja. */
const BRAZO = 0.7;
/** El escudo va por delante del cuerpo: de frente, la hoja lo toca antes. */
const ESCUDO = 0.5;
const EN_EL_AIRE = { bajo: 0.35, alto: 0.95, radio: 0.36 };
/** Trozos en que se reparte el recorrido de la hoja entre dos imágenes. */
const TROZOS = 10;
/** Con el látigo: de cuántos en cuántos nudos se mira, y en cuántos trozos se reparte su camino entre dos imágenes. */
const TRAMO = 2;
const VECES = 6;
/** Vida que recupera el jugador al vencer a un enemigo. */
const PREMIO = 4;
/**
 * Esquiva perfecta: a qué distancia vale (de un enemigo o de un disparo); los segundos reales que los demás siguen lentos, que son los que hay
 * para pegarle; los que se queda con la guardia baja, en su tiempo, que va a LENTITUD; y puntos de estilo que da.
 */
const PERFECTA = { distancia: 3.4, disparo: 2.4, dura: 2.6, vendida: 0.75, puntos: 80 };
/** Bola de fuego: daño sin cargar y cargada del todo, y qué parte llega a los de alrededor. Cargada, lanza hacia arriba. */
const FUEGO = { dano: [14, 44], onda: 0.6, sube: 7.4 };
/** Disparo devuelto a quien lo lanzó. */
const DEVUELTO = { dano: 40, puntos: 40 };
/** Puntos de estilo por apartar un escudo. */
const APARTAR = 20;
/** Un tajo al aire cuenta como fallo si había alguien a menos de estos metros; la nota desde la que impresiona. */
const AL_ALCANCE = 4;
const IMPRESIONA = 4;
/** Ganar un choque de espadas: puntos de estilo, si solo lo para y si le gana empujando. */
const CHOCADO = [60, 110];
/** Los segundos que dura a cámara lenta el golpe que acaba la pelea: ni habla ella ni empieza a deshacerse hasta que pasan. */
export const GOLPE_FINAL = 1.4;
/** De ese tiempo, lo que dura el primer plano, encima del impacto: casi parado del todo. */
export const IMPACTO_FINAL = 0.45;
/** A qué velocidad va todo en los momentos grandes, y cuántos segundos. */
const DESPACIO = { golpazo: [0.3, 0.2], parada: [0.25, 0.24], ganado: [0.3, 0.3], ultimo: [0.13, GOLPE_FINAL], perfecta: [0.3, 0.55] } as const;
/** Tras una esquiva perfecta, o mientras otros empujan, los enemigos van así de lentos. */
const LENTITUD = 0.22;
/** Puntos de estilo por cada mordisco de Sofi en la cara. */
const MORDISCO = 10;
/** Puntos de estilo por vencer a uno. */
const VENCER = 25;

/** Al romper algo de la calle: lo que se para el golpe, los puntos, hasta dónde rompe la voltereta y con qué fuerza salta en cada caso. */
const DESTROZO = { pausa: 0.035, puntos: 5, voltereta: 0.45, flojo: 0.85, fuerte: 1.35 };

const { clamp } = THREE.MathUtils;
const ARRIBA = new THREE.Vector3(0, 0.6, 0);

/** Distancia entre los segmentos p-q y a-b; deja en `punto` el sitio más cercano de p-q. */
export function separacion(p: THREE.Vector3, q: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, punto: THREE.Vector3) {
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
  /** Lo que se ve de la hoja; `base` y `punta` son por donde corta. */
  private readonly vista = [new THREE.Vector3(), new THREE.Vector3()] as const;
  /** Por dónde iba el látigo, si lo que lleva es eso. */
  private cuerdaPrevia?: THREE.Vector3[];
  private readonly tocados = new Set<Luchador>();
  private ataque = 0;
  private cortaba = false;

  constructor(
    readonly dueno: Luchador,
    private readonly rivales: readonly Luchador[],
    private readonly estela?: Estela,
  ) {
    dueno.filo(this.base, this.punta);
  }

  /** Borra la estela que llevara. */
  limpiar() {
    this.estela?.borrar();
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
    this.dueno.filo(this.base, this.punta);
    this.dueno.hoja(...this.vista);
    if (otro) {
      this.ataque = this.dueno.ataques;
      this.tocados.clear();
      // La hoja puede haber cambiado de sitio de golpe (de la espada al pie): no hay camino que recorrer.
      this.basePrevia.copy(this.base);
      this.puntaPrevia.copy(this.punta);
      alEmpezar();
    }
    const { cuerda, cortando: corta } = this.dueno;
    this.estela?.actualizar(corta && !this.dueno.alzandose, ...this.vista, dt);
    if (!corta || dt === 0) return void (this.cuerdaPrevia = cuerda?.map((p) => p.clone()));
    this.cortaba = true;
    for (const rival of this.rivales) {
      if (!rival.golpeable || this.tocados.has(rival)) continue;
      const punto = this.tocar(rival.grupo.position, rival.enElAire ? EN_EL_AIRE : rival.cubierto && !this.dueno.tajo?.pierna && this.deFrente(rival) ? { ...DE_PIE, radio: ESCUDO } : DE_PIE, rival.grupo.scale.y);
      if (!punto) continue;
      this.tocados.add(rival);
      alTocar(rival, punto);
    }
    this.cuerdaPrevia = cuerda?.map((p) => p.clone());
  }

  private deFrente({ grupo: { position: p, rotation } }: Luchador) {
    const { x, z } = this.dueno.grupo.position;
    return (x - p.x) * Math.sin(rotation.y) + (z - p.z) * Math.cos(rotation.y) > 0.3 * Math.hypot(x - p.x, z - p.z);
  }

  /** La primera vez que la hoja da en una pared o una caja en este tajo. */
  chocar() {
    const { roce, cortando, ataques } = this.dueno;
    if (!roce || !cortando || this.rozado === ataques) return undefined;
    this.rozado = ataques;
    return roce;
  }

  private rozado = -1;

  /** La hoja pasa ahora por algo de pie de ese alto y ese radio. */
  pasaPor(sitio: THREE.Vector3, alto: number, radio: number) {
    return this.dueno.cortando && this.tocar(sitio, { bajo: 0, alto: alto + 0.3, radio }, 1) !== undefined;
  }

  /** Recorre el camino de la hoja desde la imagen anterior: así no se salta a nadie aunque vaya muy rápida. */
  private tocar({ x, y, z }: THREE.Vector3, cuerpo: typeof DE_PIE, talla: number) {
    const abajo = new THREE.Vector3(x, y + cuerpo.bajo * talla, z);
    const arriba = new THREE.Vector3(x, y + cuerpo.alto * talla, z);
    const radio = cuerpo.radio * talla + (this.dueno.tajo?.pierna || this.dueno.tajo?.pivote ? PIE : 0) + (this.dueno.margen ?? 0);
    const [p, q, punto] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const { cuerda } = this.dueno;
    if (cuerda) return this.azotar(cuerda, abajo, arriba, radio);
    // Muy pegados, la hoja pasa por detrás del otro: cuenta también el brazo que la lleva.
    const { x: dx, z: dz } = this.dueno.grupo.position;
    const deBrazo = this.dueno.tajo?.pierna || this.dueno.tajo?.pivote ? 0 : BRAZO;
    for (let i = 1; i <= TROZOS; i++) {
      p.lerpVectors(this.basePrevia, this.base, i / TROZOS);
      q.lerpVectors(this.puntaPrevia, this.punta, i / TROZOS);
      p.x += (dx - p.x) * deBrazo;
      p.z += (dz - p.z) * deBrazo;
      if (separacion(p, q, abajo, arriba, punto) > radio) continue;
      // El destello sale donde se ve ahora la hoja, no por donde pasó.
      if (separacion(...this.vista, abajo, arriba, p) <= radio + 0.25) punto.copy(p);
      return punto;
    }
    return undefined;
  }

  /** Lo mismo, con el látigo entero: tramo a tramo. */
  private azotar(cuerda: readonly THREE.Vector3[], abajo: THREE.Vector3, arriba: THREE.Vector3, radio: number) {
    const antes = this.cuerdaPrevia ?? cuerda;
    const [p, q, punto] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 1; i <= VECES; i++)
      for (let j = 0; j + TRAMO < cuerda.length; j += TRAMO) {
        p.lerpVectors(antes[j], cuerda[j], i / VECES);
        q.lerpVectors(antes[j + TRAMO], cuerda[j + TRAMO], i / VECES);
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
  /** Lo despacio que va todo, y lo que le queda. */
  private despacio = { cuanto: 1, queda: 0 };
  private golpazo = 0;
  readonly choque: Choque;
  /** Pide un plano corto a la cámara; `quien` es el otro que tiene que salir. */
  alEnfocar?: (cual: keyof typeof TOMAS, quien?: Luchador) => void;
  alChocar?: (largo: boolean) => void;
  alAcabarChoque?: (gana: boolean, largo: boolean) => void;
  /** Avisa de una esquiva perfecta. */
  alEsquivarPerfecto?: (sigue: THREE.Vector3, dura: number) => void;
  /** Pilla a uno por sorpresa. */
  alSorprender?: (quien: Enemigo) => void;
  /** Le han dado a un enemigo: ya sabe dónde está el jugador. */
  alTocar?: (quien: Enemigo) => void;
  /** Avisa de lo que da que hablar; `quien` es el enemigo al que le ha pasado. */
  alPasar?: (suceso: Suceso, quien?: Enemigo) => void;
  /** El jugador empieza un movimiento. */
  alAtacar?: (tajo: Tajo) => void;
  /** Sofi, a quien también le pueden dar; y avisa de que ha mordido a uno. */
  mascota?: Sofi;
  /** Lo que se rompe de la calle, si lo hay. */
  rompibles?: Rompibles;
  alMorder?: (quien: Enemigo) => void;
  private movimiento = 0;
  private empezado = 0;
  private readonly miEstela: Estela;
  private readonly delJugador: Filo;
  private readonly deEnemigos: Filo[];

  constructor(
    private readonly jugador: Jugador,
    private readonly enemigos: readonly Enemigo[],
    private readonly efectos: Efectos,
    private readonly estilo: Estilo,
    disparos: Disparos,
  ) {
    this.miEstela = efectos.nuevaEstela();
    this.delJugador = new Filo(jugador, enemigos, this.miEstela);
    this.deEnemigos = enemigos.map((e) => new Filo(e, [jugador], e instanceof Latigadora || e instanceof Patrullero ? undefined : efectos.nuevaEstela()));
    enemigos.forEach((enemigo) => {
      enemigo.alCaer = sonido.caida;
      enemigo.alCortar = sonido.tajo;
      enemigo.alDisparar = (sitio) => {
        disparos.lanzar(enemigo, sitio);
        sonido.disparo();
      };
    });
    this.choque = this.prepararChoque();
    jugador.alAgarrar = (rival) => this.alEnfocar?.('remate', rival);
    jugador.alClavar = (sitio) => this.reventar(sitio);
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
      const vendidos = enemigos.filter((e) => e.amenaza(jugador.grupo.position, PERFECTA.distancia));
      for (const e of vendidos) e.venderse(PERFECTA.vendida);
      this.lento = PERFECTA.dura;
      estilo.sumar(PERFECTA.puntos);
      sonido.perfecta();
      // El primer instante también él va despacio, con la cámara encima; luego recupera y a pegarle.
      this.frenar('perfecta');
      const otro = vendidos[0] ?? this.masCercano();
      this.alEnfocar?.('perfecta', otro);
      this.alEsquivarPerfecto?.((otro ?? jugador).grupo.position, PERFECTA.dura);
    };
    estilo.alSubir = (nota) => {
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

  /** Reparte el tiempo real: lo que pasa para el jugador y lo que pasa para los enemigos. */
  tiempos(dt: number) {
    const paso = Math.max(0, dt - this.pausa) * (this.despacio.queda > 0 ? this.despacio.cuanto * (this.despacio.queda > GOLPE_FINAL - IMPACTO_FINAL ? 0.35 : 1) : 1);
    this.pausa = Math.max(0, this.pausa - dt);
    this.lento = Math.max(0, this.lento - dt);
    this.despacio.queda = Math.max(0, this.despacio.queda - dt);
    return { paso, pasoEnemigos: this.lento > 0 || this.choque.rival ? paso * LENTITUD : paso };
  }

  private frenar(cual: keyof typeof DESPACIO) {
    const [cuanto, queda] = DESPACIO[cual];
    if (queda > this.despacio.queda) this.despacio = { cuanto, queda };
  }

  /** A qué velocidad van las chispas: en los momentos grandes, también más despacio, aunque no tanto. */
  get ritmo() {
    // En el golpe final saltan de golpe y se quedan colgadas en el aire.
    if (this.despacio.cuanto === DESPACIO.ultimo[0] && this.despacio.queda > 0) return this.despacio.queda > GOLPE_FINAL - 0.09 ? 1 : 0.14;
    return this.despacio.queda > 0 ? Math.max(0.35, this.despacio.cuanto) : 1;
  }

  reiniciar() {
    this.choque.soltar();
    this.pausa = this.lento = this.despacio.queda = 0;
  }

  private masCercano() {
    const { position } = this.jugador.grupo;
    let elegido: Enemigo | undefined;
    for (const e of this.enemigos) if (e.vida > 0 && (!elegido || e.grupo.position.distanceTo(position) < elegido.grupo.position.distanceTo(position))) elegido = e;
    return elegido;
  }

  private prepararChoque() {
    const choque = new Choque(this.jugador);
    choque.alEmpezar = (rival, sitio, largo) => {
      for (const filo of [this.delJugador, ...this.deEnemigos]) if (filo.dueno === this.jugador || filo.dueno === rival) filo.limpiar();
      this.efectos.chocar(sitio, ARRIBA);
      this.efectos.temblar(0.1);
      this.pausa = 0.1;
      sonido.choque(largo);
      this.alEnfocar?.(largo ? 'choque' : 'parada', rival);
      this.alTocar?.(rival);
      this.alChocar?.(largo);
    };
    choque.alRozar = (sitio, fuerza) => {
      this.efectos.raspar(sitio, fuerza, choque.fuerza > 0.5 ? 1 : -1);
      if (!choque.largo) return;
      this.efectos.temblar(0.012);
      sonido.roce();
    };
    choque.alAcabar = (rival, sitio, gana, largo) => {
      if (gana) {
        this.estilo.sumar(CHOCADO[largo ? 1 : 0]);
        this.efectos.impacto(sitio, ARRIBA, true, largo ? 1 : 0.6);
        this.efectos.temblar(largo ? 0.12 : 0.06);
        this.frenar(largo ? 'ganado' : 'parada');
        if (largo) sonido.choque(false);
      } else {
        this.efectos.impacto(sitio, ARRIBA, true, 0.4);
        this.efectos.temblar(0.09);
        this.pausa = 0.08;
        this.lamentar(true, rival);
      }
      this.alAcabarChoque?.(gana, largo);
    };
    return choque;
  }

  /** Cae en picado con la espada por delante y revienta el suelo: da también a los de alrededor. */
  private reventar(sitio: THREE.Vector3) {
    this.efectos.onda(sitio, REVIENTA.radio);
    this.efectos.impacto(sitio.clone().setY(sitio.y + 0.1), ARRIBA, true, 1);
    this.efectos.temblar(0.14);
    sonido.estampida(0.8);
    this.rompibles?.golpear((r) => r.sitio.distanceTo(sitio) < REVIENTA.radio + r.r, sitio, DESTROZO.fuerte);
    let toca = false;
    for (const rival of this.enemigos) {
      const direccion = rival.grupo.position.clone().sub(sitio);
      if (!rival.golpeable || rival.enElAire || Math.abs(direccion.y) > 0.6 || direccion.setY(0).length() > REVIENTA.radio) continue;
      if (direccion.lengthSq() < 1e-4) direccion.set(0, 0, 1);
      direccion.normalize();
      toca = true;
      this.alTocar?.(rival);
      const respuesta = rival.golpear({ direccion, corte: direccion, empuje: REVIENTA.empuje, dano: REVIENTA.dano, derriba: true });
      if (respuesta) this.parar(respuesta);
      else this.premiar(rival);
    }
    this.pausa = Math.max(this.pausa, 0.07);
    if (toca) this.rematarCombo();
  }

  /** Un golpe de los que cierran un combo: la cámara se acerca y todo va despacio un instante. */
  private rematarCombo(rival?: Luchador) {
    if (this.golpazo === this.jugador.movimientos) return;
    this.golpazo = this.jugador.movimientos;
    this.frenar('golpazo');
    this.alEnfocar?.('golpazo', rival);
  }

  /** `dt` es el tiempo del jugador, y `dtEnemigos`, el suyo; `real`, el de verdad. */
  actualizar(dt: number, dtEnemigos: number, real: number) {
    this.choque.actualizar(real, this.pausa > 0);
    const mio = this.delJugador;
    mio.actualizar(dt, () => {
      const { tajo, movimientos } = this.jugador;
      this.miEstela.lucir(tajo ? lucimiento(tajo, this.jugador.tiempo).gala : 0, tajo?.arde ?? false, tajo?.fina ? 0.55 : tajo?.pierna ? 0.5 : undefined);
      if (tajo !== REMATE) sonido.tajo(tajo?.derriba ?? false);
      if (tajo && movimientos !== this.empezado) this.alAtacar?.(tajo);
      this.empezado = movimientos;
    }, (rival, punto) => {
      // Le va a dar en el mismo momento: las espadas se encuentran.
      if ((rival as Enemigo).amenaza(this.jugador.grupo.position, AL_ALCANCE) && this.choque.probar(rival as Enemigo)) return;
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
    for (const filo of [mio, ...this.deEnemigos]) {
      const sitio = filo.chocar();
      if (!sitio) continue;
      this.efectos.rozar(sitio, ARRIBA, 12);
      if (filo === mio || sitio.distanceTo(this.jugador.grupo.position) < 8) sonido.muro();
      if (filo === mio) this.pausa = Math.max(this.pausa, 0.035);
    }
    for (const filo of this.deEnemigos) {
      filo.actualizar(dtEnemigos, () => {}, (rival, punto) => {
        if (this.choque.probar(filo.dueno as Enemigo)) return;
        this.lamentar(this.impactar(filo, rival, punto) ?? false, filo.dueno as Enemigo);
      });
      if (dtEnemigos > 0 && filo.dueno.cortando) this.rozarMascota(filo);
    }
    if (dt > 0) this.destrozar();
  }

  /** Lo que se lleva por delante cada hoja, y él al rodar. */
  private destrozar() {
    const { rompibles, jugador } = this;
    if (!rompibles) return;
    const { position } = jugador.grupo;
    if (jugador.cortando) {
      const cuantos = rompibles.golpear((r) => this.delJugador.pasaPor(r.sitio, r.alto, r.r), position, jugador.tajo?.derriba || jugador.tajo?.pierna ? DESTROZO.fuerte : 1);
      if (cuantos) this.pausa = Math.max(this.pausa, DESTROZO.pausa);
    }
    if (jugador.estado === 'esquiva') rompibles.golpear((r) => Math.abs(r.sitio.y - position.y) < 0.8 && Math.hypot(r.sitio.x - position.x, r.sitio.z - position.z) < r.r + DESTROZO.voltereta, position, DESTROZO.flojo);
    for (const filo of this.deEnemigos) if (filo.dueno.cortando) rompibles.golpear((r) => filo.pasaPor(r.sitio, r.alto, r.r), filo.dueno.grupo.position);
  }

  /** Sofi clava los dientes: `cara`, si está colgado de ella. */
  morder(quien: Enemigo, dano: number, direccion: THREE.Vector3, cara: boolean, sitio: THREE.Vector3) {
    quien.morder(dano, direccion, cara);
    this.efectos.rozar(sitio, ARRIBA, 4);
    sonido.mordisco();
    if (cara) this.estilo.sumar(MORDISCO);
    this.alTocar?.(quien);
    if (quien.vida === 0) this.premiar(quien);
    else this.alMorder?.(quien);
  }

  /** La espada de un enemigo le da a Sofi. */
  private rozarMascota({ dueno, base, punta }: Filo) {
    const { mascota } = this;
    if (!mascota?.alcanzable) return;
    const { x, y, z } = mascota.grupo.position;
    const punto = new THREE.Vector3();
    if (separacion(base, punta, new THREE.Vector3(x, y + 0.08, z), new THREE.Vector3(x, y + 0.3, z), punto) > 0.26) return;
    this.efectos.rozar(punto, ARRIBA, 8);
    sonido.impacto(false);
    mascota.recibir(new THREE.Vector3(x, 0, z).sub(dueno.grupo.position).setY(0));
  }

  /** El Patrón cae del salto y revienta el suelo: da a quien tenga los pies en él y esté dentro del círculo. */
  estampar(quien: Enemigo, sitio: THREE.Vector3, radio: number) {
    const { position } = this.jugador.grupo;
    const direccion = position.clone().sub(sitio).setY(0);
    const cerca = Math.max(0, 1 - direccion.length() / 14);
    this.efectos.impacto(sitio.clone().setY(sitio.y + 0.15), new THREE.Vector3(0, 1, 0), true);
    this.efectos.temblar(ESTAMPIDA.temblor * cerca);
    sonido.estampida(cerca);
    const { mascota } = this;
    const aSofi = mascota?.grupo.position.clone().sub(sitio).setY(0);
    if (mascota?.alcanzable && aSofi && aSofi.length() < radio) mascota.recibir(aSofi);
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

  /** Un soldado le da: una bala, que no lo corta, o un golpe con el arma, que sí. */
  herir(quien: Patrullero, dano: number, empuje: number) {
    const { jugador } = this;
    if (!empuje) {
      if (!jugador.rozadura(dano)) return;
      vibrarMando(0.4, 90);
      this.efectos.herir();
      this.estilo.recibir();
      return;
    }
    if (!jugador.golpeable) return;
    const direccion = jugador.grupo.position.clone().sub(quien.grupo.position).setY(0).normalize();
    jugador.golpear({ direccion, corte: direccion, empuje, dano, derriba: false });
    this.efectos.impacto(jugador.grupo.position.clone().setY(jugador.grupo.position.y + 1.1), direccion, false);
    this.efectos.temblar(0.06);
    this.pausa = 0.06;
    this.lamentar(false);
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
    // El último de los suyos: los soldados de la pérgola no son del grupo de ella.
    const soldado = rival instanceof Patrullero;
    if (this.enemigos.every((e) => e.vida === 0 || e instanceof Patrullero !== soldado)) {
      this.frenar('ultimo');
      this.alEnfocar?.('ultimo', rival);
    }
    this.jugador.curar(PREMIO);
  }

  /** Estalla una bola de fuego: da de lleno a `tocado` y algo menos a los que estén cerca. */
  estallar(sitio: THREE.Vector3, rumbo: THREE.Vector3, carga: number, tocado?: Luchador) {
    this.rompibles?.golpear((r) => Math.hypot(r.sitio.x - sitio.x, r.sitio.z - sitio.z) < radioOnda(carga) + r.r && seVen(r.sitio, sitio), sitio, 1 + 0.5 * carga);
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
    this.efectos.humear(sitio, ARRIBA, 30 + 60 * carga);
    const pies = tocado?.grupo.position.y ?? this.jugador.grupo.position.y;
    if (Math.abs(sitio.y - pies) < 1.4) this.efectos.onda(sitio.clone().setY(pies), radioOnda(carga), true);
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
    const respuesta = rival.golpear({ direccion, corte, empuje: tajo.empuje, dano, derriba: tajo.derriba, aparta: tajo.aparta, vertical: tajo.vertical, lanza: tajo.lanza, rompe: tajo.rompe, sorpresa });
    if (enemigo) this.alTocar?.(enemigo);
    if (respuesta) {
      // La chispa salta en la madera, no a su lado.
      const { position: r, rotation } = rival.grupo;
      const [sen, cos] = [Math.sin(rotation.y), Math.cos(rotation.y)];
      const lado = THREE.MathUtils.clamp((punto.x - r.x) * cos - (punto.z - r.z) * sen, -0.24, 0.24);
      punto.set(r.x + sen * 0.5 + cos * lado, Math.min(punto.y, r.y + 1.5), r.z + cos * 0.5 - sen * lado);
      this.efectos.impacto(punto, direccion.negate(), respuesta === 'abierto');
      this.parar(respuesta);
      if (enemigo && respuesta === 'parado') this.jugador.rebotar();
      return undefined;
    }

    if (sorpresa) {
      this.estilo.sumar(SORPRESA.puntos);
      this.alSorprender?.(rival as Enemigo);
    }
    const mortal = rival.vida === 0;
    const fuerte = tajo.derriba || mortal || sorpresa;
    const luce = lucimiento(tajo, enemigo ? this.jugador.tiempo : 0);
    this.pausa = mortal || sorpresa ? 0.16 : luce.pausa;
    const gala = enemigo ? luce.gala : 0;
    this.efectos.impacto(punto, chispas, fuerte, gala, enemigo !== undefined && tajo.arde);
    if (gala >= REMATE_DE_COMBO) this.rematarCombo(rival);
    this.efectos.temblar(mortal ? 0.13 : luce.temblor);
    return fuerte;
  }
}
