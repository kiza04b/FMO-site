import { httpsCallable } from 'firebase/functions';
import { UNIVERSES_FUNCTION_NAME } from '@/shared/constants';
import { DEFAULT_ERROR_MESSAGES, ERROR_CODES, type ErrorCode } from '@/shared/universes/errors';
import { ensureAppCheck, getFirebaseFunctions } from '@/lib/firebase/functions';

export type CreateUniverseInput = {
  requestId: string;
  name: string;
  description: string;
  mode: 'solo' | 'shared';
  clubIds: string[];
  myClubId?: string;
  maxMembers?: number;
  allowSelfClubClaim?: boolean;
};

/** Executa um comando no servidor. A autorização real acontece lá; aqui é só transporte. */
export async function callUniverses<T = { ok: true }>(
  action: string,
  payload: Record<string, unknown>,
): Promise<T> {
  await ensureAppCheck();
  const fn = httpsCallable<{ action: string; payload: unknown }, T>(
    getFirebaseFunctions(),
    UNIVERSES_FUNCTION_NAME,
  );
  const result = await fn({ action, payload });
  return result.data;
}

/** Identificador de idempotência: o mesmo envio repetido (duplo clique, retry) vira uma operação. */
export function newRequestId(): string {
  return crypto.randomUUID();
}

function domainCode(error: unknown): ErrorCode | null {
  const details = (error as { details?: { code?: unknown } } | null)?.details;
  const code = details?.code;
  return typeof code === 'string' && (ERROR_CODES as readonly string[]).includes(code)
    ? (code as ErrorCode)
    : null;
}

/** Mensagem pt-BR para qualquer erro de chamada ao servidor. Nunca expõe detalhes internos. */
export function getUniversesErrorMessage(error: unknown): string {
  const code = domainCode(error);
  const message = (error as { message?: unknown } | null)?.message;
  if (code && code !== 'internal' && typeof message === 'string' && message) return message;
  const raw = (error as { code?: unknown } | null)?.code;
  if (raw === 'functions/unauthenticated') return DEFAULT_ERROR_MESSAGES.unauthenticated;
  if (raw === 'functions/unavailable' || raw === 'functions/deadline-exceeded') {
    return 'Sem conexão com o servidor. Verifique a internet e tente novamente.';
  }
  if (raw === 'functions/resource-exhausted') return DEFAULT_ERROR_MESSAGES['resource-exhausted'];
  return DEFAULT_ERROR_MESSAGES.internal;
}
