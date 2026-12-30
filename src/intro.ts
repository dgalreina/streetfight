/**
 * La entrada, al tocar para empezar (la describió y corrigió el 30-12-2026). Sin esperas ni balanceos: desde lo alto, entre las torres, la
 * cámara baja de una vez, sin cortes, con el nombre del episodio arriba, hasta Sofi, de perfil, rascándose; se oyen pasos, mira atrás y entran sus botas, despacio, a su lado;
 * la cámara se aparta y sube, él baja la cabeza y le sonríe a la vez, y al mirar al frente ya se le está poniendo detrás, con la música.
 * Con un toque se salta.
 */
import * as THREE from 'three/webgpu';
import type { CamaraOrbital } from './camara';
import type { Jugador } from './jugador';
import type { Sofi } from './sofi';
import { pisada } from './sonido';

/**
 * De dónde viene él y dónde espera Sofi, mirando hacia delante; se para a su lado. Sus dos o tres pasos son los de siempre con el tiempo
 * frenado (DESPACIO): andando menos deprisa, el paso se quedaba a medias y los pies resbalaban (lo señaló el 30-12-2026). Dónde se para,
 * medido para que tampoco resbalen al parar.
 */
const VIENE = 1.75;
const DESPACIO = 0.55;
const SOFI = new THREE.Vector3(-0.55, 0, -0.45);
const PARA = 0;
/** En qué segundo pasa cada cosa. Los pasos se oyen antes de que se le vea. */
const BAJA = [1.2, 5.2];
const SE_RASCA = 6.2;
const MIRA_ATRAS = 6.4;
const ANDA = 6.6;
const LA_MIRA = 10.1;
const AL_FRENTE = 11.3;
const VUELVE = 11.3;
const FIN = 13.9;
/** Desde dónde empieza, entre las torres: dónde está, a dónde mira y cuánto abre. Hasta el primero de los PLANOS baja de un solo movimiento. */
const ARRIBA: Plano = [BAJA[0], [0, 2, 6], [2, 18, -20], 60];
/** La cámara: en qué segundo, dónde, a dónde mira y cuánto abre. Frena en cada uno, sin pasarse. El giro final hasta detrás, aparte. */
const PLANOS: Plano[] = [
  [BAJA[1], [-1.85, 0.32, -0.55], [-0.5, 0.29, -0.45], 32],
  [8.9, [-1.85, 0.32, -0.55], [-0.5, 0.29, -0.45], 32],
  [10.2, [-2.3, 1.45, -2.75], [-0.3, 0.86, -0.38], 40],
  [VUELVE, [-2, 1.55, -2.55], [-0.26, 0.92, -0.38], 39],
];
/** Con el móvil en vertical hay que abrir más para que quepan. */
const ESTRECHA = 18;

const { clamp, lerp, smootherstep, smoothstep } = THREE.MathUtils;

type Plano = [number, [number, number, number], [number, number, number], number];

/** Hacia dónde mira un plano: el giro, y lo que levanta la vista. */
function rumbo([, desde, hasta]: Plano) {
  const [x, y, z] = [hasta[0] - desde[0], hasta[1] - desde[1], hasta[2] - desde[2]];
  return { giro: Math.atan2(x, z), alza: Math.atan2(y, Math.hypot(x, z)) };
}

/** Por los valores de los planos, arrancando y frenando en cada uno. */
function curva(t: number, de: (i: number) => number) {
  const ultimo = PLANOS.length - 1;
  if (t >= PLANOS[ultimo][0]) return de(ultimo);
  let i = 0;
  while (PLANOS[i + 1][0] <= t) i++;
  return lerp(de(i), de(i + 1), smoothstep(t, PLANOS[i][0], PLANOS[i + 1][0]));
}

export class Intro {
  activa = false;
  private tiempo = 0;
  private medio = 0;
  private corre = false;
  private readonly mirada = new THREE.Vector3();
  private readonly juego = new THREE.Vector3();
  private readonly frente = new THREE.Vector3();
  private aviso?: HTMLElement;
  /** El negro del que se abre, y el del fundido hasta Sofi. */
  private telon?: HTMLElement;
  private titulo?: HTMLElement;

  constructor(
    private readonly jugador: Jugador,
    private readonly sofi: Sofi,
    private readonly camara: CamaraOrbital,
  ) {}

  /** Deja todo en el primer plano, a la espera. */
  preparar() {
    this.activa = true;
    this.tiempo = 0;
    this.corre = false;
    this.jugador.grupo.position.set(0, 0, VIENE);
    // Hasta que se le oye, no está: el plano de arriba lo pillaría esperando.
    this.jugador.grupo.visible = false;
    this.sofi.colocar(SOFI, Math.PI);
    document.body.classList.add('intro');
  }

  empezar() {
    if (!this.activa) return;
    this.corre = true;
    this.telon = document.createElement('div');
    this.telon.className = 'telon';
    document.body.append(this.telon);
    this.titulo = document.createElement('div');
    this.titulo.className = 'titulo';
    this.titulo.innerHTML = '<small>Episodio 1</small><strong>The City</strong>';
    document.body.append(this.titulo);
    this.aviso = document.createElement('div');
    this.aviso.className = 'saltar-intro';
    this.aviso.textContent = 'Toca para saltar';
    document.body.append(this.aviso);
    window.addEventListener('pointerdown', this.saltar);
    window.addEventListener('keydown', this.saltar);
  }

  readonly saltar = () => {
    if (this.corre && this.tiempo > 0.8) this.acabar();
  };

  private acabar() {
    this.activa = this.corre = false;
    window.removeEventListener('pointerdown', this.saltar);
    window.removeEventListener('keydown', this.saltar);
    this.aviso?.remove();
    this.telon?.remove();
    this.titulo?.remove();
    document.body.classList.remove('intro');
    // Saltada, él aún no ha llegado; acabada, se queda donde está.
    if (this.tiempo < FIN) this.jugador.grupo.position.set(0, 0, 0);
    this.jugador.grupo.visible = true;
    this.jugador.grupo.rotation.y = Math.PI;
    this.jugador.mandado = 0;
    this.jugador.actua = undefined;
    this.sofi.actua = undefined;
    this.camara.cortar();
  }

  /** Si ya tiene que sonar la música. */
  get suena() {
    return this.tiempo >= VUELVE;
  }

  /** Cada fotograma, en lugar del juego. */
  fotograma(dt: number) {
    if (this.corre) this.tiempo += dt;
    const t = this.tiempo;
    if (t >= FIN) return this.acabar();
    const negro = Math.max(1 - t / 1.4, 0);
    if (this.telon) this.telon.style.opacity = String(negro);
    // El título se va conforme la cámara baja hacia Sofi.
    if (this.titulo) this.titulo.style.opacity = String(smoothstep(t, 0.6, 1.6) * (1 - smoothstep(t, 2.6, 4.2)));
    const { jugador, sofi } = this;
    const p = jugador.grupo.position;
    jugador.grupo.visible = t > ANDA - 0.1;
    jugador.mandado = t > ANDA && p.z > PARA ? 1 : 0;
    // Baja la cabeza hacia ella sonriendo, a la vez, y vuelve la vista al frente.
    const baja = smoothstep(t, LA_MIRA, LA_MIRA + 0.45) * (1 - smoothstep(t, AL_FRENTE, AL_FRENTE + 0.45));
    jugador.actua = { animo: t > LA_MIRA ? 'contento' : 'calma', abajo: 0.55 * baja, lado: 0.6 * baja };
    jugador.actualizar(0, t < LA_MIRA ? dt * DESPACIO : dt);
    // Pum, pum: cada pie que cae.
    const medio = jugador.pasoDado;
    if (medio !== this.medio && jugador.mandado) pisada(clamp(1 - (p.z - PARA) / (VIENE - PARA), 0.3, 1));
    this.medio = medio;
    const aEl = t > LA_MIRA - 0.5;
    sofi.actua = {
      anda: 0,
      rasca: t < SE_RASCA ? 1 : 0,
      contento: aEl ? 1 : 0,
      mira: aEl ? [-1.3, 0.85] : t > MIRA_ATRAS ? [-1.35, 0.1] : [0, 0],
      ladea: t > LA_MIRA + 0.4 ? 0.35 : 0,
    };
    sofi.actualizar(dt);
    // La cámara del juego sigue en lo suyo, para entregarle el relevo sin salto.
    this.camara.actualizar(p, dt, undefined, undefined, jugador.marcha);
    this.rodar(t);
  }

  private rodar(t: number) {
    const { camara } = this.camara;
    if (t >= VUELVE) this.juego.copy(camara.position), camara.getWorldDirection(this.frente);
    const fovJuego = camara.fov;
    const punto = (n: 1 | 2, v: THREE.Vector3) => v.set(curva(t, (k) => PLANOS[k][n][0]), curva(t, (k) => PLANOS[k][n][1]), curva(t, (k) => PLANOS[k][n][2]));
    let abre: number;
    if (t < BAJA[1]) {
      // La bajada: posición, giro y zoom con el mismo impulso, cada uno en un solo sentido. Girando por puntos, la cámara se balanceaba.
      const s = smootherstep(t, BAJA[0], BAJA[1]);
      const [a, b] = [ARRIBA, PLANOS[0]];
      camara.position.fromArray(a[1]).lerp(this.mirada.fromArray(b[1]), s);
      const [de, al] = [rumbo(a), rumbo(b)];
      const giro = de.giro + Math.atan2(Math.sin(al.giro - de.giro), Math.cos(al.giro - de.giro)) * s;
      const alza = lerp(de.alza, al.alza, s);
      this.mirada.set(Math.sin(giro) * Math.cos(alza), Math.sin(alza), Math.cos(giro) * Math.cos(alza)).add(camara.position);
      abre = lerp(a[3], b[3], s);
    } else {
      punto(1, camara.position);
      punto(2, this.mirada);
      abre = curva(t, (k) => PLANOS[k][3]);
    }
    if (t >= VUELVE) {
      // El último tramo va dando la vuelta por su lado, no atravesándolo.
      const s = smootherstep(t, VUELVE, FIN);
      const [antes, luego] = [camara.position, this.juego].map((v) => ({ giro: Math.atan2(v.x, v.z), lejos: Math.hypot(v.x, v.z), alto: v.y }));
      const falta = Math.atan2(Math.sin(luego.giro - antes.giro), Math.cos(luego.giro - antes.giro));
      const giro = antes.giro + falta * s;
      const lejos = lerp(antes.lejos, luego.lejos, s);
      camara.position.set(Math.sin(giro) * lejos, lerp(antes.alto, luego.alto, s), Math.cos(giro) * lejos);
      this.mirada.lerp(this.frente.multiplyScalar(this.juego.length()).add(this.juego), s);
      abre = lerp(abre, fovJuego, s);
    } else if (camara.aspect < 0.8) abre += ESTRECHA;
    camara.fov = abre;
    camara.updateProjectionMatrix();
    camara.lookAt(this.mirada);
  }
}
