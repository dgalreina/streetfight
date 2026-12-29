/**
 * Los registros técnicos del juego (src/caja.ts): por dónde iba y cuánta memoria llevaba pedida, por si el aparato lo cierra o se cuelga.
 * Se apuntan solo los campos de esta lista, cortados.
 */
const TEXTOS = { visita: 40, version: 40, momento: 20, donde: 160, aparato: 240, pantalla: 40, grafica: 80, motivo: 400 } as const;
const NUMEROS = ['n', 's', 'fps', 'programas', 'texturas', 'mallas', 'pico', 'parada'] as const;
const RENGLONES = 60;
const LARGO = 160;

/** Lo que se apunta, o nada si lo que llega no es un registro. */
export function registro(datos: unknown): string | undefined {
  const r = (datos as { registro?: Record<string, unknown> } | null)?.registro;
  if (typeof r !== 'object' || r === null) return;
  const limpio: Record<string, unknown> = {};
  for (const [campo, largo] of Object.entries(TEXTOS)) if (typeof r[campo] === 'string') limpio[campo] = r[campo].slice(0, largo);
  for (const campo of NUMEROS) if (Number.isFinite(r[campo])) limpio[campo] = r[campo];
  if (Array.isArray(r.renglones)) limpio.renglones = r.renglones.filter((t) => typeof t === 'string').slice(-RENGLONES).map((t: string) => t.slice(0, LARGO));
  return JSON.stringify({ juego: limpio });
}
