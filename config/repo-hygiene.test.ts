import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('higiene do repositório (segredos e variáveis de ambiente)', () => {
  it('.env.example só declara variáveis públicas e sem valor preenchido', () => {
    const entries = read('.env.example')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'));

    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      const [name, ...rest] = entry.split('=');
      expect(name, `variável "${name}" deve começar com NEXT_PUBLIC_`).toMatch(/^NEXT_PUBLIC_/);
      expect(rest.join('='), `"${name}" não pode ter valor no arquivo versionado`).toBe('');
    }
  });

  it('.gitignore bloqueia .env, chaves de conta de serviço e preserva o exemplo', () => {
    const lines = read('.gitignore')
      .split('\n')
      .map((line) => line.trim());
    expect(lines).toContain('.env*');
    expect(lines).toContain('!.env.example');
    expect(lines).toContain('service-account*.json');
  });

  it('firestore.rules nega tudo por padrão e nunca libera acesso geral', () => {
    const rules = read('firestore.rules')
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n');
    expect(rules).toMatch(/allow read, write: if false;/);
    expect(rules).not.toMatch(/if\s+true/);
  });
});
