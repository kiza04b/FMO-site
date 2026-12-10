import { ID_PATTERNS } from '../shared/limits.js';

export interface CatalogEntry {
  id: string;
  name: string;
  shortName: string;
  country: string;
}

export interface CatalogFile {
  source: 'sample' | 'imported';
  clubs: CatalogEntry[];
}

/** Valida o arquivo do catálogo antes de gravar qualquer coisa. Devolve a lista de problemas. */
export function validateCatalog(
  input: unknown,
): { ok: true; value: CatalogFile } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const f = input as Partial<CatalogFile> | null;
  if (!f || typeof f !== 'object') return { ok: false, errors: ['arquivo inválido'] };
  if (f.source !== 'sample' && f.source !== 'imported')
    errors.push('source deve ser "sample" ou "imported"');
  if (!Array.isArray(f.clubs) || f.clubs.length === 0)
    errors.push('clubs deve ser uma lista não vazia');
  else if (f.clubs.length > 500)
    errors.push('máximo de 500 clubes por importação (um lote de escrita)');
  const seen = new Set<string>();
  (f.clubs ?? []).forEach((c, i) => {
    const at = `clubs[${i}]`;
    if (typeof c?.id !== 'string' || !ID_PATTERNS.clubId.test(c.id))
      errors.push(`${at}.id inválido`);
    else if (seen.has(c.id)) errors.push(`${at}.id repetido: ${c.id}`);
    else seen.add(c.id);
    for (const k of ['name', 'shortName', 'country'] as const) {
      if (typeof c?.[k] !== 'string' || c[k].trim() === '' || c[k].length > 80)
        errors.push(`${at}.${k} inválido`);
    }
  });
  return errors.length ? { ok: false, errors } : { ok: true, value: f as CatalogFile };
}
