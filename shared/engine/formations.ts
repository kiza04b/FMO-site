import type { Position } from '../players/attributes.js';

/** Posições dos 11 titulares, na ordem em que a escalação é informada (GK primeiro). */
export const FORMATIONS = {
  '4-4-2': ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'LW', 'RW', 'ST', 'ST'],
  '4-3-3': ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CM', 'LW', 'RW', 'ST'],
  '4-2-3-1': ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'DM', 'LW', 'AM', 'RW', 'ST'],
  '3-5-2': ['GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'ST', 'ST'],
  '5-4-1': ['GK', 'LB', 'CB', 'CB', 'CB', 'RB', 'LW', 'CM', 'CM', 'RW', 'ST'],
} as const satisfies Record<string, readonly Position[]>;

export type FormationId = keyof typeof FORMATIONS;
export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];

export function isFormationId(v: unknown): v is FormationId {
  return typeof v === 'string' && Object.hasOwn(FORMATIONS, v);
}
