import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../hooks/use-command', () => ({ useCommand: () => ({}) }));

const { extractInviteToken } = await import('./join-universe');
const token = `${'A'.repeat(20)}.${'b'.repeat(43)}`;

describe('extractInviteToken', () => {
  it('aceita o token puro, com espaços e o link completo', () => {
    expect(extractInviteToken(token)).toBe(token);
    expect(extractInviteToken(`  ${token}\n`)).toBe(token);
    expect(extractInviteToken(`https://exemplo.test/universes/join#${token}`)).toBe(token);
  });
  it('recusa lixo', () => {
    expect(extractInviteToken('')).toBeNull();
    expect(extractInviteToken('https://exemplo.test/universes/join')).toBeNull();
    expect(extractInviteToken(`${token}extra`)).toBeNull();
  });
});
