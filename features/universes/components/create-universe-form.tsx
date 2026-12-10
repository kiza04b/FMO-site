'use client';

import { universeUrl } from '@/config/routes';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Container } from '@/components/layout/container';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { LIMITS } from '@/shared/limits';
import { MODE_LABELS, type UniverseMode } from '@/shared/universes/types';
import { getUniversesErrorMessage, newRequestId } from '../api';
import { useCommand } from '../hooks/use-command';
import { useLoad } from '../hooks/use-load';
import { listCatalog } from '../repository';

export function CreateUniverseForm() {
  const router = useRouter();
  const { state } = useLoad(listCatalog, 'catalog');
  const { run, busy, error } = useCommand();
  // Mesmo requestId em reenvios do MESMO formulário: duplo clique/retry não cria dois universos.
  const requestId = useRef(newRequestId());

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<UniverseMode>('solo');
  const [selected, setSelected] = useState<string[]>([]);
  const [myClubId, setMyClubId] = useState('');
  const [maxMembers, setMaxMembers] = useState<number>(LIMITS.membersSharedDefault);
  const [allowClaim, setAllowClaim] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const catalog = state.status === 'ready' ? state.data : [];
  const isSample = catalog.some((c) => c.source === 'sample');

  function toggle(id: string) {
    setSelected((cur) =>
      cur.includes(id)
        ? cur.filter((x) => x !== id)
        : cur.length < LIMITS.clubsMax
          ? [...cur, id]
          : cur,
    );
    if (myClubId === id) setMyClubId('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);
    if (selected.length < LIMITS.clubsMin) {
      setLocalError(`Escolha pelo menos ${LIMITS.clubsMin} clubes.`);
      return;
    }
    if (mode === 'solo' && !myClubId) {
      setLocalError('Escolha o clube que você vai comandar.');
      return;
    }
    const effectiveMax = Math.min(maxMembers, selected.length);
    const result = await run<{ universeId: string }>('createUniverse', {
      requestId: requestId.current,
      name,
      description,
      mode,
      clubIds: selected,
      ...(myClubId ? { myClubId } : {}),
      ...(mode === 'shared' ? { maxMembers: effectiveMax, allowSelfClubClaim: allowClaim } : {}),
    });
    if (result) router.push(universeUrl(result.universeId));
  }

  return (
    <Container className="max-w-2xl py-10">
      <h1 className="text-2xl font-bold tracking-tight">Criar universo</h1>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-5">
        <Card className="flex flex-col gap-4">
          <Input
            label="Nome"
            required
            minLength={LIMITS.universeNameMin}
            maxLength={LIMITS.universeNameMax}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Textarea
            label="Descrição (opcional)"
            maxLength={LIMITS.descriptionMax}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Select
            label="Tipo"
            value={mode}
            onChange={(e) => setMode(e.target.value as UniverseMode)}
            options={[
              { value: 'solo', label: `${MODE_LABELS.solo} (só você)` },
              { value: 'shared', label: `${MODE_LABELS.shared} (com convites)` },
            ]}
          />
          {mode === 'shared' ? (
            <>
              <Input
                label={`Limite de membros (${LIMITS.membersSharedMin} a ${LIMITS.membersCap})`}
                type="number"
                min={LIMITS.membersSharedMin}
                max={LIMITS.membersCap}
                value={maxMembers}
                onChange={(e) => setMaxMembers(Number(e.target.value))}
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={allowClaim}
                  onChange={(e) => setAllowClaim(e.target.checked)}
                />
                Treinadores podem escolher o próprio clube livre
              </label>
            </>
          ) : null}
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="font-semibold">
            Clubes do universo ({selected.length}/{LIMITS.clubsMax})
          </h2>
          {isSample ? (
            <Alert>Dados de exemplo: o catálogo ainda não foi importado de uma fonte real.</Alert>
          ) : null}
          {state.status === 'loading' ? <Spinner label="Carregando catálogo" /> : null}
          {state.status === 'error' ? (
            <Alert variant="error">{getUniversesErrorMessage(state.error)}</Alert>
          ) : null}
          {state.status === 'ready' && catalog.length === 0 ? (
            <Alert>
              O catálogo de clubes está vazio. Peça ao administrador do projeto para importá-lo.
            </Alert>
          ) : null}
          <fieldset className="grid max-h-64 gap-2 overflow-auto sm:grid-cols-2">
            <legend className="sr-only">Clubes disponíveis</legend>
            {catalog.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(c.id)}
                  onChange={() => toggle(c.id)}
                />
                {c.name}
              </label>
            ))}
          </fieldset>
          {selected.length > 0 ? (
            <Select
              label={mode === 'solo' ? 'Seu clube' : 'Seu clube (opcional)'}
              value={myClubId}
              onChange={(e) => setMyClubId(e.target.value)}
              options={[
                { value: '', label: mode === 'solo' ? 'Escolha…' : 'Nenhum por enquanto' },
                ...catalog
                  .filter((c) => selected.includes(c.id))
                  .map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          ) : null}
        </Card>

        {localError || error ? <Alert variant="error">{localError ?? error}</Alert> : null}
        <Button type="submit" loading={busy}>
          Criar universo
        </Button>
      </form>
    </Container>
  );
}
