import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Timestamp } from 'firebase-admin/firestore';
import { fromFirestore } from './firestore-store.js';

describe('fromFirestore', () => {
  it('converte Timestamp em Date, inclusive aninhado e em listas', () => {
    const d = new Date('2026-12-10T12:00:00Z');
    const out = fromFirestore({
      a: Timestamp.fromDate(d),
      nested: { b: Timestamp.fromDate(d) },
      list: [Timestamp.fromDate(d), 1],
      s: 'x',
      n: null,
    }) as Record<string, unknown>;
    assert.deepEqual(out.a, d);
    assert.deepEqual((out.nested as { b: Date }).b, d);
    assert.deepEqual((out.list as unknown[])[0], d);
    assert.equal(out.s, 'x');
    assert.equal(out.n, null);
  });
});
