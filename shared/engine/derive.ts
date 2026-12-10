import type { MatchEvent, MatchRecord, Side } from './types.js';

/**
 * Derivações PURAS do registro de eventos: placar, estatísticas, notas, melhor jogador e
 * relatório. Nada aqui sorteia nada: o motor é a única fonte (simulate.ts).
 */

export interface TeamStats {
  goals: number;
  shots: number;
  onTarget: number;
  blocked: number;
  offTarget: number;
  saves: number;
  corners: number;
  fouls: number;
  yellowCards: number;
  redCards: number;
  injuries: number;
  substitutions: number;
  /** Soma das probabilidades de gol das finalizações (gols esperados), com 2 casas: 125 = 1,25. */
  xgCentis: number;
  /** Posse de bola em %. */
  possession: number;
}

export interface PlayerMatchStats {
  playerId: string;
  name: string;
  side: Side;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  onTarget: number;
  saves: number;
  fouls: number;
  yellow: number;
  red: boolean;
  injured: boolean;
  /** Nota em décimos (60 = 6,0), 30..100. */
  rating: number;
}

export interface MatchSummary {
  score: { home: number; away: number };
  result: 'home' | 'away' | 'draw';
  stats: Record<Side, TeamStats>;
  players: PlayerMatchStats[];
  /** Melhor jogador (maior nota; desempate por gols, assistências, depois id). */
  manOfTheMatch: PlayerMatchStats | null;
}

const emptyStats = (): TeamStats => ({
  goals: 0,
  shots: 0,
  onTarget: 0,
  blocked: 0,
  offTarget: 0,
  saves: 0,
  corners: 0,
  fouls: 0,
  yellowCards: 0,
  redCards: 0,
  injuries: 0,
  substitutions: 0,
  xgCentis: 0,
  possession: 0,
});

const DEFENDERS = new Set(['GK', 'CB', 'LB', 'RB', 'DM']);

export function scoreOf(record: MatchRecord): { home: number; away: number } {
  const score = { home: 0, away: 0 };
  for (const e of record.events) {
    if (e.type === 'shot' && e.outcome === 'goal' && e.side) score[e.side]++;
  }
  return score;
}

export function summarizeMatch(record: MatchRecord): MatchSummary {
  const stats: Record<Side, TeamStats> = { home: emptyStats(), away: emptyStats() };
  const xgSum: Record<Side, number> = { home: 0, away: 0 };
  const players = new Map<string, PlayerMatchStats>();
  for (const p of record.participants) {
    players.set(p.playerId, {
      playerId: p.playerId,
      name: p.name,
      side: p.side,
      minutes: Math.max(0, p.minuteOut - p.minuteIn),
      goals: 0,
      assists: 0,
      shots: 0,
      onTarget: 0,
      saves: 0,
      fouls: 0,
      yellow: 0,
      red: false,
      injured: false,
      rating: 60,
    });
  }
  const adj: Record<string, number> = {};
  const add = (id: string | undefined, delta: number) => {
    if (id) adj[id] = (adj[id] ?? 0) + delta;
  };

  for (const e of record.events) {
    const st = e.side ? stats[e.side] : null;
    const pl = e.playerId ? players.get(e.playerId) : undefined;
    switch (e.type) {
      case 'shot': {
        if (!st || !e.side) break;
        st.shots++;
        xgSum[e.side] += e.xg ?? 0;
        if (pl) pl.shots++;
        if (e.outcome === 'goal') {
          st.goals++;
          st.onTarget++;
          if (pl) {
            pl.goals++;
            pl.onTarget++;
          }
          const a = e.otherId ? players.get(e.otherId) : undefined;
          if (a) a.assists++;
          add(e.playerId, 12);
          add(e.otherId, 7);
        } else if (e.outcome === 'saved') {
          st.onTarget++;
          if (pl) pl.onTarget++;
          const gk = e.keeperId ? players.get(e.keeperId) : undefined;
          if (gk) {
            gk.saves++;
            stats[gk.side].saves++;
          }
          add(e.playerId, 1);
          add(e.keeperId, 3);
          if (e.kind === 'penalty') add(e.playerId, -6);
        } else if (e.outcome === 'blocked') {
          st.blocked++;
        } else {
          st.offTarget++;
          if (e.kind === 'penalty') add(e.playerId, -6);
        }
        break;
      }
      case 'corner':
        if (st) st.corners++;
        break;
      case 'foul':
        if (st) st.fouls++;
        if (pl) pl.fouls++;
        add(e.playerId, -1);
        break;
      case 'card':
        if (!st) break;
        if (e.card === 'red' || e.card === 'second_yellow') {
          st.redCards++;
          if (pl) pl.red = true;
          add(e.playerId, -25);
        }
        if (e.card === 'yellow' || e.card === 'second_yellow') {
          st.yellowCards++;
          if (pl) pl.yellow++;
          if (e.card === 'yellow') add(e.playerId, -3);
        }
        break;
      case 'injury':
        if (st) st.injuries++;
        if (pl) pl.injured = true;
        break;
      case 'substitution':
        if (st) st.substitutions++;
        break;
      default:
        break;
    }
  }

  const h = [...record.possession].filter((c) => c === 'h').length;
  const total = record.possession.length || 1;
  stats.home.possession = Math.round((h * 100) / total);
  stats.away.possession = 100 - stats.home.possession;
  stats.home.xgCentis = Math.floor(xgSum.home / 100);
  stats.away.xgCentis = Math.floor(xgSum.away / 100);

  const score = { home: stats.home.goals, away: stats.away.goals };
  const result = score.home > score.away ? 'home' : score.home < score.away ? 'away' : 'draw';

  // Gols sofridos / jogo sem sofrer gols, só para quem estava em campo.
  for (const e of record.events) {
    if (e.type !== 'shot' || e.outcome !== 'goal' || !e.side) continue;
    const conceding: Side = e.side === 'home' ? 'away' : 'home';
    for (const p of record.participants) {
      if (p.side === conceding && p.minuteIn < e.t && e.t <= p.minuteOut) {
        const pos = p.slot;
        if (DEFENDERS.has(pos)) add(p.playerId, -2);
      }
    }
  }
  for (const p of record.participants) {
    const side = p.side;
    const conceded = score[side === 'home' ? 'away' : 'home'];
    const mine = score[side];
    const theirs = conceded;
    if (
      conceded === 0 &&
      ['GK', 'CB', 'LB', 'RB'].includes(p.slot) &&
      p.minuteOut - p.minuteIn >= 60
    )
      add(p.playerId, 4);
    if (mine > theirs) add(p.playerId, 3);
    else if (mine < theirs) add(p.playerId, -3);
  }
  for (const ps of players.values()) {
    const raw = 60 + (adj[ps.playerId] ?? 0);
    const m = Math.min(90, ps.minutes);
    const scaled = 60 + Math.trunc(((raw - 60) * m) / 90);
    ps.rating = Math.max(30, Math.min(100, ps.minutes === 0 ? 60 : scaled));
  }
  const list = [...players.values()];
  let best: PlayerMatchStats | null = null;
  for (const p of list) {
    if (p.minutes === 0) continue;
    if (
      !best ||
      p.rating > best.rating ||
      (p.rating === best.rating &&
        (p.goals > best.goals ||
          (p.goals === best.goals &&
            (p.assists > best.assists ||
              (p.assists === best.assists && p.playerId < best.playerId)))))
    ) {
      best = p;
    }
  }
  return { score, result, stats, players: list, manOfTheMatch: best };
}

/** Linha do tempo textual (pt-BR) a partir dos eventos. Mostra só o que importa. */
export function timelineOf(
  record: MatchRecord,
): Array<{ seq: number; label: string; text: string; side?: Side }> {
  const names = new Map(record.participants.map((p) => [p.playerId, p.name]));
  const n = (id?: string) => (id ? (names.get(id) ?? 'Jogador') : 'Jogador');
  const clubOf = (s?: Side) =>
    s === 'home' ? record.home.name : s === 'away' ? record.away.name : '';
  const out: Array<{ seq: number; label: string; text: string; side?: Side }> = [];
  let hs = 0;
  let as = 0;
  for (const e of record.events) {
    const label =
      e.type === 'kickoff' ? "0'" : e.added > 0 ? `${e.minute}+${e.added}'` : `${e.minute}'`;
    let text: string | null = null;
    switch (e.type) {
      case 'kickoff':
        text = 'Começa a partida.';
        break;
      case 'halftime':
        text = 'Fim do primeiro tempo.';
        break;
      case 'fulltime':
        text = 'Fim de jogo.';
        break;
      case 'shot':
        if (e.outcome === 'goal') {
          if (e.side === 'home') hs++;
          else as++;
          const how =
            e.kind === 'penalty'
              ? ' (pênalti)'
              : e.kind === 'corner'
                ? ' (de cabeça, após escanteio)'
                : '';
          const ass = e.otherId ? ` Assistência de ${n(e.otherId)}.` : '';
          text = `GOL! ${n(e.playerId)} marca para o ${clubOf(e.side)}${how}. ${record.home.name} ${hs} x ${as} ${record.away.name}.${ass}`;
        } else if (e.kind === 'penalty') {
          text = `Pênalti desperdiçado por ${n(e.playerId)} (${e.outcome === 'saved' ? 'defendido' : 'para fora'}).`;
        } else if (e.outcome === 'saved' && (e.xg ?? 0) >= 1500) {
          text = `Grande defesa de ${n(e.keeperId)} em chute de ${n(e.playerId)}.`;
        }
        break;
      case 'card':
        text = `${e.card === 'yellow' ? 'Cartão amarelo' : e.card === 'second_yellow' ? 'Segundo amarelo e expulsão' : 'Cartão vermelho direto'} para ${n(e.playerId)} (${clubOf(e.side)}).`;
        break;
      case 'injury':
        text = `${n(e.playerId)} (${clubOf(e.side)}) se machuca.`;
        break;
      case 'substitution':
        text = `Substituição no ${clubOf(e.side)}: sai ${n(e.playerId)}, entra ${n(e.otherId)}.`;
        break;
      case 'tactic_change':
        text = `${clubOf(e.side)} muda para postura ${e.detail}.`;
        break;
      default:
        break;
    }
    if (text) out.push({ seq: e.seq, label, text, side: e.side });
  }
  return out;
}

/** Relatório pós-jogo em texto (pt-BR). Só usa números do resumo derivado dos eventos. */
export function buildReport(
  record: MatchRecord,
  summary: MatchSummary = summarizeMatch(record),
): string {
  const { score, stats, manOfTheMatch } = summary;
  const h = record.home.name;
  const a = record.away.name;
  const lines: string[] = [];
  const headline =
    summary.result === 'draw'
      ? `${h} e ${a} empatam por ${score.home} a ${score.away}.`
      : `${summary.result === 'home' ? h : a} vence ${summary.result === 'home' ? a : h} por ${Math.max(score.home, score.away)} a ${Math.min(score.home, score.away)}.`;
  lines.push(headline);
  lines.push(
    `Posse de bola: ${h} ${stats.home.possession}% x ${stats.away.possession}% ${a}. Finalizações: ${stats.home.shots} x ${stats.away.shots} (no alvo: ${stats.home.onTarget} x ${stats.away.onTarget}). Gols esperados: ${(stats.home.xgCentis / 100).toFixed(2).replace('.', ',')} x ${(stats.away.xgCentis / 100).toFixed(2).replace('.', ',')}.`,
  );
  const scorers = summary.players
    .filter((p) => p.goals > 0)
    .map((p) => `${p.name}${p.goals > 1 ? ` (${p.goals})` : ''}`);
  if (scorers.length) lines.push(`Gols: ${scorers.join(', ')}.`);
  const cards = stats.home.yellowCards + stats.away.yellowCards;
  const reds = stats.home.redCards + stats.away.redCards;
  lines.push(
    `Disciplina: ${stats.home.fouls + stats.away.fouls} faltas, ${cards} amarelos e ${reds} expulsões.`,
  );
  const inj = summary.players.filter((p) => p.injured).map((p) => p.name);
  if (inj.length) lines.push(`Lesões: ${inj.join(', ')}.`);
  if (manOfTheMatch) {
    lines.push(
      `Melhor em campo: ${manOfTheMatch.name}, nota ${(manOfTheMatch.rating / 10).toFixed(1).replace('.', ',')}.`,
    );
  }
  return lines.join('\n');
}

export type { MatchEvent };
