import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HttpsError } from 'firebase-functions/v2/https';
import { requireAuth } from './require-auth.js';

describe('requireAuth', () => {
  it('devolve o uid do usuário autenticado', () => {
    const uid = requireAuth({ auth: { uid: 'u1', token: {} as never, rawToken: 'x' } });
    assert.equal(uid, 'u1');
  });

  it('rejeita chamadas sem autenticação com o código "unauthenticated"', () => {
    assert.throws(
      () => requireAuth({ auth: undefined }),
      (error: unknown) => error instanceof HttpsError && error.code === 'unauthenticated',
    );
  });

  it('rejeita uid vazio', () => {
    assert.throws(
      () => requireAuth({ auth: { uid: '', token: {} as never, rawToken: 'x' } }),
      (error: unknown) => error instanceof HttpsError && error.code === 'unauthenticated',
    );
  });
});
