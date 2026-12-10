/**
 * Atributos e posições de jogadores. Escala 1..100 (inteiros).
 * Tudo aqui é aritmética inteira e determinística (usada também pelo motor de partidas).
 */
export const POSITIONS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'] as const;
export type Position = (typeof POSITIONS)[number];

export const TECHNICAL_ATTRS = [
  'finishing',
  'passing',
  'dribbling',
  'tackling',
  'crossing',
  'heading',
] as const;
export const PHYSICAL_ATTRS = ['pace', 'stamina', 'strength', 'agility'] as const;
export const MENTAL_ATTRS = [
  'vision',
  'composure',
  'positioning',
  'workRate',
  'decisions',
  'aggression',
] as const;
export const GOALKEEPING_ATTRS = ['reflexes', 'handling', 'gkPositioning'] as const;

export const ATTRIBUTE_KEYS = [
  ...TECHNICAL_ATTRS,
  ...PHYSICAL_ATTRS,
  ...MENTAL_ATTRS,
  ...GOALKEEPING_ATTRS,
] as const;
export type AttributeKey = (typeof ATTRIBUTE_KEYS)[number];
export type Attributes = Record<AttributeKey, number>;

export const ATTRIBUTE_LABELS: Record<AttributeKey, string> = {
  finishing: 'Finalização',
  passing: 'Passe',
  dribbling: 'Drible',
  tackling: 'Desarme',
  crossing: 'Cruzamento',
  heading: 'Jogo aéreo',
  pace: 'Velocidade',
  stamina: 'Resistência',
  strength: 'Força',
  agility: 'Agilidade',
  vision: 'Visão de jogo',
  composure: 'Frieza',
  positioning: 'Posicionamento',
  workRate: 'Dedicação',
  decisions: 'Tomada de decisão',
  aggression: 'Agressividade',
  reflexes: 'Reflexos',
  handling: 'Segurança com as mãos',
  gkPositioning: 'Posicionamento (goleiro)',
};

export const POSITION_LABELS: Record<Position, string> = {
  GK: 'Goleiro',
  CB: 'Zagueiro',
  LB: 'Lateral esquerdo',
  RB: 'Lateral direito',
  DM: 'Volante',
  CM: 'Meio-campista',
  AM: 'Meia ofensivo',
  LW: 'Ponta esquerda',
  RW: 'Ponta direita',
  ST: 'Centroavante',
};

export const ATTR_MIN = 1;
export const ATTR_MAX = 100;

/** Peso de cada atributo na nota geral por posição (soma por posição = 100). */
const OVERALL_WEIGHTS: Record<Position, Partial<Record<AttributeKey, number>>> = {
  GK: { reflexes: 30, handling: 25, gkPositioning: 25, composure: 10, decisions: 10 },
  CB: {
    tackling: 20,
    heading: 15,
    positioning: 20,
    strength: 15,
    aggression: 5,
    pace: 10,
    decisions: 10,
    composure: 5,
  },
  LB: {
    tackling: 15,
    pace: 20,
    crossing: 15,
    stamina: 15,
    positioning: 15,
    workRate: 10,
    dribbling: 5,
    decisions: 5,
  },
  RB: {
    tackling: 15,
    pace: 20,
    crossing: 15,
    stamina: 15,
    positioning: 15,
    workRate: 10,
    dribbling: 5,
    decisions: 5,
  },
  DM: {
    tackling: 20,
    positioning: 20,
    passing: 15,
    workRate: 10,
    stamina: 10,
    strength: 10,
    decisions: 10,
    vision: 5,
  },
  CM: {
    passing: 20,
    vision: 15,
    decisions: 10,
    stamina: 15,
    workRate: 10,
    tackling: 10,
    dribbling: 10,
    composure: 10,
  },
  AM: {
    passing: 20,
    vision: 20,
    dribbling: 15,
    finishing: 10,
    composure: 10,
    decisions: 10,
    agility: 5,
    pace: 10,
  },
  LW: {
    pace: 20,
    dribbling: 20,
    crossing: 15,
    finishing: 10,
    agility: 10,
    passing: 10,
    vision: 5,
    stamina: 10,
  },
  RW: {
    pace: 20,
    dribbling: 20,
    crossing: 15,
    finishing: 10,
    agility: 10,
    passing: 10,
    vision: 5,
    stamina: 10,
  },
  ST: {
    finishing: 30,
    composure: 10,
    positioning: 10,
    pace: 10,
    heading: 10,
    strength: 10,
    dribbling: 10,
    decisions: 5,
    agility: 5,
  },
};

/** Nota geral (1..100) de um jogador jogando NA posição indicada, com arredondamento inteiro. */
export function overallAt(attrs: Attributes, position: Position): number {
  const weights = OVERALL_WEIGHTS[position];
  let sum = 0;
  let total = 0;
  for (const key of ATTRIBUTE_KEYS) {
    const w = weights[key];
    if (w) {
      sum += attrs[key] * w;
      total += w;
    }
  }
  return Math.floor((sum * 2 + total) / (total * 2));
}

const LINE: Record<Position, number> = {
  GK: 0,
  CB: 1,
  LB: 1,
  RB: 1,
  DM: 2,
  CM: 2,
  AM: 3,
  LW: 3,
  RW: 3,
  ST: 4,
};

/**
 * Aproveitamento (em %) de um jogador numa posição: 100 na principal, 95 nas secundárias; fora
 * delas cai 12 pontos por linha de distância (mínimo 40). Goleiro fora do gol ou linha no gol: 15.
 */
export function positionFit(
  main: Position,
  secondary: readonly Position[],
  slot: Position,
): number {
  if (slot === main) return 100;
  if (secondary.includes(slot)) return 95;
  if (slot === 'GK' || main === 'GK') return 15;
  const lines = Math.abs(LINE[slot] - LINE[main]);
  // Lado trocado (esquerda x direita) dentro da mesma função custa pouco.
  if (lines === 0) return 88;
  return Math.max(40, 100 - 12 * lines);
}

export function isValidAttributes(value: unknown): value is Attributes {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return ATTRIBUTE_KEYS.every((k) => {
    const n = v[k];
    return typeof n === 'number' && Number.isInteger(n) && n >= ATTR_MIN && n <= ATTR_MAX;
  });
}
