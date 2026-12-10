/**
 * Converte respostas da API-Football em "sementes" de jogador/clube SEPARADAS dos dados simulados
 * (`source: 'api-football'`). A API NÃO fornece atributos de jogo (finalização, passe etc.):
 * por isso a semente traz só dados factuais; atributos só podem ser ESTIMADOS por outra etapa e
 * ficam marcados como estimativa, nunca como dado real.
 */
export type CoarsePosition = 'GK' | 'DEF' | 'MID' | 'ATT';

export interface PlayerSeed {
  source: 'api-football';
  externalId: string;
  name: string;
  age: number | null;
  shirtNumber: number | null;
  position: CoarsePosition | null;
  attributesAreEstimated: true;
}

export interface TeamSeed {
  source: 'api-football';
  externalId: string;
  name: string;
  country: string | null;
  founded: number | null;
}

const POS: Record<string, CoarsePosition> = {
  Goalkeeper: 'GK',
  Defender: 'DEF',
  Midfielder: 'MID',
  Attacker: 'ATT',
};

export interface RawSquad {
  team?: { id?: number; name?: string };
  players?: Array<{
    id?: number;
    name?: string;
    age?: number | null;
    number?: number | null;
    position?: string | null;
  }>;
}
export interface RawTeam {
  team?: { id?: number; name?: string; country?: string | null; founded?: number | null };
}

export function mapSquad(raw: RawSquad): {
  team: { externalId: string; name: string } | null;
  players: PlayerSeed[];
} {
  const team = raw.team?.id
    ? { externalId: String(raw.team.id), name: String(raw.team.name ?? '').slice(0, 80) }
    : null;
  const players: PlayerSeed[] = [];
  for (const p of raw.players ?? []) {
    if (!p.id || !p.name) continue; // descarta registros incompletos
    const n = typeof p.number === 'number' && p.number >= 1 && p.number <= 99 ? p.number : null;
    const a = typeof p.age === 'number' && p.age >= 14 && p.age <= 50 ? p.age : null;
    players.push({
      source: 'api-football',
      externalId: String(p.id),
      name: p.name.trim().slice(0, 80),
      age: a,
      shirtNumber: n,
      position: (p.position && POS[p.position]) || null,
      attributesAreEstimated: true,
    });
  }
  return { team, players };
}

export function mapTeam(raw: RawTeam): TeamSeed | null {
  const t = raw.team;
  if (!t?.id || !t.name) return null;
  return {
    source: 'api-football',
    externalId: String(t.id),
    name: t.name.trim().slice(0, 80),
    country: t.country ?? null,
    founded: typeof t.founded === 'number' ? t.founded : null,
  };
}
