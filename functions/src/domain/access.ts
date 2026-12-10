import { DomainError } from '../shared/universes/errors.js';
import { can, type UniverseAction } from '../shared/universes/permissions.js';
import type { MemberRole } from '../shared/universes/types.js';
import type { MemberDoc, UniverseDoc } from './models.js';
import { paths, type Tx } from './store.js';

export interface Access {
  universe: UniverseDoc;
  member: MemberDoc;
  role: MemberRole;
}

/**
 * Carrega universo + vínculo do usuário. Se o universo não existe OU o usuário não é membro,
 * a resposta é a mesma ('not-found'), para não revelar a existência de universos alheios.
 */
export async function loadAccess(tx: Tx, universeId: string, uid: string): Promise<Access> {
  const [universe, member] = await Promise.all([
    tx.get(paths.universe(universeId)),
    tx.get(paths.member(universeId, uid)),
  ]);
  if (!universe || !member) throw new DomainError('not-found', 'Universo não encontrado.');
  const m = member as unknown as MemberDoc;
  return { universe: universe as unknown as UniverseDoc, member: m, role: m.role };
}

export function requirePermission(access: Access, action: UniverseAction): void {
  if (!can(access.role, action)) {
    throw new DomainError('permission-denied', 'Você não tem permissão para esta ação.');
  }
}

export function requireActive(universe: UniverseDoc): void {
  if (universe.status !== 'active') {
    throw new DomainError('failed-precondition', 'Este universo está arquivado.');
  }
}

export function requireShared(universe: UniverseDoc): void {
  if (universe.mode !== 'shared') {
    throw new DomainError(
      'failed-precondition',
      'Esta ação só existe em universos compartilhados.',
    );
  }
}
