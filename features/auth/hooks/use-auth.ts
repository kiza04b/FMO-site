'use client';

import { useContext } from 'react';
import { AuthContext } from '../providers/auth-provider';
import type { AuthState } from '../types';

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  }
  return context;
}
