'use client';

import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { LIMITS } from '@/shared/limits';
import { can } from '@/shared/universes/permissions';
import type { MemberRole, UniverseView } from '@/shared/universes/types';
import { useCommand } from '../hooks/use-command';

export function SettingsSection({
  universe,
  role,
  onChanged,
}: {
  universe: UniverseView;
  role: MemberRole;
  onChanged: () => void;
}) {
  const editable = can(role, 'universe.update') && universe.status === 'active';
  const shared = universe.mode === 'shared';
  const [name, setName] = useState(universe.name);
  const [description, setDescription] = useState(universe.description);
  const [allowClaim, setAllowClaim] = useState(universe.settings.allowSelfClubClaim);
  const [maxMembers, setMaxMembers] = useState(universe.settings.maxMembers);
  const [saved, setSaved] = useState(false);
  const { run, busy, error } = useCommand();
  const canMax = shared && can(role, 'universe.setMaxMembers');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const result = await run('updateUniverse', {
      universeId: universe.id,
      name,
      description,
      ...(shared ? { allowSelfClubClaim: allowClaim } : {}),
      ...(canMax ? { maxMembers } : {}),
    });
    if (result) {
      setSaved(true);
      onChanged();
    }
  }

  return (
    <Card>
      <h2 className="mb-4 font-semibold">Configurações</h2>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Input
          label="Nome"
          disabled={!editable}
          minLength={LIMITS.universeNameMin}
          maxLength={LIMITS.universeNameMax}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Textarea
          label="Descrição"
          disabled={!editable}
          maxLength={LIMITS.descriptionMax}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        {shared ? (
          <>
            <Input
              label="Limite de membros"
              type="number"
              disabled={!editable || !canMax}
              min={LIMITS.membersSharedMin}
              max={Math.min(LIMITS.membersCap, universe.clubCount)}
              value={maxMembers}
              onChange={(e) => setMaxMembers(Number(e.target.value))}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                disabled={!editable}
                checked={allowClaim}
                onChange={(e) => setAllowClaim(e.target.checked)}
              />
              Treinadores podem escolher o próprio clube livre
            </label>
          </>
        ) : null}
        {error ? <Alert variant="error">{error}</Alert> : null}
        {saved ? <Alert>Configurações salvas.</Alert> : null}
        {editable ? (
          <Button type="submit" loading={busy} className="self-start">
            Salvar
          </Button>
        ) : null}
      </form>
    </Card>
  );
}
