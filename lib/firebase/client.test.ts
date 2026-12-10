import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const initializeApp = vi.fn(() => ({ name: 'app-de-teste' }));
const getApps = vi.fn((): unknown[] => []);
const getApp = vi.fn(() => ({ name: 'app-existente' }));

vi.mock('firebase/app', () => ({ initializeApp, getApps, getApp }));
vi.mock('firebase/auth', () => ({ getAuth: vi.fn(), connectAuthEmulator: vi.fn() }));

const ENV = {
  NEXT_PUBLIC_FIREBASE_API_KEY: 'chave-de-teste',
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'dominio.exemplo.test',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'projeto-de-teste',
  NEXT_PUBLIC_FIREBASE_APP_ID: 'app-de-teste',
};

describe('getFirebaseApp', () => {
  beforeEach(() => {
    vi.resetModules();
    getApps.mockReturnValue([]);
  });

  afterEach(() => {
    for (const name of Object.keys(ENV)) {
      delete process.env[name];
    }
  });

  it('lança FirebaseConfigError listando as variáveis ausentes, sem inicializar o SDK', async () => {
    const { getFirebaseApp } = await import('./client');
    const { FirebaseConfigError } = await import('./errors');

    expect(() => getFirebaseApp()).toThrow(FirebaseConfigError);
    expect(initializeApp).not.toHaveBeenCalled();
  });

  it('inicializa o app com a configuração do ambiente', async () => {
    Object.assign(process.env, ENV);
    const { getFirebaseApp } = await import('./client');

    getFirebaseApp();

    expect(initializeApp).toHaveBeenCalledWith({
      apiKey: 'chave-de-teste',
      authDomain: 'dominio.exemplo.test',
      projectId: 'projeto-de-teste',
      appId: 'app-de-teste',
    });
  });

  it('reutiliza o app já inicializado', async () => {
    Object.assign(process.env, ENV);
    getApps.mockReturnValue([{}]);
    const { getFirebaseApp } = await import('./client');

    expect(getFirebaseApp()).toEqual({ name: 'app-existente' });
    expect(initializeApp).not.toHaveBeenCalled();
  });
});
