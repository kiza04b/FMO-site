import { overallAt, positionFit, type Position } from '../players/attributes.js';
import { FORMATIONS } from './formations.js';
import { Rng } from './rng.js';
import {
  ENGINE_VERSION,
  RULESET_VERSION,
  type MatchEvent,
  type MatchInput,
  type MatchPlayer,
  type MatchRecord,
  type Mentality,
  type ParticipantRecord,
  type Side,
  type TeamInput,
  type Tactics,
} from './types.js';

/**
 * Motor de partidas. Módulo PURO: sem relógio, sem Math.random, sem I/O.
 * Mesma entrada + mesma semente + mesma versão = mesma partida (ver simulate.test.ts).
 *
 * Todo resultado, estatística e nota vêm do REGISTRO DE EVENTOS retornado (derive.ts). Nada é
 * sorteado "ao lado". Aritmética: inteiros e divisões com floor (sem exp/log/pow).
 *
 * Calibração: constantes abaixo são ajustes do MODELO para produzir ordens de grandeza plausíveis
 * (veja docs/MATCH_ENGINE.md). Não foram validadas contra dados reais de partidas.
 */

// ---------- constantes de modelo ----------
const ATTACK_BASE = 3600; // chance (base 10000) de uma posse virar ataque, a cada minuto
const POS_WEIGHTS: Record<Position, readonly [number, number, number]> = {
  GK: [0, 0, 0],
  CB: [5, 10, 85],
  LB: [25, 25, 50],
  RB: [25, 25, 50],
  DM: [10, 45, 45],
  CM: [25, 50, 25],
  AM: [50, 40, 10],
  LW: [60, 30, 10],
  RW: [60, 30, 10],
  ST: [80, 15, 5],
};
// Soma dos pesos de uma formação 4-4-2 de referência.
const REF_ATT = 390;
const REF_MID = 260;
const REF_DEF = 350;
const SHOOT_W: Record<Position, number> = {
  GK: 0,
  CB: 2,
  LB: 4,
  RB: 4,
  DM: 3,
  CM: 8,
  AM: 18,
  LW: 20,
  RW: 20,
  ST: 40,
};
const ASSIST_W: Record<Position, number> = {
  GK: 0,
  CB: 3,
  LB: 10,
  RB: 10,
  DM: 8,
  CM: 15,
  AM: 20,
  LW: 18,
  RW: 18,
  ST: 6,
};
const FOUL_W: Record<Position, number> = {
  GK: 0,
  CB: 12,
  LB: 9,
  RB: 9,
  DM: 14,
  CM: 10,
  AM: 6,
  LW: 5,
  RW: 5,
  ST: 4,
};
const MENT_ATT = [0, 85, 93, 100, 107, 115];
const MENT_DEF = [0, 115, 107, 100, 93, 85];
const PRESS_MID = [0, 97, 100, 104];
const PRESS_DRAIN = [0, 85, 100, 125];
const PRESS_FOUL = [0, 80, 100, 130];
const TEMPO_CHANCE = [0, 85, 100, 118];
const TEMPO_DRAIN = [0, 90, 100, 115];
const LINE_MID = [0, 97, 100, 102];
const MAX_SUBS = 5;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

// ---------- estado vivo ----------
interface Live {
  p: MatchPlayer;
  slot: Position;
  energy: number; // milésimos de ponto (0..100000)
  yellow: number;
  rec: ParticipantRecord;
}

interface SideState {
  key: Side;
  input: TeamInput;
  tactics: Tactics;
  pitch: (Live | null)[];
  bench: MatchPlayer[];
  subsUsed: number;
  records: ParticipantRecord[];
  lives: Live[];
  retunedAttack: boolean;
  retunedDefend: boolean;
}

interface Strength {
  att: number;
  mid: number;
  def: number;
  gk: number;
  energyAvg: number;
  pace: number;
  crossing: number;
}

function energyPct(l: Live): number {
  return clamp(Math.floor(l.energy / 1000), 0, 100);
}

function eff(l: Live, s: SideState): number {
  const fit = positionFit(l.p.main, l.p.secondary, l.slot);
  const base = overallAt(l.p.attrs, l.slot);
  const em = 80 + Math.floor(energyPct(l) / 5);
  const cm = 95 + Math.floor(clamp(l.p.morale, 0, 100) / 10);
  const coh = 97 + Math.floor((clamp(s.input.cohesion, 0, 100) * 6) / 100);
  return Math.floor((base * fit * em * cm * coh) / 100000000);
}

function strengthOf(s: SideState, ha: number, isHome: boolean): Strength {
  let a = 0;
  let m = 0;
  let d = 0;
  let gkSum = 0;
  let gkCount = 0;
  let en = 0;
  let enCount = 0;
  let pace = 0;
  let paceN = 0;
  let cross = 0;
  let crossN = 0;
  for (const l of s.pitch) {
    if (!l) continue;
    const e = eff(l, s);
    const [wa, wm, wd] = POS_WEIGHTS[l.slot];
    a += e * wa;
    m += e * wm;
    d += e * wd;
    en += energyPct(l);
    enCount++;
    if (l.slot === 'GK') {
      const at = l.p.attrs;
      const raw = Math.floor((at.reflexes * 2 + at.handling + at.gkPositioning) / 4);
      gkSum += Math.floor((raw * (80 + Math.floor(energyPct(l) / 5))) / 100);
      gkCount++;
    } else {
      pace += l.p.attrs.pace;
      paceN++;
      if (l.slot === 'LW' || l.slot === 'RW' || l.slot === 'LB' || l.slot === 'RB') {
        cross += l.p.attrs.crossing;
        crossN++;
      }
    }
  }
  const t = s.tactics;
  let att = Math.floor(a / REF_ATT);
  let mid = Math.floor(m / REF_MID);
  let def = Math.floor(d / REF_DEF);
  att = Math.floor((att * MENT_ATT[t.mentality]) / 100);
  def = Math.floor((def * MENT_DEF[t.mentality]) / 100);
  const energyAvg = enCount ? Math.floor(en / enCount) : 0;
  // Pressão perde efeito com cansaço.
  const pressEffect = 100 + Math.floor(((PRESS_MID[t.pressing] - 100) * energyAvg) / 100);
  let midMult = Math.floor((pressEffect * LINE_MID[t.defensiveLine]) / 100);
  if (t.style === 'possession') midMult += 8;
  if (t.style === 'direct') midMult -= 10;
  mid = Math.floor((mid * midMult) / 100);
  if (t.style === 'direct') att = Math.floor((att * 103) / 100);
  const crossAvg = crossN ? Math.floor(cross / crossN) : 55;
  att = Math.floor((att * (100 + Math.floor(((t.width - 2) * (crossAvg - 55)) / 10))) / 100);
  if (isHome) {
    mid = Math.floor((mid * (100 + ha)) / 100);
    att = Math.floor((att * (100 + ha)) / 100);
  }
  return {
    att,
    mid,
    def,
    gk: gkCount ? Math.floor(gkSum / gkCount) : 20,
    energyAvg,
    pace: paceN ? Math.floor(pace / paceN) : 50,
    crossing: crossAvg,
  };
}

function newLive(
  p: MatchPlayer,
  slot: Position,
  side: Side,
  started: boolean,
  minuteIn: number,
): Live {
  const rec: ParticipantRecord = {
    playerId: p.id,
    name: p.name,
    side,
    slot,
    startedMatch: started,
    minuteIn,
    minuteOut: -1,
    energyEnd: 0,
  };
  return { p, slot, energy: clamp(p.condition, 0, 100) * 1000, yellow: 0, rec };
}

function makeSide(key: Side, input: TeamInput): SideState {
  const slots = FORMATIONS[input.tactics.formation];
  const records: ParticipantRecord[] = [];
  const lives: Live[] = [];
  const pitch = input.starters.map((p, i) => {
    const l = newLive(p, slots[i], key, true, 0);
    records.push(l.rec);
    lives.push(l);
    return l;
  });
  return {
    key,
    input,
    tactics: { ...input.tactics },
    pitch,
    bench: [...input.bench],
    subsUsed: 0,
    records,
    lives,
    retunedAttack: false,
    retunedDefend: false,
  };
}

// ---------- simulação ----------
export function simulateMatch(input: MatchInput): MatchRecord {
  const root = new Rng(`${input.seed}|${ENGINE_VERSION}|${RULESET_VERSION}`);
  const rPlay = root.fork('play');
  const rFoul = root.fork('foul');
  const rInj = root.fork('injury');
  const rRef = root.fork('ref');

  const ha = input.homeAdvantage ?? 10;
  const strict = clamp(input.refereeStrictness ?? 50, 0, 100);
  const sides: Record<Side, SideState> = {
    home: makeSide('home', input.home),
    away: makeSide('away', input.away),
  };
  const events: MatchEvent[] = [];
  let possession = '';
  let seq = 0;

  const stop1 = 1 + rRef.int(3);
  const stop2 = 2 + rRef.int(4);
  const total = 90 + stop1 + stop2;

  let t = 0;
  const display = (): { minute: number; added: number } => {
    if (t <= 45) return { minute: t, added: 0 };
    if (t <= 45 + stop1) return { minute: 45, added: t - 45 };
    const m = t - stop1;
    if (m <= 90) return { minute: m, added: 0 };
    return { minute: 90, added: m - 90 };
  };
  const emit = (e: Omit<MatchEvent, 'seq' | 't' | 'minute' | 'added'>): MatchEvent => {
    const ev: MatchEvent = { seq: seq++, t, ...display(), ...e };
    events.push(ev);
    return ev;
  };
  const other = (s: Side): Side => (s === 'home' ? 'away' : 'home');
  const goalsOf = (s: Side) =>
    events.filter((e) => e.type === 'shot' && e.outcome === 'goal' && e.side === s).length;

  const gkOf = (s: SideState): Live | null => s.pitch.find((l) => l && l.slot === 'GK') ?? null;
  const shotX = (side: Side, x: number) => (side === 'home' ? x : 100 - x);

  function pickShooter(s: SideState, minusId?: string): Live | null {
    const cand = s.pitch.filter((l): l is Live => !!l && l.slot !== 'GK' && l.p.id !== minusId);
    if (!cand.length) return null;
    const w = cand.map((l) => {
      let v = SHOOT_W[l.slot] * (l.p.attrs.finishing + l.p.attrs.positioning);
      if (l.p.role === 'poacher') v *= 2;
      return v;
    });
    return cand[rPlay.weighted(w)];
  }
  function pickAssister(s: SideState, shooterId: string): Live | null {
    const cand = s.pitch.filter((l): l is Live => !!l && l.slot !== 'GK' && l.p.id !== shooterId);
    if (!cand.length) return null;
    const w = cand.map((l) => {
      let v =
        ASSIST_W[l.slot] *
        (l.p.attrs.passing + l.p.attrs.vision + Math.floor(l.p.attrs.crossing / 2));
      if (l.p.role === 'playmaker') v *= 2;
      return v;
    });
    return cand[rPlay.weighted(w)];
  }
  const shooterQuality = (l: Live): number => {
    const a = l.p.attrs;
    const raw = Math.floor((a.finishing * 2 + a.composure + a.positioning) / 4);
    return Math.floor((raw * (80 + Math.floor(energyPct(l) / 5))) / 100);
  };

  /** Resolve uma finalização e registra o evento. Devolve o resultado. */
  function takeShot(
    att: SideState,
    def: SideState,
    sa: Strength,
    sd: Strength,
    kind: 'open_play' | 'corner' | 'penalty',
    forced?: Live,
  ): MatchEvent | null {
    const shooter = forced ?? pickShooter(att);
    if (!shooter) return null;
    const gk = gkOf(def);
    const keeperId = gk?.p.id;
    let assistId: string | undefined;
    let q = shooterQuality(shooter);
    let pBlock: number;
    let pOT: number;
    let pGoal: number;
    let x: number;
    let y: number;

    if (kind === 'penalty') {
      pBlock = 0;
      pOT = 9200;
      pGoal = clamp(7600 + (q - sd.gk) * 40, 5500, 9000);
      x = 89;
      y = 50;
    } else if (kind === 'corner') {
      const h = Math.floor((shooter.p.attrs.heading * 3 + shooter.p.attrs.strength) / 4);
      q = h;
      pBlock = 2500;
      pOT = 3500;
      pGoal = clamp(2800 + (h - 55) * 30 - (sd.gk - 60) * 30, 800, 5000);
      x = 92 + rPlay.int(6);
      y = 35 + rPlay.int(30);
    } else {
      const a = pickAssister(att, shooter.p.id);
      if (a && rPlay.chance(6500)) assistId = a.p.id;
      pBlock = clamp(2200 + (sd.def - sa.att) * 30, 800, 4000);
      pOT = clamp(3800 + (q - 60) * 40, 2000, 7000);
      pGoal = clamp(2900 + (q - sd.gk) * 60 + (assistId ? 300 : 0), 500, 6500);
      x = 76 + rPlay.int(18);
      y = 22 + rPlay.int(56);
    }
    const xg = Math.floor(((10000 - pBlock) * pOT * pGoal) / 100000000);
    let outcome: 'goal' | 'saved' | 'blocked' | 'off_target';
    if (rPlay.chance(pBlock)) outcome = 'blocked';
    else if (!rPlay.chance(pOT)) outcome = 'off_target';
    else outcome = rPlay.chance(pGoal) ? 'goal' : 'saved';

    const ev = emit({
      type: 'shot',
      side: att.key,
      playerId: shooter.p.id,
      otherId: assistId,
      keeperId: outcome === 'saved' || outcome === 'goal' ? keeperId : undefined,
      outcome,
      kind,
      xg,
      x: shotX(att.key, x),
      y,
    });
    return ev;
  }

  function doCorner(att: SideState, def: SideState, sa: Strength, sd: Strength) {
    const taker = att.input.tactics.setPieceTakerId
      ? (att.pitch.find((l) => l && l.p.id === att.input.tactics.setPieceTakerId) ?? null)
      : null;
    emit({
      type: 'corner',
      side: att.key,
      playerId: taker?.p.id,
      x: shotX(att.key, 100),
      y: rPlay.chance(5000) ? 0 : 100,
    });
    // Chance de a bola chegar a uma finalização de cabeça.
    const heads = att.pitch
      .filter((l): l is Live => !!l && l.slot !== 'GK')
      .map((l) => l.p.attrs.heading);
    const defs = def.pitch
      .filter((l): l is Live => !!l && l.slot !== 'GK')
      .map((l) => l.p.attrs.heading);
    const ah = heads.length ? Math.floor(heads.reduce((a, b) => a + b, 0) / heads.length) : 50;
    const dh = defs.length ? Math.floor(defs.reduce((a, b) => a + b, 0) / defs.length) : 50;
    if (
      rPlay.chance(
        clamp(
          2200 + (ah - dh) * 20 + (taker ? Math.floor((taker.p.attrs.crossing - 55) * 8) : 0),
          800,
          4000,
        ),
      )
    ) {
      const cand = att.pitch.filter((l): l is Live => !!l && l.slot !== 'GK');
      if (cand.length) {
        const w = cand.map((l) => l.p.attrs.heading * (l.slot === 'CB' || l.slot === 'ST' ? 3 : 1));
        const shooter = cand[rPlay.weighted(w)];
        const ev = takeShot(att, def, sa, sd, 'corner', shooter);
        if (ev) {
          if (taker && ev.outcome === 'goal') ev.otherId = taker.p.id;
        }
      }
    }
  }

  function substitute(s: SideState, idx: number, inPlayer: MatchPlayer, reason: string) {
    const out = s.pitch[idx];
    if (!out) return;
    out.rec.minuteOut = t;
    out.rec.energyEnd = energyPct(out);
    const slot = out.slot;
    const nl = newLive(inPlayer, slot, s.key, false, t);
    s.pitch[idx] = nl;
    s.lives.push(nl);
    s.records.push(nl.rec);
    s.bench = s.bench.filter((b) => b.id !== inPlayer.id);
    s.subsUsed++;
    emit({
      type: 'substitution',
      side: s.key,
      playerId: out.p.id,
      otherId: inPlayer.id,
      detail: reason,
    });
  }

  function bestBench(s: SideState, slot: Position): MatchPlayer | null {
    let best: MatchPlayer | null = null;
    let bestScore = -1;
    for (const b of s.bench) {
      const score =
        Math.floor((overallAt(b.attrs, slot) * positionFit(b.main, b.secondary, slot)) / 100) *
          100 +
        Math.floor(b.condition);
      if (score > bestScore || (score === bestScore && best && b.id < best.id)) {
        best = b;
        bestScore = score;
      }
    }
    return best;
  }

  function remove(s: SideState, idx: number) {
    const l = s.pitch[idx];
    if (!l) return;
    l.rec.minuteOut = t;
    l.rec.energyEnd = energyPct(l);
    s.pitch[idx] = null;
  }

  function manage(s: SideState, sc: Strength) {
    void sc;
    const auto = s.input.autoManage !== false;
    // Trocas planejadas.
    for (const ps of s.input.plannedSubs ?? []) {
      if (ps.minute !== t || s.subsUsed >= MAX_SUBS) continue;
      const idx = s.pitch.findIndex((l) => l && l.p.id === ps.outId);
      const inP = s.bench.find((b) => b.id === ps.inId);
      if (idx >= 0 && inP) substitute(s, idx, inP, 'tática');
    }
    if (!auto) return;
    const own = goalsOf(s.key);
    const opp = goalsOf(other(s.key));
    if (t >= 60 && t % 10 === 0 && s.subsUsed < MAX_SUBS) {
      let idx = -1;
      // Até 3 trocas "de rotina" aos 60/70/80; depois só por cansaço forte.
      let low = s.subsUsed < 3 ? 101 : 55;
      s.pitch.forEach((l, i) => {
        if (l && l.slot !== 'GK' && energyPct(l) < low) {
          low = energyPct(l);
          idx = i;
        }
      });
      if (idx >= 0) {
        const inP = bestBench(s, s.pitch[idx]!.slot);
        if (inP) substitute(s, idx, inP, 'cansaço');
      }
    }
    if (t >= 70 && own < opp && !s.retunedAttack && s.tactics.mentality < 5) {
      s.tactics.mentality = (s.tactics.mentality + 1) as Mentality;
      s.retunedAttack = true;
      emit({ type: 'tactic_change', side: s.key, detail: 'ofensiva' });
    }
    if (t >= 80 && own > opp && !s.retunedDefend && s.tactics.mentality > 1) {
      s.tactics.mentality = (s.tactics.mentality - 1) as Mentality;
      s.retunedDefend = true;
      emit({ type: 'tactic_change', side: s.key, detail: 'defensiva' });
    }
  }

  emit({ type: 'kickoff' });
  for (t = 1; t <= total; t++) {
    if (t === 46 + stop1) {
      t--;
      emit({ type: 'halftime' });
      t++;
    }

    // Condição física.
    for (const s of Object.values(sides)) {
      for (const l of s.pitch) {
        if (!l) continue;
        let drain = Math.floor(
          ((120 - l.p.attrs.stamina) *
            4 *
            PRESS_DRAIN[s.tactics.pressing] *
            TEMPO_DRAIN[s.tactics.tempo]) /
            10000,
        );
        if (l.slot === 'GK') drain = Math.floor(drain / 5);
        l.energy = Math.max(0, l.energy - drain);
      }
    }

    let sh = strengthOf(sides.home, ha, true);
    let sa = strengthOf(sides.away, ha, false);
    manage(sides.home, sh);
    manage(sides.away, sa);
    sh = strengthOf(sides.home, ha, true);
    sa = strengthOf(sides.away, ha, false);
    const S: Record<Side, Strength> = { home: sh, away: sa };

    // Linha defensiva alta expõe contra ritmo adversário; baixa cede campo.
    const lineExposure = (defSide: SideState, attStr: Strength) =>
      100 + Math.floor(((defSide.tactics.defensiveLine - 2) * (attStr.pace - 55)) / 4);

    // Posse.
    const pHome = Math.floor((sh.mid * 10000) / Math.max(1, sh.mid + sa.mid));
    const ball: Side = rPlay.chance(pHome) ? 'home' : 'away';
    possession += ball === 'home' ? 'h' : 'a';
    const att = sides[ball];
    const def = sides[other(ball)];
    const sA = S[ball];
    const sD = S[other(ball)];

    // Ataque.
    const tempoF = Math.floor(
      (TEMPO_CHANCE[att.tactics.tempo] + TEMPO_CHANCE[def.tactics.tempo]) / 2,
    );
    let pAtt = Math.floor((ATTACK_BASE * tempoF) / 100);
    const attAdj = Math.floor((sA.att * lineExposure(def, sA)) / 100);
    pAtt = Math.floor((pAtt * (100 + (attAdj - sD.def) * 2)) / 100);
    if (att.tactics.style === 'counter') {
      const myPoss = ball === 'home' ? pHome : 10000 - pHome;
      if (myPoss < 5000) pAtt = Math.floor((pAtt * 112) / 100);
    }
    if (att.tactics.style === 'possession') pAtt = Math.floor((pAtt * 94) / 100);
    pAtt = clamp(pAtt, 1400, 7000);

    if (rPlay.chance(pAtt)) {
      if (rPlay.chance(8000)) {
        const ev = takeShot(att, def, sA, sD, 'open_play');
        if (ev && (ev.outcome === 'blocked' || ev.outcome === 'saved')) {
          const pc = ev.outcome === 'blocked' ? 4500 : 3000;
          if (rPlay.chance(pc)) doCorner(att, def, sA, sD);
        }
      } else if (rPlay.chance(3500)) {
        doCorner(att, def, sA, sD);
      }
    }

    // Faltas e cartões (fluxo próprio).
    const foulD = Math.floor((1800 * PRESS_FOUL[def.tactics.pressing]) / 100);
    let fouler: SideState | null = null;
    if (rFoul.chance(foulD)) fouler = def;
    else if (rFoul.chance(800)) fouler = att;
    if (fouler) {
      const victimSide = other(fouler.key);
      const cand = fouler.pitch.filter((l): l is Live => !!l && l.slot !== 'GK');
      if (cand.length) {
        const w = cand.map((l) => {
          let v = (l.p.attrs.aggression + Math.floor(l.p.attrs.tackling / 2)) * FOUL_W[l.slot];
          if (l.p.role === 'ball_winner') v *= 2;
          return v;
        });
        const f = cand[rFoul.weighted(w)];
        const victims = sides[victimSide].pitch.filter((l): l is Live => !!l && l.slot !== 'GK');
        const v = victims.length ? victims[rFoul.int(victims.length)] : null;
        emit({
          type: 'foul',
          side: fouler.key,
          playerId: f.p.id,
          otherId: v?.p.id,
          x: shotX(victimSide, 55 + rFoul.int(35)),
          y: 10 + rFoul.int(80),
        });
        // Cartão.
        const pYellow = clamp(
          1400 + (f.p.attrs.aggression - 50) * 20 + (strict - 50) * 20,
          400,
          3500,
        );
        const pRed = 25 + Math.floor((strict - 50) / 4);
        let card: 'yellow' | 'second_yellow' | 'red' | null = null;
        if (rFoul.chance(pRed)) card = 'red';
        else if (rFoul.chance(f.yellow > 0 ? Math.floor((pYellow * 55) / 100) : pYellow)) {
          f.yellow++;
          card = f.yellow >= 2 ? 'second_yellow' : 'yellow';
        }
        if (card) {
          emit({ type: 'card', side: fouler.key, playerId: f.p.id, card });
          if (card !== 'yellow') {
            const idx = fouler.pitch.indexOf(f);
            remove(fouler, idx);
          }
        }
        // Pênalti (falta do defensor da posse adversária).
        if (fouler === def && rFoul.chance(150)) {
          const takers = att.pitch.filter((l): l is Live => !!l && l.slot !== 'GK');
          const designated = att.tactics.setPieceTakerId
            ? takers.find((l) => l.p.id === att.tactics.setPieceTakerId)
            : undefined;
          const taker =
            designated ??
            takers.reduce<Live | null>(
              (best, l) => (!best || shooterQuality(l) > shooterQuality(best) ? l : best),
              null,
            );
          if (taker) takeShot(att, def, sA, sD, 'penalty', taker);
        }
      }
    }

    // Lesões (fluxo próprio).
    for (const s of Object.values(sides)) {
      const avgE = S[s.key].energyAvg;
      const pInj = Math.floor((8 * (100 + (100 - avgE))) / 100);
      if (!rInj.chance(pInj)) continue;
      const cand = s.pitch
        .map((l, i) => ({ l, i }))
        .filter((c): c is { l: Live; i: number } => !!c.l);
      if (!cand.length) continue;
      const w = cand.map((c) => (120 - c.l.p.attrs.strength) * (120 - energyPct(c.l)));
      const pick = cand[rInj.weighted(w)];
      const days = 3 + rInj.int(60);
      emit({ type: 'injury', side: s.key, playerId: pick.l.p.id, days });
      const inP = s.subsUsed < MAX_SUBS ? bestBench(s, pick.l.slot) : null;
      if (inP) substitute(s, pick.i, inP, 'lesão');
      else remove(s, pick.i);
    }
  }
  t = total;
  emit({ type: 'fulltime' });

  const participants: ParticipantRecord[] = [];
  for (const s of [sides.home, sides.away]) {
    for (const l of s.lives) {
      if (l.rec.minuteOut < 0) {
        l.rec.minuteOut = total;
        l.rec.energyEnd = energyPct(l);
      }
      participants.push(l.rec);
    }
  }

  return {
    engineVersion: ENGINE_VERSION,
    rulesetVersion: RULESET_VERSION,
    fixtureId: input.fixtureId,
    seed: input.seed,
    home: { clubId: input.home.clubId, name: input.home.name },
    away: { clubId: input.away.clubId, name: input.away.name },
    events,
    possession,
    totalMinutes: total,
    participants,
  };
}
