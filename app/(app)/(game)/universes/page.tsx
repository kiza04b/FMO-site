import type { Metadata } from 'next';
import { UniverseList } from '@/features/universes/components/universe-list';

export const metadata: Metadata = { title: 'Meus universos' };

export default function UniversesPage() {
  return <UniverseList />;
}
