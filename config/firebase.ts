/**
 * Leitura e validação da configuração web do Firebase.
 *
 * As variáveis `NEXT_PUBLIC_*` só são embutidas no bundle do navegador quando referenciadas
 * de forma literal (`process.env.NEXT_PUBLIC_X`). Por isso `readRawFirebaseEnv` não usa
 * acesso dinâmico (`process.env[nome]`).
 *
 * Nenhum valor padrão é inventado: se algo faltar, o resultado informa exatamente o quê.
 */

export type FirebaseClientConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
};

export type RawFirebaseEnv = {
  NEXT_PUBLIC_FIREBASE_API_KEY?: string;
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?: string;
  NEXT_PUBLIC_FIREBASE_PROJECT_ID?: string;
  NEXT_PUBLIC_FIREBASE_APP_ID?: string;
};

export type FirebaseConfigResult =
  { ok: true; config: FirebaseClientConfig } | { ok: false; missing: string[] };

const REQUIRED_KEYS = [
  ['NEXT_PUBLIC_FIREBASE_API_KEY', 'apiKey'],
  ['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', 'authDomain'],
  ['NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'projectId'],
  ['NEXT_PUBLIC_FIREBASE_APP_ID', 'appId'],
] as const;

function readRawFirebaseEnv(): RawFirebaseEnv {
  return {
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
}

export function parseFirebaseConfig(raw: RawFirebaseEnv): FirebaseConfigResult {
  const missing: string[] = [];
  const values: Partial<FirebaseClientConfig> = {};

  for (const [envName, field] of REQUIRED_KEYS) {
    const value = raw[envName]?.trim();
    if (value) {
      values[field] = value;
    } else {
      missing.push(envName);
    }
  }

  if (missing.length > 0) return { ok: false, missing };
  return { ok: true, config: values as FirebaseClientConfig };
}

export function getFirebaseConfig(): FirebaseConfigResult {
  return parseFirebaseConfig(readRawFirebaseEnv());
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfig().ok;
}

export function shouldUseFirebaseEmulators(): boolean {
  return process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true';
}

/** Hosts/portas do Emulator Suite. Devem coincidir com `firebase.json`. */
export const EMULATOR_HOSTS = {
  auth: { host: '127.0.0.1', port: 9099 },
  firestore: { host: '127.0.0.1', port: 8080 },
  functions: { host: '127.0.0.1', port: 5001 },
} as const;

/**
 * Chave de site do reCAPTCHA Enterprise para o App Check. Opcional: sem ela o App Check fica
 * desligado no navegador (e as funções precisam estar com ENFORCE_APP_CHECK=false).
 * É uma chave PÚBLICA por natureza (vai para o navegador), não um segredo.
 */
export function getAppCheckSiteKey(): string | null {
  const key = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY?.trim();
  return key ? key : null;
}

/** Token de depuração do App Check (só desenvolvimento local; nunca em produção). */
export function getAppCheckDebugToken(): string | null {
  if (process.env.NODE_ENV === 'production') return null;
  const t = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN?.trim();
  return t ? t : null;
}
