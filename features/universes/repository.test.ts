import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/firestore', () => ({ getFirestoreDb: () => ({}) }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn(),
  query: vi.fn(),
}));

const { toUniverseView, toMemberView, toInviteView } = await import('./repository');
const ts = (n: number) => ({ toMillis: () => n });

describe('conversões de documentos', () => {
  it('converte universo com Timestamp em milissegundos', () => {
    const v = toUniverseView('U1', {
      name: 'Liga',
      description: 'd',
      mode: 'shared',
      ownerUid: 'o',
      status: 'archived',
      memberCount: 2,
      clubCount: 8,
      settings: { maxMembers: 4, allowSelfClubClaim: true },
      createdAt: ts(10),
      updatedAt: ts(20),
    });
    expect(v).toMatchObject({
      id: 'U1',
      mode: 'shared',
      status: 'archived',
      createdAt: 10,
      updatedAt: 20,
    });
    expect(v.settings).toEqual({ maxMembers: 4, allowSelfClubClaim: true });
  });
  it('tolera campos ausentes sem lançar e usa o papel mais restrito', () => {
    expect(toUniverseView('U', {}).status).toBe('active');
    expect(toMemberView('x', { role: 'qualquer' }).role).toBe('manager');
    expect(toInviteView('i', { role: 'owner' }).role).toBe('manager');
  });
});
