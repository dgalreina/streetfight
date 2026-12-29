// Lo que comparten quienes escriben lo que se dice (frases.ts, la banda; solista.ts, la chica del látigo).

export const alAzar = <T>(cosas: readonly T[]) => cosas[Math.floor(Math.random() * cosas.length)];
export const entero = (n: unknown, max: number) => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max ? n : undefined);
export const linea = (t: unknown, max: number) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** La risa escrita con letras se leería tal cual: se cambia por una de verdad. */
export const reir = (t: string) => t.replace(/[¡¿]?(?<!\p{L})(?:(?:j[aei]+[\s,.…-]*)+j?|(?:h[aei]+[\s,.…-]*){2,}h?)(?!\p{L})[!?]*[,.…]*/giu, ' <laugh> ').replace(/(<laugh>\s*)+/g, '<laugh> ').replace(/\s+/g, ' ').trim();
export const palabras = (texto: string) => new Set(texto.toLowerCase().replace(/<[^>]*>/g, ' ').match(/\p{L}+/gu));
/** Si se parece demasiado a algo ya dicho. Un «¡Voy!» sí se puede repetir. */
export function gastada(texto: string, dichas: readonly Set<string>[]) {
  const suyas = palabras(texto);
  if (suyas.size < 3) return false;
  return dichas.some((otras) => {
    const comunes = [...suyas].filter((p) => otras.has(p)).length;
    return comunes / (suyas.size + otras.size - comunes) >= 0.7;
  });
}
