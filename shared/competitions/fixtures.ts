/** Geração de calendários. Funções puras e determinísticas (sem sorteio). */
export interface Pairing {
  home: string;
  away: string;
}
export type Round = Pairing[];

/**
 * Pontos corridos pelo método do círculo. Com número ímpar de times, quem folga em cada rodada é
 * omitido. `doubleRound` acrescenta o returno com os mandos invertidos. Os mandos alternam para
 * que ninguém jogue muitas vezes seguidas em casa.
 */
export function roundRobin(
  teamIds: readonly string[],
  opts: { doubleRound?: boolean } = {},
): Round[] {
  const ids = [...teamIds];
  if (new Set(ids).size !== ids.length) throw new Error('Times repetidos.');
  if (ids.length < 2) return [];
  const BYE = '\u0000bye';
  if (ids.length % 2 === 1) ids.push(BYE);
  const n = ids.length;
  const rounds: Round[] = [];
  let arr = [...ids];
  for (let r = 0; r < n - 1; r++) {
    const round: Round = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a === BYE || b === BYE) continue;
      // Mando por paridade do par (tabela de Berger): um time desloca-se uma posição por rodada,
      // então a paridade do índice do par o faz alternar mando; o time fixo alterna por rodada.
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1;
      round.push(flip ? { home: b, away: a } : { home: a, away: b });
    }
    rounds.push(round);
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  if (opts.doubleRound) {
    const second = rounds.map((rd) => rd.map((p) => ({ home: p.away, away: p.home })));
    return [...rounds, ...second];
  }
  return rounds;
}

/** Distribui times em grupos em "cobrinha" pela ordem de cabeças de chave (melhor primeiro). */
export function makeGroups(seededTeamIds: readonly string[], groupCount: number): string[][] {
  if (groupCount < 1 || seededTeamIds.length < groupCount * 2)
    throw new Error('Grupos insuficientes.');
  const groups: string[][] = Array.from({ length: groupCount }, () => []);
  seededTeamIds.forEach((id, i) => {
    const row = Math.floor(i / groupCount);
    const col = i % groupCount;
    groups[row % 2 === 0 ? col : groupCount - 1 - col].push(id);
  });
  return groups;
}
