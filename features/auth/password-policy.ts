/**
 * Política de senha do app: mínimo de 8 caracteres.
 *
 * Isto vale para o formulário de cadastro (validação no navegador). O Firebase Authentication
 * por padrão aceita 6, então a imposição REAL no servidor depende de configurar a política de
 * senha do projeto no console do Firebase (Authentication > Configurações > Política de senha).
 * Ver docs/SECURITY.md. O login não aplica a regra para não bloquear contas antigas.
 */
export const MIN_PASSWORD_LENGTH = 8;

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  return null;
}
