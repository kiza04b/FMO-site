import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthState } from '../types';

const mocks = vi.hoisted(() => ({
  auth: null as unknown as AuthState,
  refresh: vi.fn(),
  resend: vi.fn(),
}));
vi.mock('../hooks/use-auth', () => ({ useAuth: () => mocks.auth }));
vi.mock('../services/auth-service', () => ({
  refreshCurrentUser: mocks.refresh,
  resendVerificationEmail: mocks.resend,
}));

const { VerifyEmailGate } = await import('./verify-email-gate');

const user = (emailVerified: boolean) =>
  ({
    status: 'authenticated',
    user: { uid: 'u', email: 'a@b.test', displayName: 'A', emailVerified },
  }) as AuthState;

beforeEach(() => {
  mocks.refresh.mockReset();
  mocks.resend.mockReset();
});

describe('VerifyEmailGate', () => {
  it('bloqueia o conteúdo para e-mail não verificado', () => {
    mocks.auth = user(false);
    render(<VerifyEmailGate>conteúdo secreto</VerifyEmailGate>);
    expect(screen.queryByText('conteúdo secreto')).toBeNull();
    expect(screen.getByText(/Verifique seu e-mail/)).toBeTruthy();
  });

  it('libera o conteúdo quando verificado', () => {
    mocks.auth = user(true);
    render(<VerifyEmailGate>conteúdo secreto</VerifyEmailGate>);
    expect(screen.getByText('conteúdo secreto')).toBeTruthy();
  });

  it('"Já verifiquei" mostra aviso se ainda não foi confirmado', async () => {
    mocks.auth = user(false);
    mocks.refresh.mockResolvedValue({ emailVerified: false });
    render(<VerifyEmailGate>x</VerifyEmailGate>);
    fireEvent.click(screen.getByRole('button', { name: 'Já verifiquei' }));
    await waitFor(() => expect(screen.getByText(/Ainda não identificamos/)).toBeTruthy());
  });

  it('reenviar dispara o envio e ativa o tempo de espera', async () => {
    mocks.auth = user(false);
    mocks.resend.mockResolvedValue(undefined);
    render(<VerifyEmailGate>x</VerifyEmailGate>);
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar e-mail' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Reenviar em \d+s/ })).toBeTruthy(),
    );
    expect(mocks.resend).toHaveBeenCalledTimes(1);
  });
});
