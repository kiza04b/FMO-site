/**
 * Limites do módulo de universos. Servem para validar entrada, proteger custo e abuso, e para a
 * interface mostrar os mesmos números que o servidor aplica.
 *
 * Os valores são pontos de partida conscientes (ver docs/MODULE_UNIVERSES.md), não números
 * medidos em produção. Ajuste com dados reais de uso e custo.
 */
export const LIMITS = {
  universeNameMin: 3,
  universeNameMax: 60,
  descriptionMax: 280,

  /** Clubes por universo. O mínimo existe porque não há competição com menos de 2 clubes. */
  clubsMin: 2,
  /** Também limita as escritas da criação (4 + N documentos em uma transação). */
  clubsMax: 40,

  /** Universos (incluindo arquivados) dos quais o usuário é proprietário. */
  maxOwnedUniverses: 5,

  membersSharedDefault: 8,
  membersSharedMin: 2,
  membersCap: 32,

  /** Convites ativos e não expirados por universo. */
  activeInvitesMax: 20,
  /** Convites criados ao longo da vida do universo (limita o tamanho da exclusão). */
  invitesCreatedMax: 100,
  inviteMaxUsesDefault: 1,
  inviteMaxUsesCap: 50,
  inviteExpiryHoursDefault: 72,
  inviteExpiryHoursMax: 720,

  displayNameMax: 40,
} as const;

/** Formatos de identificadores aceitos (validação defensiva em toda entrada). */
export const ID_PATTERNS = {
  /** IDs gerados pelo servidor no estilo do Firestore (20 caracteres alfanuméricos). */
  universeId: /^[A-Za-z0-9]{20}$/,
  /** UID do Firebase Authentication. */
  uid: /^[A-Za-z0-9:_-]{1,128}$/,
  /** ID de clube do catálogo (slug). */
  clubId: /^[a-z0-9][a-z0-9-]{1,62}$/,
  /** ID de convite: SHA-256 do segredo, em hexadecimal. */
  inviteId: /^[a-f0-9]{64}$/,
  /** Identificador de idempotência enviado pelo cliente (UUID serve). */
  requestId: /^[A-Za-z0-9_-]{8,64}$/,
  /** Token de convite: `<universeId>.<segredo de 32 bytes em base64url>`. */
  inviteToken: /^([A-Za-z0-9]{20})\.([A-Za-z0-9_-]{43})$/,
} as const;
