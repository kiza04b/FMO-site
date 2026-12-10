import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { handleUniversesRequest } from './universes-handler.js';
import { MemoryStore } from './testing/memory-store.js';
import { seedCatalog } from './testing/fixtures.js';

const auth = (uid: string, verified: boolean, name?: string) =>
  ({ uid, token: { email_verified: verified, name } }) as never;

describe('handler universes', () => {
  it('rejeita sem login', async () => {
    await assert.rejects(handleUniversesRequest({ auth: undefined, data: {} }, new MemoryStore()), {
      code: 'unauthenticated',
    });
  });

  it('rejeita e-mail não verificado e não grava nada', async () => {
    const store = new MemoryStore();
    const clubs = seedCatalog(store, 3);
    await assert.rejects(
      handleUniversesRequest(
        {
          auth: auth('u1', false),
          data: {
            action: 'createUniverse',
            payload: { requestId: 'req-00000001', name: 'Liga X', mode: 'shared', clubIds: clubs },
          },
        },
        store,
      ),
      { code: 'failed-precondition' },
    );
    assert.equal(store.count('universes/'), 0);
  });

  it('cria universo com uid e nome vindos do token, ignorando o corpo', async () => {
    const store = new MemoryStore();
    const clubs = seedCatalog(store, 3);
    const out = (await handleUniversesRequest(
      {
        auth: auth('u1', true, 'Ana'),
        data: {
          action: 'createUniverse',
          payload: {
            requestId: 'req-00000002',
            name: 'Liga X',
            mode: 'shared',
            clubIds: clubs,
            uid: 'outro',
            displayName: 'Falso',
          },
        },
      },
      store,
    )) as { universeId: string };
    assert.equal(store.read(`universes/${out.universeId}`)!.ownerUid, 'u1');
    assert.equal(store.read(`universes/${out.universeId}/members/u1`)!.displayName, 'Ana');
  });

  it('erro de domínio vira HttpsError com code; erro inesperado não vaza detalhe', async () => {
    const store = new MemoryStore();
    await assert.rejects(
      handleUniversesRequest(
        {
          auth: auth('u1', true),
          data: { action: 'updateUniverse', payload: { universeId: 'A'.repeat(20), name: 'Novo' } },
        },
        store,
      ),
      (e: { code: string; details: { code: string } }) =>
        e.code === 'not-found' && e.details.code === 'not-found',
    );
    const broken = {
      runTransaction: async () => {
        throw new Error('segredo interno do banco');
      },
    };
    let logged = false;
    await assert.rejects(
      handleUniversesRequest(
        {
          auth: auth('u1', true),
          data: { action: 'leaveUniverse', payload: { universeId: 'A'.repeat(20) } },
        },
        broken as never,
        () => {
          logged = true;
        },
      ),
      (e: { code: string; message: string }) =>
        e.code === 'internal' && !e.message.includes('segredo'),
    );
    assert.ok(logged);
  });
});
