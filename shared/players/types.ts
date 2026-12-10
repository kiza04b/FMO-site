import type { Attributes, Position } from './attributes.js';

export type Foot = 'left' | 'right' | 'both';
/** Origem do dado: nunca misturar real e simulado sem rótulo. */
export type DataSource = 'simulated' | 'api-football' | 'manual';
export type SquadCategory = 'main' | 'reserve' | 'youth';

export interface ContractTerms {
  /** Data final (YYYY-MM-DD). */
  endsOn: string;
  /** Salário semanal, em unidades inteiras da moeda do universo. */
  weeklyWage: number;
  /** Multa rescisória (null = sem multa). */
  releaseClause: number | null;
}

export interface Injury {
  /** Data prevista de retorno (YYYY-MM-DD). */
  until: string;
  kind: string;
}

export interface Player {
  id: string;
  name: string;
  /** Código ISO 3166-1 alpha-2 (ex.: BR). */
  nationality: string;
  /** Data de nascimento (YYYY-MM-DD); a idade é calculada, nunca gravada. */
  birthDate: string;
  main: Position;
  secondary: Position[];
  foot: Foot;
  attrs: Attributes;
  /** Potencial (teto de evolução), 1..100. */
  potential: number;
  /** Valor de mercado em unidades inteiras da moeda. */
  marketValue: number;
  contract: ContractTerms | null;
  category: SquadCategory;
  /** Número da camisa (1..99) ou null. */
  shirtNumber: number | null;
  captain: boolean;
  injury: Injury | null;
  /** Jogos de suspensão restantes. */
  suspensionMatches: number;
  condition: number;
  morale: number;
  source: DataSource;
  /** Identificadores em fontes externas (ex.: API-Football). */
  externalIds?: { apiFootball?: number };
}

export type MovementKind =
  'signed' | 'sold' | 'loaned_in' | 'loaned_out' | 'released' | 'promoted' | 'renewed';

/** Histórico de movimentações (append-only, por jogador). */
export interface Movement {
  date: string;
  kind: MovementKind;
  fromClubId: string | null;
  toClubId: string | null;
  fee: number;
}

/** Linha do histórico profissional (por temporada e clube). */
export interface CareerLine {
  season: string;
  clubId: string;
  competitionId: string | null;
  appearances: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  averageRating: number | null;
}
