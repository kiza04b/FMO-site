import type { Metadata } from 'next';
import { JoinUniverse } from '@/features/universes/components/join-universe';

export const metadata: Metadata = { title: 'Entrar com convite' };

export default function JoinUniversePage() {
  return <JoinUniverse />;
}
