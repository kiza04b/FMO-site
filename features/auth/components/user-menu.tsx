'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '../hooks/use-auth';
import { signOutUser } from '../services/auth-service';

export function UserMenu() {
  const auth = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  if (auth.status !== 'authenticated') return null;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      // <RequireAuth> redireciona para /login ao detectar que a sessão acabou.
      await signOutUser();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <span className="hidden text-sm text-muted sm:inline">
        {auth.user.displayName ?? auth.user.email}
      </span>
      <Button variant="secondary" onClick={handleSignOut} loading={signingOut}>
        Sair
      </Button>
    </div>
  );
}
