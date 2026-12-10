'use client';

import { ROUTES } from '@/config/routes';
import { useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { LIMITS } from '@/shared/limits';
import { can, canInviteAs } from '@/shared/universes/permissions';
import { ROLE_LABELS, type MemberRole, type UniverseView } from '@/shared/universes/types';
import { newRequestId } from '../api';
import { useCommand } from '../hooks/use-command';
import { useLoad } from '../hooks/use-load';
import { listInvites } from '../repository';

export function InvitesSection({ universe, role }: { universe: UniverseView; role: MemberRole }) {
  const canSee = can(role, 'invite.list');
  const { state, reload } = useLoad(
    () => (canSee ? listInvites(universe.id) : Promise.resolve([])),
    `${universe.id}:${canSee}`,
  );
  const { run, busy, error } = useCommand(reload);
  const requestId = useRef(newRequestId());
  const [inviteRole, setInviteRole] = useState<MemberRole>('manager');
  const [hours, setHours] = useState<number>(LIMITS.inviteExpiryHoursDefault);
  const [maxUses, setMaxUses] = useState<number>(LIMITS.inviteMaxUsesDefault);
  const [link, setLink] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  if (!canSee) return null;
  const active = universe.status === 'active';

  async function create() {
    const r = await run<{ token: string | null }>('createInvite', {
      universeId: universe.id,
      requestId: requestId.current,
      role: inviteRole,
      maxUses,
      expiresInHours: hours,
    });
    // Novo requestId a cada convite criado; reenvio do MESMO convite reusaria o anterior.
    if (r) {
      requestId.current = newRequestId();
      setLink(r.token ? `${window.location.origin}${ROUTES.universesJoin}#${r.token}` : null);
    }
  }

  const roleOptions = (['manager', 'admin'] as const)
    .filter((r) => canInviteAs(role, r))
    .map((r) => ({ value: r, label: ROLE_LABELS[r] }));

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-semibold">Convites</h2>
      {active ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label="Papel"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as MemberRole)}
            options={roleOptions}
          />
          <Input
            label="Validade (horas)"
            type="number"
            min={1}
            max={LIMITS.inviteExpiryHoursMax}
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
          />
          <Input
            label="Usos"
            type="number"
            min={1}
            max={LIMITS.inviteMaxUsesCap}
            value={maxUses}
            onChange={(e) => setMaxUses(Number(e.target.value))}
          />
        </div>
      ) : null}
      {active ? (
        <Button onClick={create} loading={busy} className="self-start">
          Gerar convite
        </Button>
      ) : null}
      {error ? <Alert variant="error">{error}</Alert> : null}
      {link ? (
        <Alert>
          <p className="font-medium">Copie e envie agora: este link não será mostrado de novo.</p>
          <input
            readOnly
            aria-label="Link do convite"
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-2 w-full rounded border border-border-strong bg-background px-2 py-1 text-xs text-foreground"
          />
          <Button
            variant="secondary"
            className="mt-2"
            onClick={() => navigator.clipboard?.writeText(link)}
          >
            Copiar link
          </Button>
        </Alert>
      ) : null}
      {state.status === 'ready' && state.data.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border text-sm">
          {state.data.map((i) => {
            const expired = i.expiresAt < now;
            const dead = i.status === 'revoked' || expired || i.uses >= i.maxUses;
            return (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {ROLE_LABELS[i.role]} · {i.uses}/{i.maxUses} usos · expira{' '}
                  {new Date(i.expiresAt).toLocaleString('pt-BR')}{' '}
                  {dead ? (
                    <Badge tone="warning">
                      {i.status === 'revoked' ? 'Revogado' : expired ? 'Expirado' : 'Esgotado'}
                    </Badge>
                  ) : (
                    <Badge tone="success">Ativo</Badge>
                  )}
                </span>
                {!dead && active ? (
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => run('revokeInvite', { universeId: universe.id, inviteId: i.id })}
                  >
                    Revogar
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </Card>
  );
}
