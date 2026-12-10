import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ApiFootballClient, ApiFootballError } from './client.js';
import { mapSquad, mapTeam } from './mapper.js';

const KEY = 'chave-falsa-de-teste-123';
const resp = (body: unknown, init: { status?: number; remaining?: string } = {}) =>
  new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: init.remaining ? { 'x-ratelimit-requests-remaining': init.remaining } : {},
  });
const ok = { get: 'teams', errors: [], results: 1, response: [{ a: 1 }] };

describe('ApiFootballClient', () => {
  it('exige chave', () => {
    assert.throws(() => new ApiFootballClient({ apiKey: '' }), ApiFootballError);
  });
  it('envia a chave só no cabeçalho, ordena parâmetros e respeita o orçamento', async () => {
    const urls: string[] = [];
    const headers: Array<Record<string, string>> = [];
    const c = new ApiFootballClient({
      apiKey: KEY,
      maxRequests: 2,
      fetchImpl: (async (u: string, i: RequestInit) => {
        urls.push(u);
        headers.push(i.headers as Record<string, string>);
        return resp(ok);
      }) as unknown as typeof fetch,
    });
    await c.get('teams', { season: 2024, league: 71 });
    await c.get('teams', { season: 2023, league: 71 });
    assert.equal(urls[0], 'https://v3.football.api-sports.io/teams?league=71&season=2024');
    assert.ok(!urls[0].includes(KEY));
    assert.equal(headers[0]['x-apisports-key'], KEY);
    await assert.rejects(
      () => c.get('teams', { season: 2022 }),
      (e: ApiFootballError) => e.code === 'budget',
    );
    assert.equal(c.requestsUsed, 2);
  });
  it('usa cache sem gastar requisição', async () => {
    const store = new Map<string, unknown>();
    let calls = 0;
    const c = new ApiFootballClient({
      apiKey: KEY,
      cache: { get: async (k) => store.get(k), set: async (k, v) => void store.set(k, v) },
      fetchImpl: (async () => (calls++, resp(ok))) as unknown as typeof fetch,
    });
    await c.get('leagues', { id: 1 });
    await c.get('leagues', { id: 1 });
    assert.equal(calls, 1);
    assert.equal(c.requestsUsed, 1);
  });
  it('trata 429, HTTP de erro, errors no corpo e falha de rede sem vazar a chave', async () => {
    const mk = (f: () => Promise<Response>) =>
      new ApiFootballClient({ apiKey: KEY, fetchImpl: f as unknown as typeof fetch });
    await assert.rejects(
      () => mk(async () => resp({}, { status: 429 })).get('x'),
      (e: ApiFootballError) => e.code === 'rate-limit',
    );
    await assert.rejects(
      () => mk(async () => resp({}, { status: 500 })).get('x'),
      (e: ApiFootballError) => e.code === 'http',
    );
    await assert.rejects(
      () =>
        mk(async () =>
          resp({ errors: { token: 'Error/Missing application key' }, response: [] }),
        ).get('x'),
      (e: ApiFootballError) => e.code === 'api' && /Missing/.test(e.message),
    );
    await assert.rejects(
      () =>
        mk(async () => {
          throw new Error(`falhou ${KEY}`);
        }).get('x'),
      (e: ApiFootballError) => e.code === 'network' && !e.message.includes(KEY),
    );
  });
  it('para quando a cota diária informada chega a zero', async () => {
    const c = new ApiFootballClient({
      apiKey: KEY,
      fetchImpl: (async () => resp(ok, { remaining: '0' })) as unknown as typeof fetch,
    });
    await c.get('a');
    assert.equal(c.remainingToday, 0);
    await assert.rejects(
      () => c.get('b'),
      (e: ApiFootballError) => e.code === 'rate-limit',
    );
  });
});

describe('mapper', () => {
  it('mapeia elenco, descartando registros incompletos e valores implausíveis', () => {
    const out = mapSquad({
      team: { id: 10, name: 'Time Real' },
      players: [
        { id: 1, name: ' Fulano ', age: 25, number: 9, position: 'Attacker' },
        { id: 2, name: 'Sem posição', age: 99, number: 150, position: 'Outro' },
        { name: 'Sem id' },
      ],
    });
    assert.equal(out.players.length, 2);
    assert.deepEqual(out.players[0], {
      source: 'api-football',
      externalId: '1',
      name: 'Fulano',
      age: 25,
      shirtNumber: 9,
      position: 'ATT',
      attributesAreEstimated: true,
    });
    assert.equal(out.players[1].age, null);
    assert.equal(out.players[1].shirtNumber, null);
    assert.equal(out.players[1].position, null);
  });
  it('mapeia clube e rejeita sem id', () => {
    assert.equal(mapTeam({ team: { name: 'x' } }), null);
    assert.equal(
      mapTeam({ team: { id: 3, name: 'Y', country: 'Brazil', founded: 1900 } })?.externalId,
      '3',
    );
  });
});
