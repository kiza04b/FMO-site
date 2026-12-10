import type { ReactNode } from 'react';
import { AppHeader } from '@/components/layout/app-header';
import { RequireAuth } from '@/features/auth/components/require-auth';
import { UserMenu } from '@/features/auth/components/user-menu';

/** Todas as telas do jogo (área autenticada) ficam neste grupo de rotas. */
export default function GameLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AppHeader>
        <UserMenu />
      </AppHeader>
      <main className="flex flex-1 flex-col">{children}</main>
    </RequireAuth>
  );
}
