import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Verificação ESTRUTURAL das regras (roda sempre, sem emulador). Não substitui os testes de
 * firestore-tests/ (que executam as regras de verdade no emulador), apenas impede regressões
 * grosseiras e documenta o contrato.
 */
const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');
const code = rules
  .split('\n')
  .filter((l) => !l.trim().startsWith('//'))
  .join('\n');

describe('firestore.rules (análise estrutural)', () => {
  it('nunca libera com `if true`', () => {
    expect(code).not.toMatch(/if\s+true/);
  });

  it('termina com o bloco "negar tudo"', () => {
    const tail = code.slice(code.lastIndexOf('match /{document=**}'));
    expect(tail).toMatch(/allow read, write: if false;/);
  });

  it('nenhuma regra libera escrita (`write`, `create`, `update` ou `delete`) a clientes', () => {
    const allows = [...code.matchAll(/allow\s+([a-z, ]+):\s*if\s+([^;]+);/g)];
    expect(allows.length).toBeGreaterThan(5);
    for (const [, ops, cond] of allows) {
      const writes = ops
        .split(',')
        .some((o) => ['write', 'create', 'update', 'delete'].includes(o.trim()));
      if (writes) expect(cond.trim(), `regra "${ops}"`).toBe('false');
    }
  });

  it('toda leitura exige e-mail verificado', () => {
    const reads = [...code.matchAll(/allow\s+read:\s*if\s+([^;]+);/g)].map((m) => m[1]);
    expect(reads.length).toBeGreaterThan(4);
    for (const cond of reads) expect(cond).toMatch(/verified\(\)|isMember|isManagerOfUniverse/);
    expect(code).toMatch(/function verified\(\)[\s\S]*email_verified == true/);
  });

  it('não depende de dados enviados pelo cliente para papéis', () => {
    expect(code).not.toMatch(/request\.resource\.data/);
  });

  it('usa a versão 2 das regras', () => {
    expect(rules).toMatch(/rules_version = '2'/);
  });
});
