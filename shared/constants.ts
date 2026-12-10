/**
 * Constantes compartilhadas entre o app (Next.js) e as Cloud Functions.
 *
 * ATENÇÃO: `src/shared/` é a ÚNICA fonte. A pasta `functions/src/shared/` é uma cópia gerada
 * por `scripts/sync-shared.mjs` (ignorada pelo git). Nunca edite a cópia.
 * Arquivos aqui só podem importar de `src/shared/` (caminhos relativos, sem extensão) e não
 * podem depender de React, Next.js nem de SDKs do Firebase.
 */

/** Região das Cloud Functions. O cliente precisa chamar a mesma região. */
export const FUNCTIONS_REGION = 'southamerica-east1';

/** Nome da função callable que recebe todos os comandos de universos. */
export const UNIVERSES_FUNCTION_NAME = 'universes';

/** Versão do esquema dos documentos criados por este módulo. */
export const SCHEMA_VERSION = 1;
