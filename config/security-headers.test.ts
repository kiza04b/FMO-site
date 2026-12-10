import { describe, expect, it } from 'vitest';
import { securityHeaders } from './security-headers';

function header(key: string): string | undefined {
  return securityHeaders.find((h) => h.key === key)?.value;
}

describe('securityHeaders', () => {
  it('define todos os cabeçalhos esperados', () => {
    expect(securityHeaders.map((h) => h.key).sort()).toEqual(
      [
        'Content-Security-Policy',
        'Permissions-Policy',
        'Referrer-Policy',
        'Strict-Transport-Security',
        'X-Content-Type-Options',
        'X-Frame-Options',
      ].sort(),
    );
  });

  it('não tem chaves duplicadas', () => {
    const keys = securityHeaders.map((h) => h.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('bloqueia clickjacking, <base>, <object> e formulários para outros domínios', () => {
    const csp = header('Content-Security-Policy') ?? '';
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(header('X-Frame-Options')).toBe('DENY');
  });

  it('não enfraquece a CSP com curingas ou unsafe-eval', () => {
    const csp = header('Content-Security-Policy') ?? '';
    expect(csp).not.toMatch(/unsafe-eval|\*/);
  });

  it('desliga APIs sensíveis do navegador que o jogo não usa', () => {
    expect(header('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=()');
  });
});
