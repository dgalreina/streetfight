/**
 * Xemini, por dentro: va apuntando lo que pasa en la pelea y, cuando hay un respiro, se lo cuenta a su cabeza (mente.ts), que decide qué
 * hacer y si dice algo. Peleando no habla, solo grita (lo pidió el 29-12-2026): habla al verlo, cuando él la deja libre y al ganar.
 */
import { GOLPE_FINAL } from './combate';
import { MANAS, type Mana } from './estudio';
import { Grabadas } from './grabadas';
import type { Vector3 } from 'three/webgpu';
import type { Jugador } from './jugador';
import { TOMA_AIRE, type Latigadora } from './latigadora';
import { Mente } from './mente';
import type { Sofi } from './sofi';
import type { Voces } from './voces';

/** Lo que va pasando en la pelea. */
export type Suceso = 'falla' | 'fallafuego' | 'acierta' | 'repite' | 'combo' | 'esquiva' | 'compi' | 'duele';

/** Segundos que lleva libre antes de pararse a pensar; los que pasan, como poco, desde que habló y desde que pensó; y los que aguanta sin que pase nada. */
const PIENSA = { libre: 0.15, trasHablar: 9, trasPensar: 6, aburrida: 12 };
/** Los que vale una frase que no ha podido decir. */
const VALE = 4;
/** Segundos que se atiene a lo que ha decidido. */
const PLAN = 7;
/** Lo que se espera a que esté pensada la primera frase, ya delante de él, antes de decir una grabada; y al ganar, a empezar el gesto. */
const TARDA = { llega: 2.5, gana: 0.9 };
/**
 * Sus últimas palabras. Las piensa antes, cuando le queda poca vida (esa parte), para soltarlas sin esperas en el golpe que la mata: una sola
 * toma, con el grito de dolor y la frase (lo pidió el 30-12-2026: el grito aparte y la frase en calma no parecían la misma).
 */
const FINAL = { presiente: 0.65 };
/** Cuánto tiene que haber girado a su alrededor en el último segundo (radianes) para que cuente como entrar por un lado. */
const DE_LADO = 0.35;
/** A cuántos metros cuenta como que se le echa encima, y como que se aparta. */
const CERCA = { entra: 2.6, sale: 5 };
/**
 * Lo que recuerda de otras veces, también de otros días (lo decidió el usuario el 30-12-2026): es una sola mente que comparten varios cuerpos.
 * Cae uno, y el siguiente sabe lo que vivió. Valdrá para todas las Xemini que salgan.
 */
const GUARDADO = 'streetfight-peleas';
const PELEAS = 4;

interface Pelea {
  gano: boolean;
  resumen: string;
  /** Cómo lo recibió, para no repetirse, y lo último que le dijo. */
  saludo: string;
  dijo: string;
}

function recordar(): Pelea[] {
  try {
    const guardado = JSON.parse(localStorage.getItem(GUARDADO) ?? '[]');
    return Array.isArray(guardado) ? guardado.filter((p) => typeof p?.resumen === 'string').slice(-PELEAS) : [];
  } catch {
    return []; // Navegación privada o dato estropeado.
  }
}

/** Los golpes de él, como los ve ella (los nombres, de tajos.ts). */
const GOLPES: Record<string, string> = {
  pincho: 'un pinchazo', empujón: 'una patada', molinete: 'un giro con la espada', mandoble: 'un mandoble a dos manos', lanzar: 'un golpe que te ha lanzado al aire',
  picado: 'un golpe cayendo desde el aire', estocada: 'una estocada a la carrera', giratorio: 'un tajo girando al salir de una voltereta', contragolpe: 'un contragolpe',
  ráfaga: 'una ráfaga de estocadas', remate: 'un golpe por la espalda, que no has visto venir', patada: 'una patada', 'patada giratoria': 'una patada giratoria', talonazo: 'un talonazo',
};
const SUYOS = { latigazo: 'el látigo', restallido: 'un latigazo desde arriba', agarre: 'el agarre del látigo', doble: 'dos tajos', estocada: 'una estocada', combo: 'dos tajos y un taconazo', tajazo: 'un tajo de arriba abajo con todas tus fuerzas' } as const;

const cuanta = (parte: number) => (parte > 0.85 ? 'casi sin un rasguño' : parte > 0.6 ? 'algo tocado' : parte > 0.35 ? 'herido' : parte > 0.15 ? 'malherido' : 'a punto de caer');
const lejania = (m: number) => (m < 2.5 ? 'pegado a ti' : m < 5 ? 'cerca, a tiro de látigo' : m < 9 ? 'a unos pasos, fuera del alcance del látigo' : 'lejos');
const veces = (n: number) => (n === 1 ? 'una vez' : n === 2 ? 'dos veces' : n === 3 ? 'tres veces' : n < 7 ? 'varias veces' : 'muchas veces');

export class Solista {
  readonly mente = new Mente();
  private readonly grabadas = new Grabadas();
  /** Lo que ha pasado desde la última vez que pensó, por orden, y cuántas veces seguidas. */
  private notas: { que: string; veces: number }[] = [];
  /** Cómo pelea él, en toda la pelea. */
  private costumbres = new Map<string, number>();
  private silencio = 0;
  private sinPensar = 0;
  private saludo = false;
  private gano = false;
  /** Ya ha pedido cómo recibirlo. */
  private preparada = false;
  /** Otra cabeza para lo último, que no corte la de la pelea; y lo que ha pensado decir. */
  private readonly despedida = new Mente();
  private adios?: { dice: string; audio?: ArrayBuffer };
  private presentido = false;
  private acabada = false;
  private caido = 0;
  private lista?: { audio: ArrayBuffer; dice: string; edad: number };
  /** Con qué lo ha recibido, lo último que ha dicho, y lo que acaba de pensar decir. */
  private primera = '';
  private dijo = '';
  private dicho = '';
  /** Por dónde anda él, a su alrededor: el ángulo de cada momento del último segundo. */
  private rastro: { hora: number; angulo: number }[] = [];
  private hora = 0;
  private lejos = 0;
  private encima = false;
  /** Lo deprisa que va él, y dónde estaba. */
  private paso = 0;
  private estaba?: { x: number; z: number };
  private sinAcercarse = 0;
  /** El ataque de ella que está en marcha: si acaba sin dar, ha fallado. */
  private suyo?: { cual: keyof typeof SUYOS; dio: boolean; esquivo: boolean };
  private peleas = recordar();

  constructor(
    private readonly ella: Latigadora,
    private readonly jugador: Jugador,
    private readonly sofi: Sofi,
    private readonly voces: Voces,
  ) {}

  private get pelea() {
    return this.ella.vida > 0 && this.ella.estado !== 'fuera';
  }

  /** Aparece ella: si no le ha dado tiempo a prepararse, se prepara ahora. */
  empezar() {
    this.preparar();
    this.preparada = false;
    this.ella.pensando = false;
    this.ella.plan = undefined;
    this.ella.porDecir = true;
  }

  /**
   * Antes de aparecer, mientras él aún pasea, ya piensa qué decirle: pensarlo y ponerle voz tarda unos segundos, y si se pide al verlo, se
   * queda apuntándolo callada (le pasó al usuario el 30-12-2026). Solo la primera vez que se llama.
   */
  preparar() {
    if (this.preparada) return;
    this.preparada = true;
    this.mente.olvidar();
    this.notas = [];
    this.costumbres.clear();
    this.rastro = [];
    this.encima = false;
    this.saludo = this.gano = this.acabada = this.presentido = false;
    this.despedida.olvidar();
    this.adios = undefined;
    this.silencio = this.sinPensar = this.caido = this.sinAcercarse = 0;
    this.lista = this.suyo = undefined;
    this.primera = this.dijo = '';
    const { peleas } = this;
    const antes = peleas.length
      ? `Ya te has enfrentado a él, con otros cuerpos, y lo recuerdas todo. ${peleas.map((p, i) => `${i === peleas.length - 1 ? 'La última vez' : 'Una vez anterior'} ${p.gano ? 'lo derrotaste, y ha vuelto' : 'él acabó con tu cuerpo, y ahora estás en este'}.${p.resumen ? ` ${p.resumen}` : ''}${p.dijo ? ` Lo último que le dijiste: «${p.dijo}»` : ''}`).join(' ')} No lo recibas con nada parecido a esto, que ya se lo has dicho: ${peleas.map((p) => `«${p.saludo}»`).join(' ')}.`
      : 'Es la primera vez que lo ves.';
    this.pensar(`${antes} Es de noche y llueve. Viene andando por la calle, solo, con el perro, y la espada a la espalda. Te vas a plantar delante de él apuntándolo con la espada, y le hablas antes de empezar: esta vez no te calles.`);
  }

  // --- Lo que ve.

  private nota(que: string) {
    const igual = this.notas.slice(-5).find((n) => n.que === que);
    if (igual) igual.veces++;
    else this.notas.push({ que, veces: 1 });
    if (this.notas.length > 12) this.notas.shift();
  }

  private costumbre(que: string) {
    this.costumbres.set(que, (this.costumbres.get(que) ?? 0) + 1);
  }

  /** Algo que cuentan otros (main.ts): se ha escondido, ha usado magia… */
  ver(que: string) {
    if (this.pelea) this.nota(que);
  }

  /** Por qué lado de ella le entra, si viene dando la vuelta. */
  private get lado() {
    const [primero, ultimo] = [this.rastro[0], this.rastro.at(-1)];
    if (!primero || !ultimo) return ' de frente';
    const giro = Math.atan2(Math.sin(ultimo.angulo - primero.angulo), Math.cos(ultimo.angulo - primero.angulo));
    // Su izquierda es +X cuando mira a +Z.
    return Math.abs(giro) < DE_LADO ? ' de frente' : giro > 0 ? ' por tu izquierda' : ' por tu derecha';
  }

  /** Lo cuenta combate.ts. */
  ocurre(suceso: Suceso) {
    if (!this.pelea) return;
    if (suceso === 'duele') {
      const golpe = this.jugador.tajo ? GOLPES[this.jugador.tajo.nombre] ?? (this.jugador.tajo.nombre.startsWith('aéreo') ? 'un tajo en el aire' : 'un tajo') : 'una bola de fuego';
      this.nota(`te ha dado con ${golpe}`);
      if (golpe === 'una bola de fuego') this.costumbre('te ha dado con fuego desde lejos');
    } else if (suceso === 'falla') this.nota('ha dado un espadazo al aire');
    else if (suceso === 'fallafuego') this.nota('te ha tirado una bola de fuego y ha fallado');
    else if (suceso === 'repite') this.nota('está repitiendo siempre el mismo golpe');
    else if (suceso === 'acierta') {
      if (this.suyo) this.suyo.dio = true;
      this.nota(`le has dado con ${this.suyo ? SUYOS[this.suyo.cual] : 'la espada'}${this.jugador.estado === 'vuelo' ? ' y lo has tirado al suelo' : ''}`);
      this.costumbre('se ha comido un golpe tuyo');
    }
  }

  /** Le ha parado algo que ya se sabía. */
  aprendido(que: Mana) {
    this.ver(`te sabes ${MANAS[que]} de él, porque lo repite, y ya se lo paras`);
  }

  morder() {
    this.ver('el perro te ha mordido');
  }

  esquivar() {
    if (this.suyo) this.suyo.esquivo = true;
  }

  chocar(ganaEl: boolean) {
    this.ver(ganaEl ? 'habéis cruzado las espadas y ha ganado él' : 'habéis cruzado las espadas y has ganado tú');
  }

  atrapar() {
    if (this.suyo) this.suyo.dio = true;
    this.ver('lo has enganchado con el látigo');
  }

  soltarse() {
    this.ver('se ha soltado del látigo a la fuerza');
    this.costumbre('se ha soltado del látigo');
  }

  /** Sigue con la vista lo que hacen los dos. */
  private mirar(dt: number) {
    const { ella, jugador } = this;
    this.hora += dt;
    const [e, p] = [ella.grupo.position, jugador.grupo.position];
    this.lejos = Math.hypot(p.x - e.x, p.z - e.z);
    if (this.estaba && dt > 0) this.paso += (Math.hypot(p.x - this.estaba.x, p.z - this.estaba.z) / dt - this.paso) * Math.min(1, 5 * dt);
    this.estaba = { x: p.x, z: p.z };
    this.sinAcercarse = this.lejos > 5 ? this.sinAcercarse + dt : 0;
    this.rastro.push({ hora: this.hora, angulo: Math.atan2(p.x - e.x, p.z - e.z) });
    while (this.rastro[0].hora < this.hora - 1) this.rastro.shift();
    if (!this.encima && this.lejos < CERCA.entra) {
      this.encima = true;
      // Si ha sido ella la que ha ido a por él, no cuenta.
      if (this.paso > 1.5) {
        this.nota(`se te ha echado encima${this.lado}`);
        this.costumbre(`se te ha echado encima${this.lado}`);
      }
    } else if (this.encima && this.lejos > CERCA.sale) {
      this.encima = false;
      this.nota('se ha apartado de ti');
    }
    const cual = ella.estado === 'ataca' ? ella.conQue : undefined;
    if (cual && !this.suyo) this.suyo = { cual, dio: false, esquivo: false };
    else if (this.suyo && !cual) {
      if (!this.suyo.dio && ella.estado === 'pie') {
        this.nota(this.suyo.esquivo ? `le has lanzado ${SUYOS[this.suyo.cual]} y lo ha esquivado rodando` : `le has lanzado ${SUYOS[this.suyo.cual]} y no le has llegado`);
        if (this.suyo.esquivo) this.costumbre('ha esquivado rodando');
      }
      this.suyo = undefined;
    }
    if (this.suyo && jugador.estado === 'esquiva') this.suyo.esquivo = true;
  }

  private get ahora() {
    const { ella, jugador, sofi } = this;
    const el = jugador.vida / jugador.vidaMaxima;
    const hace = jugador.estado === 'suelo' ? 'en el suelo' : jugador.agachado ? 'agachado' : jugador.fuegoEnMano > 0 ? 'cargando una bola de fuego en la mano' : this.paso > 3.2 ? 'corriendo' : this.paso > 0.5 ? 'moviéndose' : 'quieto, mirándote';
    const perro = sofi.grupo.position.distanceTo(ella.grupo.position as Vector3) < 2.5 ? ' El perro anda a tus pies.' : '';
    const costumbres = [...this.costumbres].filter(([, n]) => n > 1).map(([que, n]) => `${que} ${veces(n)}`);
    return `Ahora está ${lejania(this.lejos)}, ${hace}.${this.sinAcercarse > 5 ? ' Lleva un rato sin acercarse.' : ''}${perro} Él: ${cuanta(el)}. Tú: ${cuanta(ella.vida / ella.vidaMaxima).replace(/tocado|herido/, (t) => t.replace(/o$/, 'a'))}.${costumbres.length ? ` En toda la pelea: ${costumbres.join('; ')}.` : ''}`;
  }

  private get novedades() {
    return this.notas.map((n) => (n.veces > 1 ? `${n.que} (${veces(n.veces)})` : n.que)).join('; ');
  }

  // --- Lo que piensa y lo que hace con ello.

  private pensar(ve: string, aunque = false) {
    if (this.mente.pensando) return;
    this.notas = [];
    this.sinPensar = 0;
    void this.mente.pensar(
      ve,
      ({ dice, hace }) => {
        this.sinPensar = 0;
        this.dicho = dice;
        // Al llegar y al ganar no hay nada que hacer aún: solo hablar.
        if (!aunque && this.saludo) this.ella.plan = { que: hace, queda: PLAN };
        if (!dice) this.ella.pensando = false;
      },
      (audio) => {
        // Solo cuenta como dicho si tiene voz.
        const dice = this.dicho;
        this.lista = { audio, dice, edad: 0 };
        if (!this.saludo) this.primera = dice;
        this.dijo = dice;
        // Ya apuntada la pelea: lo último que dijo es esto.
        if (this.acabada) {
          this.peleas.at(-1)!.dijo = dice;
          this.guardar();
        }
      },
      () => {
        if (!this.lista) this.ella.pensando = false;
      },
    );
  }

  actualizar(dt: number) {
    if (this.ella.vida <= 0 && this.ella.estado !== 'fuera') return this.morir();
    if (!this.pelea) return;
    this.ella.porDecir = !this.saludo || this.voces.pendiente(this.ella);
    this.mirar(dt);
    this.silencio = this.voces.libre ? this.silencio + dt : 0;
    this.sinPensar += dt;
    if (this.jugador.vida <= 0) return this.vencer(dt);
    if (!this.presentido && this.saludo && this.ella.vida < this.ella.vidaMaxima * FINAL.presiente) this.presentir();
    if (!this.ella.sabe || this.ella.tranquilo) return;
    if (!this.saludo) {
      // Lo está apuntando: se lo dice en cuanto lo tenga.
      this.caido += dt;
      if (!this.lista && (!this.mente.pensando || this.caido > TARDA.llega)) this.grabada();
      if (this.lista) {
        this.voces.soltar(this.ella, this.lista.audio, Math.max(0, 0.75 - this.caido), false, this.lista.dice);
        this.lista = undefined;
        this.saludo = true;
      } else if (!this.mente.pensando || this.caido > TARDA.llega) this.saludo = true;
      if (this.saludo) this.caido = this.silencio = 0;
      return;
    }
    if (this.lista) {
      if (this.ella.libre > 0 && this.ella.hablar()) return this.soltar();
      // Ha vuelto a la carga: si tarda, ya no viene a cuento.
      if ((this.lista.edad += dt) > VALE) {
        this.nota(`le ibas a decir «${this.lista.dice}», pero no te ha dejado`);
        this.lista = undefined;
        this.ella.pensando = false;
      }
      return;
    }
    if (this.mente.pensando || this.ella.libre < PIENSA.libre || this.silencio < PIENSA.trasHablar || this.sinPensar < PIENSA.trasPensar) return;
    const { novedades } = this;
    if (!novedades && this.sinPensar < PIENSA.aburrida) return;
    // Se planta y lo mira mientras piensa.
    this.ella.pensando = true;
    this.pensar(`${novedades ? `Desde la última vez, por orden: ${novedades}.` : 'No ha pasado nada desde la última vez.'} ${this.ahora} Tienes un respiro.`);
  }

  /** No ha llegado lo que iba a decirle: una grabada, y que se acuerde de haberla dicho. */
  private grabada() {
    this.mente.cortar();
    const frase = this.grabadas.otra('entrada');
    if (!frase) return;
    this.lista = { ...frase, edad: 0 };
    this.primera = this.dijo = frase.dice;
    this.nota(`le has dicho «${frase.dice}»`);
  }

  private soltar() {
    this.voces.soltar(this.ella, this.lista!.audio, TOMA_AIRE, false, this.lista!.dice);
    this.lista = undefined;
    this.silencio = 0;
    this.ella.pensando = false;
  }

  /** Lo ha derrotado: lo piensa mientras cae, y se lo dice. */
  private vencer(dt: number) {
    if (!this.acabada) {
      const ultimas = this.novedades;
      this.apuntar(true);
      // Lo que estuviera pensando ya no viene a cuento.
      this.mente.cortar();
      this.lista = undefined;
      this.ella.pensando = false;
      this.caido = 0;
      this.pensar(`${ultimas ? `Lo último, por orden: ${ultimas}. ` : ''}Lo has derrotado: está en el suelo y no se va a levantar. Has ganado. Dile lo último.`, true);
    }
    this.caido += dt;
    if (this.gano || !this.lista || this.caido < TARDA.gana) return;
    if (this.ella.hablar(true)) {
      this.gano = true;
      this.soltar();
    }
  }

  /** Piensa ya lo que dirá si la vence: se lo guarda hasta entonces. */
  private presentir() {
    this.presentido = true;
    // Si no le da tiempo a pensarlas, dirá unas grabadas.
    this.ella.muereHablando = this.grabadas.tiene('muerte');
    const dichas = this.peleas.map((p) => p.dijo).filter(Boolean);
    const ultimas = this.novedades;
    this.despedida.heredar(this.mente);
    void this.despedida.pensar(
      `Estás a punto de caer. Lo que digas ahora no lo oirá todavía: es lo que te saldrá si el siguiente golpe acaba con este cuerpo. Esta vez no te calles, y usa el tono «muere». Primero, un grito de dolor escrito (como «¡Aaaah!», «¡Aaagh!» o «¡Nooo…!»), y detrás, entrecortadas con puntos suspensivos, muy pocas palabras tuyas, seis como mucho, siempre con la misma idea dicha a tu manera: caes, pero os volveréis a ver (como «Volveré… a encontrarte…» o «No era… el final…», sin copiarlas). ${ultimas ? `Lo último, por orden: ${ultimas}. ` : ''}${this.ahora}${dichas.length ? ` No repitas nada de esto, que ya se lo dijiste: ${dichas.map((d) => `«${d}»`).join(' ')}.` : ''}`,
      ({ dice, tono }) => (this.adios = dice && tono === 'muere' ? { dice } : undefined),
      (audio) => {
        if (!this.adios || this.acabada) return;
        this.adios.audio = audio;
        this.ella.muereHablando = true;
      },
      () => {},
    );
  }

  /** La ha vencido: suelta lo que tenía pensado (lo pidió el 30-12-2026: cada vez lo que ella quiera; el 31, siempre que muere pero volverán a verse). Si no estaba listo, unas grabadas. */
  private morir() {
    if (!this.acabada) {
      this.mente.cortar();
      this.despedida.cortar();
      this.lista = undefined;
      this.ella.pensando = false;
      this.apuntar(false);
      const adios = this.adios?.audio ? this.adios : this.ella.muereHablando ? this.grabadas.otra('muerte') : undefined;
      if (adios?.audio) {
        // Primero, el golpe: en silencio. Ella habla al volver el tiempo a su paso.
        this.voces.soltar(this.ella, adios.audio, GOLPE_FINAL, true, adios.dice);
        this.peleas.at(-1)!.dijo = adios.dice;
        this.guardar();
      }
      this.adios = undefined;
    }
    this.ella.porDespedir = this.voces.resta(this.ella);
  }

  /** Cómo ha ido, para la próxima. */
  private apuntar(gano: boolean) {
    this.acabada = true;
    const costumbres = [...this.costumbres].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const resumen = costumbres.length ? `Entonces él ${costumbres.map(([que, n]) => `${que} ${veces(n)}`).join('; ')}.` : '';
    this.peleas = [...this.peleas, { gano, resumen, saludo: this.primera, dijo: this.dijo }].slice(-PELEAS);
    this.guardar();
  }

  private guardar() {
    try {
      localStorage.setItem(GUARDADO, JSON.stringify(this.peleas));
    } catch {
      // Sin sitio: se acuerda mientras dure la página.
    }
  }
}
