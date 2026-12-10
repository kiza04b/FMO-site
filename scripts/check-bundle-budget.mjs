// Orçamento de JavaScript inicial por rota (gzip), medido nos HTMLs gerados pelo `next build`.
// Uso: `npm run perf:budget` (depois de `npm run build`). Também roda em `npm run verify`.
//
// Os limites partem de medições com ~15-20% de folga (2026-12-10: home 177 KB, login/cadastro/
// painel 215 KB depois de tirar o Firestore do bundle de login; telas de universos incluem
// Firestore + Functions). São um ponto de partida, não um número "ideal": ajuste conscientemente quando o
// produto crescer, e nunca só para fazer o check passar.
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGETS_KB = {
  index: 200, // página pública: NÃO deve carregar o SDK do Firebase
  login: 260, // só Authentication: NÃO deve carregar Firestore/Functions/App Check
  register: 260,
  dashboard: 260,
  universes: 420,
  'universes/new': 420,
  'universes/join': 280,
  'universes/view': 420,
};

const BUILD_DIR = '.next';
let failed = false;

for (const [route, budgetKb] of Object.entries(BUDGETS_KB)) {
  const htmlPath = `${BUILD_DIR}/server/app/${route}.html`;
  if (!existsSync(htmlPath)) {
    console.error(`FALHA ${route}: ${htmlPath} não existe. Rode "npm run build" antes.`);
    failed = true;
    continue;
  }

  const html = readFileSync(htmlPath, 'utf8');
  const scripts = [...new Set(html.match(/\/_next\/static\/[^"\\]+?\.js/g) ?? [])];
  let totalBytes = 0;
  for (const script of scripts) {
    const file = `${BUILD_DIR}${script.replace('/_next', '')}`;
    if (existsSync(file)) totalBytes += gzipSync(readFileSync(file)).length;
  }

  const kb = totalBytes / 1024;
  const ok = kb <= budgetKb;
  console.log(
    `${ok ? 'OK    ' : 'FALHA '}${route.padEnd(10)} ${kb.toFixed(0).padStart(4)} KB gzip (limite ${budgetKb} KB, ${scripts.length} scripts)`,
  );
  if (!ok) failed = true;
}

process.exit(failed ? 1 : 0);
