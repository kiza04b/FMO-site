import { LIMITS } from '../../shared/limits.js';
import { SCHEMA_VERSION } from '../../shared/constants.js';
import { DomainError } from '../../shared/universes/errors.js';
import { can } from '../../shared/universes/permissions.js';
import {
  isRecord,
  parseBoolean,
  parseClubId,
  parseClubIds,
  parseDescription,
  parseInt32,
  parseMode,
  parseName,
  parseRequestId,
  parseUniverseId,
} from '../../shared/universes/validation.js';
import { loadAccess, requireActive, requirePermission } from '../access.js';
import { newUniverseId, type Ctx } from '../context.js';
import type { ClubDoc, MemberDoc, MembershipDoc, UniverseDoc } from '../models.js';
import { paths } from '../store.js';

export interface CreateUniverseResult {
  universeId: string;
  replayed: boolean;
}

/**
 * Cria universo + vínculo do dono + clubes escolhidos, tudo em uma transação.
 * Escritas: 1 universo + 1 membro + 1 vínculo + N clubes + 1 operação (N ≤ 40 → ≤ 44).
 * Leituras: 1 operação + até 6 vínculos de dono + N clubes do catálogo.
 */
export async function createUniverse(ctx: Ctx, payload: unknown): Promise<CreateUniverseResult> {
  if (!isRecord(payload)) throw new DomainError('invalid-argument', 'Dados inválidos.');
  const requestId = parseRequestId(payload.requestId);
  const name = parseName(payload.name);
  const description = parseDescription(payload.description);
  const mode = parseMode(payload.mode);
  const clubIds = parseClubIds(payload.clubIds);
  const myClubId =
    payload.myClubId === undefined || payload.myClubId === null
      ? null
      : parseClubId(payload.myClubId);
  if (myClubId && !clubIds.includes(myClubId)) {
    throw new DomainError(
      'invalid-argument',
      'O seu clube precisa estar entre os clubes do universo.',
    );
  }
  if (mode === 'solo' && !myClubId) {
    throw new DomainError('invalid-argument', 'Escolha o clube que você vai comandar na carreira.');
  }
  const maxMembers =
    mode === 'solo'
      ? 1
      : payload.maxMembers === undefined
        ? Math.min(LIMITS.membersSharedDefault, clubIds.length)
        : parseInt32(
            payload.maxMembers,
            LIMITS.membersSharedMin,
            LIMITS.membersCap,
            'O limite de membros',
          );
  const allowSelfClubClaim =
    mode === 'solo' ? false : parseBoolean(payload.allowSelfClubClaim, false);
  if (mode === 'shared' && maxMembers > clubIds.length) {
    // Mais membros que clubes não faz sentido: cada treinador precisa de um clube.
    throw new DomainError(
      'invalid-argument',
      'O limite de membros não pode ser maior que o número de clubes.',
    );
  }

  const universeId = newUniverseId(ctx);

  return ctx.store.runTransaction(async (tx) => {
    // ---- leituras ----
    const op = await tx.get(paths.operation(ctx.uid, requestId));
    if (op && typeof op.universeId === 'string') {
      return { universeId: op.universeId, replayed: true };
    }

    const owned = await tx.list(paths.memberships(ctx.uid), {
      where: [['role', 'owner']],
      limit: LIMITS.maxOwnedUniverses + 1,
    });
    if (owned.length >= LIMITS.maxOwnedUniverses) {
      throw new DomainError(
        'resource-exhausted',
        `Você já é proprietário de ${LIMITS.maxOwnedUniverses} universos (o limite). Exclua um arquivado para criar outro.`,
      );
    }

    const catalog = await Promise.all(clubIds.map((id) => tx.get(paths.catalogClub(id))));
    const clubs: ClubDoc[] = clubIds.map((id, i) => {
      const c = catalog[i];
      if (!c || typeof c.name !== 'string' || typeof c.shortName !== 'string') {
        throw new DomainError(
          'invalid-argument',
          'Um dos clubes escolhidos não existe no catálogo.',
        );
      }
      return {
        catalogClubId: id,
        name: c.name,
        shortName: c.shortName,
        managerUid: id === myClubId ? ctx.uid : null,
      };
    });

    // ---- escritas ----
    const now = ctx.now();
    const universe: UniverseDoc = {
      name,
      description,
      mode,
      ownerUid: ctx.uid,
      status: 'active',
      memberCount: 1,
      clubCount: clubIds.length,
      invitesCreated: 0,
      settings: { maxMembers, allowSelfClubClaim },
      schemaVersion: SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
    };
    const member: MemberDoc = {
      role: 'owner',
      clubId: myClubId,
      displayName: ctx.displayName,
      joinedAt: now,
    };
    const membership: MembershipDoc = { universeId, role: 'owner', joinedAt: now };

    tx.create(paths.universe(universeId), { ...universe });
    tx.create(paths.member(universeId, ctx.uid), { ...member });
    tx.create(paths.membership(ctx.uid, universeId), { ...membership });
    clubs.forEach((club) => tx.create(paths.club(universeId, club.catalogClubId), { ...club }));
    tx.create(paths.operation(ctx.uid, requestId), {
      action: 'createUniverse',
      universeId,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 24 * 3600 * 1000),
    });
    return { universeId, replayed: false };
  });
}

export async function updateUniverse(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  if (!isRecord(payload)) throw new DomainError('invalid-argument', 'Dados inválidos.');
  const universeId = parseUniverseId(payload.universeId);
  const patch: Record<string, unknown> = {};
  if (payload.name !== undefined) patch.name = parseName(payload.name);
  if (payload.description !== undefined) patch.description = parseDescription(payload.description);
  const allowClaim =
    payload.allowSelfClubClaim === undefined
      ? undefined
      : parseBoolean(payload.allowSelfClubClaim, false);
  const maxMembers =
    payload.maxMembers === undefined
      ? undefined
      : parseInt32(
          payload.maxMembers,
          LIMITS.membersSharedMin,
          LIMITS.membersCap,
          'O limite de membros',
        );
  if (Object.keys(patch).length === 0 && allowClaim === undefined && maxMembers === undefined) {
    throw new DomainError('invalid-argument', 'Nada para alterar.');
  }

  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'universe.update');
    requireActive(access.universe);

    const settings = { ...access.universe.settings };
    if (allowClaim !== undefined || maxMembers !== undefined) {
      if (access.universe.mode !== 'shared') {
        throw new DomainError(
          'failed-precondition',
          'Carreiras privadas não têm essas configurações.',
        );
      }
    }
    if (allowClaim !== undefined) settings.allowSelfClubClaim = allowClaim;
    if (maxMembers !== undefined) {
      if (!can(access.role, 'universe.setMaxMembers')) {
        throw new DomainError('permission-denied', 'Só o proprietário altera o limite de membros.');
      }
      if (maxMembers < access.universe.memberCount) {
        throw new DomainError(
          'failed-precondition',
          'O limite não pode ser menor que o número atual de membros.',
        );
      }
      if (maxMembers > access.universe.clubCount) {
        throw new DomainError(
          'failed-precondition',
          'O limite não pode superar o número de clubes.',
        );
      }
      settings.maxMembers = maxMembers;
    }
    tx.update(paths.universe(universeId), { ...patch, settings, updatedAt: ctx.now() });
  });
  return { ok: true };
}

export async function setUniverseArchived(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  if (!isRecord(payload)) throw new DomainError('invalid-argument', 'Dados inválidos.');
  const universeId = parseUniverseId(payload.universeId);
  const archived = parseBoolean(payload.archived, true);
  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'universe.archive');
    tx.update(paths.universe(universeId), {
      status: archived ? 'archived' : 'active',
      updatedAt: ctx.now(),
    });
  });
  return { ok: true };
}

/**
 * Exclusão definitiva. Só o proprietário, só se arquivado e com o nome digitado.
 * Tudo em uma transação limitada pelos tetos: ≤ 1 universo + 32 membros + 32 vínculos
 * + 40 clubes + 100 convites = ≤ 205 escritas.
 */
export async function deleteUniverse(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  if (!isRecord(payload)) throw new DomainError('invalid-argument', 'Dados inválidos.');
  const universeId = parseUniverseId(payload.universeId);
  const confirmName = typeof payload.confirmName === 'string' ? payload.confirmName : '';

  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'universe.delete');
    if (access.universe.status !== 'archived') {
      throw new DomainError('failed-precondition', 'Arquive o universo antes de excluí-lo.');
    }
    if (confirmName.trim() !== access.universe.name) {
      throw new DomainError('invalid-argument', 'O nome digitado não confere com o do universo.');
    }
    const [members, clubs, invites] = await Promise.all([
      tx.list(paths.members(universeId), { limit: LIMITS.membersCap + 1 }),
      tx.list(paths.clubs(universeId), { limit: LIMITS.clubsMax + 1 }),
      tx.list(paths.invites(universeId), { limit: LIMITS.invitesCreatedMax + 1 }),
    ]);
    members.forEach((m) => {
      tx.delete(paths.member(universeId, m.id));
      tx.delete(paths.membership(m.id, universeId));
    });
    clubs.forEach((c) => tx.delete(paths.club(universeId, c.id)));
    invites.forEach((i) => tx.delete(paths.invite(universeId, i.id)));
    tx.delete(paths.universe(universeId));
  });
  return { ok: true };
}
