/** Botón pequeño de ajustes y su ventana, con lo que se va gastando. Mientras está abierta, el juego se para. */
import { ahora, euros, eurosVoz, total } from './gasto';
import type { Medidas } from './medidas';
import type { Musica } from './musica';
import { pausar } from './sonido';

/** Sin camiseta, se guarda en el aparato. */
const SIN_CAMISETA = 'streetfight-sin-camiseta';
/** Sin Xemini, para ir derecho a los soldados (lo pidió el 02-01-2027); también se guarda. */
const SIN_XEMINI = 'streetfight-sin-xemini';

const numero = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');

function dinero(e: number) {
  if (e === 0) return '0 €';
  if (e >= 1) return `${e.toFixed(2).replace('.', ',')} €`;
  const centimos = e * 100;
  return centimos < 0.01 ? 'menos de 0,01 cént.' : `${centimos.toFixed(centimos < 1 ? 2 : 1).replace('.', ',')} cént.`;
}

const fila = (que: string, a: string, b: string) => `<tr><th>${que}</th><td>${a}</td><td>${b}</td></tr>`;

export class Ajustes {
  private readonly boton = document.createElement('button');
  private readonly fondo = document.createElement('div');
  private reloj = 0;
  /** Quiere volver a empezar. */
  alEmpezar?: () => void;
  /** Lleva la camiseta puesta; y avisa al quitarla o ponerla. */
  camiseta = localStorage.getItem(SIN_CAMISETA) === null;
  alVestir?: (puesta: boolean) => void;
  /** Ella no sale; y avisa al cambiarlo. */
  sinXemini = localStorage.getItem(SIN_XEMINI) !== null;
  alQuitarla?: (sin: boolean) => void;

  constructor(
    private readonly medidas: Medidas,
    private readonly musica: Musica,
  ) {
    this.boton.className = 'engranaje';
    this.boton.type = 'button';
    this.boton.tabIndex = -1; // Que el espacio, al saltar, no lo pulse.
    this.boton.setAttribute('aria-label', 'Ajustes');
    this.boton.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>';
    this.fondo.className = 'ajustes';
    this.fondo.innerHTML = '<div role="dialog" aria-label="Ajustes"><header><strong>Ajustes</strong><button type="button" tabindex="-1" aria-label="Cerrar">✕</button></header><button type="button" class="medir" tabindex="-1" role="switch">Medir<i></i></button><button type="button" class="medir musica" tabindex="-1">Música<span></span></button><button type="button" class="medir camiseta" tabindex="-1" role="switch">Camiseta<i></i></button><button type="button" class="medir xemini" tabindex="-1" role="switch">Sin Xemini<i></i></button><button type="button" class="medir otra" tabindex="-1">Volver a empezar<span>›</span></button><section></section></div>';
    document.body.append(this.boton, this.fondo);
    // Se usa el puntero y no el clic, que en el móvil está anulado para que no se amplíe la página.
    this.boton.addEventListener('pointerup', () => this.abrir());
    this.fondo.addEventListener('pointerup', ({ target }) => {
      if ((target as Element).closest('.otra')) {
        this.cerrar();
        this.alEmpezar?.();
      } else if ((target as Element).closest('.xemini')) {
        this.sinXemini = !this.sinXemini;
        if (this.sinXemini) localStorage.setItem(SIN_XEMINI, '1');
        else localStorage.removeItem(SIN_XEMINI);
        this.cerrar();
        this.alQuitarla?.(this.sinXemini);
      } else if ((target as Element).closest('.musica')) {
        this.musica.cambiar();
        this.pintar();
      } else if ((target as Element).closest('.camiseta')) {
        this.camiseta = !this.camiseta;
        if (this.camiseta) localStorage.removeItem(SIN_CAMISETA);
        else localStorage.setItem(SIN_CAMISETA, '1');
        this.alVestir?.(this.camiseta);
        this.pintar();
      } else if ((target as Element).closest('.medir')) {
        this.medidas.alternar();
        this.pintar();
      } else if (target === this.fondo || (target as Element).closest('button')) this.cerrar();
    });
    // Con la ventana abierta las teclas no llegan al juego.
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.abierto) return;
        e.stopImmediatePropagation();
        if (e.code === 'Escape') this.cerrar();
      },
      { capture: true },
    );
  }

  get abierto() {
    return this.fondo.classList.contains('visible');
  }

  abrir() {
    this.pintar();
    this.fondo.classList.add('visible');
    pausar(true);
    // Puede llegar alguna respuesta que estuviera en camino.
    this.reloj = window.setInterval(() => this.pintar(), 1000);
  }

  cerrar() {
    this.fondo.classList.remove('visible');
    pausar(false);
    clearInterval(this.reloj);
  }

  private pintar() {
    this.fondo.querySelector('.medir')!.setAttribute('aria-checked', String(this.medidas.puestas));
    this.fondo.querySelector('.camiseta')!.setAttribute('aria-checked', String(this.camiseta));
    this.fondo.querySelector('.xemini')!.setAttribute('aria-checked', String(this.sinXemini));
    this.fondo.querySelector('.musica > span')!.textContent = this.musica.volumen;
    this.fondo.querySelector('section')!.innerHTML = `
      <table>
        <thead><tr><th></th><td>Ahora</td><td>En total</td></tr></thead>
        <tbody>
          <tr class="titulo"><th colspan="3">La cabeza de Xemini</th></tr>
          ${fila('Veces que ha pensado', numero(ahora.pensadas), numero(total.pensadas))}
          ${fila('Dinero', dinero(euros(ahora)), dinero(euros(total)))}
          <tr class="titulo"><th colspan="3">Voces</th></tr>
          ${fila('Frases oídas', numero(ahora.frases), numero(total.frases))}
          ${fila('Tokens de voz', numero(ahora.voz + ahora.buena), numero(total.voz + total.buena))}
          ${fila('Letras, voz de reserva', numero(ahora.chirp), numero(total.chirp))}
          ${fila('Créditos, voz de Xemini', numero(ahora.eleven), numero(total.eleven))}
          ${fila('Dinero', dinero(eurosVoz(ahora)), dinero(eurosVoz(total)))}
        </tbody>
      </table>
      <p>«Ahora» es desde que abriste el juego; «En total», todo lo jugado en este aparato. El dinero es aproximado: de la voz de reserva, Google regala el primer millón de letras al mes y aquí no se descuenta; la de Xemini va con la cuota del mes y no está sumada.</p>
      <p><a href="https://ludicon.com/sparkjs/" target="_blank" rel="noopener">Powered by spark.js⚡️</a></p>`;
  }
}
