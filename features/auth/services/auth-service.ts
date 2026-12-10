import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase/client';
import type { AuthUser, RegisterInput } from '../types';

function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    emailVerified: user.emailVerified,
  };
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  const credential = await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
  return toAuthUser(credential.user);
}

/**
 * O Firebase dispara `onAuthStateChanged` assim que a conta é criada, ANTES de o nome ser
 * gravado por `updateProfile`, e `updateProfile` não dispara o listener novamente. Sem este
 * aviso interno, a interface ficaria com `displayName: null` até o usuário recarregar a página.
 */
const profileListeners = new Set<(user: AuthUser) => void>();

export async function registerWithEmail({
  displayName,
  email,
  password,
}: RegisterInput): Promise<AuthUser> {
  const credential = await createUserWithEmailAndPassword(getFirebaseAuth(), email, password);
  await updateProfile(credential.user, { displayName });
  // Falha no envio não pode impedir o cadastro: o usuário pode pedir o reenvio depois.
  await sendEmailVerification(credential.user).catch(() => undefined);
  const user = toAuthUser(credential.user);
  profileListeners.forEach((listener) => listener(user));
  return user;
}

/** Reenvia o e-mail de verificação para o usuário logado. */
export async function resendVerificationEmail(): Promise<void> {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('Nenhum usuário autenticado.');
  await sendEmailVerification(user);
}

/**
 * Recarrega o usuário (para ler `emailVerified`) e renova o token de ID: as regras do Firestore
 * e as funções leem `email_verified` do TOKEN, que só muda após renovar.
 */
export async function refreshCurrentUser(): Promise<AuthUser | null> {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;
  await reload(user);
  await user.getIdToken(true);
  const fresh = toAuthUser(user);
  profileListeners.forEach((listener) => listener(fresh));
  return fresh;
}

export async function signOutUser(): Promise<void> {
  await signOut(getFirebaseAuth());
}

export function subscribeToAuthState(
  onUser: (user: AuthUser | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const onProfileUpdated = (user: AuthUser) => onUser(user);
  profileListeners.add(onProfileUpdated);

  const unsubscribeFirebase = onAuthStateChanged(
    getFirebaseAuth(),
    (user) => onUser(user ? toAuthUser(user) : null),
    onError,
  );

  return () => {
    profileListeners.delete(onProfileUpdated);
    unsubscribeFirebase();
  };
}
