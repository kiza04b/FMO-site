/**
 * Fonte única da verdade para as rotas da aplicação.
 * Nunca escreva caminhos "soltos" em componentes: use `ROUTES`.
 *
 * A proteção de rotas NÃO é feita por lista de caminhos: ela vem dos layouts
 * (`RequireAuth` em `app/(app)/(game)` e `GuestOnly` em `app/(app)/(auth)`).
 * Para proteger uma tela nova, coloque-a dentro do grupo de rotas correspondente.
 */
export const ROUTES = {
  home: '/',
  login: '/login',
  register: '/register',
  dashboard: '/dashboard',
  universes: '/universes',
  universesNew: '/universes/new',
  universesJoin: '/universes/join',
} as const;

/** Telas dinâmicas usam query string (rotas estáticas: compatível com hospedagem estática). */
export function universeUrl(universeId: string): string {
  return `/universes/view?id=${encodeURIComponent(universeId)}`;
}

/**
 * Valida o destino pós-login vindo da query string (`?next=`).
 * Só aceita caminhos internos; qualquer outra coisa cai no fallback.
 * Evita open redirect (ex.: `//evil.com`, `https://evil.com`, `/\evil.com`).
 */
export function sanitizeRedirectPath(
  candidate: string | null | undefined,
  fallback: string = ROUTES.dashboard,
): string {
  if (!candidate) return fallback;
  if (!candidate.startsWith('/')) return fallback;
  if (candidate.startsWith('//') || candidate.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f]/.test(candidate)) return fallback;
  return candidate;
}
