import type { Metadata } from 'next';
import { CreateUniverseForm } from '@/features/universes/components/create-universe-form';

export const metadata: Metadata = { title: 'Criar universo' };

export default function NewUniversePage() {
  return <CreateUniverseForm />;
}
