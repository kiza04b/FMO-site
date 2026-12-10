/**
 * Porta de armazenamento do domínio. O domínio não conhece o Firebase: ele fala com esta
 * interface. Em produção a implementação é `infra/firestore-store.ts`; nos testes, uma versão
 * em memória que imita a semântica de transações do Firestore (leituras antes de escritas,
 * escritas só valem no commit, `create` falha se existir).
 */
export type Data = Record<string, unknown>;

export interface Entry {
  id: string;
  data: Data;
}

export interface ListOptions {
  /** Filtros de igualdade (campo, valor). Só igualdade: não exige índice composto. */
  where?: ReadonlyArray<readonly [string, unknown]>;
  limit?: number;
}

export interface Tx {
  get(path: string): Promise<Data | null>;
  list(collectionPath: string, options?: ListOptions): Promise<Entry[]>;
  /** Substitui o documento inteiro (cria se não existir). */
  set(path: string, data: Data): void;
  /** Mescla campos; falha no commit se o documento não existir. */
  update(path: string, data: Data): void;
  /** Cria; falha no commit se o documento já existir. */
  create(path: string, data: Data): void;
  delete(path: string): void;
}

export interface Store {
  /** O callback pode ser repetido pelo Firestore: não pode ter efeitos colaterais externos. */
  runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}

/** Caminhos centralizados para evitar erros de digitação. */
export const paths = {
  catalogClub: (clubId: string) => `clubCatalog/${clubId}`,
  universe: (u: string) => `universes/${u}`,
  members: (u: string) => `universes/${u}/members`,
  member: (u: string, uid: string) => `universes/${u}/members/${uid}`,
  clubs: (u: string) => `universes/${u}/clubs`,
  club: (u: string, clubId: string) => `universes/${u}/clubs/${clubId}`,
  invites: (u: string) => `universes/${u}/invites`,
  invite: (u: string, inviteId: string) => `universes/${u}/invites/${inviteId}`,
  memberships: (uid: string) => `users/${uid}/memberships`,
  membership: (uid: string, u: string) => `users/${uid}/memberships/${u}`,
  operation: (uid: string, requestId: string) => `users/${uid}/operations/${requestId}`,
  rateLimit: (id: string) => `rateLimits/${id}`,
} as const;
