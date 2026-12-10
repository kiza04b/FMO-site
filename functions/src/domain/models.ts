import type { MemberRole, UniverseMode, UniverseStatus } from '../shared/universes/types.js';

/** Formas gravadas no Firestore (datas como Date; o adaptador converte de/para Timestamp). */
export interface UniverseDoc {
  name: string;
  description: string;
  mode: UniverseMode;
  ownerUid: string;
  status: UniverseStatus;
  memberCount: number;
  clubCount: number;
  invitesCreated: number;
  settings: { maxMembers: number; allowSelfClubClaim: boolean };
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemberDoc {
  role: MemberRole;
  clubId: string | null;
  displayName: string;
  joinedAt: Date;
}

export interface ClubDoc {
  catalogClubId: string;
  name: string;
  shortName: string;
  managerUid: string | null;
}

export interface InviteDoc {
  role: MemberRole;
  maxUses: number;
  uses: number;
  expiresAt: Date;
  status: 'active' | 'revoked';
  createdBy: string;
  createdAt: Date;
}

export interface MembershipDoc {
  universeId: string;
  role: MemberRole;
  joinedAt: Date;
}
