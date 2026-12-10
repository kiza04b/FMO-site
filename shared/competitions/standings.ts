/**
 * Classificação DERIVADA da lista de resultados (nunca incrementada à mão): aplicar o mesmo
 * jogo duas vezes não muda nada, pois resultados são deduplicados por `fixtureId`.
 */
export interface MatchResult {
  fixtureId: string;
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
}

export type TiebreakCriterion =
  | 'goalDifference'
  | 'goalsFor'
  | 'headToHeadPoints'
  | 'headToHeadGoalDifference'
  | 'headToHeadGoalsFor'
  | 'wins'
  | 'awayGoals'
  | 'fewerGoalsAgainst';

export interface StandingsRules {
  pointsWin: number;
  pointsDraw: number;
  /** Critérios em ordem, depois de pontos. O último recurso é o id do clube (determinístico). */
  tiebreakers: TiebreakCriterion[];
}

export const DEFAULT_RULES: StandingsRules = {
  pointsWin: 3,
  pointsDraw: 1,
  tiebreakers: [
    'wins',
    'goalDifference',
    'goalsFor',
    'headToHeadPoints',
    'headToHeadGoalDifference',
    'headToHeadGoalsFor',
  ],
};

export interface Row {
  teamId: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  awayGoals: number;
  points: number;
  position: number;
}

function dedupe(results: readonly MatchResult[]): MatchResult[] {
  const map = new Map<string, MatchResult>();
  for (const r of results) {
    if (
      !Number.isInteger(r.homeGoals) ||
      !Number.isInteger(r.awayGoals) ||
      r.homeGoals < 0 ||
      r.awayGoals < 0
    ) {
      throw new Error(`Resultado inválido em ${r.fixtureId}.`);
    }
    map.set(r.fixtureId, r); // o último vence: reenviar o mesmo jogo não duplica
  }
  return [...map.values()];
}

function tally(
  teamIds: readonly string[],
  results: readonly MatchResult[],
  rules: StandingsRules,
): Map<string, Row> {
  const rows = new Map<string, Row>();
  for (const id of teamIds) {
    rows.set(id, {
      teamId: id,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      awayGoals: 0,
      points: 0,
      position: 0,
    });
  }
  for (const r of results) {
    const h = rows.get(r.home);
    const a = rows.get(r.away);
    if (!h || !a) continue;
    h.played++;
    a.played++;
    h.goalsFor += r.homeGoals;
    h.goalsAgainst += r.awayGoals;
    a.goalsFor += r.awayGoals;
    a.goalsAgainst += r.homeGoals;
    a.awayGoals += r.awayGoals;
    if (r.homeGoals > r.awayGoals) {
      h.wins++;
      a.losses++;
      h.points += rules.pointsWin;
    } else if (r.homeGoals < r.awayGoals) {
      a.wins++;
      h.losses++;
      a.points += rules.pointsWin;
    } else {
      h.draws++;
      a.draws++;
      h.points += rules.pointsDraw;
      a.points += rules.pointsDraw;
    }
  }
  for (const row of rows.values()) row.goalDifference = row.goalsFor - row.goalsAgainst;
  return rows;
}

function metric(c: TiebreakCriterion, row: Row, h2h: Map<string, Row> | null): number {
  switch (c) {
    case 'goalDifference':
      return row.goalDifference;
    case 'goalsFor':
      return row.goalsFor;
    case 'wins':
      return row.wins;
    case 'awayGoals':
      return row.awayGoals;
    case 'fewerGoalsAgainst':
      return -row.goalsAgainst;
    case 'headToHeadPoints':
      return h2h?.get(row.teamId)?.points ?? 0;
    case 'headToHeadGoalDifference':
      return h2h?.get(row.teamId)?.goalDifference ?? 0;
    case 'headToHeadGoalsFor':
      return h2h?.get(row.teamId)?.goalsFor ?? 0;
  }
}

/**
 * Ordena empatados em pontos. Confronto direto considera só jogos entre os empatados naquele grupo.
 * Quando um critério separa o grupo, os subgrupos ainda empatados recomeçam do início da lista
 * (regra usual de campeonatos), usando só os jogos entre os integrantes do subgrupo.
 */
function breakTies(group: Row[], results: readonly MatchResult[], rules: StandingsRules): Row[] {
  if (group.length <= 1) return group;
  const ids = group.map((r) => r.teamId);
  const inner = results.filter((r) => ids.includes(r.home) && ids.includes(r.away));
  const h2h = tally(ids, inner, rules);
  for (const c of rules.tiebreakers) {
    const values = group.map((r) => metric(c, r, h2h));
    if (new Set(values).size === 1) continue;
    const sorted = [...group].sort((a, b) => metric(c, b, h2h) - metric(c, a, h2h));
    const out: Row[] = [];
    let i = 0;
    while (i < sorted.length) {
      let j = i + 1;
      while (j < sorted.length && metric(c, sorted[j], h2h) === metric(c, sorted[i], h2h)) j++;
      const sub = sorted.slice(i, j);
      // Subgrupo menor que o original: reinicia os critérios; se for igual, o critério não separou.
      out.push(...(sub.length < group.length ? breakTies(sub, results, rules) : sub));
      i = j;
    }
    return out;
  }
  return [...group].sort((a, b) => (a.teamId < b.teamId ? -1 : 1)); // último recurso, determinístico
}

export function buildTable(
  teamIds: readonly string[],
  results: readonly MatchResult[],
  rules: StandingsRules = DEFAULT_RULES,
): Row[] {
  const clean = dedupe(results);
  const rows = [...tally(teamIds, clean, rules).values()];
  const byPoints = new Map<number, Row[]>();
  for (const r of rows) byPoints.set(r.points, [...(byPoints.get(r.points) ?? []), r]);
  const ordered: Row[] = [];
  for (const pts of [...byPoints.keys()].sort((a, b) => b - a)) {
    ordered.push(...breakTies(byPoints.get(pts)!, clean, rules));
  }
  return ordered.map((r, i) => ({ ...r, position: i + 1 }));
}

export interface PromotionRelegation {
  promoted: string[];
  relegated: string[];
}

/** Quem sobe (primeiros N) e quem cai (últimos M) numa tabela final. */
export function promotionRelegation(
  table: readonly Row[],
  promote: number,
  relegate: number,
): PromotionRelegation {
  if (promote < 0 || relegate < 0 || promote + relegate > table.length)
    throw new Error('Vagas inválidas.');
  return {
    promoted: table.slice(0, promote).map((r) => r.teamId),
    relegated: relegate ? table.slice(table.length - relegate).map((r) => r.teamId) : [],
  };
}

export interface ScorerLine {
  playerId: string;
  goals: number;
  assists: number;
  matches: number;
}

/** Artilharia/assistências a partir de linhas por jogo ({fixtureId, playerId, goals, assists}). */
export function leaderboard(
  lines: ReadonlyArray<{ fixtureId: string; playerId: string; goals: number; assists: number }>,
): ScorerLine[] {
  const seen = new Set<string>();
  const acc = new Map<string, ScorerLine>();
  for (const l of lines) {
    const key = `${l.fixtureId}|${l.playerId}`;
    if (seen.has(key)) continue; // idempotente
    seen.add(key);
    const cur = acc.get(l.playerId) ?? { playerId: l.playerId, goals: 0, assists: 0, matches: 0 };
    cur.goals += l.goals;
    cur.assists += l.assists;
    cur.matches++;
    acc.set(l.playerId, cur);
  }
  return [...acc.values()].sort(
    (a, b) =>
      b.goals - a.goals ||
      b.assists - a.assists ||
      a.matches - b.matches ||
      (a.playerId < b.playerId ? -1 : 1),
  );
}
