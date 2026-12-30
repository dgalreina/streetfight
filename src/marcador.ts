import type { Cuadrilla } from './cuadrilla';
import { NOTAS, type Estilo } from './estilo';
import type { Jugador } from './jugador';
import { visitas } from './patron';

/** Por debajo de esta parte de la vida, la barra se pone roja. */
const POCA = 0.3;
/** Milisegundos antes de aceptar toques: quien cae suele estar pulsando sin parar. */
const CALMA = 700;
const GUARDADO = 'streetfight-record';
/** Uno en cada oleada, para ir descubriendo los movimientos. */
const CONSEJOS = [
  'Esquiva justo antes del golpe: el tiempo se frena',
  'Ataca justo cuando te vaya a dar: chocan las espadas',
  'Escudo: dale por la espalda con la magia, o apártaselo con un golpe fuerte',
  'Rápidos: atacan seguido, pero aguantan poco',
  'Tirador: devuélvele los disparos de un tajo',
  'Agáchate tras un murete sin que te vean: te pierden, y puedes atacar por sorpresa',
  'Corre y ataca: estocada',
  'Mantén magia y suelta: bola de fuego',
  'Voltereta y ataca: golpe giratorio',
  'Mantén atacar: lo lanzas hacia arriba',
  'Dos tajos, una pausa y otro: ráfaga',
  'Magia: apareces junto al enemigo señalado, también en el aire',
  'Un tajo, una pausa y sigue: patadas',
  'En el aire: tres tajos y caída en picado, que revienta el suelo',
  'Varía los golpes para subir de nota',
];

interface Record {
  oleada: number;
  puntos: number;
}

function leerRecord(): Record {
  try {
    const { oleada, puntos } = JSON.parse(localStorage.getItem(GUARDADO) ?? '{}');
    return { oleada: Number(oleada) || 0, puntos: Number(puntos) || 0 };
  } catch {
    return { oleada: 0, puntos: 0 }; // Navegación privada o dato estropeado: se juega igual, sin récord.
  }
}

/** La que abre la partida, antes de la primera oleada. */
const SOLA = 'Xemini';
const rotulo = (oleada: number) => (oleada === 0 ? SOLA : `Oleada ${oleada}`);

const numero = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

function crear(clase: string, html = '') {
  const caja = document.createElement('div');
  caja.className = clase;
  caja.innerHTML = html;
  document.body.appendChild(caja);
  return caja;
}

/** Todo lo escrito en pantalla: vida, oleada, puntos, nota de estilo, avisos y final. */
export class Marcador {
  private readonly barra = crear('vida jugador', '<i></i><b></b>');
  private readonly cuenta = crear('cuenta');
  private readonly nota = crear('nota', '<strong></strong><span><i></i></span>');
  private readonly cartel = crear('cartel', '<strong></strong><span></span>');
  private readonly final = crear('final');
  private readonly jefe = crear('jefe', '<strong>El Patrón</strong><div class="vida"><i></i><b></b></div><div class="guardia"><b></b></div>');
  private readonly pulso = crear('pulso', '¡Dale a atacar!<div></div>');
  /** Partida de prueba, empezada por el Patrón: no cuenta para el récord. */
  prueba = false;
  private record = leerRecord();
  private vida = -1;
  private notaVista = -1;
  private magiaVista = true;
  private cargaVista = 0;
  private readonly boton = document.querySelector<HTMLElement>('.boton.magia');
  private cuentaVista = '';
  private terminado = false;
  private desde = 0;

  constructor(
    private readonly jugador: Jugador,
    private readonly cuadrilla: Cuadrilla,
    private readonly estilo: Estilo,
    private readonly alSeguir: () => void,
  ) {
    this.final.addEventListener('pointerdown', () => this.seguir());
    window.addEventListener('keydown', (e) => !e.repeat && this.seguir());
  }

  /** Vuelve a empezar, si se ha caído. */
  seguir() {
    if (this.terminado && performance.now() - this.desde > CALMA) this.alSeguir();
  }

  /** Rótulo que aparece un momento en el centro; `arriba`, para no tapar la pelea. */
  anunciar(titulo: string, detalle = '', dura = 2400, arriba = false) {
    this.cartel.classList.toggle('arriba', arriba);
    const [grande, chico] = this.cartel.children;
    grande.textContent = titulo;
    chico.textContent = detalle;
    this.cartel.getAnimations().forEach((a) => a.cancel());
    this.cartel.animate(
      [{ opacity: 0, scale: 1.25 }, { opacity: 1, scale: 1, offset: 0.1 }, { opacity: 1, scale: 1, offset: 0.8 }, { opacity: 0, scale: 1 }],
      { duration: dura, easing: 'ease-out' },
    );
  }

  /** Quién va ganando el choque de espadas, si lo hay. */
  empujar(fuerza?: number) {
    this.pulso.classList.toggle('visible', fuerza !== undefined);
    if (fuerza !== undefined) this.pulso.style.setProperty('--fuerza', fuerza.toFixed(3));
  }

  oleada(cual: number) {
    if (cual === 0) return this.anunciar(SOLA, 'Cuando recoge el látigo se queda vendida: ahí, dale', 3600);
    if (this.cuadrilla.patron.vida > 0) return this.anunciar('El Patrón', 'Esquiva y dale fuerte: rómpele la guardia', 3600);
    this.anunciar(`Oleada ${cual}`, CONSEJOS[(cual - 1 - visitas(cual)) % CONSEJOS.length], 3200);
  }

  actualizar() {
    const { vida, vidaMaxima, vencido, magiaLista, carga } = this.jugador;
    if (vida !== this.vida) {
      this.vida = vida;
      this.barra.style.setProperty('--vida', String(vida / vidaMaxima));
      this.barra.classList.toggle('poca', vida / vidaMaxima < POCA);
    }
    const { patron } = this.cuadrilla;
    this.jefe.classList.toggle('visible', patron.vida > 0 && !patron.tranquilo);
    this.jefe.classList.toggle('roto', patron.roto);
    this.jefe.style.setProperty('--vida', String(patron.vidaMaxima ? patron.vida / patron.vidaMaxima : 0));
    this.jefe.style.setProperty('--guardia', String(patron.guardia / patron.guardiaToda));
    const cuenta = this.cuadrilla.paseando ? numero(this.estilo.puntos) : `${rotulo(this.cuadrilla.oleada)} · ${numero(this.estilo.puntos)}`;
    if (cuenta !== this.cuentaVista) this.cuenta.textContent = this.cuentaVista = cuenta;

    if (magiaLista !== this.magiaVista) {
      this.magiaVista = magiaLista;
      this.boton?.classList.toggle('gastado', !magiaLista);
    }
    if (carga !== this.cargaVista) {
      this.cargaVista = carga;
      this.boton?.style.setProperty('--carga', carga.toFixed(3));
      this.boton?.classList.toggle('cargando', carga > 0);
      this.boton?.classList.toggle('llena', carga === 1);
    }
    const { nota } = this.estilo;
    if (nota !== this.notaVista) {
      const [letra] = this.nota.children;
      letra.textContent = NOTAS[nota].letra;
      this.nota.dataset.nota = NOTAS[nota].letra;
      if (nota > this.notaVista) letra.animate([{ scale: 1.9 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
      this.notaVista = nota;
    }
    this.nota.style.setProperty('--avance', this.estilo.avance.toFixed(3));

    if (vencido === this.terminado) return;
    this.terminado = vencido;
    this.desde = performance.now();
    if (vencido) this.terminar();
    this.final.classList.toggle('visible', vencido);
  }

  private terminar() {
    const { oleada } = this.cuadrilla;
    const { puntos, mejor } = this.estilo;
    const superado = !this.prueba && puntos > this.record.puntos;
    if (!this.prueba) this.record = { oleada: Math.max(oleada, this.record.oleada), puntos: Math.max(puntos, this.record.puntos) };
    try {
      localStorage.setItem(GUARDADO, JSON.stringify(this.record));
    } catch {
      // Sin sitio donde guardarlo: dura lo que dure la página.
    }
    this.final.innerHTML = `<strong>Has caído</strong>
      <p>${rotulo(oleada)} · ${numero(puntos)} puntos${mejor > 0 ? ` · mejor nota ${NOTAS[mejor].letra}` : ''}</p>
      <p class="${superado ? 'superado' : ''}">${superado ? '¡Nuevo récord!' : `Récord: ${numero(this.record.puntos)} puntos · oleada ${this.record.oleada}`}</p>
      <span>Toca o pulsa cualquier botón para volver a empezar</span>`;
  }
}
