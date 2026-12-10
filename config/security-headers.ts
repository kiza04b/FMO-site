/**
 * Cabeçalhos de segurança aplicados a todas as rotas (ver `next.config.ts`).
 * Ficam aqui, e não inline na config, para poderem ser testados.
 */
export const securityHeaders: ReadonlyArray<{ key: string; value: string }> = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  {
    // Diretivas que não restringem scripts (o Next injeta scripts inline), mas bloqueiam
    // clickjacking, injeção de <base>/<object> e envio de formulários para outros domínios.
    // Um `script-src` com nonce exige renderização dinâmica; ver docs/SECURITY.md.
    key: 'Content-Security-Policy',
    value: "base-uri 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'none'",
  },
];
