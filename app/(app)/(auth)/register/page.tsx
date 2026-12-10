import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { ROUTES } from '@/config/routes';
import { RegisterForm } from '@/features/auth/components/register-form';

export const metadata: Metadata = { title: 'Criar conta' };

export default function RegisterPage() {
  return (
    <Card>
      <h1 className="text-2xl font-bold tracking-tight">Criar conta</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Comece sua carreira como treinador.</p>
      <RegisterForm />
      <p className="mt-6 text-center text-sm text-muted">
        Já tem conta?{' '}
        <Link href={ROUTES.login} className="font-medium text-emerald-400 hover:underline">
          Entrar
        </Link>
      </p>
    </Card>
  );
}
