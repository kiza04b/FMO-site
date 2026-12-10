import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { logger } from 'firebase-functions';
import { onCall } from 'firebase-functions/v2/https';
import { defineBoolean } from 'firebase-functions/params';
import { createFirestoreStore } from './infra/firestore-store.js';
import { requireAuth } from './lib/require-auth.js';
import { handleUniversesRequest } from './universes-handler.js';
import { FUNCTIONS_REGION } from './shared/constants.js';

/**
 * Cloud Functions do Football Manager Online.
 *
 * Região: FUNCTIONS_REGION (shared/constants.ts), a mesma que o app chama. `maxInstances`
 * limita o custo em caso de abuso.
 *
 * App Check: `ENFORCE_APP_CHECK` (parâmetro, padrão false). Só mude para true depois de
 * configurar o App Check no console e no app (docs/SECURITY.md), senão todas as chamadas
 * legítimas serão recusadas. Antes do lançamento público ele DEVE ser true.
 */
setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 10 });
initializeApp();

const enforceAppCheck = defineBoolean('ENFORCE_APP_CHECK', {
  default: false,
  description: 'Exigir App Check nas funções callable (true antes do lançamento público).',
});

export const healthcheck = onCall({ enforceAppCheck }, (request) => {
  requireAuth(request);
  return { status: 'ok' as const };
});

/** Todos os comandos de universos, membros e clubes. Veja docs/MODULE_UNIVERSES.md. */
export const universes = onCall({ enforceAppCheck, timeoutSeconds: 30 }, (request) =>
  handleUniversesRequest(request, createFirestoreStore(getFirestore()), (m, e) =>
    logger.error(m, e),
  ),
);
