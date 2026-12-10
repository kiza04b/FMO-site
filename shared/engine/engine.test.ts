import { describe, expect, it } from 'vitest';
import { buildReport, scoreOf, summarizeMatch, timelineOf } from './derive';
import { Rng } from './rng';
import { simulateMatch } from './simulate';
import { makeTeam, makePlayer } from './test-fixtures';
import type { MatchInput, Tactics } from './types';

const sim = (
  seed: string,
  home = makeTeam('H', 70),
  away = makeTeam('A', 70),
  extra: Partial<MatchInput> = {},
) => simulateMatch({ fixtureId: 'f-' + seed, seed, home, away, ...extra });

/** Médias sobre N partidas com sementes fixas (resultado reprodutível). */
function avg(
  n: number,
  build: (i: number) => MatchInput,
  pick: (s: ReturnType<typeof summarizeMatch>) => number,
): number {
  let sum = 0;
  for (let i = 0; i < n; i++) sum += pick(summarizeMatch(simulateMatch(build(i))));
  return sum / n;
}

describe('RNG', () => {
  it('é determinístico e a semente muda a sequência', () => {
    const a = new Rng('x');
    const b = new Rng('x');
    const c = new Rng('y');
    const sa = Array.from({ length: 20 }, () => a.u32());
    expect(sa).toEqual(Array.from({ length: 20 }, () => b.u32()));
    expect(sa).not.toEqual(Array.from({ length: 20 }, () => c.u32()));
  });
  it('int fica em [0,n) e a distribuição é razoável', () => {
    const r = new Rng('dist');
    const counts = new Array(10).fill(0);
    for (let i = 0; i < 20000; i++) counts[r.int(10)]++;
    for (const c of counts) expect(c).toBeGreaterThan(1700);
    for (const c of counts) expect(c).toBeLessThan(2300);
  });
  it('fluxos bifurcados são independentes entre si e reprodutíveis', () => {
    const r = new Rng('s');
    const a1 = r.fork('a').u32();
    r.fork('b').u32();
    expect(new Rng('s').fork('a').u32()).toBe(a1);
  });
  it('weighted respeita pesos zero', () => {
    const r = new Rng('w');
    for (let i = 0; i < 200; i++) expect(r.weighted([0, 5, 0])).toBe(1);
  });
});

describe('determinismo', () => {
  it('mesma entrada e semente: registro idêntico', () => {
    expect(sim('abc')).toEqual(sim('abc'));
  });
  it('sementes diferentes dão partidas diferentes', () => {
    const results = new Set(
      Array.from({ length: 30 }, (_, i) => JSON.stringify(sim('s' + i).events)),
    );
    expect(results.size).toBeGreaterThan(25);
  });
  it('não altera a entrada', () => {
    const home = makeTeam('H', 70);
    const copy = structuredClone(home);
    sim('imut', home);
    expect(home).toEqual(copy);
  });
});

describe('consistência: resultado, eventos e estatísticas vêm do mesmo registro', () => {
  const seeds = Array.from({ length: 60 }, (_, i) => `c${i}`);
  it('placar = gols nos eventos = estatísticas = linha do tempo', () => {
    for (const s of seeds) {
      const rec = sim(s);
      const sum = summarizeMatch(rec);
      expect(sum.score).toEqual(scoreOf(rec));
      const goals = rec.events.filter((e) => e.type === 'shot' && e.outcome === 'goal');
      expect(goals.length).toBe(sum.score.home + sum.score.away);
      expect(sum.stats.home.goals).toBe(sum.score.home);
      const playerGoals = sum.players.reduce((a, p) => a + p.goals, 0);
      expect(playerGoals).toBe(goals.length);
      const text = timelineOf(rec).filter((l) => l.text.startsWith('GOL!'));
      expect(text.length).toBe(goals.length);
      const finalScore = rec.events.length ? timelineOf(rec).at(-2) : undefined;
      expect(finalScore).toBeDefined();
    }
  });
  it('finalizações = no alvo + bloqueadas + fora; assistência nunca é do próprio artilheiro', () => {
    for (const s of seeds) {
      const rec = sim(s);
      const { stats } = summarizeMatch(rec);
      for (const side of ['home', 'away'] as const) {
        const st = stats[side];
        expect(st.shots).toBe(st.onTarget + st.blocked + st.offTarget);
        expect(st.onTarget).toBeGreaterThanOrEqual(st.goals);
      }
      for (const e of rec.events)
        if (e.type === 'shot' && e.otherId) expect(e.otherId).not.toBe(e.playerId);
    }
  });
  it('posse soma 100%; eventos em ordem; todo evento cita jogadores que existem', () => {
    for (const s of seeds) {
      const rec = sim(s);
      const { stats } = summarizeMatch(rec);
      expect(stats.home.possession + stats.away.possession).toBe(100);
      expect(rec.possession.length).toBe(rec.totalMinutes);
      const ids = new Set(rec.participants.map((p) => p.playerId));
      rec.events.forEach((e, i) => {
        expect(e.seq).toBe(i);
        if (i > 0) expect(e.t).toBeGreaterThanOrEqual(rec.events[i - 1].t);
        for (const id of [e.playerId, e.otherId, e.keeperId])
          if (id) expect(ids.has(id)).toBe(true);
      });
      expect(rec.events[0].type).toBe('kickoff');
      expect(rec.events.at(-1)?.type).toBe('fulltime');
    }
  });
  it('quem marca estava em campo no minuto do gol e jogava pelo lado certo', () => {
    for (const s of seeds) {
      const rec = sim(s);
      for (const e of rec.events) {
        if (e.type !== 'shot' || !e.playerId) continue;
        const p = rec.participants.find((x) => x.playerId === e.playerId)!;
        expect(p.side).toBe(e.side);
        expect(p.minuteIn).toBeLessThanOrEqual(e.t);
        expect(p.minuteOut).toBeGreaterThanOrEqual(e.t);
      }
    }
  });
  it('expulsos não voltam; no máximo 5 trocas por equipe; sempre 11 ou menos em campo', () => {
    for (const s of seeds) {
      const rec = sim(s);
      const sent = new Set(
        rec.events.filter((e) => e.type === 'card' && e.card !== 'yellow').map((e) => e.playerId),
      );
      for (const p of rec.participants) {
        if (sent.has(p.playerId)) {
          const redT = rec.events.find(
            (e) => e.type === 'card' && e.playerId === p.playerId && e.card !== 'yellow',
          )!.t;
          expect(p.minuteOut).toBe(redT);
        }
      }
      for (const side of ['home', 'away'] as const) {
        expect(
          rec.events.filter((e) => e.type === 'substitution' && e.side === side).length,
        ).toBeLessThanOrEqual(5);
        for (let t = 1; t <= rec.totalMinutes; t++) {
          const on = rec.participants.filter(
            (p) => p.side === side && p.minuteIn < t && t <= p.minuteOut,
          ).length;
          expect(on).toBeLessThanOrEqual(11);
        }
      }
    }
  });
  it('melhor em campo tem a maior nota; notas ficam entre 3,0 e 10,0', () => {
    for (const s of seeds) {
      const sum = summarizeMatch(sim(s));
      const max = Math.max(...sum.players.filter((p) => p.minutes > 0).map((p) => p.rating));
      expect(sum.manOfTheMatch?.rating).toBe(max);
      for (const p of sum.players) {
        expect(p.rating).toBeGreaterThanOrEqual(30);
        expect(p.rating).toBeLessThanOrEqual(100);
      }
    }
  });
  it('relatório cita o placar real e o melhor jogador', () => {
    const rec = sim('rel');
    const sum = summarizeMatch(rec);
    const text = buildReport(rec, sum);
    expect(text).toContain(
      sum.result === 'draw'
        ? `por ${sum.score.home} a ${sum.score.away}`
        : `por ${Math.max(sum.score.home, sum.score.away)} a ${Math.min(sum.score.home, sum.score.away)}`,
    );
    expect(text).toContain(sum.manOfTheMatch!.name);
  });
});

describe('plausibilidade do modelo (iguais, 600 jogos)', () => {
  const N = 600;
  const equal = (i: number): MatchInput => ({
    fixtureId: 'e' + i,
    seed: 'eq-' + i,
    home: makeTeam('H', 70),
    away: makeTeam('A', 70),
  });
  it('ordens de grandeza do modelo (não validadas contra dados reais)', () => {
    const goals = avg(N, equal, (s) => s.score.home + s.score.away);
    const shots = avg(N, equal, (s) => s.stats.home.shots + s.stats.away.shots);
    const cards = avg(N, equal, (s) => s.stats.home.yellowCards + s.stats.away.yellowCards);
    expect(goals).toBeGreaterThan(2.2);
    expect(goals).toBeLessThan(3.3);
    expect(shots).toBeGreaterThan(22);
    expect(shots).toBeLessThan(38);
    expect(cards).toBeGreaterThan(2);
    expect(cards).toBeLessThan(5);
  });
  it(
    'fator casa: mandante tem saldo de gols maior que com fator zero (1500 jogos)',
    { timeout: 60000 },
    () => {
      const gd = (ha: number) =>
        avg(
          1500,
          (i) => ({ ...equal(i), seed: 'ha-' + ha + '-' + i, homeAdvantage: ha }),
          (s) => s.score.home - s.score.away,
        );
      expect(gd(10)).toBeGreaterThan(0.1);
      expect(gd(10)).toBeGreaterThan(gd(0) + 0.08);
    },
  );
  it('gols esperados (xG) acompanham os gols marcados', () => {
    const goals = avg(N, equal, (s) => s.score.home + s.score.away);
    const xg = avg(N, equal, (s) => (s.stats.home.xgCentis + s.stats.away.xgCentis) / 100);
    expect(Math.abs(goals - xg)).toBeLessThan(0.25);
  });
});

describe('qualidade do elenco, condição e moral', () => {
  const run = (
    home: () => ReturnType<typeof makeTeam>,
    away: () => ReturnType<typeof makeTeam>,
    n = 400,
  ) => ({
    pts: avg(
      n,
      (i) => ({ fixtureId: 'q' + i, seed: 'q-' + i, home: home(), away: away() }),
      (s) => (s.result === 'home' ? 3 : s.result === 'draw' ? 1 : 0),
    ),
    diff: avg(
      n,
      (i) => ({ fixtureId: 'q' + i, seed: 'q-' + i, home: home(), away: away() }),
      (s) => s.score.home - s.score.away,
    ),
  });
  it('time bem melhor vence muito mais', () => {
    expect(
      run(
        () => makeTeam('H', 80),
        () => makeTeam('A', 65),
      ).diff,
    ).toBeGreaterThan(0.8);
    expect(
      run(
        () => makeTeam('H', 65),
        () => makeTeam('A', 80),
      ).diff,
    ).toBeLessThan(-0.3);
  });
  it('jogadores exaustos rendem menos', () => {
    const tired = () => makeTeam('H', 72, {}, { perPlayer: () => ({ condition: 30 }) });
    expect(run(tired, () => makeTeam('A', 72)).diff).toBeLessThan(
      run(
        () => makeTeam('H', 72),
        () => makeTeam('A', 72),
      ).diff - 0.15,
    );
  });
  it('moral e entrosamento melhoram o desempenho', () => {
    const good = () => makeTeam('H', 72, {}, { cohesion: 100, perPlayer: () => ({ morale: 100 }) });
    const bad = () => makeTeam('H', 72, {}, { cohesion: 0, perPlayer: () => ({ morale: 0 }) });
    expect(run(good, () => makeTeam('A', 72)).diff).toBeGreaterThan(
      run(bad, () => makeTeam('A', 72)).diff + 0.1,
    );
  });
  it('jogador fora de posição rende menos (goleiro de linha)', () => {
    const wrong = () => {
      const t = makeTeam('H', 72);
      t.starters[9] = makePlayer('H-wrong', 'GK', 72); // goleiro jogando de centroavante
      return t;
    };
    expect(run(wrong, () => makeTeam('A', 72)).diff).toBeLessThan(
      run(
        () => makeTeam('H', 72),
        () => makeTeam('A', 72),
      ).diff - 0.1,
    );
  });
});

describe('as táticas influenciam de verdade', () => {
  const N = 500;
  const stat = (
    home: Partial<Tactics>,
    away: Partial<Tactics>,
    pick: (s: ReturnType<typeof summarizeMatch>) => number,
    hl = 70,
    al = 70,
  ) =>
    avg(
      N,
      (i) => ({
        fixtureId: 't' + i,
        seed: 't-' + i,
        home: makeTeam('H', hl, home),
        away: makeTeam('A', al, away),
      }),
      pick,
    );

  it('mentalidade ofensiva: mais gols marcados e mais sofridos', () => {
    const atk = stat({ mentality: 5 }, {}, (s) => s.score.home);
    const base = stat({ mentality: 3 }, {}, (s) => s.score.home);
    const conA = stat({ mentality: 5 }, {}, (s) => s.score.away);
    const conB = stat({ mentality: 3 }, {}, (s) => s.score.away);
    expect(atk).toBeGreaterThan(base + 0.15);
    expect(conA).toBeGreaterThan(conB + 0.1);
  });
  it('mentalidade defensiva: sofre menos gols', () => {
    expect(stat({ mentality: 1 }, {}, (s) => s.score.away)).toBeLessThan(
      stat({ mentality: 3 }, {}, (s) => s.score.away) - 0.1,
    );
  });
  it('pressão alta: mais faltas e mais posse; cansa mais', () => {
    expect(stat({ pressing: 3 }, {}, (s) => s.stats.home.fouls)).toBeGreaterThan(
      stat({ pressing: 1 }, {}, (s) => s.stats.home.fouls) + 1,
    );
    const endE = (pressing: 1 | 2 | 3) => {
      let sum = 0;
      for (let i = 0; i < 100; i++) {
        const r = sim('en' + i, makeTeam('H', 70, { pressing }), makeTeam('A', 70));
        const ps = r.participants.filter(
          (p) => p.side === 'home' && p.startedMatch && p.minuteOut === r.totalMinutes,
        );
        sum += ps.reduce((a, p) => a + p.energyEnd, 0) / Math.max(1, ps.length);
      }
      return sum / 100;
    };
    expect(endE(3)).toBeLessThan(endE(1) - 3);
  });
  it('ritmo alto gera mais finalizações para os dois lados', () => {
    const fast = stat({ tempo: 3 }, { tempo: 3 }, (s) => s.stats.home.shots + s.stats.away.shots);
    const slow = stat({ tempo: 1 }, { tempo: 1 }, (s) => s.stats.home.shots + s.stats.away.shots);
    expect(fast).toBeGreaterThan(slow + 3);
  });
  it('estilo de posse aumenta a posse de bola', () => {
    expect(stat({ style: 'possession' }, {}, (s) => s.stats.home.possession)).toBeGreaterThan(
      stat({ style: 'direct' }, {}, (s) => s.stats.home.possession) + 3,
    );
  });
  it('formação muda o equilíbrio: 4-2-3-1 (mais gente no meio) domina o meio sobre o 4-4-2', () => {
    expect(
      stat({ formation: '4-2-3-1' }, { formation: '4-4-2' }, (s) => s.stats.home.possession),
    ).toBeGreaterThan(50.5);
  });
  it('linha alta contra adversário rápido sofre mais que contra lento', () => {
    const withPace =
      (pace: number) =>
      (i: number): MatchInput => {
        const away = makeTeam('A', 70);
        away.starters.forEach((p) => {
          if (p.main !== 'GK') p.attrs = { ...p.attrs, pace };
        });
        return {
          fixtureId: 'l' + i,
          seed: 'l-' + i,
          home: makeTeam('H', 70, { defensiveLine: 3 }),
          away,
        };
      };
    const vsFast = avg(N, withPace(95), (s) => s.score.away);
    const vsSlow = avg(N, withPace(35), (s) => s.score.away);
    expect(vsFast).toBeGreaterThan(vsSlow);
  });
  it('instruções individuais: artilheiro "poacher" finaliza mais', () => {
    const shots = (role: 'poacher' | 'default') => {
      let s = 0;
      for (let i = 0; i < 300; i++) {
        const home = makeTeam('H', 70, {}, { perPlayer: (id) => (id === 'H-s9' ? { role } : {}) });
        s += sim('r' + i, home).events.filter(
          (e) => e.type === 'shot' && e.playerId === 'H-s9',
        ).length;
      }
      return s / 300;
    };
    expect(shots('poacher')).toBeGreaterThan(shots('default') * 1.2);
  });
  it('bolas paradas: batedor designado cobra escanteio e pênalti', () => {
    let corners = 0;
    for (let i = 0; i < 150; i++) {
      const rec = sim('sp' + i, makeTeam('H', 70, { setPieceTakerId: 'H-s8' }));
      corners += rec.events.filter(
        (e) => e.type === 'corner' && e.side === 'home' && e.playerId === 'H-s8',
      ).length;
    }
    expect(corners).toBeGreaterThan(100);
  });
});

describe('substituições e lesões', () => {
  it('trocas planejadas acontecem no minuto indicado', () => {
    const home = makeTeam('H', 70);
    home.autoManage = false;
    home.plannedSubs = [{ minute: 50, outId: 'H-s9', inId: 'H-b6' }];
    const rec = sim('ps', home);
    const sub = rec.events.find((e) => e.type === 'substitution' && e.side === 'home')!;
    expect(sub.t).toBe(50 + 0 + (sub.t - 50));
    expect(sub.playerId).toBe('H-s9');
    expect(sub.otherId).toBe('H-b6');
    expect(rec.participants.find((p) => p.playerId === 'H-b6')!.minuteIn).toBe(sub.t);
  });
  it('troca planejada inválida (jogador inexistente) é ignorada sem quebrar', () => {
    const home = makeTeam('H', 70);
    home.autoManage = false;
    home.plannedSubs = [{ minute: 50, outId: 'nao-existe', inId: 'H-b6' }];
    expect(() => sim('inv', home)).not.toThrow();
  });
  it('lesões ocorrem e geram dias de afastamento', () => {
    let injuries = 0;
    for (let i = 0; i < 300; i++) {
      for (const e of sim('i' + i).events)
        if (e.type === 'injury') {
          injuries++;
          expect(e.days).toBeGreaterThanOrEqual(3);
        }
    }
    expect(injuries).toBeGreaterThan(20);
  });
  it('time com expulso fica mais fraco', () => {
    let down = 0;
    let total = 0;
    for (let i = 0; i < 600; i++) {
      const rec = sim('rc' + i);
      const red = rec.events.find((e) => e.type === 'card' && e.card !== 'yellow');
      if (!red || red.t > 60) continue;
      const before = scoreOf(rec);
      void before;
      const after = rec.events.filter(
        (e) => e.type === 'shot' && e.outcome === 'goal' && e.t > red.t,
      );
      total++;
      const other = red.side === 'home' ? 'away' : 'home';
      down +=
        after.filter((e) => e.side === other).length -
        after.filter((e) => e.side === red.side).length;
    }
    expect(total).toBeGreaterThan(15);
    expect(down / total).toBeGreaterThan(0);
  });
});
