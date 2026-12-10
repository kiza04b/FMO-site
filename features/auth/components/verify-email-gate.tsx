'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Container } from '@/components/layout/container';
import { useAuth } from '../hooks/use-auth';
import { refreshCurrentUser, resendVerificationEmail } from '../services/auth-service';

const RESEND_COOLDOWN_SECONDS = 60;

/** Só deixa passar quem verificou o e-mail. Servidor e regras também exigem (defesa em camadas). */
export function VerifyEmailGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  if (auth.status !== 'authenticated' || auth.user.emailVerified) return <>{children}</>;

  async function resend() {
    setBusy(true);
    setMessage(null);
    try {
      await resendVerificationEmail();
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setMessage({ tone: 'info', text: 'E-mail enviado. Confira também a caixa de spam.' });
    } catch {
      setMessage({
        tone: 'error',
        text: 'Não foi possível enviar agora. Tente novamente em instantes.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function check() {
    setBusy(true);
    setMessage(null);
    try {
      const fresh = await refreshCurrentUser();
      if (!fresh?.emailVerified) {
        setMessage({
          tone: 'info',
          text: 'Ainda não identificamos a verificação. Clique no link do e-mail e tente de novo.',
        });
      }
    } catch {
      setMessage({ tone: 'error', text: 'Não foi possível checar agora. Tente novamente.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Container className="max-w-xl py-10">
      <Card className="flex flex-col gap-4">
        <h1 className="text-xl font-bold tracking-tight">Verifique seu e-mail</h1>
        <p className="text-muted">
          Enviamos um link de confirmação para{' '}
          <strong className="text-foreground">{auth.user.email}</strong>. Para criar ou entrar em
          universos, confirme o e-mail primeiro.
        </p>
        {message ? <Alert variant={message.tone}>{message.text}</Alert> : null}
        <div className="flex flex-wrap gap-3">
          <Button onClick={check} loading={busy}>
            Já verifiquei
          </Button>
          <Button variant="secondary" onClick={resend} disabled={busy || cooldown > 0}>
            {cooldown > 0 ? `Reenviar em ${cooldown}s` : 'Reenviar e-mail'}
          </Button>
        </div>
      </Card>
    </Container>
  );
}
