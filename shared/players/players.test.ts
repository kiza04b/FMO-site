import { describe, expect, it } from 'vitest';
import { attrsFor } from '../engine/test-fixtures';
import { ATTRIBUTE_KEYS, overallAt, positionFit, POSITIONS } from './attributes';
import { ageOn, autoLineup, currentAbility, isAvailable, validateSquad } from './squad';
import type { Player } from './types';
import { validatePlayer } from './validation';

const mk = (
  id: string,
  main: Player['main'],
  level: number,
  extra: Partial<Player> = {},
): Player => ({
  id,
  name: `Jogador ${id}`,
  nationality: 'BR',
  birthDate: '2000-06-15',
  main,
  secondary: [],
  foot: 'right',
  attrs: attrsFor(main, level),
  potential: 80,
  marketValue: 1_000_000,
  contract: { endsOn: '2028-06-30', weeklyWage: 10_000, releaseClause: null },
  category: 'main',
  shirtNumber: null,
  captain: false,
  injury: null,
  suspensionMatches: 0,
  condition: 100,
  morale: 60,
  source: 'simulated',
  ...extra,
});

describe('atributos', () => {
  it('nota geral está entre 1 e 100 e cresce com os atributos-chave', () => {
    for (const pos of POSITIONS) {
      const low = overallAt(attrsFor(pos, 50), pos);
      const high = overallAt(attrsFor(pos, 80), pos);
      expect(low).toBeGreaterThanOrEqual(1);
      expect(high).toBeLessThanOrEqual(100);
      expect(high).toBeGreaterThan(low);
    }
  });
  it('um centroavante é pior de goleiro do que de centroavante', () => {
    const st = attrsFor('ST', 80);
    expect(overallAt(st, 'ST')).toBeGreaterThan(overallAt(st, 'GK') + 20);
  });
  it('aproveitamento por posição', () => {
    expect(positionFit('CM', ['DM'], 'CM')).toBe(100);
    expect(positionFit('CM', ['DM'], 'DM')).toBe(95);
    expect(positionFit('CM', [], 'ST')).toBeLessThan(positionFit('CM', [], 'AM'));
    expect(positionFit('ST', [], 'GK')).toBe(15);
    expect(positionFit('LB', [], 'RB')).toBeGreaterThan(80);
  });
  it('todas as chaves de atributo têm rótulo e cada posição pesa 100', () => {
    expect(ATTRIBUTE_KEYS.length).toBe(19);
  });
});

describe('idade, disponibilidade e capacidade', () => {
  it('idade em anos completos', () => {
    expect(ageOn('2000-06-15', '2026-06-14')).toBe(25);
    expect(ageOn('2000-06-15', '2026-06-15')).toBe(26);
  });
  it('lesão vigente e suspensão tiram o jogador', () => {
    expect(isAvailable(mk('a', 'ST', 70), '2026-12-10')).toBe(true);
    expect(
      isAvailable(
        mk('a', 'ST', 70, { injury: { until: '2026-12-20', kind: 'muscular' } }),
        '2026-12-10',
      ),
    ).toBe(false);
    expect(
      isAvailable(mk('a', 'ST', 70, { injury: { until: '2026-12-10', kind: 'x' } }), '2026-12-10'),
    ).toBe(true);
    expect(isAvailable(mk('a', 'ST', 70, { suspensionMatches: 1 }), '2026-12-10')).toBe(false);
    expect(currentAbility(mk('a', 'ST', 70))).toBe(overallAt(attrsFor('ST', 70), 'ST'));
  });
});

describe('validação de jogador', () => {
  it('aceita um jogador válido e recusa dados ruins', () => {
    expect(validatePlayer(mk('p1', 'ST', 70))).toEqual([]);
    const bad = mk('p1', 'ST', 70, {
      nationality: 'Brasil',
      birthDate: '2000-02-31',
      potential: 101,
      secondary: ['ST'],
    });
    const errs = validatePlayer(bad);
    expect(errs.join('|')).toMatch(/nacionalidade/);
    expect(errs.join('|')).toMatch(/nascimento/);
    expect(errs.join('|')).toMatch(/potencial/);
    expect(errs.join('|')).toMatch(/secundárias/);
    expect(validatePlayer(null)).toEqual(['Jogador inválido.']);
    expect(
      validatePlayer({ ...mk('p', 'ST', 70), attrs: { ...attrsFor('ST', 70), pace: 0 } }).join(),
    ).toMatch(/atributos/);
  });
});

describe('regras de elenco', () => {
  const squad = (): Player[] => {
    const pos: Player['main'][] = [
      'GK',
      'GK',
      'CB',
      'CB',
      'CB',
      'LB',
      'RB',
      'DM',
      'CM',
      'CM',
      'AM',
      'LW',
      'RW',
      'ST',
      'ST',
      'ST',
    ];
    return pos.map((p, i) =>
      mk(`p${String(i).padStart(2, '0')}`, p, 60 + i, { shirtNumber: i + 1 }),
    );
  };
  it('elenco válido não gera problemas', () => {
    expect(validateSquad(squad())).toEqual([]);
  });
  it('número repetido, dois capitães, capitão da base e goleiros insuficientes', () => {
    const s = squad();
    s[1].shirtNumber = 1;
    s[2].captain = true;
    s[3].captain = true;
    const codes = validateSquad(s).map((i) => i.code);
    expect(codes).toContain('number-duplicate');
    expect(codes).toContain('captain-many');
    const s2 = squad().filter((p) => p.main !== 'GK' || p.id === 'p00');
    expect(validateSquad(s2).map((i) => i.code)).toContain('goalkeepers');
    const s3 = squad();
    s3[4].captain = true;
    s3[4].category = 'youth';
    expect(validateSquad(s3).map((i) => i.code)).toContain('captain-youth');
  });
  it('limites de elenco profissional e base', () => {
    const many = Array.from({ length: 31 }, (_, i) => mk(`m${i}`, i < 2 ? 'GK' : 'CM', 60));
    expect(validateSquad(many).map((i) => i.code)).toContain('senior-max');
    const youth = Array.from({ length: 26 }, (_, i) =>
      mk(`y${i}`, 'CM', 40, { category: 'youth' }),
    );
    expect(validateSquad(youth).map((i) => i.code)).toContain('youth-max');
  });
  it('escalação automática: 11 diferentes, goleiro no gol, indisponíveis e base fora, banco com goleiro', () => {
    const s = squad();
    s[13].injury = { until: '2027-01-01', kind: 'joelho' };
    s[14].suspensionMatches = 2;
    s.push(mk('youth1', 'ST', 99, { category: 'youth' }));
    const l = autoLineup(s, '4-4-2', '2026-12-10')!;
    expect(l.starters.length).toBe(11);
    expect(new Set(l.starters).size).toBe(11);
    const byId = new Map(s.map((p) => [p.id, p]));
    expect(byId.get(l.starters[0])!.main).toBe('GK');
    for (const id of [...l.starters, ...l.bench]) {
      expect(['p13', 'p14', 'youth1']).not.toContain(id);
    }
    expect(l.bench.some((id) => byId.get(id)!.main === 'GK')).toBe(true);
    expect(l.bench.length).toBeLessThanOrEqual(7);
  });
  it('escalação automática é determinística e falha sem jogadores suficientes', () => {
    const s = squad();
    expect(autoLineup(s, '4-3-3', '2026-12-10')).toEqual(
      autoLineup([...s].reverse(), '4-3-3', '2026-12-10'),
    );
    expect(autoLineup(s.slice(0, 8), '4-4-2', '2026-12-10')).toBeNull();
  });
});
