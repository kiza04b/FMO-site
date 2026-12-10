'use client';

import { ROUTES } from '@/config/routes';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { can } from '@/shared/universes/permissions';
import type { MemberRole, UniverseView } from '@/shared/universes/types';
import { useCommand } from '../hooks/use-command';

export function DangerZone({
  universe,
  role,
  onChanged,
}: {
  universe: UniverseView;
  role: MemberRole;
  onChanged: () => void;
}) {
  const router = useRouter();
  const [confirmName, setConfirmName] = useState('');
  const { run, busy, error } = useCommand();
  const archived = universe.status === 'archived';

  async function leaveOrDelete(action: 'leaveUniverse' | 'deleteUniverse') {
    const r = await run(action, {
      universeId: universe.id,
      ...(action === 'deleteUniverse' ? { confirmName } : {}),
    });
    if (r) router.push(ROUTES.universes);
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-semibold">Zona de risco</h2>
      {error ? <Alert variant="error">{error}</Alert> : null}
      {role !== 'owner' ? (
        <Button
          variant="secondary"
          className="self-start"
          loading={busy}
          onClick={() => window.confirm('Sair deste universo?') && leaveOrDelete('leaveUniverse')}
        >
          Sair do universo
        </Button>
      ) : null}
      {can(role, 'universe.archive') ? (
        <Button
          variant="secondary"
          className="self-start"
          loading={busy}
          onClick={async () => {
            if (await run('setUniverseArchived', { universeId: universe.id, archived: !archived }))
              onChanged();
          }}
        >
          {archived ? 'Reativar universo' : 'Arquivar universo'}
        </Button>
      ) : null}
      {can(role, 'universe.delete') && archived ? (
        <div className="flex flex-col gap-3 rounded-lg border border-red-400/40 p-4">
          <p className="text-sm text-red-300">
            Excluir apaga o universo, membros, clubes e convites para sempre. Digite o nome do
            universo para confirmar.
          </p>
          <Input
            label="Nome do universo"
            value={confirmName}
            onChange={(e) => setConfirmName(e.target.value)}
          />
          <Button
            variant="secondary"
            className="self-start"
            loading={busy}
            disabled={confirmName.trim() !== universe.name}
            onClick={() => leaveOrDelete('deleteUniverse')}
          >
            Excluir definitivamente
          </Button>
        </div>
      ) : null}
      {role === 'owner' && !archived ? (
        <p className="text-xs text-muted">
          O proprietário não pode sair: transfira a propriedade ou arquive e exclua.
        </p>
      ) : null}
    </div>
  );
}
