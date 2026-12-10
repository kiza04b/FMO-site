import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { EMULATOR_HOSTS, shouldUseFirebaseEmulators } from '@/config/firebase';
import { getFirebaseApp } from './client';

/**
 * Firestore em módulo separado de `client.ts` para que as telas de login/cadastro (que só
 * usam Authentication) não carreguem o SDK do Firestore. Verificado por `npm run perf:budget`.
 */
const globalFlags = globalThis as typeof globalThis & {
  __fmoFirestoreEmulatorConnected?: boolean;
};

export function getFirestoreDb(): Firestore {
  const db = getFirestore(getFirebaseApp());
  if (shouldUseFirebaseEmulators() && !globalFlags.__fmoFirestoreEmulatorConnected) {
    const { host, port } = EMULATOR_HOSTS.firestore;
    connectFirestoreEmulator(db, host, port);
    globalFlags.__fmoFirestoreEmulatorConnected = true;
  }
  return db;
}
