import { AppHeader } from '@/components/layout/app-header';
import { Container } from '@/components/layout/container';
import { ButtonLink } from '@/components/ui/button-link';
import { ROUTES } from '@/config/routes';
import { siteConfig } from '@/config/site';

export default function HomePage() {
  return (
    <>
      <AppHeader />
      <main className="flex flex-1 items-center">
        <Container className="py-16">
          <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
            {siteConfig.name}
          </h1>
          <p className="mt-4 max-w-xl text-lg text-muted">{siteConfig.description}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href={ROUTES.login}>Entrar</ButtonLink>
            <ButtonLink href={ROUTES.register} variant="secondary">
              Criar conta
            </ButtonLink>
          </div>
        </Container>
      </main>
    </>
  );
}
