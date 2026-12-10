'use client';

import { universeUrl } from '@/config/routes';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Container } from '@/components/layout/container';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ID_PATTERNS } from '@/shared/limits';
import { useCommand } from '../hooks/use-command';

/** Extrai o token de um link completo ou do próprio token colado. Devolve null se inválido. */
export function extractInviteToken(raw: string): string | null {
  const text = raw.trim();
  const candidate = text.includes('#') ? text.slice(text.lastIndexOf('#') + 1) : text;
  return ID_PATTERNS.inviteToken.test(candidate) ? candidate : null;
}

/**
 * O token vem no fragmento da URL (#...): o fragmento nunca é enviado ao servidor, então não
 * aparece em logs de acesso nem em cabeçalhos Referer.
 */
export function JoinUniverse() {
  const router = useRouter();
  // O fragmento só existe no navegador; este componente só monta depois do login (cliente).
  const [value, setValue] = useState(() =>
    typeof window === 'undefined' ? '' : window.location.hash.replace(/^#/, ''),
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const { run, busy, error } = useCommand();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = extractInviteToken(value);
    if (!token) {
      setLocalError('Convite inválido. Cole o link completo ou o código recebido.');
      return;
    }
    setLocalError(null);
    const result = await run<{ universeId: string }>('acceptInvite', { token });
    if (result) router.push(universeUrl(result.universeId));
  }

  return (
    <Container className="max-w-xl py-10">
      <h1 className="text-2xl font-bold tracking-tight">Entrar com convite</h1>
      <Card className="mt-6">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Input
            label="Link ou código do convite"
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          {localError || error ? <Alert variant="error">{localError ?? error}</Alert> : null}
          <Button type="submit" loading={busy}>
            Entrar no universo
          </Button>
        </form>
      </Card>
    </Container>
  );
}
