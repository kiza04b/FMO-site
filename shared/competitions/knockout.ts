/** Mata-mata: chaveamento, resolução de confrontos (jogo único ou ida e volta) e avanço. */
export interface Tie {
  id: string;
  round: number;
  a: string | null;
  b: string | null;
  twoLegged: boolean;
}

export interface Leg {
  /** Quem jogou em casa nesta partida. */
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
}

export interface TieOutcome {
  winner: string | null;
  /** Se empatado no agregado: precisa de prorrogação/pênaltis (informar `penaltyWinner`). */
  needsPenalties: boolean;
  aggregate: Record<string, number>;
}

/** Ordem padrão de cabeças de chave: 1x último, 2x penúltimo... em chave de potência de 2. */
function bracketOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

/**
 * Primeira rodada de uma chave com cabeças de chave. Se o número de times não é potência de 2,
 * os melhores cabeças folgam (avançam direto) e a vaga vazia fica `null`.
 */
export function makeFirstRound(seededTeamIds: readonly string[], twoLegged: boolean): Tie[] {
  const n = seededTeamIds.length;
  if (n < 2) throw new Error('Mata-mata precisa de pelo menos 2 times.');
  let size = 2;
  while (size < n) size *= 2;
  const order = bracketOrder(size);
  const slot = (seed: number) => (seed <= n ? seededTeamIds[seed - 1] : null);
  const ties: Tie[] = [];
  for (let i = 0; i < size; i += 2) {
    ties.push({
      id: `r1-${i / 2 + 1}`,
      round: 1,
      a: slot(order[i]),
      b: slot(order[i + 1]),
      twoLegged,
    });
  }
  return ties;
}

export function resolveTie(tie: Tie, legs: readonly Leg[], penaltyWinner?: string): TieOutcome {
  if (!tie.a || !tie.b) {
    const w = tie.a ?? tie.b;
    return { winner: w, needsPenalties: false, aggregate: {} };
  }
  const need = tie.twoLegged ? 2 : 1;
  const agg: Record<string, number> = { [tie.a]: 0, [tie.b]: 0 };
  for (const l of legs) {
    if (!(l.home in agg) || !(l.away in agg) || l.home === l.away)
      throw new Error('Jogo não pertence ao confronto.');
    agg[l.home] += l.homeGoals;
    agg[l.away] += l.awayGoals;
  }
  if (legs.length < need) return { winner: null, needsPenalties: false, aggregate: agg };
  if (legs.length > need) throw new Error('Jogos demais para o confronto.');
  if (agg[tie.a] !== agg[tie.b])
    return {
      winner: agg[tie.a] > agg[tie.b] ? tie.a : tie.b,
      needsPenalties: false,
      aggregate: agg,
    };
  if (penaltyWinner === tie.a || penaltyWinner === tie.b)
    return { winner: penaltyWinner, needsPenalties: false, aggregate: agg };
  return { winner: null, needsPenalties: true, aggregate: agg };
}

/** Próxima rodada a partir dos vencedores (na ordem dos confrontos). */
export function nextRound(
  winners: readonly (string | null)[],
  round: number,
  twoLegged: boolean,
): Tie[] {
  if (winners.length < 2 || winners.length % 2 !== 0) return [];
  const ties: Tie[] = [];
  for (let i = 0; i < winners.length; i += 2) {
    ties.push({
      id: `r${round + 1}-${i / 2 + 1}`,
      round: round + 1,
      a: winners[i],
      b: winners[i + 1],
      twoLegged,
    });
  }
  return ties;
}
