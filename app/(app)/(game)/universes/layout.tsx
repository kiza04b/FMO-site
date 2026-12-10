import type { ReactNode } from 'react';
import { VerifyEmailGate } from '@/features/auth/components/verify-email-gate';

/** Universos exigem e-mail verificado (as funções e as regras do Firestore exigem também). */
export default function UniversesLayout({ children }: { children: ReactNode }) {
  return <VerifyEmailGate>{children}</VerifyEmailGate>;
}
