import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { ROUTES } from '@/config/routes';
import { LoginForm } from '@/features/auth/components/login-form';

export const metadata: Metadata = { title: 'Entrar' };

export default function LoginPage() {
  return (
    <Card>
      <h1 className="text-2xl font-bold tracking-tight">Entrar</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Acesse sua conta de treinador.</p>
      <LoginForm />
      <p className="mt-6 text-center text-sm text-muted">
        Ainda não tem conta?{' '}
        <Link href={ROUTES.register} className="font-medium text-emerald-400 hover:underline">
          Criar conta
        </Link>
      </p>
    </Card>
  );
}
