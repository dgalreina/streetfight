import * as THREE from 'three/webgpu';
import { apartarDeParedes, seVen } from './calle';
import { distanciaLibre, type Bloque } from './colisiones';
import { leerCamara } from './entrada';

/** Campo de visión en grados, y lo que se abre como mucho en el teletransporte. */
const ABERTURA = 50;
const TIRON = 20;
const SENSIBILIDAD = 0.005;
const ALTURA_MIRADA = 1.4;
const INCLINACION = { min: -0.25, max: 1.3 };
/** Hueco que se deja entre la cámara y los muros. */
const MARGEN = 0.2;
/** Con menos distancia que esta, ella tapa la pantalla o desaparece. */
const HOLGURA = 1.9;
const ALZAS = [0, 0.2, 0.4];
/** Con un enemigo fijado: se ladea un poco para que el jugador no lo tape, y mira hacia un punto entre los dos. */
const LADEO = 0.3;
const INCLINACION_FIJADA = 0.24;
const HACIA_ENEMIGO = 1.6;
/** Lo que puede apartarse el jugador del centro, a cada lado: 1 es el borde de la pantalla. */
const ENCUADRE = { quieto: 0.3, moviendose: 0.42 };
/** Si se sale de golpe más de estos metros (teletransporte), la cámara va deprisa pero sin dar un salto. */
const SALTO = 2;
const REENCUADRE = 30;
/** Arrastre lateral, en píxeles, para pasar a otro enemigo. */
const CAMBIO = 60;
const DISTANCIA = { min: 2.5, max: 10 };
/**
 * Peleando sin fijar a nadie: mira un poco hacia el más cercano, se aleja si se separan y, si no se ha tocado la cámara en un rato,
 * gira sin prisa para que no se tape ni se salga. Los ángulos son desde el centro: 0, justo detrás del jugador.
 */
const PELEA = { hacia: 0.3, tope: 1.1, desde: 2.6, aleja: 0.45, mas: 1.8, calma: 1.4, minimo: 0.24, maximo: 0.85, gira: 1.5 };
/** En el aire se aleja y mira algo desde abajo. */
const VUELO = { desde: 1.3, aleja: 0.2, baja: 0.12 };

/** Un plano corto para un momento grande: se acerca, aguanta y vuelve. */
export interface Toma {
  /** Segundos: lo que tarda en llegar (0, de golpe), lo que dura en total y lo que tarda en volver. */
  entra: number;
  dura: number;
  sale: number;
  /** Distancia: en metros o, con `lado` sin decir, en parte de la que hubiera. */
  distancia: number;
  /** Ángulo con la línea que une a los dos; si se dice, se pone de lado, por donde haya sitio. */
  lado?: number;
  inclinacion?: number;
  /** A qué altura mira, y hacia quién: 0, el jugador; 1, el otro. */
  altura?: number;
  entre?: number;
  /** Campo de visión y ladeo de la imagen. */
  abre?: number;
  ladea?: number;
}

/** Los planos, por orden de importancia: uno no corta a otro que valga más. */
export const TOMAS = {
  golpazo: { entra: 0.05, dura: 0.26, sale: 0.4, distancia: 0.68, abre: 46, ladea: 0.05 },
  perfecta: { entra: 0.1, dura: 0.62, sale: 0.5, distancia: 0.8, abre: 46, ladea: -0.06 },
  parada: { entra: 0, dura: 0.42, sale: 0.35, distancia: 3.1, lado: 1.05, inclinacion: 0.02, altura: 1.02, entre: 0.5, abre: 44, ladea: 0.07 },
  remate: { entra: 0.12, dura: 1.3, sale: 0.45, distancia: 2.7, lado: 1.2, inclinacion: 0.05, altura: 1.15, entre: 0.5, abre: 42, ladea: -0.05 },
  ultimo: { entra: 0.06, dura: 0.95, sale: 0.6, distancia: 3.6, lado: 0.9, inclinacion: 0.02, altura: 1.05, entre: 0.5, abre: 46, ladea: 0.06 },
  choque: { entra: 0, dura: 9, sale: 0.35, distancia: 3.4, lado: 1.2, inclinacion: -0.02, altura: 0.98, entre: 0.5, abre: 42, ladea: 0.08 },
} satisfies { [nombre: string]: Toma };
const ORDEN = Object.keys(TOMAS);
/** Con el móvil en vertical no caben los dos de lado: se pone más detrás, abre más y no se acerca tanto. */
const ESTRECHO = { desde: 0.8, lado: 0.5, abre: 17, minimo: 3.2, hacia: 0.5, cerca: 0.95 };

/** Cámara en tercera persona que orbita alrededor de un objetivo. */
export class CamaraOrbital {
  readonly camara = new THREE.PerspectiveCamera(ABERTURA, 1, 0.1, 500);
  /** Giro horizontal; el movimiento de la protagonista es relativo a él. */
  giro = 0;
  private inclinacion = 0.12;
  private distanciaPedida = 6;
  private distancia = 6;
  private readonly direccion = new THREE.Vector3();
  private readonly mirada = new THREE.Vector3();
  private readonly destino = new THREE.Vector3();
  private iniciada = false;
  /** Lo que se levanta de más por falta de sitio. */
  private alza = 0;

  /** Se pide pasar al enemigo de ese lado. */
  alCambiar?: (lado: number) => void;
  private arrastre = 0;
  /** De 0 a 1: abre el campo de visión, para dar sensación de velocidad. */
  tiron = 0;
  private toma?: Toma;
  private rango = 0;
  private tiempoToma = 0;
  private foco?: THREE.Vector3;
  private giroToma = 0;
  private readonly medio = new THREE.Vector3();
  private readonly guardada = new THREE.Vector3();
  private sinTocar = Infinity;
  private aparte = 0;

  constructor(private readonly bloques: readonly Bloque[]) {}

  /** Empieza un plano corto. `foco` es el otro: se le sigue mientras dura. */
  enfocar(cual: keyof typeof TOMAS, objetivo: THREE.Vector3, foco?: THREE.Vector3, talla = 1) {
    const toma: Toma = { ...TOMAS[cual] };
    if (toma.lado !== undefined) toma.distancia *= talla;
    else if (this.estrecho) Object.assign(toma, { distancia: Math.max(toma.distancia, ESTRECHO.cerca), entre: 0.36 });
    const lateral = toma.lado !== undefined && this.estrecho ? toma.lado * ESTRECHO.lado : toma.lado;
    if (this.toma && this.tiempoToma < this.toma.dura && this.rango > ORDEN.indexOf(cual)) return;
    this.rango = ORDEN.indexOf(cual);
    // Si aún está volviendo de otro, sigue desde donde va.
    this.tiempoToma = toma.entra * this.pesoToma();
    this.toma = toma;
    this.foco = foco;
    this.giroToma = 0;
    if (lateral === undefined || !foco) return;
    const eje = Math.atan2(objetivo.x - foco.x, objetivo.z - foco.z);
    this.guardada.copy(this.mirada);
    this.mirada.copy(objetivo).lerp(foco, 0.5).y += toma.altura ?? ALTURA_MIRADA;
    apartarDeParedes(this.mirada, MARGEN + 0.05);
    // De los dos lados, el que tenga sitio; y si los dos lo tienen, el que esté más a mano.
    let mejor = -Infinity;
    for (const lado of [lateral, -lateral]) {
      const giro = eje + lado;
      const falta = Math.abs(Math.atan2(Math.sin(giro - this.giro), Math.cos(giro - this.giro)));
      const nota = Math.min(this.probar(toma.inclinacion ?? 0, giro, toma.distancia), toma.distancia) * 3 - falta;
      if (nota > mejor) [mejor, this.giroToma] = [nota, giro];
    }
    this.mirada.copy(this.guardada);
  }

  /** Acaba el plano que haya, y vuelve. */
  desenfocar() {
    if (this.toma) this.tiempoToma = Math.max(this.tiempoToma, this.toma.dura);
  }

  /** Lo quita del todo. */
  cortar() {
    this.toma = undefined;
  }

  /** Está en un plano corto con ese. */
  enPlano(foco: THREE.Vector3) {
    return this.toma !== undefined && this.foco === foco;
  }

  private pesoToma() {
    const { toma, tiempoToma: t } = this;
    if (!toma) return 0;
    const { smoothstep } = THREE.MathUtils;
    return t < toma.entra ? smoothstep(t, 0, toma.entra) : 1 - smoothstep(t, toma.dura, toma.dura + toma.sale);
  }

  /** Distancia real a la protagonista, ya recortada por los muros. */
  get cercania() {
    return this.distancia;
  }

  /** Apunta la cámara con esa inclinación y dice cuánto puede alejarse. */
  private probar(inclinacion: number, giro = this.giro, distancia = this.distanciaPedida + this.aparte) {
    const plano = Math.cos(inclinacion);
    this.direccion.set(Math.sin(giro) * plano, Math.sin(inclinacion), Math.cos(giro) * plano);
    return distanciaLibre(this.bloques, this.mirada, this.direccion, distancia, MARGEN);
  }

  ajustarTamano(ancho: number, alto: number) {
    this.camara.aspect = ancho / alto;
    this.camara.updateProjectionMatrix();
  }

  private get estrecho() {
    return this.camara.aspect < ESTRECHO.desde;
  }

  /** Media anchura de lo que se ve, a un metro de la cámara. */
  private semiancho() {
    return Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2)) * this.camara.aspect;
  }

  /** Si el jugador se acerca al borde, la cámara se va con él: nunca sale de plano. */
  private encuadrar(objetivo: THREE.Vector3, dt: number) {
    const [cos, sen] = [Math.cos(this.giro), Math.sin(this.giro)];
    const [dx, dz] = [objetivo.x - this.mirada.x, objetivo.z - this.mirada.z];
    const lado = dx * cos - dz * sen;
    const fondo = Math.max(0.5, this.distancia * Math.cos(this.inclinacion + this.alza) - (dx * sen + dz * cos));
    const tope = ENCUADRE.moviendose * this.semiancho() * fondo;
    let sobra = lado - THREE.MathUtils.clamp(lado, -tope, tope);
    if (Math.abs(sobra) > SALTO) sobra *= 1 - Math.exp(-REENCUADRE * dt);
    this.mirada.x += sobra * cos;
    this.mirada.z -= sobra * sen;
  }

  /** Sin tocar la cámara, gira lo justo para que el rival no quede tapado ni fuera. */
  private seguirPelea(objetivo: THREE.Vector3, rival: THREE.Vector3, dt: number) {
    const [dx, dz] = [objetivo.x - rival.x, objetivo.z - rival.z];
    if (this.sinTocar < PELEA.calma || Math.hypot(dx, dz) < 0.9) return;
    const vuelta = this.giro - Math.atan2(dx, dz);
    const angulo = Math.atan2(Math.sin(vuelta), Math.cos(vuelta));
    const quiere = (angulo < 0 ? -1 : 1) * THREE.MathUtils.clamp(Math.abs(angulo), PELEA.minimo, PELEA.maximo);
    this.giro += THREE.MathUtils.clamp((quiere - angulo) * 3, -PELEA.gira, PELEA.gira) * dt;
  }

  /** `rival` es el enemigo más cercano con el que se pelea, si no hay ninguno fijado. */
  actualizar(objetivo: THREE.Vector3, dt: number, fijado?: THREE.Vector3, rival?: THREE.Vector3) {
    const gesto = leerCamara();
    this.sinTocar = gesto.giroX || gesto.giroY || gesto.palancaX ? 0 : this.sinTocar + dt;
    const { clamp, damp } = THREE.MathUtils;
    if (fijado) {
      if (gesto.cambio !== 0) this.alCambiar?.(gesto.cambio);
      this.arrastre = damp(this.arrastre + gesto.giroX, 0, 3, dt);
      if (Math.abs(this.arrastre) > CAMBIO) {
        this.alCambiar?.(Math.sign(this.arrastre));
        this.arrastre = 0;
      }
      const [dx, dz] = [objetivo.x - fijado.x, objetivo.z - fijado.z];
      if (Math.hypot(dx, dz) > 0.9) {
        const falta = Math.atan2(dx, dz) + LADEO - this.giro;
        this.giro += Math.atan2(Math.sin(falta), Math.cos(falta)) * (1 - Math.exp(-5 * dt));
      }
      this.inclinacion = damp(this.inclinacion, Math.max(this.inclinacion, INCLINACION_FIJADA), 4, dt);
    } else {
      this.arrastre = 0;
      this.giro -= (gesto.giroX + gesto.palancaX) * SENSIBILIDAD;
      if (rival) this.seguirPelea(objetivo, rival, dt);
    }
    this.inclinacion = clamp(
      this.inclinacion + gesto.giroY * SENSIBILIDAD,
      INCLINACION.min,
      INCLINACION.max,
    );
    this.distanciaPedida = clamp(
      this.distanciaPedida + gesto.zoom * 0.6,
      DISTANCIA.min,
      DISTANCIA.max,
    );

    this.tiempoToma += dt;
    if (this.toma && this.tiempoToma >= this.toma.dura + this.toma.sale) this.toma = undefined;
    const { toma } = this;
    const peso = this.pesoToma();
    const abertura = THREE.MathUtils.lerp(ABERTURA + TIRON * this.tiron, (toma?.abre ?? ABERTURA) + (toma?.lado !== undefined && this.estrecho ? ESTRECHO.abre : 0), peso);
    if (Math.abs(abertura - this.camara.fov) > 0.01) {
      this.camara.fov = abertura;
      this.camara.updateProjectionMatrix();
    }
    const otro = fijado ?? rival;
    const lejos = otro ? Math.hypot(otro.x - objetivo.x, otro.z - objetivo.z) : 0;
    const vuela = clamp((objetivo.y - VUELO.desde) / 0.8, 0, 1);
    this.aparte = damp(this.aparte, (otro ? clamp((lejos - PELEA.desde) * PELEA.aleja, 0, PELEA.mas) : 0) + VUELO.aleja * vuela, 3, dt);
    this.destino.copy(objetivo);
    if (fijado) {
      this.direccion.copy(fijado).sub(objetivo).multiplyScalar(0.4).clampLength(0, HACIA_ENEMIGO);
      // En vertical la pantalla es estrecha: solo se mira hacia el enemigo lo que quepa sin perder al jugador.
      const [cos, sen] = [Math.cos(this.giro), Math.sin(this.giro)];
      const lado = this.direccion.x * cos - this.direccion.z * sen;
      const cabe = ENCUADRE.quieto * this.semiancho() * this.distancia;
      const sobra = lado - clamp(lado, -cabe, cabe);
      this.direccion.x -= sobra * cos;
      this.direccion.z += sobra * sen;
      this.destino.add(this.direccion);
    } else if (rival) this.destino.add(this.direccion.copy(rival).sub(objetivo).setY(0).multiplyScalar(this.estrecho ? ESTRECHO.hacia : PELEA.hacia).clampLength(0, PELEA.tope));
    this.destino.y += ALTURA_MIRADA;
    if (this.iniciada) this.mirada.lerp(this.destino, 1 - Math.exp(-12 * dt));
    else this.mirada.copy(this.destino);
    this.iniciada = true;
    this.encuadrar(objetivo, dt);
    // Nunca mira desde el otro lado de una pared.
    if (!seVen(objetivo, this.mirada)) this.mirada.set(objetivo.x, this.mirada.y, objetivo.z);
    apartarDeParedes(this.mirada, MARGEN + 0.05);

    // En un rincón no cabría detrás de ella: se levanta hasta donde haya sitio.
    const holgura = Math.min(HOLGURA, this.distanciaPedida);
    const base = this.inclinacion - VUELO.baja * vuela;
    let quiere = 0;
    let mejor = -1;
    for (const alza of ALZAS) {
      const cabe = this.probar(Math.min(base + alza, INCLINACION.max));
      if (cabe > mejor + 0.2) [mejor, quiere] = [cabe, alza];
      if (cabe >= holgura) break;
    }
    this.alza = damp(this.alza, quiere, 5, dt);
    const libre = this.probar(Math.min(base + this.alza, INCLINACION.max));
    // Se acerca de golpe para no atravesar el muro y se aleja con suavidad.
    this.distancia = Math.min(libre, damp(this.distancia, libre, 6, dt));
    if (toma && peso > 0) return this.rodar(toma, peso, objetivo, base + this.alza);
    this.camara.position.copy(this.mirada).addScaledVector(this.direccion, this.distancia);
    this.camara.lookAt(this.mirada);
  }

  /** Coloca la cámara entre donde estaría y donde la quiere el plano. */
  private rodar(toma: Toma, peso: number, objetivo: THREE.Vector3, inclinacion: number) {
    const { lerp } = THREE.MathUtils;
    const deLado = toma.lado !== undefined && this.foco !== undefined;
    this.guardada.copy(this.mirada);
    if (this.foco) {
      this.medio.copy(objetivo).lerp(this.foco, toma.entre ?? 0.4);
      this.medio.y += toma.altura ?? ALTURA_MIRADA;
      this.mirada.lerp(this.medio, peso);
      apartarDeParedes(this.mirada, MARGEN + 0.05);
    }
    const falta = deLado ? Math.atan2(Math.sin(this.giroToma - this.giro), Math.cos(this.giroToma - this.giro)) : 0;
    const distancia = lerp(this.distancia, deLado ? Math.max(toma.distancia, this.estrecho ? ESTRECHO.minimo : 0) : this.distancia * toma.distancia, peso);
    const libre = this.probar(lerp(inclinacion, toma.inclinacion ?? inclinacion, peso), this.giro + falta * peso, distancia);
    this.camara.position.copy(this.mirada).addScaledVector(this.direccion, libre);
    this.camara.lookAt(this.mirada);
    this.camara.rotateZ((toma.ladea ?? 0) * peso);
    this.mirada.copy(this.guardada);
  }
}
