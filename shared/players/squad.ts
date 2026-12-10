import { FORMATIONS, type FormationId } from '../engine/formations.js';
import { overallAt, positionFit, type Position } from './attributes.js';
import type { Player } from './types.js';

export const SQUAD_LIMITS = {
  seniorMax: 30,
  youthMax: 25,
  benchSize: 7,
  shirtMin: 1,
  shirtMax: 99,
} as const;

/** Idade em anos completos numa data de referência (YYYY-MM-DD). */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age--;
  return age;
}

/** Nível atual (nota na posição principal). */
export function currentAbility(p: Pick<Player, 'attrs' | 'main'>): number {
  return overallAt(p.attrs, p.main);
}

/** Disponível para jogar? (sem lesão em vigor e sem suspensão). */
export function isAvailable(p: Player, today: string): boolean {
  if (p.suspensionMatches > 0) return false;
  if (p.injury && p.injury.until > today) return false;
  return true;
}

export interface SquadIssue {
  code: string;
  message: string;
  playerId?: string;
}

/** Regras de elenco: números únicos, 1 capitão, tetos por categoria, goleiros mínimos. */
export function validateSquad(players: readonly Player[]): SquadIssue[] {
  const issues: SquadIssue[] = [];
  const senior = players.filter((p) => p.category !== 'youth');
  const youth = players.filter((p) => p.category === 'youth');
  if (senior.length > SQUAD_LIMITS.seniorMax) {
    issues.push({
      code: 'senior-max',
      message: `O elenco profissional passa de ${SQUAD_LIMITS.seniorMax} jogadores.`,
    });
  }
  if (youth.length > SQUAD_LIMITS.youthMax) {
    issues.push({
      code: 'youth-max',
      message: `A base passa de ${SQUAD_LIMITS.youthMax} jogadores.`,
    });
  }
  const seen = new Map<number, string>();
  for (const p of players) {
    if (p.shirtNumber === null) continue;
    if (
      !Number.isInteger(p.shirtNumber) ||
      p.shirtNumber < SQUAD_LIMITS.shirtMin ||
      p.shirtNumber > SQUAD_LIMITS.shirtMax
    ) {
      issues.push({
        code: 'number-range',
        message: `Número inválido: ${p.shirtNumber}.`,
        playerId: p.id,
      });
    } else if (seen.has(p.shirtNumber)) {
      issues.push({
        code: 'number-duplicate',
        message: `Número ${p.shirtNumber} repetido.`,
        playerId: p.id,
      });
    } else seen.set(p.shirtNumber, p.id);
  }
  const captains = players.filter((p) => p.captain);
  if (captains.length > 1)
    issues.push({ code: 'captain-many', message: 'Só pode haver um capitão.' });
  if (captains.some((c) => c.category === 'youth'))
    issues.push({ code: 'captain-youth', message: 'O capitão não pode ser da base.' });
  if (senior.filter((p) => p.main === 'GK').length < 2) {
    issues.push({
      code: 'goalkeepers',
      message: 'O elenco profissional precisa de pelo menos 2 goleiros.',
    });
  }
  return issues;
}

export interface AutoLineup {
  formation: FormationId;
  /** IDs dos titulares na ordem das posições da formação. */
  starters: string[];
  bench: string[];
}

/**
 * Escalação automática: preenche cada posição com o melhor disponível (nota × aproveitamento),
 * começando pela posição mais difícil de preencher (goleiro). Desempate por id.
 * Retorna null se faltarem jogadores disponíveis para os 11.
 */
export function autoLineup(
  players: readonly Player[],
  formation: FormationId,
  today: string,
): AutoLineup | null {
  const pool = players
    .filter((p) => p.category !== 'youth' && isAvailable(p, today))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const slots = FORMATIONS[formation];
  const used = new Set<string>();
  const chosen: (string | null)[] = slots.map(() => null);
  const score = (p: Player, slot: Position) =>
    Math.floor((overallAt(p.attrs, slot) * positionFit(p.main, p.secondary, slot)) / 100);
  // GK primeiro, depois o resto na ordem da formação.
  const order = slots
    .map((_, i) => i)
    .sort((a, b) => (slots[a] === 'GK' ? -1 : 0) - (slots[b] === 'GK' ? -1 : 0) || a - b);
  for (const i of order) {
    let best: Player | null = null;
    let bestScore = -1;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      const s = score(p, slots[i]);
      if (s > bestScore) {
        best = p;
        bestScore = s;
      }
    }
    if (!best) return null;
    used.add(best.id);
    chosen[i] = best.id;
  }
  const rest = pool.filter((p) => !used.has(p.id));
  const bench: Player[] = [];
  const gk = rest
    .filter((p) => p.main === 'GK')
    .sort((a, b) => currentAbility(b) - currentAbility(a))[0];
  if (gk) bench.push(gk);
  for (const p of [...rest].sort(
    (a, b) => currentAbility(b) - currentAbility(a) || (a.id < b.id ? -1 : 1),
  )) {
    if (bench.length >= SQUAD_LIMITS.benchSize) break;
    if (!bench.includes(p)) bench.push(p);
  }
  return { formation, starters: chosen as string[], bench: bench.map((p) => p.id) };
}
