import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../types';

type FakeUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  getIdToken: ReturnType<typeof vi.fn>;
};

const newUser = (): FakeUser => ({
  uid: 'u1',
  email: 'a@b.test',
  displayName: null,
  emailVerified: false,
  getIdToken: vi.fn(async () => 'token'),
});

const state = vi.hoisted(() => ({
  authListener: null as null | ((user: FakeUser | null) => void),
  unsubscribeFirebase: vi.fn(),
  createdUser: null as unknown as FakeUser,
  verifyFails: false as boolean,
  verifiedAfterReload: false as boolean,
}));

vi.mock('@/lib/firebase/client', () => ({
  getFirebaseAuth: () => ({ fake: 'auth', currentUser: state.createdUser }),
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, next: (user: FakeUser | null) => void) => {
    state.authListener = next;
    return state.unsubscribeFirebase;
  },
  createUserWithEmailAndPassword: vi.fn(async () => ({ user: state.createdUser })),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  sendEmailVerification: vi.fn(async () => {
    if (state.verifyFails) throw new Error('falha de rede');
  }),
  reload: vi.fn(async (user: FakeUser) => {
    user.emailVerified = state.verifiedAfterReload;
  }),
  // Reproduz o SDK real: grava o nome no objeto do usuário e NÃO dispara onAuthStateChanged.
  updateProfile: vi.fn(async (user: FakeUser, profile: { displayName: string }) => {
    user.displayName = profile.displayName;
  }),
}));

const { registerWithEmail, subscribeToAuthState, refreshCurrentUser, resendVerificationEmail } =
  await import('./auth-service');
const authMock = await import('firebase/auth');

beforeEach(() => {
  state.createdUser = newUser();
  state.authListener = null;
  state.verifyFails = false;
  state.verifiedAfterReload = false;
});

describe('registerWithEmail + subscribeToAuthState', () => {
  it('entrega o usuário com o nome ao listener depois do updateProfile', async () => {
    const seen: Array<AuthUser | null> = [];
    subscribeToAuthState(
      (user) => seen.push(user),
      () => {},
    );

    // O Firebase notifica a criação da conta antes de o nome existir.
    state.authListener?.(state.createdUser);
    expect(seen.at(-1)?.displayName).toBeNull();

    await registerWithEmail({
      displayName: 'Mister Teste',
      email: 'a@b.test',
      password: 'x'.repeat(8),
    });

    expect(seen.at(-1)).toEqual({
      uid: 'u1',
      email: 'a@b.test',
      displayName: 'Mister Teste',
      emailVerified: false,
    });
  });

  it('para de notificar depois do unsubscribe e cancela a assinatura do Firebase', async () => {
    const onUser = vi.fn();
    const unsubscribe = subscribeToAuthState(onUser, () => {});
    unsubscribe();

    await registerWithEmail({ displayName: 'Fulano', email: 'a@b.test', password: 'x'.repeat(8) });

    expect(onUser).not.toHaveBeenCalled();
    expect(state.unsubscribeFirebase).toHaveBeenCalledTimes(1);
  });
});

describe('verificação de e-mail', () => {
  it('envia o e-mail de verificação ao cadastrar', async () => {
    await registerWithEmail({ displayName: 'Ana', email: 'a@b.test', password: 'x'.repeat(8) });
    expect(authMock.sendEmailVerification).toHaveBeenCalledWith(state.createdUser);
  });

  it('falha no envio não impede o cadastro', async () => {
    state.verifyFails = true;
    await expect(
      registerWithEmail({ displayName: 'Ana', email: 'a@b.test', password: 'x'.repeat(8) }),
    ).resolves.toMatchObject({ uid: 'u1', emailVerified: false });
  });

  it('refreshCurrentUser recarrega, renova o token e notifica com emailVerified atualizado', async () => {
    const seen: Array<AuthUser | null> = [];
    subscribeToAuthState(
      (u) => seen.push(u),
      () => {},
    );
    state.verifiedAfterReload = true;
    const fresh = await refreshCurrentUser();
    expect(state.createdUser.getIdToken).toHaveBeenCalledWith(true);
    expect(fresh?.emailVerified).toBe(true);
    expect(seen.at(-1)?.emailVerified).toBe(true);
  });

  it('resendVerificationEmail usa o usuário atual', async () => {
    await resendVerificationEmail();
    expect(authMock.sendEmailVerification).toHaveBeenCalledWith(state.createdUser);
  });
});
