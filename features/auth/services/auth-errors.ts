import { FirebaseConfigError } from '@/lib/firebase/errors';

const MESSAGES: Record<string, string> = {
  'auth/invalid-email': 'O e-mail informado é inválido.',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-disabled': 'Esta conta foi desativada.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail.',
  'auth/weak-password': 'A senha é fraca. Use pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
  'auth/network-request-failed': 'Falha de conexão. Verifique sua internet e tente novamente.',
  'auth/operation-not-allowed':
    'O login por e-mail e senha não está habilitado neste projeto Firebase.',
};

const FALLBACK_MESSAGE = 'Não foi possível concluir a operação. Tente novamente.';
const CONFIG_MESSAGE = 'O Firebase não está configurado neste ambiente.';

function getErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code: unknown };
    return typeof code === 'string' ? code : null;
  }
  return null;
}

/** Converte erros do Firebase Auth em mensagens amigáveis em português. */
export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseConfigError) return CONFIG_MESSAGE;
  const code = getErrorCode(error);
  return (code && MESSAGES[code]) || FALLBACK_MESSAGE;
}
