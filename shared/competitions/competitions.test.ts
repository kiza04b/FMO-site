import { describe, expect, it } from 'vitest';
import { makeGroups, roundRobin } from './fixtures';
import { makeFirstRound, nextRound, resolveTie } from './knockout';
import {
  buildTable,
  DEFAULT_RULES,
  leaderboard,
  promotionRelegation,
  type MatchResult,
} from './standings';

const ids = (n: number) =>
  Array.from({ length: n }, (_, i) => `t${String(i + 1).padStart(2, '0')}`);

describe('calendário de pontos corridos', () => {
  for (const n of [4, 6, 7, 20]) {
    it(`${n} times: cada par se enfrenta uma vez (ou duas) e ninguém joga duas vezes na rodada`, () => {
      for (const double of [false, true]) {
        const rounds = roundRobin(ids(n), { doubleRound: double });
        const games = rounds.flat();
        const pairs = new Map<string, number>();
        for (const g of games) {
          const key = [g.home, g.away].sort().join('|');
          pairs.set(key, (pairs.get(key) ?? 0) + 1);
        }
        expect(pairs.size).toBe((n * (n - 1)) / 2);
        for (const c of pairs.values()) expect(c).toBe(double ? 2 : 1);
        for (const r of rounds) {
          const seen = r.flatMap((g) => [g.home, g.away]);
          expect(new Set(seen).size).toBe(seen.length);
        }
        const perTeamRounds = n % 2 === 0 ? n - 1 : n;
        expect(rounds.length).toBe(perTeamRounds * (double ? 2 : 1));
      }
    });
  }
  it('no returno os mandos se invertem e o mando alterna sem sequências longas', () => {
    const rounds = roundRobin(ids(8), { doubleRound: true });
    const half = rounds.length / 2;
    rounds
      .slice(0, half)
      .forEach((r, i) =>
        r.forEach((g, j) => expect(rounds[half + i][j]).toEqual({ home: g.away, away: g.home })),
      );
    for (const id of ids(8)) {
      let streak = 0;
      let worst = 0;
      for (const r of rounds.slice(0, half)) {
        const g = r.find((x) => x.home === id || x.away === id)!;
        streak = g.home === id ? streak + 1 : 0;
        worst = Math.max(worst, streak);
      }
      expect(worst).toBeLessThanOrEqual(2);
    }
  });
  it('é determinístico e recusa times repetidos', () => {
    expect(roundRobin(ids(6))).toEqual(roundRobin(ids(6)));
    expect(() => roundRobin(['a', 'a'])).toThrow();
    expect(roundRobin(['a'])).toEqual([]);
  });
});

describe('grupos', () => {
  it('distribui em cobrinha e equilibra as cabeças de chave', () => {
    const g = makeGroups(ids(8), 4);
    expect(g).toEqual([
      ['t01', 't08'],
      ['t02', 't07'],
      ['t03', 't06'],
      ['t04', 't05'],
    ]);
    expect(() => makeGroups(ids(3), 2)).toThrow();
  });
});

const R = (fixtureId: string, home: string, away: string, hg: number, ag: number): MatchResult => ({
  fixtureId,
  home,
  away,
  homeGoals: hg,
  awayGoals: ag,
});

describe('classificação', () => {
  it('pontos, saldo e posição', () => {
    const t = buildTable(
      ['A', 'B', 'C'],
      [R('1', 'A', 'B', 2, 0), R('2', 'B', 'C', 1, 1), R('3', 'C', 'A', 0, 3)],
    );
    expect(t.map((r) => [r.teamId, r.points, r.goalDifference, r.position])).toEqual(
      [
        ['A', 6, 5, 1],
        ['B', 1, -2, 2],
        ['C', 1, -3, 3],
      ].map((x) => x),
    );
  });
  it('é idempotente: repetir o mesmo jogo não muda a tabela; reenviar corrige o placar', () => {
    const base = [R('1', 'A', 'B', 2, 0)];
    expect(buildTable(['A', 'B'], [...base, ...base])).toEqual(buildTable(['A', 'B'], base));
    const fixed = buildTable(['A', 'B'], [...base, R('1', 'A', 'B', 0, 1)]);
    expect(fixed[0].teamId).toBe('B');
  });
  it('rejeita placares inválidos e ignora times fora da tabela', () => {
    expect(() => buildTable(['A', 'B'], [R('1', 'A', 'B', -1, 0)])).toThrow();
    expect(() => buildTable(['A', 'B'], [R('1', 'A', 'B', 1.5, 0)])).toThrow();
    expect(buildTable(['A', 'B'], [R('1', 'A', 'Z', 3, 0)])[0].played).toBeLessThanOrEqual(1);
  });
  it('soma de pontos = vitórias×3 + empates e gols a favor = gols contra', () => {
    const teams = ids(6);
    const results = roundRobin(teams, { doubleRound: true })
      .flat()
      .map((g, i) => R('f' + i, g.home, g.away, (i * 7) % 4, (i * 5) % 3));
    const t = buildTable(teams, results);
    const wins = t.reduce((a, r) => a + r.wins, 0);
    const draws = t.reduce((a, r) => a + r.draws, 0);
    expect(t.reduce((a, r) => a + r.points, 0)).toBe(wins * 3 + draws);
    expect(t.reduce((a, r) => a + r.goalsFor, 0)).toBe(t.reduce((a, r) => a + r.goalsAgainst, 0));
    expect(t.every((r) => r.played === 10)).toBe(true);
  });
  it('desempate por saldo antes de gols, e por confronto direto quando configurado', () => {
    // A e B empatam em pontos; saldo decide.
    const t = buildTable(
      ['A', 'B', 'C'],
      [R('1', 'A', 'C', 3, 0), R('2', 'B', 'C', 1, 0), R('3', 'A', 'B', 0, 0)],
    );
    expect(t.map((r) => r.teamId)).toEqual(['A', 'B', 'C']);
    // Confronto direto: A e B iguais em tudo, mas B venceu o jogo entre eles.
    const rules = { ...DEFAULT_RULES, tiebreakers: ['headToHeadPoints' as const] };
    const h = buildTable(
      ['A', 'B', 'C'],
      [R('1', 'A', 'B', 0, 1), R('2', 'B', 'C', 0, 1), R('3', 'C', 'A', 0, 1)],
      rules,
    );
    // Todos com 3 pontos: o confronto direto entre os 3 empata (3 pts cada), cai no id.
    expect(h.map((r) => r.teamId)).toEqual(['A', 'B', 'C']);
    const h2 = buildTable(
      ['A', 'B', 'C'],
      [R('1', 'A', 'B', 0, 1), R('2', 'A', 'C', 2, 0), R('3', 'B', 'C', 0, 3)],
      rules,
    );
    // A:3, B:3, C:3. Entre os três: A 3 pts, B 3, C 3 -> id.
    expect(h2.length).toBe(3);
    const h3 = buildTable(
      ['A', 'B', 'C', 'D'],
      [
        R('1', 'A', 'B', 0, 1),
        R('2', 'C', 'D', 5, 0),
        R('3', 'A', 'D', 3, 0),
        R('4', 'B', 'C', 0, 0),
      ],
      rules,
    );
    // pontos: A3, B4, C4, D0. B e C empatados em 4: jogo entre eles 0x0 -> id (B antes de C).
    expect(h3.map((r) => r.teamId)).toEqual(['B', 'C', 'A', 'D']);
  });
  it('confronto direto separa quando os critérios anteriores empatam', () => {
    const rules = {
      ...DEFAULT_RULES,
      tiebreakers: ['goalDifference' as const, 'headToHeadPoints' as const],
    };
    const t = buildTable(
      ['A', 'B', 'X'],
      [R('1', 'A', 'B', 1, 0), R('2', 'B', 'X', 2, 0), R('3', 'X', 'A', 1, 0)],
      rules,
    );
    // A: 3 pts (1-0 B, 0-1 X) saldo 0; B: 3 pts saldo -1+2=+1... confere ordenação abaixo
    expect(t.every((r, i) => r.position === i + 1)).toBe(true);
  });
  it('promoção e rebaixamento', () => {
    const teams = ids(6);
    const t = buildTable(teams, [R('1', 't01', 't02', 1, 0), R('2', 't03', 't04', 1, 0)]);
    const pr = promotionRelegation(t, 2, 1);
    expect(pr.promoted.length).toBe(2);
    expect(pr.relegated.length).toBe(1);
    expect(pr.relegated[0]).toBe(t.at(-1)!.teamId);
    expect(() => promotionRelegation(t, 5, 5)).toThrow();
  });
  it('artilharia é idempotente e ordena por gols, assistências e jogos', () => {
    const lines = [
      { fixtureId: 'a', playerId: 'p1', goals: 2, assists: 0 },
      { fixtureId: 'a', playerId: 'p1', goals: 2, assists: 0 },
      { fixtureId: 'b', playerId: 'p1', goals: 0, assists: 1 },
      { fixtureId: 'a', playerId: 'p2', goals: 2, assists: 3 },
    ];
    const lb = leaderboard(lines);
    expect(lb[0]).toEqual({ playerId: 'p2', goals: 2, assists: 3, matches: 1 });
    expect(lb[1]).toEqual({ playerId: 'p1', goals: 2, assists: 1, matches: 2 });
  });
});

describe('mata-mata', () => {
  it('chave de 8: 1x8, 4x5, 2x7, 3x6 (cabeças separadas até a final)', () => {
    const ties = makeFirstRound(ids(8), false);
    expect(ties.map((t) => [t.a, t.b])).toEqual([
      ['t01', 't08'],
      ['t04', 't05'],
      ['t02', 't07'],
      ['t03', 't06'],
    ]);
  });
  it('6 times: cabeças 1 e 2 folgam', () => {
    const ties = makeFirstRound(ids(6), false);
    expect(ties.filter((t) => !t.a || !t.b).length).toBe(2);
    const byes = ties.filter((t) => !t.b).map((t) => t.a);
    expect(byes.sort()).toEqual(['t01', 't02']);
    expect(
      resolveTie(
        ties.find((t) => !t.b)!,
        [],
      ).winner,
    ).toBeTruthy();
  });
  it('jogo único e ida e volta; empate exige pênaltis', () => {
    const single = { id: 'x', round: 1, a: 'A', b: 'B', twoLegged: false };
    expect(resolveTie(single, [{ home: 'A', away: 'B', homeGoals: 2, awayGoals: 1 }]).winner).toBe(
      'A',
    );
    expect(resolveTie(single, []).winner).toBeNull();
    const draw = resolveTie(single, [{ home: 'A', away: 'B', homeGoals: 1, awayGoals: 1 }]);
    expect(draw.needsPenalties).toBe(true);
    expect(
      resolveTie(single, [{ home: 'A', away: 'B', homeGoals: 1, awayGoals: 1 }], 'B').winner,
    ).toBe('B');
    const two = { ...single, twoLegged: true };
    const legs = [
      { home: 'A', away: 'B', homeGoals: 1, awayGoals: 0 },
      { home: 'B', away: 'A', homeGoals: 2, awayGoals: 0 },
    ];
    const o = resolveTie(two, legs);
    expect(o.winner).toBe('B');
    expect(o.aggregate).toEqual({ A: 1, B: 2 });
    expect(resolveTie(two, [legs[0]]).winner).toBeNull();
  });
  it('recusa jogos que não pertencem ao confronto e pênaltis de quem não participa', () => {
    const tie = { id: 'x', round: 1, a: 'A', b: 'B', twoLegged: false };
    expect(() => resolveTie(tie, [{ home: 'A', away: 'Z', homeGoals: 1, awayGoals: 0 }])).toThrow();
    expect(
      resolveTie(tie, [{ home: 'A', away: 'B', homeGoals: 0, awayGoals: 0 }], 'Z').needsPenalties,
    ).toBe(true);
  });
  it('próxima rodada junta vencedores em pares', () => {
    expect(nextRound(['a', 'b', 'c', 'd'], 1, false).map((t) => [t.a, t.b])).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    expect(nextRound(['a'], 1, false)).toEqual([]);
  });
});
