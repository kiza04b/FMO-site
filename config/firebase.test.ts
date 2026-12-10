import { describe, expect, it } from 'vitest';
import { getFirebaseConfig, isFirebaseConfigured, parseFirebaseConfig } from './firebase';

const COMPLETE_ENV = {
  NEXT_PUBLIC_FIREBASE_API_KEY: 'chave-de-teste',
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'dominio.exemplo.test',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'projeto-de-teste',
  NEXT_PUBLIC_FIREBASE_APP_ID: 'app-de-teste',
};

describe('parseFirebaseConfig', () => {
  it('retorna a configuração quando todas as variáveis existem', () => {
    expect(parseFirebaseConfig(COMPLETE_ENV)).toEqual({
      ok: true,
      config: {
        apiKey: 'chave-de-teste',
        authDomain: 'dominio.exemplo.test',
        projectId: 'projeto-de-teste',
        appId: 'app-de-teste',
      },
    });
  });

  it('lista todas as variáveis ausentes', () => {
    expect(parseFirebaseConfig({})).toEqual({
      ok: false,
      missing: [
        'NEXT_PUBLIC_FIREBASE_API_KEY',
        'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
        'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
        'NEXT_PUBLIC_FIREBASE_APP_ID',
      ],
    });
  });

  it('trata valores vazios ou só com espaços como ausentes', () => {
    const result = parseFirebaseConfig({
      ...COMPLETE_ENV,
      NEXT_PUBLIC_FIREBASE_API_KEY: '   ',
      NEXT_PUBLIC_FIREBASE_APP_ID: '',
    });
    expect(result).toEqual({
      ok: false,
      missing: ['NEXT_PUBLIC_FIREBASE_API_KEY', 'NEXT_PUBLIC_FIREBASE_APP_ID'],
    });
  });

  it('remove espaços nas pontas dos valores', () => {
    const result = parseFirebaseConfig({
      ...COMPLETE_ENV,
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: '  projeto-de-teste  ',
    });
    expect(result.ok && result.config.projectId).toBe('projeto-de-teste');
  });
});

describe('getFirebaseConfig / isFirebaseConfigured (lendo process.env)', () => {
  it('indica não configurado quando o ambiente está vazio', () => {
    expect(isFirebaseConfigured()).toBe(false);
  });

  it('indica configurado quando as variáveis estão definidas', () => {
    for (const [name, value] of Object.entries(COMPLETE_ENV)) {
      process.env[name] = value;
    }
    try {
      expect(isFirebaseConfigured()).toBe(true);
      expect(getFirebaseConfig().ok).toBe(true);
    } finally {
      for (const name of Object.keys(COMPLETE_ENV)) {
        delete process.env[name];
      }
    }
  });
});
