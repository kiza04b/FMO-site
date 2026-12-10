import { describe, expect, it } from 'vitest';
import { MIN_PASSWORD_LENGTH, validatePassword } from './password-policy';

describe('validatePassword', () => {
  it('exige no mínimo 8 caracteres', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(validatePassword('1234567')).toMatch(/pelo menos 8/);
    expect(validatePassword('12345678')).toBeNull();
  });
  it('conta caracteres, não bytes', () => {
    expect(validatePassword('ççççççç')).not.toBeNull();
    expect(validatePassword('çççççççç')).toBeNull();
  });
});
