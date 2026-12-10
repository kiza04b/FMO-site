'use client';

import { useCallback, useState } from 'react';
import { callUniverses, getUniversesErrorMessage } from '../api';

/** Executa comandos do servidor com estado de "ocupado" e mensagem de erro em pt-BR. */
export function useCommand(onDone?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T = { ok: true }>(
      action: string,
      payload: Record<string, unknown>,
    ): Promise<T | null> => {
      setBusy(true);
      setError(null);
      try {
        const result = await callUniverses<T>(action, payload);
        onDone?.();
        return result;
      } catch (caught) {
        setError(getUniversesErrorMessage(caught));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [onDone],
  );

  return { run, busy, error, clearError: () => setError(null) };
}
