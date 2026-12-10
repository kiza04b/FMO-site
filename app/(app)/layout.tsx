import type { ReactNode } from 'react';
import { AuthProvider } from '@/features/auth/providers/auth-provider';

/**
 * Tudo que depende de sessão (login, cadastro e área do jogo) fica neste grupo de rotas.
 * O provedor mora aqui, e não no layout raiz, para que as páginas públicas não baixem o SDK
 * do Firebase (~149 KB gzip). Navegar entre `(auth)` e `(game)` não desmonta este layout,
 * então o estado da sessão é preservado.
 */
export default function AppGroupLayout({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
