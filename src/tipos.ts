/** Los tipos de enemigo y en qué se diferencian. Los números sin unidad multiplican lo normal. */
export type Clase = 'soldado' | 'escudo' | 'rapido' | 'tirador' | 'latigo';

export interface Tipo {
  color: number;
  vida: number;
  ritmo: number;
  fuerza: number;
  /** Lo rápido que se mueve, y lo que tarda entre un ataque y otro. */
  paso: number;
  espera: number;
  /** Metros que guarda con el turno de atacar y sin él, y desde dónde se atreve. */
  guardia: number;
  corro: number;
  alcance: number;
  /** Prisa con la que se gira para mirar al jugador. */
  gira: number;
  /** Ataques seguidos, como mucho. */
  seguidos: number;
}

const SOLDADO: Tipo = { color: 0x3f5f8a, vida: 1, ritmo: 1, fuerza: 1, paso: 1, espera: 1, guardia: 1.8, corro: 3.6, alcance: 2.5, gira: 6, seguidos: 1 };

export const TIPOS: Record<Clase, Tipo> = {
  soldado: SOLDADO,
  // Para los golpes de frente; es lento y tarda en darse la vuelta.
  escudo: { ...SOLDADO, color: 0x9a7b2f, vida: 1.1, ritmo: 0.9, fuerza: 1.1, paso: 0.8, espera: 1.2, corro: 3, gira: 2.4 },
  // Aguanta poco, pero no para quieto y encadena ataques.
  rapido: { ...SOLDADO, color: 0x7d4a9c, vida: 0.6, ritmo: 1.4, fuerza: 0.65, paso: 1.6, espera: 0.45, corro: 4.2, alcance: 2.8, gira: 10, seguidos: 3 },
  // Se queda lejos y dispara.
  tirador: { ...SOLDADO, color: 0x3f7d55, vida: 0.7, paso: 1.1, espera: 1.3, guardia: 9, corro: 10, alcance: 17, gira: 8 },
  // La chica del látigo: los suyos, en latigadora.ts.
  latigo: { ...SOLDADO, paso: 1, gira: 6 },
};
