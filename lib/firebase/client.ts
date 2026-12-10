import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { EMULATOR_HOSTS, getFirebaseConfig, shouldUseFirebaseEmulators } from '@/config/firebase';
import { FirebaseConfigError } from './errors';

/**
 * SDK web do Firebase (somente navegador).
 *
 * Tudo é inicializado de forma preguiçosa: importar este módulo nunca falha, mesmo sem
 * variáveis de ambiente. O erro só acontece (FirebaseConfigError) se alguém tentar usar o SDK.
 * Mantenha as chamadas em Client Components, effects ou handlers de eventos.
 */

// Flags em globalThis sobrevivem ao hot reload do dev server, que reavalia os módulos.
const globalFlags = globalThis as typeof globalThis & {
  __fmoAuthEmulatorConnected?: boolean;
};

export function getFirebaseApp(): FirebaseApp {
  const result = getFirebaseConfig();
  if (!result.ok) throw new FirebaseConfigError(result.missing);
  if (getApps().length > 0) return getApp();
  return initializeApp(result.config);
}

export function getFirebaseAuth(): Auth {
  const auth = getAuth(getFirebaseApp());
  if (shouldUseFirebaseEmulators() && !globalFlags.__fmoAuthEmulatorConnected) {
    const { host, port } = EMULATOR_HOSTS.auth;
    connectAuthEmulator(auth, `http://${host}:${port}`, { disableWarnings: true });
    globalFlags.__fmoAuthEmulatorConnected = true;
  }
  return auth;
}
