import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { createSystemCtx } from './domain/context.js';
import { executeCommand } from './domain/dispatch.js';
import type { Store } from './domain/store.js';
import { requireVerifiedUser } from './lib/require-verified-user.js';
import { DomainError, type ErrorCode } from './shared/universes/errors.js';
import { isRecord, parseDisplayName } from './shared/universes/validation.js';

const HTTPS_CODE: Record<ErrorCode, ConstructorParameters<typeof HttpsError>[0]> = {
  unauthenticated: 'unauthenticated',
  'email-not-verified': 'failed-precondition',
  'invalid-argument': 'invalid-argument',
  'permission-denied': 'permission-denied',
  'not-found': 'not-found',
  'already-exists': 'already-exists',
  'failed-precondition': 'failed-precondition',
  'resource-exhausted': 'resource-exhausted',
  'invite-invalid': 'failed-precondition',
  internal: 'internal',
};

/**
 * Ponto único de entrada dos comandos de universos. Separado de `onCall` para ser testável
 * sem o runtime do Firebase. Erros inesperados NÃO vazam detalhes ao cliente.
 */
export async function handleUniversesRequest(
  request: Pick<CallableRequest, 'auth' | 'data'>,
  store: Store,
  log: (message: string, error: unknown) => void = () => undefined,
): Promise<unknown> {
  const user = requireVerifiedUser(request);
  if (!isRecord(request.data)) throw new HttpsError('invalid-argument', 'Dados inválidos.');
  const ctx = createSystemCtx({
    store,
    uid: user.uid,
    displayName: parseDisplayName(user.displayName),
  });
  try {
    return await executeCommand(ctx, request.data.action, request.data.payload);
  } catch (error) {
    if (error instanceof DomainError) {
      throw new HttpsError(HTTPS_CODE[error.code], error.message, { code: error.code });
    }
    log('Erro inesperado em universes', error);
    throw new HttpsError('internal', 'Algo deu errado. Tente novamente.');
  }
}
