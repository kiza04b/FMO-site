/**
 * Códigos de erro do domínio. Mapeiam 1:1 para HttpsError no servidor e para mensagens pt-BR
 * na interface. Mensagens não revelam existência de recursos que o usuário não pode ver.
 */
export const ERROR_CODES = [
  'unauthenticated',
  'email-not-verified',
  'invalid-argument',
  'permission-denied',
  'not-found',
  'already-exists',
  'failed-precondition',
  'resource-exhausted',
  'invite-invalid',
  'internal',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class DomainError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
  }
}

/** Mensagens padrão (pt-BR) para quando o servidor não enviar texto próprio. */
export const DEFAULT_ERROR_MESSAGES: Record<ErrorCode, string> = {
  unauthenticated: 'Entre na sua conta para continuar.',
  'email-not-verified': 'Verifique seu e-mail antes de usar universos.',
  'invalid-argument': 'Os dados enviados são inválidos.',
  'permission-denied': 'Você não tem permissão para esta ação.',
  'not-found': 'Não encontramos o que você procura.',
  'already-exists': 'Este item já existe.',
  'failed-precondition': 'Esta ação não pode ser feita agora.',
  'resource-exhausted': 'Limite atingido. Tente novamente mais tarde.',
  'invite-invalid': 'Convite inválido, expirado ou já utilizado.',
  internal: 'Algo deu errado. Tente novamente.',
};
