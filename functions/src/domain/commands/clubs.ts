import { DomainError } from '../../shared/universes/errors.js';
import { can } from '../../shared/universes/permissions.js';
import {
  isRecord,
  parseClubId,
  parseUid,
  parseUniverseId,
} from '../../shared/universes/validation.js';
import { loadAccess, requireActive, requirePermission } from '../access.js';
import type { Ctx } from '../context.js';
import type { ClubDoc, MemberDoc } from '../models.js';
import { paths } from '../store.js';

function asObj(payload: unknown): Record<string, unknown> {
  if (!isRecord(payload)) throw new DomainError('invalid-argument', 'Dados inválidos.');
  return payload;
}

/** Treinador assume um clube livre (se o universo permitir). */
export async function claimClub(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  const p = asObj(payload);
  const universeId = parseUniverseId(p.universeId);
  const clubId = parseClubId(p.clubId);
  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'club.claim');
    requireActive(access.universe);
    if (access.role === 'manager' && !access.universe.settings.allowSelfClubClaim) {
      throw new DomainError(
        'permission-denied',
        'Neste universo, um administrador atribui os clubes.',
      );
    }
    if (access.member.clubId) {
      throw new DomainError('failed-precondition', 'Você já comanda um clube. Libere-o antes.');
    }
    const club = await tx.get(paths.club(universeId, clubId));
    if (!club) throw new DomainError('not-found', 'Clube não encontrado neste universo.');
    if ((club as unknown as ClubDoc).managerUid) {
      throw new DomainError('failed-precondition', 'Este clube já tem treinador.');
    }
    tx.update(paths.club(universeId, clubId), { managerUid: ctx.uid });
    tx.update(paths.member(universeId, ctx.uid), { clubId });
  });
  return { ok: true };
}

/** Administrador/proprietário atribui um clube livre a um membro (trocando o clube anterior). */
export async function assignClub(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  const p = asObj(payload);
  const universeId = parseUniverseId(p.universeId);
  const targetUid = parseUid(p.targetUid);
  const clubId = parseClubId(p.clubId);
  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'club.assign');
    requireActive(access.universe);
    const [target, club] = await Promise.all([
      tx.get(paths.member(universeId, targetUid)),
      tx.get(paths.club(universeId, clubId)),
    ]);
    if (!target) throw new DomainError('not-found', 'Membro não encontrado.');
    if (!club) throw new DomainError('not-found', 'Clube não encontrado neste universo.');
    const t = target as unknown as MemberDoc;
    const current = (club as unknown as ClubDoc).managerUid;
    if (current && current !== targetUid) {
      throw new DomainError('failed-precondition', 'Este clube já tem treinador.');
    }
    if (t.clubId === clubId) return;
    if (t.clubId) tx.update(paths.club(universeId, t.clubId), { managerUid: null });
    tx.update(paths.club(universeId, clubId), { managerUid: targetUid });
    tx.update(paths.member(universeId, targetUid), { clubId });
  });
  return { ok: true };
}

/** Libera o próprio clube; administrador/proprietário também libera o de outro membro. */
export async function releaseClub(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  const p = asObj(payload);
  const universeId = parseUniverseId(p.universeId);
  const targetUid = p.targetUid === undefined ? ctx.uid : parseUid(p.targetUid);
  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requireActive(access.universe);
    if (targetUid !== ctx.uid && !can(access.role, 'club.release')) {
      throw new DomainError('permission-denied', 'Você não pode liberar o clube de outro membro.');
    }
    const target =
      targetUid === ctx.uid
        ? access.member
        : ((await tx.get(paths.member(universeId, targetUid))) as unknown as MemberDoc | null);
    if (!target) throw new DomainError('not-found', 'Membro não encontrado.');
    if (!target.clubId) throw new DomainError('failed-precondition', 'Este membro não tem clube.');
    tx.update(paths.club(universeId, target.clubId), { managerUid: null });
    tx.update(paths.member(universeId, targetUid), { clubId: null });
  });
  return { ok: true };
}
