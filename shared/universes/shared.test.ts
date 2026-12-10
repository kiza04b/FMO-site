import { describe, expect, it } from 'vitest';
import { LIMITS } from '../limits';
import { DomainError } from './errors';
import { can, canInviteAs, canRemoveMember, type UniverseAction } from './permissions';
import type { MemberRole } from './types';
import {
  normalizeText,
  parseClubIds,
  parseInviteToken,
  parseName,
  parseUniverseId,
} from './validation';

const ROLES: MemberRole[] = ['owner', 'admin', 'manager'];

describe('matriz de permissões', () => {
  const expected: Record<UniverseAction, MemberRole[]> = {
    'universe.update': ['owner', 'admin'],
    'universe.archive': ['owner'],
    'universe.delete': ['owner'],
    'universe.setMaxMembers': ['owner'],
    'invite.create': ['owner', 'admin'],
    'invite.createAdmin': ['owner'],
    'invite.revoke': ['owner', 'admin'],
    'invite.list': ['owner', 'admin'],
    'member.remove': ['owner', 'admin'],
    'member.setRole': ['owner'],
    'ownership.transfer': ['owner'],
    'club.assign': ['owner', 'admin'],
    'club.release': ['owner', 'admin'],
    'club.claim': ['owner', 'admin', 'manager'],
  };
  for (const [action, roles] of Object.entries(expected)) {
    it(`${action}: ${roles.join(', ')}`, () => {
      for (const r of ROLES) expect(can(r, action as UniverseAction)).toBe(roles.includes(r));
    });
  }
  it('sem papel, nada é permitido', () => {
    expect(can(null, 'club.claim')).toBe(false);
    expect(can(undefined, 'universe.update')).toBe(false);
  });
  it('ninguém remove o proprietário; admin só remove treinador', () => {
    for (const r of ROLES) expect(canRemoveMember(r, 'owner')).toBe(false);
    expect(canRemoveMember('admin', 'admin')).toBe(false);
    expect(canRemoveMember('admin', 'manager')).toBe(true);
    expect(canRemoveMember('owner', 'admin')).toBe(true);
    expect(canRemoveMember('manager', 'manager')).toBe(false);
  });
  it('convite nunca concede proprietário; admin só por proprietário', () => {
    for (const r of ROLES) expect(canInviteAs(r, 'owner')).toBe(false);
    expect(canInviteAs('admin', 'admin')).toBe(false);
    expect(canInviteAs('owner', 'admin')).toBe(true);
    expect(canInviteAs('admin', 'manager')).toBe(true);
    expect(canInviteAs('manager', 'manager')).toBe(false);
  });
});

describe('validação', () => {
  const code = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      return e instanceof DomainError ? e.code : 'outro';
    }
    return 'ok';
  };
  it('nome: normaliza espaços e controla tamanho', () => {
    expect(parseName('  Liga   dos \n Amigos ')).toBe('Liga dos Amigos');
    expect(code(() => parseName('ab'))).toBe('invalid-argument');
    expect(code(() => parseName('x'.repeat(LIMITS.universeNameMax + 1)))).toBe('invalid-argument');
    expect(code(() => parseName(42))).toBe('invalid-argument');
    expect(normalizeText('a\u0000b')).toBe('a b');
  });
  it('ids: só formatos esperados (barra e caminhos são rejeitados)', () => {
    expect(parseUniverseId('A'.repeat(20))).toHaveLength(20);
    for (const bad of ['../x', 'a/b', '', 'A'.repeat(19), 'A'.repeat(21), 5, null]) {
      expect(code(() => parseUniverseId(bad))).toBe('invalid-argument');
    }
  });
  it('clubIds: limites, repetidos e formato', () => {
    expect(code(() => parseClubIds(['a-b']))).toBe('invalid-argument');
    expect(code(() => parseClubIds(['a-b', 'a-b']))).toBe('invalid-argument');
    expect(code(() => parseClubIds(['a-b', '../x']))).toBe('invalid-argument');
    expect(code(() => parseClubIds(Array.from({ length: 41 }, (_, i) => `c-${i}`)))).toBe(
      'invalid-argument',
    );
    expect(parseClubIds(['aa', 'bb'])).toEqual(['aa', 'bb']);
  });
  it('token de convite: formato fixo, erro uniforme', () => {
    const ok = `${'A'.repeat(20)}.${'b'.repeat(43)}`;
    expect(parseInviteToken(ok)).toEqual({ universeId: 'A'.repeat(20), secret: 'b'.repeat(43) });
    for (const bad of ['', 'x', `${'A'.repeat(20)}.curto`, 7, undefined]) {
      expect(code(() => parseInviteToken(bad))).toBe('invite-invalid');
    }
  });
});
