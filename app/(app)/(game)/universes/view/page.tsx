import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { UniverseDetail } from '@/features/universes/components/universe-detail';

export const metadata: Metadata = { title: 'Universo' };

// useSearchParams exige Suspense com cacheComponents (ver node_modules/next/dist/docs).
export default function UniverseViewPage() {
  return (
    <Suspense fallback={<Spinner label="Carregando universo" />}>
      <UniverseDetail />
    </Suspense>
  );
}
