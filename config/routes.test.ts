import { describe, expect, it } from 'vitest';
import { ROUTES, sanitizeRedirectPath } from './routes';

describe('sanitizeRedirectPath', () => {
  it('aceita caminhos internos', () => {
    expect(sanitizeRedirectPath('/dashboard/clube?aba=1')).toBe('/dashboard/clube?aba=1');
  });

  it('usa o fallback quando não há valor', () => {
    expect(sanitizeRedirectPath(null)).toBe(ROUTES.dashboard);
    expect(sanitizeRedirectPath(undefined)).toBe(ROUTES.dashboard);
    expect(sanitizeRedirectPath('')).toBe(ROUTES.dashboard);
  });

  it('rejeita destinos externos e variações de open redirect', () => {
    expect(sanitizeRedirectPath('https://evil.example')).toBe(ROUTES.dashboard);
    expect(sanitizeRedirectPath('//evil.example')).toBe(ROUTES.dashboard);
    expect(sanitizeRedirectPath('/\\evil.example')).toBe(ROUTES.dashboard);
    expect(sanitizeRedirectPath('javascript:alert(1)')).toBe(ROUTES.dashboard);
    expect(sanitizeRedirectPath('/ok\nHeader: x')).toBe(ROUTES.dashboard);
    expect(sanitizeRedirectPath('/ok\tx')).toBe(ROUTES.dashboard);
  });

  it('respeita um fallback customizado', () => {
    expect(sanitizeRedirectPath('//x', ROUTES.home)).toBe(ROUTES.home);
  });
});
