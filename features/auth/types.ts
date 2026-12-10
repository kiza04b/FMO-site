/** Usuário da aplicação. Independente dos tipos do Firebase para não vazar o SDK para a UI. */
export type AuthUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
};

export type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'authenticated'; user: AuthUser }
  | { status: 'unauthenticated'; user: null }
  /** Variáveis de ambiente do Firebase ausentes: o app não consegue autenticar. */
  | { status: 'unconfigured'; user: null };

export type RegisterInput = {
  displayName: string;
  email: string;
  password: string;
};
