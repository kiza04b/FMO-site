import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  type DocumentData,
} from 'firebase/firestore';
import { getFirestoreDb } from '@/lib/firebase/firestore';
import { LIMITS } from '@/shared/limits';
import type {
  CatalogClubView,
  InviteView,
  MemberView,
  MembershipView,
  UniverseClubView,
  UniverseView,
} from '@/shared/universes/types';

/**
 * Leituras do Firestore (somente leitura; escritas vão pelas Cloud Functions).
 * Sempre leituras pontuais (getDoc/getDocs), sem listeners: custo previsível, e as telas
 * recarregam depois de cada comando. Para tempo real no futuro, trocar por onSnapshot só onde
 * fizer sentido (cada atualização de documento vira uma leitura cobrada por ouvinte).
 */

type TimestampLike = { toMillis(): number };
const ms = (v: unknown): number =>
  v && typeof (v as TimestampLike).toMillis === 'function' ? (v as TimestampLike).toMillis() : 0;

export function toUniverseView(id: string, d: DocumentData): UniverseView {
  return {
    id,
    name: String(d.name ?? ''),
    description: String(d.description ?? ''),
    mode: d.mode === 'solo' ? 'solo' : 'shared',
    ownerUid: String(d.ownerUid ?? ''),
    status: d.status === 'archived' ? 'archived' : 'active',
    memberCount: Number(d.memberCount ?? 0),
    clubCount: Number(d.clubCount ?? 0),
    settings: {
      maxMembers: Number(d.settings?.maxMembers ?? 1),
      allowSelfClubClaim: d.settings?.allowSelfClubClaim === true,
    },
    createdAt: ms(d.createdAt),
    updatedAt: ms(d.updatedAt),
  };
}

export function toMemberView(uid: string, d: DocumentData): MemberView {
  return {
    uid,
    role: d.role === 'owner' || d.role === 'admin' ? d.role : 'manager',
    clubId: typeof d.clubId === 'string' ? d.clubId : null,
    displayName: String(d.displayName ?? ''),
    joinedAt: ms(d.joinedAt),
  };
}

export function toInviteView(id: string, d: DocumentData): InviteView {
  return {
    id,
    role: d.role === 'admin' ? 'admin' : 'manager',
    maxUses: Number(d.maxUses ?? 1),
    uses: Number(d.uses ?? 0),
    expiresAt: ms(d.expiresAt),
    status: d.status === 'revoked' ? 'revoked' : 'active',
    createdBy: String(d.createdBy ?? ''),
    createdAt: ms(d.createdAt),
  };
}

/** Meus universos: 1 leitura do índice + 1 leitura por universo. Máximo prático pequeno. */
export async function listMyUniverses(uid: string): Promise<UniverseView[]> {
  const db = getFirestoreDb();
  const memberships = await getDocs(
    query(collection(db, `users/${uid}/memberships`), limit(LIMITS.maxOwnedUniverses * 4)),
  );
  const universes = await Promise.all(
    memberships.docs.map(async (m) => {
      const snap = await getDoc(doc(db, 'universes', m.id));
      return snap.exists() ? toUniverseView(snap.id, snap.data()) : null;
    }),
  );
  return universes
    .filter((u): u is UniverseView => u !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getMyMembership(
  uid: string,
  universeId: string,
): Promise<MembershipView | null> {
  const snap = await getDoc(doc(getFirestoreDb(), `users/${uid}/memberships/${universeId}`));
  if (!snap.exists()) return null;
  const d = snap.data();
  return { universeId, role: d.role, joinedAt: ms(d.joinedAt) };
}

export async function getUniverse(universeId: string): Promise<UniverseView | null> {
  const snap = await getDoc(doc(getFirestoreDb(), 'universes', universeId));
  return snap.exists() ? toUniverseView(snap.id, snap.data()) : null;
}

export async function listMembers(universeId: string): Promise<MemberView[]> {
  const snap = await getDocs(
    query(
      collection(getFirestoreDb(), `universes/${universeId}/members`),
      limit(LIMITS.membersCap),
    ),
  );
  return snap.docs.map((d) => toMemberView(d.id, d.data()));
}

export async function listUniverseClubs(universeId: string): Promise<UniverseClubView[]> {
  const snap = await getDocs(
    query(collection(getFirestoreDb(), `universes/${universeId}/clubs`), limit(LIMITS.clubsMax)),
  );
  return snap.docs
    .map((d) => ({
      clubId: d.id,
      name: String(d.data().name ?? ''),
      shortName: String(d.data().shortName ?? ''),
      managerUid: typeof d.data().managerUid === 'string' ? (d.data().managerUid as string) : null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** Só proprietário/administrador conseguem ler (regras); para os demais a leitura é negada. */
export async function listInvites(universeId: string): Promise<InviteView[]> {
  const snap = await getDocs(
    query(
      collection(getFirestoreDb(), `universes/${universeId}/invites`),
      limit(LIMITS.invitesCreatedMax),
    ),
  );
  return snap.docs
    .map((d) => toInviteView(d.id, d.data()))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function listCatalog(): Promise<CatalogClubView[]> {
  const snap = await getDocs(query(collection(getFirestoreDb(), 'clubCatalog'), limit(500)));
  return snap.docs
    .map((d) => ({
      id: d.id,
      name: String(d.data().name ?? ''),
      shortName: String(d.data().shortName ?? ''),
      country: String(d.data().country ?? ''),
      source: d.data().source === 'imported' ? ('imported' as const) : ('sample' as const),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
