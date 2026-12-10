import { ATTRIBUTE_KEYS, type Attributes, type Position } from '../players/attributes.js';
import { FORMATIONS, type FormationId } from './formations.js';
import type { MatchPlayer, TeamInput, Tactics } from './types.js';

/**
 * Construtores de equipes SINTÉTICAS para testes do motor. Não representam jogadores reais.
 * Nunca importe isto em código de produção.
 */
const KEY_ATTRS: Record<Position, string[]> = {
  GK: ['reflexes', 'handling', 'gkPositioning', 'composure', 'decisions'],
  CB: ['tackling', 'heading', 'positioning', 'strength', 'pace', 'decisions', 'aggression'],
  LB: ['tackling', 'pace', 'crossing', 'stamina', 'positioning', 'workRate'],
  RB: ['tackling', 'pace', 'crossing', 'stamina', 'positioning', 'workRate'],
  DM: ['tackling', 'positioning', 'passing', 'workRate', 'stamina', 'strength', 'decisions'],
  CM: [
    'passing',
    'vision',
    'decisions',
    'stamina',
    'workRate',
    'tackling',
    'dribbling',
    'composure',
  ],
  AM: ['passing', 'vision', 'dribbling', 'finishing', 'composure', 'decisions', 'pace'],
  LW: ['pace', 'dribbling', 'crossing', 'finishing', 'agility', 'passing', 'stamina'],
  RW: ['pace', 'dribbling', 'crossing', 'finishing', 'agility', 'passing', 'stamina'],
  ST: ['finishing', 'composure', 'positioning', 'pace', 'heading', 'strength', 'dribbling'],
};

export function attrsFor(position: Position, level: number): Attributes {
  const out = {} as Attributes;
  for (const k of ATTRIBUTE_KEYS) out[k] = Math.max(1, Math.min(100, level - 20));
  for (const k of KEY_ATTRS[position])
    out[k as keyof Attributes] = Math.max(1, Math.min(100, level));
  if (position !== 'GK') {
    out.reflexes = 8;
    out.handling = 8;
    out.gkPositioning = 8;
  }
  return out;
}

export function makePlayer(
  id: string,
  position: Position,
  level: number,
  extra: Partial<MatchPlayer> = {},
): MatchPlayer {
  return {
    id,
    name: `Jogador ${id}`,
    main: position,
    secondary: [],
    attrs: attrsFor(position, level),
    condition: 100,
    morale: 60,
    ...extra,
  };
}

export const DEFAULT_TACTICS: Tactics = {
  formation: '4-4-2',
  mentality: 3,
  style: 'balanced',
  pressing: 2,
  tempo: 2,
  defensiveLine: 2,
  width: 2,
};

export function makeTeam(
  clubId: string,
  level: number,
  tactics: Partial<Tactics> = {},
  opts: {
    benchLevel?: number;
    cohesion?: number;
    perPlayer?: (id: string, pos: Position) => Partial<MatchPlayer>;
  } = {},
): TeamInput {
  const t: Tactics = { ...DEFAULT_TACTICS, ...tactics };
  const slots = FORMATIONS[t.formation as FormationId];
  const starters = slots.map((pos, i) => {
    const id = `${clubId}-s${i}`;
    return makePlayer(id, pos, level, opts.perPlayer?.(id, pos));
  });
  const benchPos: Position[] = ['GK', 'CB', 'LB', 'CM', 'AM', 'LW', 'ST'];
  const bench = benchPos.map((pos, i) =>
    makePlayer(`${clubId}-b${i}`, pos, opts.benchLevel ?? level - 5),
  );
  return {
    clubId,
    name: `Clube ${clubId}`,
    tactics: t,
    starters,
    bench,
    cohesion: opts.cohesion ?? 50,
  };
}
