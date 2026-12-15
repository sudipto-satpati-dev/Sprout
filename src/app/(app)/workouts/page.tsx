import type { Metadata } from 'next';
import { EmptyState } from '@/components/shared/empty-state';

export const metadata: Metadata = {
  title: 'Workouts',
};

export default function WorkoutsPage() {
  return (
    <EmptyState
      title="No workouts logged yet"
      description="Exercise templates, inline previous performance, rest timers, and PR celebrations arrive in Phase 6."
      imageSrc="/empty-states/no-workouts-yet.png"
      imageAlt="Resting dumbbell illustration"
      phaseLabel="Phase 6"
    />
  );
}
