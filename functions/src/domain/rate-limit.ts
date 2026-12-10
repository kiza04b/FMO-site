import { DomainError } from '../shared/universes/errors.js';
import type { Ctx } from './context.js';
import { paths } from './store.js';

/** Limites por usuário, por hora. Pontos de partida (ver docs/MODULE_UNIVERSES.md). */
export const RATE_LIMITS_PER_HOUR: Record<string, number> = {
  createUniverse: 5,
  createInvite: 20,
  acceptInvite: 20,
  default: 60,
};

const WINDOW_MS = 60 * 60 * 1000;
/** Contadores expiram (TTL do Firestore, configuração do usuário) para não acumular. */
const RETENTION_MS = 2 * WINDOW_MS;

/**
 * Contador por (uid, ação, janela fixa de 1 h). Roda em transação própria, ANTES do comando:
 * assim uma tentativa que falha por permissão também conta (protege contra tentativa e erro).
 * Custo: 1 leitura + 1 escrita por comando.
 */
export async function consumeRateLimit(ctx: Ctx, action: string): Promise<void> {
  const limit = RATE_LIMITS_PER_HOUR[action] ?? RATE_LIMITS_PER_HOUR.default;
  const windowStart = Math.floor(ctx.now().getTime() / WINDOW_MS) * WINDOW_MS;
  const path = paths.rateLimit(`${ctx.uid}_${action}_${windowStart}`);

  await ctx.store.runTransaction(async (tx) => {
    const doc = await tx.get(path);
    const count = typeof doc?.count === 'number' ? doc.count : 0;
    if (count >= limit) {
      throw new DomainError(
        'resource-exhausted',
        'Muitas tentativas em pouco tempo. Aguarde um pouco e tente novamente.',
      );
    }
    tx.set(path, {
      uid: ctx.uid,
      action,
      count: count + 1,
      windowStart: new Date(windowStart),
      expiresAt: new Date(windowStart + RETENTION_MS),
    });
  });
}
