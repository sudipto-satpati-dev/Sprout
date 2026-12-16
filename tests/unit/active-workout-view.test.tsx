import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ActiveWorkoutView } from '@/features/workouts/components/active-workout-view';
import type { WorkoutsOverviewData } from '@/features/workouts/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('ActiveWorkoutView StrictMode initialization & exercise picker', () => {
  it('renders empty workout content and adds selected exercises via bottom CTA', async () => {
    window.localStorage.clear();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const initialData: WorkoutsOverviewData = {
      exercises: [
        {
          id: '00000000-0000-4000-8000-000000000010',
          name: 'Barbell Bench Press',
          primary_muscle: 'chest',
          secondary_muscles: ['shoulders', 'triceps'],
          equipment: 'barbell',
          is_cardio: false,
          met: 5.0,
          instructions: null,
          created_by: null,
          created_at: '2026-12-16T00:00:00.000Z',
        },
      ],
      templates: [],
      sessions: [],
      previousByExerciseId: {},
      bodyWeightKg: 72,
      weeklyWorkoutGoal: 4,
    };

    render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <ActiveWorkoutView
            userId="user-1"
            todayIso="2026-12-16"
            unitSystem="metric"
            templateIdParam={null}
            freshParam={true}
            fallbackBodyWeightKg={72}
            initialData={initialData}
          />
        </QueryClientProvider>
      </StrictMode>,
    );

    await waitFor(() => {
      expect(screen.getByText('Add exercises to begin')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add exercise/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Add exercise' })).toBeInTheDocument();
    });

    const addCta = screen.getByRole('button', { name: 'Select exercises to add' });
    expect(addCta).toBeDisabled();

    fireEvent.click(screen.getByText('Barbell Bench Press'));

    const confirmBtn = screen.getByRole('button', { name: 'Add 1 exercise' });
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText('Barbell Bench Press')).toBeInTheDocument();
    });
  });
});
