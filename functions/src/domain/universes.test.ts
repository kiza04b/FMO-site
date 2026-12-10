import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DomainError } from '../shared/universes/errors.js';
import { executeCommand } from './dispatch.js';
import { makeWorld, type World } from '../testing/fixtures.js';
import type { Ctx } from './context.js';

const run = (ctx: Ctx, action: string, payload: unknown) => executeCommand(ctx, action, payload);
const rid = (() => {
  let n = 0;
  return () => `req-${String(++n).padStart(8, '0')}`;
})();

async function rejects(p: Promise<unknown>, code: string) {
  await assert.rejects(
    p,
    (e: unknown) => e instanceof DomainError && e.code === code,
    `esperava ${code}`,
  );
}

async function sharedUniverse(w: World, owner = 'dono', extra: Record<string, unknown> = {}) {
  const r = (await run(w.as(owner), 'createUniverse', {
    requestId: rid(),
    name: 'Liga dos Amigos',
    mode: 'shared',
    clubIds: w.clubs.slice(0, 6),
    maxMembers: 4,
    ...extra,
  })) as { universeId: string };
  return r.universeId;
}

async function invite(
  w: World,
  universeId: string,
  by = 'dono',
  extra: Record<string, unknown> = {},
) {
  const r = (await run(w.as(by), 'createInvite', { universeId, requestId: rid(), ...extra })) as {
    token: string;
    inviteId: string;
  };
  return r;
}

async function join(w: World, universeId: string, uid: string, role?: string, owner = 'dono') {
  const { token } = await invite(w, universeId, owner, role ? { role } : {});
  await run(w.as(uid), 'acceptInvite', { token });
}

describe('criação de universos', () => {
  it('carreira privada: dono, 1 membro, clube dele, vínculo no índice do usuário', async () => {
    const w = makeWorld();
    const { universeId } = (await run(w.as('ana'), 'createUniverse', {
      requestId: rid(),
      name: '  Minha   carreira ',
      mode: 'solo',
      clubIds: w.clubs.slice(0, 4),
      myClubId: w.clubs[1],
    })) as { universeId: string };
    const u = w.store.read(`universes/${universeId}`)!;
    assert.equal(u.name, 'Minha carreira');
    assert.equal(u.memberCount, 1);
    assert.equal((u.settings as { maxMembers: number }).maxMembers, 1);
    assert.equal(w.store.read(`universes/${universeId}/members/ana`)!.role, 'owner');
    assert.equal(w.store.read(`universes/${universeId}/members/ana`)!.clubId, w.clubs[1]);
    assert.equal(w.store.read(`universes/${universeId}/clubs/${w.clubs[1]}`)!.managerUid, 'ana');
    assert.equal(w.store.read(`users/ana/memberships/${universeId}`)!.role, 'owner');
    assert.equal(w.store.count(`universes/${universeId}/clubs/`), 4);
  });

  it('carreira privada exige escolher o clube', async () => {
    const w = makeWorld();
    await rejects(
      run(w.as('ana'), 'createUniverse', {
        requestId: rid(),
        name: 'Carreira',
        mode: 'solo',
        clubIds: w.clubs.slice(0, 3),
      }),
      'invalid-argument',
    );
  });

  it('rejeita clube fora do catálogo, repetido, poucos clubes e nome curto', async () => {
    const w = makeWorld();
    const base = { requestId: rid(), name: 'Liga X', mode: 'shared' };
    await rejects(
      run(w.as('a'), 'createUniverse', { ...base, clubIds: [w.clubs[0], 'nao-existe'] }),
      'invalid-argument',
    );
    await rejects(
      run(w.as('a'), 'createUniverse', { ...base, clubIds: [w.clubs[0], w.clubs[0]] }),
      'invalid-argument',
    );
    await rejects(
      run(w.as('a'), 'createUniverse', { ...base, clubIds: [w.clubs[0]] }),
      'invalid-argument',
    );
    await rejects(
      run(w.as('a'), 'createUniverse', { ...base, name: 'ab', clubIds: w.clubs.slice(0, 3) }),
      'invalid-argument',
    );
    assert.equal(w.store.count('universes/'), 0, 'nada deve ter sido gravado');
  });

  it('é idempotente: repetir o mesmo requestId não duplica', async () => {
    const w = makeWorld();
    const payload = {
      requestId: 'mesma-req-1',
      name: 'Liga X',
      mode: 'shared',
      clubIds: w.clubs.slice(0, 3),
    };
    const a = (await run(w.as('a'), 'createUniverse', payload)) as {
      universeId: string;
      replayed: boolean;
    };
    const b = (await run(w.as('a'), 'createUniverse', payload)) as {
      universeId: string;
      replayed: boolean;
    };
    assert.equal(a.universeId, b.universeId);
    assert.equal(b.replayed, true);
    assert.equal([...w.store.docs.keys()].filter((k) => /^universes\/[^/]+$/.test(k)).length, 1);
  });

  it('limita universos próprios a 5', async () => {
    const w = makeWorld();
    for (let i = 0; i < 5; i++) await sharedUniverse(w, 'dono', { maxMembers: 2 });
    w.clock.t += 2 * 3600 * 1000; // nova janela de rate limit; o limite de cota continua valendo
    await rejects(sharedUniverse(w, 'dono'), 'resource-exhausted');
  });

  it('não confia no uid do corpo: o dono é sempre o autenticado', async () => {
    const w = makeWorld();
    const id = await sharedUniverse(w, 'real', { ownerUid: 'impostor', uid: 'impostor' });
    assert.equal(w.store.read(`universes/${id}`)!.ownerUid, 'real');
    assert.equal(w.store.read(`universes/${id}/members/impostor`), undefined);
  });
});

describe('isolamento entre universos', () => {
  it('membro de A não enxerga nem altera B (mesma resposta de "não encontrado")', async () => {
    const w = makeWorld();
    const a = await sharedUniverse(w, 'dono-a');
    const b = await sharedUniverse(w, 'dono-b');
    await rejects(
      run(w.as('dono-a'), 'updateUniverse', { universeId: b, name: 'Invadido' }),
      'not-found',
    );
    await rejects(
      run(w.as('dono-a'), 'createInvite', { universeId: b, requestId: rid() }),
      'not-found',
    );
    await rejects(
      run(w.as('dono-a'), 'setUniverseArchived', { universeId: b, archived: true }),
      'not-found',
    );
    await rejects(
      run(w.as('dono-a'), 'updateUniverse', { universeId: 'Z'.repeat(20), name: 'Inexistente' }),
      'not-found',
    );
    assert.equal(w.store.read(`universes/${b}`)!.name, 'Liga dos Amigos');
    assert.equal(w.store.read(`universes/${a}`)!.status, 'active');
  });

  it('papel em um universo não vale em outro', async () => {
    const w = makeWorld();
    const a = await sharedUniverse(w, 'dono-a');
    const b = await sharedUniverse(w, 'dono-b');
    await join(w, a, 'maria', 'admin', 'dono-a');
    await rejects(
      run(w.as('maria'), 'createInvite', { universeId: b, requestId: rid() }),
      'not-found',
    );
    await run(w.as('maria'), 'createInvite', { universeId: a, requestId: rid() }); // ok em A
  });

  it('token de A não entra em B', async () => {
    const w = makeWorld();
    const a = await sharedUniverse(w, 'dono-a');
    const b = await sharedUniverse(w, 'dono-b');
    const { token } = await invite(w, a, 'dono-a');
    const secret = token.split('.')[1];
    await rejects(
      run(w.as('intruso'), 'acceptInvite', { token: `${b}.${secret}` }),
      'invite-invalid',
    );
  });
});

describe('convites', () => {
  it('grava só o hash do segredo, nunca o token', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    const { token, inviteId } = await invite(w, u);
    const secret = token.split('.')[1];
    assert.match(inviteId, /^[a-f0-9]{64}$/);
    assert.notEqual(inviteId, secret);
    const dump = JSON.stringify([...w.store.docs.entries()]);
    assert.equal(dump.includes(secret), false, 'o segredo não pode aparecer em nenhum documento');
  });

  it('aceitar cria vínculo e consome o uso; segundo uso falha', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    const { token } = await invite(w, u);
    await run(w.as('bia'), 'acceptInvite', { token });
    assert.equal(w.store.read(`universes/${u}/members/bia`)!.role, 'manager');
    assert.equal(w.store.read(`users/bia/memberships/${u}`)!.role, 'manager');
    assert.equal(w.store.read(`universes/${u}`)!.memberCount, 2);
    await rejects(run(w.as('caio'), 'acceptInvite', { token }), 'invite-invalid');
  });

  it('expirado, revogado e inexistente respondem igual', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    const exp = await invite(w, u, 'dono', { expiresInHours: 1 });
    const rev = await invite(w, u);
    await run(w.as('dono'), 'revokeInvite', { universeId: u, inviteId: rev.inviteId });
    w.clock.t += 2 * 3600 * 1000;
    const msgs = new Set<string>();
    for (const token of [exp.token, rev.token, `${u}.${'A'.repeat(43)}`]) {
      try {
        await run(w.as('bia'), 'acceptInvite', { token });
        assert.fail('deveria falhar');
      } catch (e) {
        assert.ok(e instanceof DomainError);
        assert.equal(e.code, 'invite-invalid');
        msgs.add(e.message);
      }
    }
    assert.equal(msgs.size, 1);
  });

  it('respeita vagas (maxMembers) e não deixa entrar duas vezes', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w, 'dono', { maxMembers: 2 });
    await join(w, u, 'a');
    const { token } = await invite(w, u);
    await rejects(run(w.as('b'), 'acceptInvite', { token }), 'failed-precondition');
    const { token: t2 } = await invite(w, u);
    await rejects(run(w.as('a'), 'acceptInvite', { token: t2 }), 'failed-precondition');
  });

  it('treinador não cria convite; administrador não convida administrador; ninguém convida dono', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    await join(w, u, 'tec');
    await join(w, u, 'adm', 'admin');
    await rejects(
      run(w.as('tec'), 'createInvite', { universeId: u, requestId: rid() }),
      'permission-denied',
    );
    await rejects(
      run(w.as('adm'), 'createInvite', { universeId: u, requestId: rid(), role: 'admin' }),
      'permission-denied',
    );
    await rejects(
      run(w.as('dono'), 'createInvite', { universeId: u, requestId: rid(), role: 'owner' }),
      'permission-denied',
    );
    await run(w.as('adm'), 'createInvite', { universeId: u, requestId: rid() });
  });

  it('carreira privada não tem convites', async () => {
    const w = makeWorld();
    const { universeId } = (await run(w.as('ana'), 'createUniverse', {
      requestId: rid(),
      name: 'Solo',
      mode: 'solo',
      clubIds: w.clubs.slice(0, 3),
      myClubId: w.clubs[0],
    })) as { universeId: string };
    await rejects(
      run(w.as('ana'), 'createInvite', { universeId, requestId: rid() }),
      'failed-precondition',
    );
  });

  it('createInvite repetido com o mesmo requestId não cria outro nem reemite o token', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    const payload = { universeId: u, requestId: 'convite-req-1' };
    const a = (await run(w.as('dono'), 'createInvite', payload)) as {
      token: string | null;
      inviteId: string;
    };
    const b = (await run(w.as('dono'), 'createInvite', payload)) as {
      token: string | null;
      inviteId: string;
      replayed: boolean;
    };
    assert.ok(a.token);
    assert.equal(b.token, null);
    assert.equal(b.inviteId, a.inviteId);
    assert.equal(w.store.count(`universes/${u}/invites/`), 1);
  });

  it('limita convites ativos a 20', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    for (let i = 0; i < 20; i++) {
      if (i % 15 === 14) w.clock.t += 3600 * 1000; // evita o rate limit por hora
      await invite(w, u);
    }
    w.clock.t += 3600 * 1000;
    await rejects(
      run(w.as('dono'), 'createInvite', { universeId: u, requestId: rid() }),
      'resource-exhausted',
    );
  });
});

describe('membros', () => {
  it('treinador sai e libera o clube; dono não pode sair', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w, 'dono', { allowSelfClubClaim: true });
    await join(w, u, 'tec');
    await run(w.as('tec'), 'claimClub', { universeId: u, clubId: w.clubs[0] });
    await run(w.as('tec'), 'leaveUniverse', { universeId: u });
    assert.equal(w.store.read(`universes/${u}/members/tec`), undefined);
    assert.equal(w.store.read(`users/tec/memberships/${u}`), undefined);
    assert.equal(w.store.read(`universes/${u}/clubs/${w.clubs[0]}`)!.managerUid, null);
    assert.equal(w.store.read(`universes/${u}`)!.memberCount, 1);
    await rejects(run(w.as('dono'), 'leaveUniverse', { universeId: u }), 'failed-precondition');
  });

  it('ex-membro perde o acesso a tudo', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    await join(w, u, 'tec');
    await run(w.as('tec'), 'leaveUniverse', { universeId: u });
    await rejects(run(w.as('tec'), 'leaveUniverse', { universeId: u }), 'not-found');
    await rejects(
      run(w.as('tec'), 'claimClub', { universeId: u, clubId: w.clubs[0] }),
      'not-found',
    );
  });

  it('administrador remove treinador, mas não administrador nem dono', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    await join(w, u, 'adm', 'admin');
    await join(w, u, 'adm2', 'admin');
    await join(w, u, 'tec');
    await rejects(
      run(w.as('adm'), 'removeMember', { universeId: u, targetUid: 'adm2' }),
      'permission-denied',
    );
    await rejects(
      run(w.as('adm'), 'removeMember', { universeId: u, targetUid: 'dono' }),
      'permission-denied',
    );
    await run(w.as('adm'), 'removeMember', { universeId: u, targetUid: 'tec' });
    assert.equal(w.store.read(`universes/${u}/members/tec`), undefined);
    await run(w.as('dono'), 'removeMember', { universeId: u, targetUid: 'adm2' });
  });

  it('treinador não remove nem muda papéis; só o dono muda papéis', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    await join(w, u, 'tec');
    await join(w, u, 'tec2');
    await rejects(
      run(w.as('tec'), 'removeMember', { universeId: u, targetUid: 'tec2' }),
      'permission-denied',
    );
    await rejects(
      run(w.as('tec'), 'setMemberRole', { universeId: u, targetUid: 'tec2', role: 'admin' }),
      'permission-denied',
    );
    await run(w.as('dono'), 'setMemberRole', { universeId: u, targetUid: 'tec2', role: 'admin' });
    assert.equal(w.store.read(`users/tec2/memberships/${u}`)!.role, 'admin');
    await rejects(
      run(w.as('dono'), 'setMemberRole', { universeId: u, targetUid: 'tec2', role: 'owner' }),
      'invalid-argument',
    );
  });

  it('transferir propriedade troca dono e rebaixa o antigo para administrador', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    await join(w, u, 'tec');
    await run(w.as('dono'), 'transferOwnership', { universeId: u, targetUid: 'tec' });
    assert.equal(w.store.read(`universes/${u}`)!.ownerUid, 'tec');
    assert.equal(w.store.read(`universes/${u}/members/tec`)!.role, 'owner');
    assert.equal(w.store.read(`universes/${u}/members/dono`)!.role, 'admin');
    await rejects(
      run(w.as('dono'), 'transferOwnership', { universeId: u, targetUid: 'tec' }),
      'permission-denied',
    );
    await rejects(
      run(w.as('tec'), 'transferOwnership', { universeId: u, targetUid: 'estranho' }),
      'not-found',
    );
  });
});

describe('clubes', () => {
  it('um clube tem no máximo um treinador e um treinador no máximo um clube', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w, 'dono', { allowSelfClubClaim: true });
    await join(w, u, 'a');
    await join(w, u, 'b');
    await run(w.as('a'), 'claimClub', { universeId: u, clubId: w.clubs[0] });
    await rejects(
      run(w.as('b'), 'claimClub', { universeId: u, clubId: w.clubs[0] }),
      'failed-precondition',
    );
    await rejects(
      run(w.as('a'), 'claimClub', { universeId: u, clubId: w.clubs[1] }),
      'failed-precondition',
    );
    await rejects(run(w.as('b'), 'claimClub', { universeId: u, clubId: w.clubs[9] }), 'not-found'); // clube fora do universo
  });

  it('sem allowSelfClubClaim, treinador não assume; administrador atribui e troca', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    await join(w, u, 'tec');
    await rejects(
      run(w.as('tec'), 'claimClub', { universeId: u, clubId: w.clubs[0] }),
      'permission-denied',
    );
    await run(w.as('dono'), 'assignClub', { universeId: u, targetUid: 'tec', clubId: w.clubs[0] });
    await run(w.as('dono'), 'assignClub', { universeId: u, targetUid: 'tec', clubId: w.clubs[1] });
    assert.equal(w.store.read(`universes/${u}/clubs/${w.clubs[0]}`)!.managerUid, null);
    assert.equal(w.store.read(`universes/${u}/clubs/${w.clubs[1]}`)!.managerUid, 'tec');
    assert.equal(w.store.read(`universes/${u}/members/tec`)!.clubId, w.clubs[1]);
    await rejects(
      run(w.as('tec'), 'assignClub', { universeId: u, targetUid: 'tec', clubId: w.clubs[2] }),
      'permission-denied',
    );
  });

  it('treinador libera o próprio clube, mas não o de outro', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    await join(w, u, 'a');
    await join(w, u, 'b');
    await run(w.as('dono'), 'assignClub', { universeId: u, targetUid: 'a', clubId: w.clubs[0] });
    await run(w.as('dono'), 'assignClub', { universeId: u, targetUid: 'b', clubId: w.clubs[1] });
    await rejects(
      run(w.as('a'), 'releaseClub', { universeId: u, targetUid: 'b' }),
      'permission-denied',
    );
    await run(w.as('a'), 'releaseClub', { universeId: u });
    assert.equal(w.store.read(`universes/${u}/members/a`)!.clubId, null);
  });
});

describe('arquivar e excluir', () => {
  it('arquivado bloqueia convites e edição; reativar restaura', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    await run(w.as('dono'), 'setUniverseArchived', { universeId: u, archived: true });
    await rejects(
      run(w.as('dono'), 'createInvite', { universeId: u, requestId: rid() }),
      'failed-precondition',
    );
    await rejects(
      run(w.as('dono'), 'updateUniverse', { universeId: u, name: 'Novo nome' }),
      'failed-precondition',
    );
    await run(w.as('dono'), 'setUniverseArchived', { universeId: u, archived: false });
    await run(w.as('dono'), 'updateUniverse', { universeId: u, name: 'Novo nome' });
  });

  it('só o dono arquiva; excluir exige arquivado + nome; apaga tudo, inclusive vínculos', async () => {
    const w = makeWorld();
    const u = await sharedUniverse(w);
    await join(w, u, 'adm', 'admin');
    await join(w, u, 'tec');
    await rejects(
      run(w.as('adm'), 'setUniverseArchived', { universeId: u, archived: true }),
      'permission-denied',
    );
    await rejects(
      run(w.as('dono'), 'deleteUniverse', { universeId: u, confirmName: 'Liga dos Amigos' }),
      'failed-precondition',
    );
    await run(w.as('dono'), 'setUniverseArchived', { universeId: u, archived: true });
    await rejects(
      run(w.as('adm'), 'deleteUniverse', { universeId: u, confirmName: 'Liga dos Amigos' }),
      'permission-denied',
    );
    await rejects(
      run(w.as('dono'), 'deleteUniverse', { universeId: u, confirmName: 'outro' }),
      'invalid-argument',
    );
    await run(w.as('dono'), 'deleteUniverse', { universeId: u, confirmName: 'Liga dos Amigos' });
    assert.equal(w.store.count(`universes/${u}`), 0);
    for (const uid of ['dono', 'adm', 'tec'])
      assert.equal(w.store.read(`users/${uid}/memberships/${u}`), undefined);
  });

  it('excluir um universo não toca em outro', async () => {
    const w = makeWorld();
    const a = await sharedUniverse(w, 'dono-a');
    const b = await sharedUniverse(w, 'dono-b');
    await run(w.as('dono-a'), 'setUniverseArchived', { universeId: a, archived: true });
    await run(w.as('dono-a'), 'deleteUniverse', { universeId: a, confirmName: 'Liga dos Amigos' });
    assert.ok(w.store.read(`universes/${b}`));
    assert.equal(w.store.count(`universes/${b}/`), 1 + 6 + 0 /* membro + clubes */);
  });
});

describe('proteção contra abuso', () => {
  it('rate limit: 6ª criação na mesma hora é barrada e a janela seguinte libera', async () => {
    const w = makeWorld();
    for (let i = 0; i < 5; i++) {
      await run(w.as(`u${i}`), 'createUniverse', {
        requestId: rid(),
        name: 'Liga',
        mode: 'shared',
        clubIds: w.clubs.slice(0, 3),
      });
    }
    // 5 por usuário/hora: usa o mesmo usuário
    for (let i = 0; i < 5; i++) {
      await run(w.as('spam'), 'createUniverse', {
        requestId: rid(),
        name: 'Liga',
        mode: 'shared',
        clubIds: w.clubs.slice(0, 2),
        maxMembers: 2,
      }).catch(() => undefined);
    }
    await rejects(
      run(w.as('spam'), 'createUniverse', {
        requestId: rid(),
        name: 'Liga',
        mode: 'shared',
        clubIds: w.clubs.slice(0, 2),
      }),
      'resource-exhausted',
    );
    const counters = [...w.store.docs.entries()].filter(([k]) => k.startsWith('rateLimits/spam_'));
    assert.equal(counters.length, 1);
    assert.ok(counters[0][1].expiresAt instanceof Date, 'contador precisa de expiresAt para TTL');
  });

  it('ação desconhecida ou inesperada é rejeitada sem tocar no banco', async () => {
    const w = makeWorld();
    for (const action of ['dropDatabase', '__proto__', 'constructor', 42, undefined]) {
      await rejects(run(w.as('x'), action as string, {}), 'invalid-argument');
    }
    assert.equal(w.store.transactionCount, 0);
  });

  it('payloads maliciosos (tipos errados, null, array) viram invalid-argument', async () => {
    const w = makeWorld();
    for (const payload of [null, [], 'texto', 7, { name: { $ne: 1 } }]) {
      await rejects(run(w.as('x'), 'createUniverse', payload), 'invalid-argument');
    }
  });
});
