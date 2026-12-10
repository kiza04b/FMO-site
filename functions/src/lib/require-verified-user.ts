import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { requireAuth } from './require-auth.js';

export interface VerifiedUser {
  uid: string;
  displayName: string;
}

/**
 * Exige login + e-mail verificado (claim `email_verified` do token, assinado pelo Firebase).
 * O nome vem do token (`name`), nunca do corpo da requisição.
 */
export function requireVerifiedUser(request: Pick<CallableRequest, 'auth'>): VerifiedUser {
  const uid = requireAuth(request);
  const token = request.auth?.token as { email_verified?: boolean; name?: unknown } | undefined;
  if (token?.email_verified !== true) {
    throw new HttpsError('failed-precondition', 'Verifique seu e-mail antes de usar universos.', {
      code: 'email-not-verified',
    });
  }
  const raw = typeof token.name === 'string' ? token.name : '';
  return { uid, displayName: raw };
}
