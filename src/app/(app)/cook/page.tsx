import type { Metadata } from 'next';
import { EmptyState } from '@/components/shared/empty-state';

export const metadata: Metadata = {
  title: 'Cook',
};

export default function CookPage() {
  return (
    <EmptyState
      title="Your pantry is empty"
      description="Add ingredients you already have and get macro-verified recipe ideas tailored to your day in Phase 7."
      imageSrc="/empty-states/empty-pantry.png"
      imageAlt="Empty pantry shelf illustration"
      phaseLabel="Phase 7"
    />
  );
}
