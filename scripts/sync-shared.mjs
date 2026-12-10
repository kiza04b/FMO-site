// Copia src/shared -> functions/src/shared (cópia gerada; ignorada pelo git).
// Motivo: as Cloud Functions são compiladas e implantadas isoladamente, sem acesso a ../src.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'src', 'shared');
const to = join(root, 'functions', 'src', 'shared');
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
// Testes do app (Vitest) não vão para as functions.
cpSync(from, to, { recursive: true, filter: (src) => !/\.test\.tsx?$/.test(src) });
console.log('shared sincronizado: src/shared -> functions/src/shared');
