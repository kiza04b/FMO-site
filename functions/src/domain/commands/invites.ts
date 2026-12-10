import { LIMITS } from '../../shared/limits.js';
import { DomainError } from '../../shared/universes/errors.js';
import { canInviteAs } from '../../shared/universes/permissions.js';
import {
  isRecord,
  parseInt32,
  parseInviteId,
  parseInviteToken,
  parseRequestId,
  parseRole,
  parseUniverseId,
} from '../../shared/universes/validation.js';
import { loadAccess, requireActive, requirePermission, requireShared } from '../access.js';
import { hashSecret, toBase64Url, type Ctx } from '../context.js';
import type { InviteDoc, MemberDoc, MembershipDoc, UniverseDoc } from '../models.js';
import { paths } from '../store.js';

const HOUR = 3600 * 1000;

export interface CreateInviteResult {
  inviteId: string;
  /** Presente só na primeira resposta. Não é gravado em lugar nenhum (só o hash). */
  token: string | null;
  expiresAt: number;
  replayed: boolean;
}

export async function createInvite(ctx: Ctx, payload: unknown): Promise<CreateInviteResult> {
  if (!isRecord(payload)) throw new DomainError('invalid-argument', 'Dados inválidos.');
  const universeId = parseUniverseId(payload.universeId);
  const requestId = parseRequestId(payload.requestId);
  const role = payload.role === undefined ? 'manager' : parseRole(payload.role);
  const maxUses =
    payload.maxUses === undefined
      ? LIMITS.inviteMaxUsesDefault
      : parseInt32(payload.maxUses, 1, LIMITS.inviteMaxUsesCap, 'O número de usos');
  const hours =
    payload.expiresInHours === undefined
      ? LIMITS.inviteExpiryHoursDefault
      : parseInt32(payload.expiresInHours, 1, LIMITS.inviteExpiryHoursMax, 'A validade');

  const secret = toBase64Url(ctx.randomBytes(32));
  const inviteId = hashSecret(secret);

  return ctx.store.runTransaction(async (tx) => {
    const op = await tx.get(paths.operation(ctx.uid, requestId));
    if (op && typeof op.inviteId === 'string') {
      return {
        inviteId: op.inviteId,
        token: null,
        expiresAt: op.inviteExpiresAt instanceof Date ? op.inviteExpiresAt.getTime() : 0,
        replayed: true,
      };
    }
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'invite.create');
    requireShared(access.universe);
    requireActive(access.universe);
    if (!canInviteAs(access.role, role)) {
      throw new DomainError('permission-denied', 'Você não pode convidar para este papel.');
    }
    if (access.universe.invitesCreated >= LIMITS.invitesCreatedMax) {
      throw new DomainError(
        'resource-exhausted',
        'Este universo atingiu o limite total de convites criados.',
      );
    }
    const now = ctx.now();
    const active = await tx.list(paths.invites(universeId), {
      where: [['status', 'active']],
      limit: LIMITS.invitesCreatedMax,
    });
    const stillValid = active.filter((i) => {
      const exp = (i.data as unknown as InviteDoc).expiresAt;
      return exp.getTime() > now.getTime();
    });
    if (stillValid.length >= LIMITS.activeInvitesMax) {
      throw new DomainError(
        'resource-exhausted',
        `Já existem ${LIMITS.activeInvitesMax} convites ativos. Revogue algum antes de criar outro.`,
      );
    }

    const expiresAt = new Date(now.getTime() + hours * HOUR);
    const invite: InviteDoc = {
      role,
      maxUses,
      uses: 0,
      expiresAt,
      status: 'active',
      createdBy: ctx.uid,
      createdAt: now,
    };
    tx.create(paths.invite(universeId, inviteId), { ...invite });
    tx.update(paths.universe(universeId), { invitesCreated: access.universe.invitesCreated + 1 });
    tx.create(paths.operation(ctx.uid, requestId), {
      action: 'createInvite',
      inviteId,
      inviteExpiresAt: expiresAt,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 24 * HOUR),
    });
    return {
      inviteId,
      token: `${universeId}.${secret}`,
      expiresAt: expiresAt.getTime(),
      replayed: false,
    };
  });
}

export async function revokeInvite(ctx: Ctx, payload: unknown): Promise<{ ok: true }> {
  if (!isRecord(payload)) throw new DomainError('invalid-argument', 'Dados inválidos.');
  const universeId = parseUniverseId(payload.universeId);
  const inviteId = parseInviteId(payload.inviteId);
  await ctx.store.runTransaction(async (tx) => {
    const access = await loadAccess(tx, universeId, ctx.uid);
    requirePermission(access, 'invite.revoke');
    const invite = await tx.get(paths.invite(universeId, inviteId));
    if (!invite) throw new DomainError('not-found', 'Convite não encontrado.');
    tx.update(paths.invite(universeId, inviteId), { status: 'revoked' });
  });
  return { ok: true };
}

const INVITE_INVALID = () =>
  new DomainError('invite-invalid', 'Convite inválido, expirado ou já utilizado.');

/**
 * Aceita um convite. Todas as falhas "do convite" respondem igual (invite-invalid), para que
 * quem testa tokens não descubra se o universo existe, se o convite expirou ou se foi revogado.
 */
export async function acceptInvite(ctx: Ctx, payload: unknown): Promise<{ universeId: string }> {
  if (!isRecord(payload)) throw new DomainError('invalid-argument', 'Dados inválidos.');
  const { universeId, secret } = parseInviteToken(payload.token);
  const inviteId = hashSecret(secret);

  return ctx.store.runTransaction(async (tx) => {
    const [universeRaw, inviteRaw, existing] = await Promise.all([
      tx.get(paths.universe(universeId)),
      tx.get(paths.invite(universeId, inviteId)),
      tx.get(paths.member(universeId, ctx.uid)),
    ]);
    if (!universeRaw || !inviteRaw) throw INVITE_INVALID();
    const universe = universeRaw as unknown as UniverseDoc;
    const invite = inviteRaw as unknown as InviteDoc;
    const now = ctx.now();
    if (
      invite.status !== 'active' ||
      invite.uses >= invite.maxUses ||
      invite.expiresAt.getTime() <= now.getTime() ||
      universe.status !== 'active' ||
      universe.mode !== 'shared'
    ) {
      throw INVITE_INVALID();
    }
    if (existing) {
      throw new DomainError('failed-precondition', 'Você já participa deste universo.');
    }
    if (universe.memberCount >= universe.settings.maxMembers) {
      throw new DomainError(
        'failed-precondition',
        'Este universo já está com todas as vagas preenchidas.',
      );
    }

    const member: MemberDoc = {
      role: invite.role,
      clubId: null,
      displayName: ctx.displayName,
      joinedAt: now,
    };
    const membership: MembershipDoc = { universeId, role: invite.role, joinedAt: now };
    tx.create(paths.member(universeId, ctx.uid), { ...member });
    tx.create(paths.membership(ctx.uid, universeId), { ...membership });
    tx.update(paths.universe(universeId), {
      memberCount: universe.memberCount + 1,
      updatedAt: now,
    });
    tx.update(paths.invite(universeId, inviteId), { uses: invite.uses + 1 });
    return { universeId };
  });
}
