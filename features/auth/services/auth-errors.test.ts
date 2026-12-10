import { describe, expect, it } from 'vitest';
import { FirebaseConfigError } from '@/lib/firebase/errors';
import { getAuthErrorMessage } from './auth-errors';

describe('getAuthErrorMessage', () => {
  it('traduz códigos conhecidos do Firebase Auth', () => {
    expect(getAuthErrorMessage({ code: 'auth/email-already-in-use' })).toBe(
      'Já existe uma conta com este e-mail.',
    );
    expect(getAuthErrorMessage({ code: 'auth/weak-password' })).toMatch(/senha é fraca/i);
  });

  it('não revela se o e-mail existe: mesma mensagem para usuário inexistente e senha errada', () => {
    const invalid = getAuthErrorMessage({ code: 'auth/invalid-credential' });
    expect(getAuthErrorMessage({ code: 'auth/user-not-found' })).toBe(invalid);
    expect(getAuthErrorMessage({ code: 'auth/wrong-password' })).toBe(invalid);
  });

  it('usa mensagem genérica para códigos desconhecidos e valores inesperados', () => {
    const fallback = 'Não foi possível concluir a operação. Tente novamente.';
    expect(getAuthErrorMessage({ code: 'auth/algo-novo' })).toBe(fallback);
    expect(getAuthErrorMessage(new Error('boom'))).toBe(fallback);
    expect(getAuthErrorMessage(null)).toBe(fallback);
    expect(getAuthErrorMessage('texto')).toBe(fallback);
    expect(getAuthErrorMessage({ code: 42 })).toBe(fallback);
  });

  it('trata erro de configuração do Firebase', () => {
    expect(getAuthErrorMessage(new FirebaseConfigError(['X']))).toBe(
      'O Firebase não está configurado neste ambiente.',
    );
  });
});
