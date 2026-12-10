import { ID_PATTERNS } from '../limits.js';
import { POSITIONS, isValidAttributes, type Position } from './attributes.js';
import type { Foot, Player, SquadCategory } from './types.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: unknown): v is string => {
  if (typeof v !== 'string' || !DATE.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Valida um jogador. Devolve lista de problemas (vazia = válido). */
export function validatePlayer(p: unknown): string[] {
  const e: string[] = [];
  if (typeof p !== 'object' || p === null) return ['Jogador inválido.'];
  const v = p as Partial<Record<keyof Player, unknown>>;
  if (typeof v.id !== 'string' || !ID_PATTERNS.uid.test(v.id)) e.push('id inválido');
  if (typeof v.name !== 'string' || v.name.trim().length < 2 || v.name.length > 80)
    e.push('nome inválido');
  if (typeof v.nationality !== 'string' || !/^[A-Z]{2}$/.test(v.nationality))
    e.push('nacionalidade deve ser código ISO de 2 letras');
  if (!isDate(v.birthDate)) e.push('data de nascimento inválida');
  if (!POSITIONS.includes(v.main as Position)) e.push('posição principal inválida');
  if (
    !Array.isArray(v.secondary) ||
    v.secondary.length > 3 ||
    v.secondary.some((s) => !POSITIONS.includes(s as Position)) ||
    v.secondary.includes(v.main as Position)
  )
    e.push('posições secundárias inválidas');
  if (!(['left', 'right', 'both'] as Foot[]).includes(v.foot as Foot))
    e.push('pé dominante inválido');
  if (!isValidAttributes(v.attrs)) e.push('atributos devem ser inteiros de 1 a 100');
  if (!isInt(v.potential, 1, 100)) e.push('potencial inválido');
  if (!isInt(v.marketValue, 0, 10_000_000_000)) e.push('valor de mercado inválido');
  if (!(['main', 'reserve', 'youth'] as SquadCategory[]).includes(v.category as SquadCategory))
    e.push('categoria inválida');
  if (v.shirtNumber !== null && !isInt(v.shirtNumber, 1, 99)) e.push('número da camisa inválido');
  if (!isInt(v.condition, 0, 100) || !isInt(v.morale, 0, 100)) e.push('condição/moral inválidas');
  if (!isInt(v.suspensionMatches, 0, 50)) e.push('suspensão inválida');
  if (v.contract !== null && v.contract !== undefined) {
    const c = v.contract as Record<string, unknown>;
    if (!isDate(c.endsOn)) e.push('fim de contrato inválido');
    if (!isInt(c.weeklyWage, 0, 100_000_000)) e.push('salário inválido');
    if (c.releaseClause !== null && !isInt(c.releaseClause, 0, 10_000_000_000))
      e.push('multa inválida');
  }
  if (v.source !== 'simulated' && v.source !== 'api-football' && v.source !== 'manual')
    e.push('origem do dado inválida');
  return e;
}
