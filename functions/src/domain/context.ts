import { createHash, randomBytes as nodeRandomBytes } from 'node:crypto';
import type { Store } from './store.js';

/** Tudo que um comando precisa do mundo externo. Relógio e aleatoriedade são injetáveis. */
export interface Ctx {
  store: Store;
  /** Sempre vem do token verificado (requireAuth), nunca do corpo da requisição. */
  uid: string;
  displayName: string;
  now(): Date;
  randomBytes(size: number): Uint8Array;
}

export function createSystemCtx(base: Pick<Ctx, 'store' | 'uid' | 'displayName'>): Ctx {
  return {
    ...base,
    now: () => new Date(),
    randomBytes: (n) => new Uint8Array(nodeRandomBytes(n)),
  };
}

const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** ID de 20 caracteres alfanuméricos (mesmo formato dos IDs automáticos do Firestore). */
export function newUniverseId(ctx: Ctx): string {
  // 248 = 62 * 4: descarta bytes >= 248 para não enviesar a distribuição.
  let out = '';
  while (out.length < 20) {
    for (const b of ctx.randomBytes(32)) {
      if (b < 248 && out.length < 20) out += ALNUM[b % 62];
    }
  }
  return out;
}

export function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

/** ID do convite = SHA-256 do segredo. O segredo em si nunca é gravado. */
export function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}
