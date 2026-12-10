import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthState } from '../types';

const replace = vi.fn();
let currentAuth: AuthState = { status: 'loading', user: null };
let currentSearch = '';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams(currentSearch),
}));

vi.mock('../hooks/use-auth', () => ({ useAuth: () => currentAuth }));

const { RequireAuth } = await import('./require-auth');
const { GuestOnly } = await import('./guest-only');

const AUTHENTICATED: AuthState = {
  status: 'authenticated',
  user: { uid: 'u1', email: 'a@b.test', emailVerified: true, displayName: 'Treinador' },
};

beforeEach(() => {
  currentAuth = { status: 'loading', user: null };
  currentSearch = '';
});

describe('RequireAuth', () => {
  it('mostra o conteúdo para usuário autenticado', () => {
    currentAuth = AUTHENTICATED;
    render(<RequireAuth>conteúdo protegido</RequireAuth>);
    expect(screen.getByText('conteúdo protegido')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('mostra carregamento e não vaza o conteúdo enquanto a sessão é verificada', () => {
    render(<RequireAuth>conteúdo protegido</RequireAuth>);
    expect(screen.queryByText('conteúdo protegido')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('redireciona visitantes para /login preservando o destino', () => {
    currentAuth = { status: 'unauthenticated', user: null };
    render(<RequireAuth>conteúdo protegido</RequireAuth>);
    expect(screen.queryByText('conteúdo protegido')).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith('/login?next=%2Fdashboard');
  });

  it('avisa quando o Firebase não está configurado', () => {
    currentAuth = { status: 'unconfigured', user: null };
    render(<RequireAuth>conteúdo protegido</RequireAuth>);
    expect(screen.getByText('Firebase não configurado')).toBeInTheDocument();
    expect(screen.queryByText('conteúdo protegido')).not.toBeInTheDocument();
  });
});

describe('GuestOnly', () => {
  it('mostra o formulário para visitantes', () => {
    currentAuth = { status: 'unauthenticated', user: null };
    render(<GuestOnly>formulário de login</GuestOnly>);
    expect(screen.getByText('formulário de login')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('redireciona autenticados para o painel por padrão', () => {
    currentAuth = AUTHENTICATED;
    render(<GuestOnly>formulário de login</GuestOnly>);
    expect(screen.queryByText('formulário de login')).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith('/dashboard');
  });

  it('respeita ?next= interno', () => {
    currentAuth = AUTHENTICATED;
    currentSearch = 'next=%2Fdashboard%2Fclube';
    render(<GuestOnly>formulário de login</GuestOnly>);
    expect(replace).toHaveBeenCalledWith('/dashboard/clube');
  });

  it('ignora ?next= externo (open redirect)', () => {
    currentAuth = AUTHENTICATED;
    currentSearch = 'next=https%3A%2F%2Fevil.example';
    render(<GuestOnly>formulário de login</GuestOnly>);
    expect(replace).toHaveBeenCalledWith('/dashboard');
  });
});
