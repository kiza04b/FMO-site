'use client';

import { createContext, useEffect, useState, type ReactNode } from 'react';
import { isFirebaseConfigured } from '@/config/firebase';
import { subscribeToAuthState } from '../services/auth-service';
import type { AuthState } from '../types';

export const AuthContext = createContext<AuthState | null>(null);

function getInitialState(): AuthState {
  // Calculado a partir de variáveis embutidas no build: idêntico no servidor e no navegador.
  return isFirebaseConfigured()
    ? { status: 'loading', user: null }
    : { status: 'unconfigured', user: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(getInitialState);

  useEffect(() => {
    if (!isFirebaseConfigured()) return;

    return subscribeToAuthState(
      (user) =>
        setState(
          user ? { status: 'authenticated', user } : { status: 'unauthenticated', user: null },
        ),
      // Se o Firebase Auth reportar erro de observação, tratamos como deslogado.
      () => setState({ status: 'unauthenticated', user: null }),
    );
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
