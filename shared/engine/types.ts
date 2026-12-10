import type { Attributes, Position } from '../players/attributes.js';
import type { FormationId } from './formations.js';

export const ENGINE_VERSION = '1.0.0';
export const RULESET_VERSION = '2026.1';

export type Level3 = 1 | 2 | 3;
/** 1 = ultradefensiva ... 5 = ultraofensiva. */
export type Mentality = 1 | 2 | 3 | 4 | 5;
export type PlayStyle = 'possession' | 'balanced' | 'counter' | 'direct';
export type PlayerRole = 'default' | 'poacher' | 'playmaker' | 'ball_winner';
export type Side = 'home' | 'away';

export interface Tactics {
  formation: FormationId;
  mentality: Mentality;
  style: PlayStyle;
  /** Pressão: 1 baixa, 2 média, 3 alta. */
  pressing: Level3;
  /** Ritmo. */
  tempo: Level3;
  /** Linha defensiva: 1 recuada, 3 adiantada. */
  defensiveLine: Level3;
  /** Amplitude: 1 por dentro, 3 pelas pontas. */
  width: Level3;
  /** Batedor de bolas paradas (cantos e pênaltis). Opcional. */
  setPieceTakerId?: string;
}

export interface MatchPlayer {
  id: string;
  name: string;
  main: Position;
  secondary: readonly Position[];
  attrs: Attributes;
  /** Condição física no início, 0..100. */
  condition: number;
  /** Moral, 0..100. */
  morale: number;
  role?: PlayerRole;
}

export interface PlannedSub {
  minute: number;
  outId: string;
  inId: string;
}

export interface TeamInput {
  clubId: string;
  name: string;
  tactics: Tactics;
  /** 11 titulares, na ordem das posições da formação (goleiro primeiro). */
  starters: MatchPlayer[];
  bench: MatchPlayer[];
  /** Entrosamento, 0..100. */
  cohesion: number;
  /** Trocas planejadas pelo treinador. */
  plannedSubs?: PlannedSub[];
  /** Se verdadeiro (padrão), o motor troca cansados e ajusta a mentalidade ao placar. */
  autoManage?: boolean;
}

export interface MatchInput {
  fixtureId: string;
  /** Semente determinística (no servidor: derivada de universo + jogo + versão). */
  seed: string;
  home: TeamInput;
  away: TeamInput;
  /** Fator casa em % (padrão 10). Entra como bônus de meio-campo e ataque do mandante. */
  homeAdvantage?: number;
  /** 0..100 (padrão 50): quanto maior, mais cartões. */
  refereeStrictness?: number;
}

export type EventType =
  | 'kickoff'
  | 'halftime'
  | 'fulltime'
  | 'shot'
  | 'corner'
  | 'foul'
  | 'card'
  | 'injury'
  | 'substitution'
  | 'tactic_change';

export type ShotOutcome = 'goal' | 'saved' | 'blocked' | 'off_target';
export type ShotKind = 'open_play' | 'corner' | 'penalty';

/** Evento de partida. Todo número e estatística da partida deriva destes registros. */
export interface MatchEvent {
  seq: number;
  /** Minuto absoluto simulado (1..N), usado para saber quem estava em campo. */
  t: number;
  /** Minuto de exibição (45 ou 90 durante acréscimos) e acréscimo. */
  minute: number;
  added: number;
  type: EventType;
  side?: Side;
  playerId?: string;
  /** Assistente (gol), jogador que entra (substituição) ou jogador sofrendo a falta. */
  otherId?: string;
  /** Goleiro que defendeu (shot saved) ou goleiro enfrentado. */
  keeperId?: string;
  outcome?: ShotOutcome;
  kind?: ShotKind;
  /** Probabilidade de gol da finalização (base 10000). */
  xg?: number;
  card?: 'yellow' | 'second_yellow' | 'red';
  /** Dias de afastamento (lesão). */
  days?: number;
  /** Posição no campo (0..100). Mandante ataca para x=100. */
  x?: number;
  y?: number;
  detail?: string;
}

export interface ParticipantRecord {
  playerId: string;
  name: string;
  side: Side;
  slot: Position;
  startedMatch: boolean;
  minuteIn: number;
  minuteOut: number;
  /** Condição física ao final (%). */
  energyEnd: number;
}

export interface MatchRecord {
  engineVersion: string;
  rulesetVersion: string;
  fixtureId: string;
  seed: string;
  home: { clubId: string; name: string };
  away: { clubId: string; name: string };
  events: MatchEvent[];
  /** Quem tinha a bola em cada minuto simulado: 'h' ou 'a'. */
  possession: string;
  totalMinutes: number;
  participants: ParticipantRecord[];
}
