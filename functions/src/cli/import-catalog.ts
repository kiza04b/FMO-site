/**
 * Importa o catálogo de clubes para `clubCatalog/`.
 *
 * Uso (sempre simula por padrão; só grava com --apply):
 *   node lib/cli/import-catalog.js --file data/catalog.sample.json --project <id>            # simulação
 *   node lib/cli/import-catalog.js --file data/catalog.sample.json --project <id> --apply    # grava
 *
 * Contra o emulador: defina FIRESTORE_EMULATOR_HOST=127.0.0.1:8080. Sem emulador, a gravação
 * usa credenciais do ambiente (GOOGLE_APPLICATION_CREDENTIALS) no projeto indicado: só rode
 * depois de conferir o projeto. Este script NUNCA é executado automaticamente.
 */
import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { validateCatalog } from './catalog.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const file = arg('file');
  const project = arg('project');
  const apply = process.argv.includes('--apply');
  if (!file || !project) {
    console.error('Informe --file <catalogo.json> e --project <id do projeto>.');
    process.exit(2);
  }
  const parsed = validateCatalog(JSON.parse(readFileSync(file, 'utf8')));
  if (!parsed.ok) {
    console.error('Catálogo inválido:\n- ' + parsed.errors.join('\n- '));
    process.exit(1);
  }
  const { source, clubs } = parsed.value;
  const target = process.env.FIRESTORE_EMULATOR_HOST
    ? `emulador (${process.env.FIRESTORE_EMULATOR_HOST})`
    : `PROJETO REAL ${project}`;
  console.log(`${clubs.length} clubes (source=${source}) -> ${target}`);
  if (!apply) {
    console.log('Simulação: nada foi gravado. Use --apply para gravar.');
    return;
  }
  const db = getFirestore(initializeApp({ projectId: project }));
  const batch = db.batch();
  for (const c of clubs) {
    batch.set(db.doc(`clubCatalog/${c.id}`), {
      name: c.name,
      shortName: c.shortName,
      country: c.country,
      source,
    });
  }
  await batch.commit();
  console.log('Importação concluída.');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
