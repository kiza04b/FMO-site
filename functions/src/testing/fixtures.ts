import type { Ctx } from '../domain/context.js';
import { MemoryStore } from './memory-store.js';

/** Relógio e aleatoriedade determinísticos para testes. */
export function makeCtx(
  store: MemoryStore,
  uid: string,
  clock: { t: number },
  seedRef = { n: 1 },
): Ctx {
  return {
    store,
    uid,
    displayName: `Nome de ${uid}`,
    now: () => new Date(clock.t),
    randomBytes: (size) => {
      const out = new Uint8Array(size);
      for (let i = 0; i < size; i++)
        out[i] = ((seedRef.n = (seedRef.n * 1103515245 + 12345) & 0x7fffffff) >> 8) & 0xff;
      return out;
    },
  };
}

export function seedCatalog(store: MemoryStore, n = 10): string[] {
  const ids: string[] = [];
  for (let i = 1; i <= n; i++) {
    const id = `exemplo-${String(i).padStart(2, '0')}`;
    store.seed(`clubCatalog/${id}`, {
      name: `Clube de Exemplo ${i}`,
      shortName: `EX${i}`,
      country: 'XX',
      source: 'sample',
    });
    ids.push(id);
  }
  return ids;
}

export interface World {
  store: MemoryStore;
  clock: { t: number };
  clubs: string[];
  as(uid: string): Ctx;
}

export function makeWorld(catalogSize = 10): World {
  const store = new MemoryStore();
  const clock = { t: Date.UTC(2026, 11, 10, 12, 0, 0) };
  const seed = { n: 7 };
  const clubs = seedCatalog(store, catalogSize);
  return { store, clock, clubs, as: (uid) => makeCtx(store, uid, clock, seed) };
}
