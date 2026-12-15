import type { Metadata } from 'next';
import { EmptyState } from '@/components/shared/empty-state';

export const metadata: Metadata = {
  title: 'Food',
};

export default function FoodPage() {
  return (
    <EmptyState
      title="No meals logged yet"
      description="Fast natural-language food logging and database-backed macro tracking arrive in Phases 2–3."
      imageSrc="/empty-states/no-meals-logged.png"
      imageAlt="Empty plate waiting for your first meal"
      phaseLabel="Phases 2–3"
    />
  );
}
