import { Alert } from '@/components/ui/alert';

export function FirebaseNotConfigured() {
  return (
    <Alert variant="info" className="mx-auto my-12 w-full max-w-xl">
      <p className="font-semibold">Firebase não configurado</p>
      <p className="mt-1">
        Copie <code className="font-mono">.env.example</code> para{' '}
        <code className="font-mono">.env.local</code>, preencha as variáveis{' '}
        <code className="font-mono">NEXT_PUBLIC_FIREBASE_*</code> com os dados do seu projeto e
        reinicie o servidor. Detalhes no README.
      </p>
    </Alert>
  );
}
