import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

/**
 * Exige usuário autenticado em uma função callable e devolve o uid.
 *
 * Toda função nova do jogo deve começar por aqui e usar SEMPRE o uid devolvido, nunca um
 * identificador de usuário enviado no corpo da requisição (o cliente pode mentir).
 */
export function requireAuth(request: Pick<CallableRequest, 'auth'>): string {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'É necessário estar autenticado.');
  }
  return uid;
}
