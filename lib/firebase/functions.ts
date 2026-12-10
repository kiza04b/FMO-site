import { connectFunctionsEmulator, getFunctions, type Functions } from 'firebase/functions';
import {
  EMULATOR_HOSTS,
  getAppCheckDebugToken,
  getAppCheckSiteKey,
  shouldUseFirebaseEmulators,
} from '@/config/firebase';
import { FUNCTIONS_REGION } from '@/shared/constants';
import { getFirebaseApp } from './client';

/**
 * Cloud Functions + App Check, em módulo separado de `client.ts` de propósito: as telas de
 * login/cadastro não precisam destes SDKs, e assim eles ficam fora do bundle delas
 * (orçamento verificado por `npm run perf:budget`).
 */
const globalFlags = globalThis as typeof globalThis & {
  __fmoFunctionsEmulatorConnected?: boolean;
  __fmoAppCheck?: Promise<void>;
  FIREBASE_APPCHECK_DEBUG_TOKEN?: string;
};

/**
 * Liga o App Check uma única vez (só no navegador e só se NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY
 * existir). Deve ser aguardado ANTES de chamar uma função, para o token seguir na requisição.
 */
export function ensureAppCheck(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const siteKey = getAppCheckSiteKey();
  if (!siteKey) return Promise.resolve();
  globalFlags.__fmoAppCheck ??= import('firebase/app-check').then(
    ({ initializeAppCheck, ReCaptchaEnterpriseProvider }) => {
      const debugToken = getAppCheckDebugToken();
      if (debugToken) globalFlags.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
      initializeAppCheck(getFirebaseApp(), {
        provider: new ReCaptchaEnterpriseProvider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    },
  );
  return globalFlags.__fmoAppCheck;
}

export function getFirebaseFunctions(): Functions {
  const functions = getFunctions(getFirebaseApp(), FUNCTIONS_REGION);
  if (shouldUseFirebaseEmulators() && !globalFlags.__fmoFunctionsEmulatorConnected) {
    const { host, port } = EMULATOR_HOSTS.functions;
    connectFunctionsEmulator(functions, host, port);
    globalFlags.__fmoFunctionsEmulatorConnected = true;
  }
  return functions;
}
