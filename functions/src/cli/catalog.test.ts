import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { validateCatalog } from './catalog.js';

describe('validateCatalog', () => {
  it('aceita o catálogo de exemplo do repositório', () => {
    const r = validateCatalog(
      JSON.parse(readFileSync(join(__dirname, '../../data/catalog.sample.json'), 'utf8')),
    );
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.value.source, 'sample');
  });
  it('recusa ids repetidos, formato ruim e campos vazios', () => {
    const r = validateCatalog({
      source: 'imported',
      clubs: [
        { id: 'a-b', name: 'X', shortName: 'X', country: 'BR' },
        { id: 'a-b', name: '', shortName: 'X', country: 'BR' },
        { id: 'MAIÚSCULA', name: 'X', shortName: 'X', country: 'BR' },
      ],
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.ok(r.errors.length >= 3);
  });
});
