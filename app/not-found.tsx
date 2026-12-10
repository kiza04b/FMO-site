import { AppHeader } from '@/components/layout/app-header';
import { Container } from '@/components/layout/container';
import { ButtonLink } from '@/components/ui/button-link';
import { ROUTES } from '@/config/routes';

export default function NotFound() {
  return (
    <>
      <AppHeader />
      <main className="flex flex-1 items-center">
        <Container className="py-16">
          <h1 className="text-3xl font-bold tracking-tight">Página não encontrada</h1>
          <p className="mt-2 text-muted">O endereço que você acessou não existe.</p>
          <ButtonLink href={ROUTES.home} className="mt-6">
            Voltar ao início
          </ButtonLink>
        </Container>
      </main>
    </>
  );
}
