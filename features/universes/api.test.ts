import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/functions', () => ({
  getFirebaseFunctions: () => ({}),
  ensureAppCheck: async () => undefined,
}));
vi.mock('firebase/functions', () => ({ httpsCallable: vi.fn() }));

const { getUniversesErrorMessage } = await import('./api');

describe('getUniversesErrorMessage', () => {
  it('usa a mensagem do servidor quando é erro de domínio', () => {
    const e = {
      code: 'functions/permission-denied',
      message: 'Você não pode remover este membro.',
      details: { code: 'permission-denied' },
    };
    expect(getUniversesErrorMessage(e)).toBe('Você não pode remover este membro.');
  });
  it('erro interno não vaza a mensagem do servidor', () => {
    const e = {
      code: 'functions/internal',
      message: 'stack secreto',
      details: { code: 'internal' },
    };
    expect(getUniversesErrorMessage(e)).not.toContain('secreto');
  });
  it('rede fora do ar e erro desconhecido têm texto próprio', () => {
    expect(getUniversesErrorMessage({ code: 'functions/unavailable' })).toMatch(/conexão/);
    expect(getUniversesErrorMessage(new Error('boom'))).toBe('Algo deu errado. Tente novamente.');
    expect(getUniversesErrorMessage(null)).toBe('Algo deu errado. Tente novamente.');
  });
  it('ignora details.code que não pertence ao domínio', () => {
    const e = { message: 'texto arbitrário', details: { code: 'hack' } };
    expect(getUniversesErrorMessage(e)).toBe('Algo deu errado. Tente novamente.');
  });
});
