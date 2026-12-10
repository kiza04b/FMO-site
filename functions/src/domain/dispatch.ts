import { DomainError } from '../shared/universes/errors.js';
import { claimClub, assignClub, releaseClub } from './commands/clubs.js';
import { acceptInvite, createInvite, revokeInvite } from './commands/invites.js';
import {
  leaveUniverse,
  removeMember,
  setMemberRole,
  transferOwnership,
} from './commands/members.js';
import {
  createUniverse,
  deleteUniverse,
  setUniverseArchived,
  updateUniverse,
} from './commands/universes.js';
import type { Ctx } from './context.js';
import { consumeRateLimit } from './rate-limit.js';

type Handler = (ctx: Ctx, payload: unknown) => Promise<unknown>;

/** Lista fechada de ações. Qualquer outra é rejeitada antes de tocar no banco. */
const HANDLERS: Record<string, Handler> = {
  createUniverse,
  updateUniverse,
  setUniverseArchived,
  deleteUniverse,
  createInvite,
  revokeInvite,
  acceptInvite,
  leaveUniverse,
  removeMember,
  setMemberRole,
  transferOwnership,
  claimClub,
  assignClub,
  releaseClub,
};

export const ACTIONS = Object.keys(HANDLERS);

export async function executeCommand(
  ctx: Ctx,
  action: unknown,
  payload: unknown,
): Promise<unknown> {
  if (typeof action !== 'string' || !Object.hasOwn(HANDLERS, action)) {
    throw new DomainError('invalid-argument', 'Ação desconhecida.');
  }
  await consumeRateLimit(ctx, action);
  return HANDLERS[action](ctx, payload);
}
