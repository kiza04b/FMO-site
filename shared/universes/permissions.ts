import type { MemberRole } from './types.js';

/**
 * Matriz de permissões do módulo. Fonte única: o servidor a usa para autorizar e a interface
 * para decidir o que mostrar. A interface NUNCA é a barreira de segurança; o servidor sempre
 * reavalia.
 */
export type UniverseAction =
  | 'universe.update'
  | 'universe.archive'
  | 'universe.delete'
  | 'universe.setMaxMembers'
  | 'invite.create'
  | 'invite.createAdmin'
  | 'invite.revoke'
  | 'invite.list'
  | 'member.remove'
  | 'member.setRole'
  | 'ownership.transfer'
  | 'club.assign'
  | 'club.release'
  | 'club.claim';

const MATRIX: Record<UniverseAction, readonly MemberRole[]> = {
  'universe.update': ['owner', 'admin'],
  'universe.archive': ['owner'],
  'universe.delete': ['owner'],
  'universe.setMaxMembers': ['owner'],
  'invite.create': ['owner', 'admin'],
  // Só o proprietário convida administradores (impede escalada lateral).
  'invite.createAdmin': ['owner'],
  'invite.revoke': ['owner', 'admin'],
  'invite.list': ['owner', 'admin'],
  'member.remove': ['owner', 'admin'],
  'member.setRole': ['owner'],
  'ownership.transfer': ['owner'],
  'club.assign': ['owner', 'admin'],
  'club.release': ['owner', 'admin'],
  // Treinador só assume clube se o universo permitir (regra extra no domínio).
  'club.claim': ['owner', 'admin', 'manager'],
};

export function can(role: MemberRole | null | undefined, action: UniverseAction): boolean {
  if (!role) return false;
  return MATRIX[action].includes(role);
}

/**
 * Quem pode remover quem. Ninguém remove o proprietário; administrador só remove treinador;
 * proprietário remove administrador e treinador.
 */
export function canRemoveMember(actor: MemberRole, target: MemberRole): boolean {
  if (!can(actor, 'member.remove')) return false;
  if (target === 'owner') return false;
  if (actor === 'admin') return target === 'manager';
  return true;
}

/** Papéis que um convite pode conceder. Proprietário nunca é concedido por convite. */
export function canInviteAs(actor: MemberRole, invitedRole: MemberRole): boolean {
  if (invitedRole === 'owner') return false;
  if (invitedRole === 'admin') return can(actor, 'invite.createAdmin');
  return can(actor, 'invite.create');
}
