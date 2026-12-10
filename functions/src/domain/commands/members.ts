import { LIMITS } from '../../shared/limits.js';
import { DomainError } from '../../shared/universes/errors.js';
import { canRemoveMember } from '../../shared/universes/permissions.js';
import {
  isRecord,
  parseRole,
  parseUid,
  parseUniverseId,
} from '../../shared/universes/validation.js';
import { loadAccess, requireActive, requirePermission, requireShared } from '../access.js';
import type { Ctx } from '../context.js';
import type { MemberDoc } from '../models.js';
import { paths, type Tx } from '../store.js';

function asObj(payload: unknown): Record<string, unknown> {
  if (!isRecord(payload)) throw new DomainError('invalid-argument', 'Dados inválidos.');
  return payload;
}

/** Remove o vínculo do usuário e libera o clube dele (se tiver). Chamar só após todas as leituras. */
function dropMember(
  tx: Tx,
  ctx: Ctx,
  universeId: string,
  uid: string,
  member: MemberDoc,
  memberCount: number,
) {
  if (member.clubId) {
    tx.update(paths.club(universeId, member.clubId), { managerUid: null });
  }
  tx.delete(paths.member(universeId, uid));
  tx.delete(paths.membership(uid, universeId));
  tx.update(paths.universe(universeId), { memberCount: memberCount - 1, updatedAt: ctx.now() });
}

export async function leaveUniverse(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  const universeId = parseUniverseId(asObj(payload).universeId);
  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    if (access.role === 'owner') {
      throw new DomainError(
        'failed-precondition',
        'O proprietário não pode sair. Transfira a propriedade ou exclua o universo.',
      );
    }
    dropMember(tx, ctx, universeId, ctx.uid, access.member, access.universe.memberCount);
  });
  return { ok: true };
}

export async function removeMember(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  const p = asObj(payload);
  const universeId = parseUniverseId(p.universeId);
  const targetUid = parseUid(p.targetUid);
  if (targetUid === ctx.uid) {
    throw new DomainError('invalid-argument', 'Para sair do universo, use a opção "Sair".');
  }
  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'member.remove');
    requireActive(access.universe);
    const target = await tx.get(paths.member(universeId, targetUid));
    if (!target) throw new DomainError('not-found', 'Membro não encontrado.');
    const t = target as unknown as MemberDoc;
    if (!canRemoveMember(access.role, t.role)) {
      throw new DomainError('permission-denied', 'Você não pode remover este membro.');
    }
    dropMember(tx, ctx, universeId, targetUid, t, access.universe.memberCount);
  });
  return { ok: true };
}

export async function setMemberRole(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  const p = asObj(payload);
  const universeId = parseUniverseId(p.universeId);
  const targetUid = parseUid(p.targetUid);
  const role = parseRole(p.role);
  if (role === 'owner') {
    throw new DomainError(
      'invalid-argument',
      'Para tornar alguém proprietário, use a transferência.',
    );
  }
  if (targetUid === ctx.uid) {
    throw new DomainError('invalid-argument', 'Você não pode alterar o seu próprio papel.');
  }
  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'member.setRole');
    requireShared(access.universe);
    requireActive(access.universe);
    const target = await tx.get(paths.member(universeId, targetUid));
    if (!target) throw new DomainError('not-found', 'Membro não encontrado.');
    tx.update(paths.member(universeId, targetUid), { role });
    tx.update(paths.membership(targetUid, universeId), { role });
  });
  return { ok: true };
}

export async function transferOwnership(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  const p = asObj(payload);
  const universeId = parseUniverseId(p.universeId);
  const targetUid = parseUid(p.targetUid);
  if (targetUid === ctx.uid) {
    throw new DomainError('invalid-argument', 'Escolha outro membro para receber a propriedade.');
  }
  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'ownership.transfer');
    requireShared(access.universe);
    requireActive(access.universe);
    const target = await tx.get(paths.member(universeId, targetUid));
    if (!target) throw new DomainError('not-found', 'Membro não encontrado.');
    const owned = await tx.list(paths.memberships(targetUid), {
      where: [['role', 'owner']],
      limit: LIMITS.maxOwnedUniverses + 1,
    });
    if (owned.length >= LIMITS.maxOwnedUniverses) {
      throw new DomainError(
        'failed-precondition',
        'Este membro já atingiu o limite de universos próprios.',
      );
    }
    const now = ctx.now();
    tx.update(paths.universe(universeId), { ownerUid: targetUid, updatedAt: now });
    tx.update(paths.member(universeId, targetUid), { role: 'owner' });
    tx.update(paths.membership(targetUid, universeId), { role: 'owner' });
    tx.update(paths.member(universeId, ctx.uid), { role: 'admin' });
    tx.update(paths.membership(ctx.uid, universeId), { role: 'admin' });
  });
  return { ok: true };
}
