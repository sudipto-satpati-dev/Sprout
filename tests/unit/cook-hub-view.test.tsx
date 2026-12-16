import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CookHubView } from '@/features/cook/components/cook-hub-view';
import type { CookOverviewData } from '@/features/cook/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('CookHubView', () => {
  const overview: CookOverviewData = {
    pantryItems: [
      {
        id: 'p1',
        user_id: 'u1',
        food_id: null,
        name: 'Paneer',
        quantity: 200,
        unit: 'g',
        grams: 200,
        category: 'Dairy',
        expires_on: '2026-12-17',
        expiry_status: 'expiring_soon',
        is_staple: false,
        updated_at: '2026-12-16T00:00:00.000Z',
      },
      {
        id: 'p2',
        user_id: 'u1',
        food_id: null,
        name: 'Olive oil',
        quantity: 250,
        unit: 'ml',
        grams: 250,
        category: 'Spices & Oils',
        expires_on: null,
        expiry_status: 'none',
        is_staple: true,
        updated_at: '2026-12-16T00:00:00.000Z',
      },
    ],
    recipes: [
      {
        id: 'r1',
        user_id: null,
        title: 'Paneer Bhurji with Toast',
        description: 'Spiced scrambled paneer.',
        cuisine: 'Indian',
        diet: 'vegetarian',
        servings: 2,
        prep_min: 5,
        cook_min: 10,
        difficulty: 'easy',
        ingredients: [
          { name: 'Paneer', quantity: 200, unit: 'g', grams: 200 },
          { name: 'Tomato', quantity: 1, unit: 'piece', grams: 90 },
        ],
        steps: [{ n: 1, text: 'Cook paneer with tomato.', timer_seconds: 180 }],
        tags: ['breakfast', 'high_protein'],
        kcal_per_serving: 410,
        protein_per_serving: 23,
        carbs_per_serving: 30,
        fat_per_serving: 21,
        source: 'curated',
        is_saved: false,
        is_favorite: false,
        pantry_match: {
          have: [
            {
              ingredient: { name: 'Paneer', quantity: 200, unit: 'g', grams: 200 },
              inPantry: true,
              pantryItemId: 'p1',
              matchedViaStaple: false,
              expiringSoon: true,
            },
          ],
          missing: [
            {
              ingredient: { name: 'Tomato', quantity: 1, unit: 'piece', grams: 90 },
              inPantry: false,
              pantryItemId: null,
              matchedViaStaple: false,
              expiringSoon: false,
            },
          ],
          haveCount: 1,
          totalCount: 2,
          pantryMatchRatio: 0.69,
          usesExpiringItem: true,
        },
        score: {
          score: 0.85,
          pantryMatch: 0.69,
          calorieFit: 1,
          proteinFit: 0.9,
          timeFit: 1,
          expiryBonus: 1,
        },
      },
    ],
    favoriteRecipeIds: [],
    shoppingItems: [
      {
        id: 's1',
        user_id: 'u1',
        name: 'Tomato',
        quantity: 2,
        unit: 'piece',
        category: 'Vegetables',
        recipe_id: 'r1',
        recipe_title: 'Paneer Bhurji with Toast',
        is_checked: false,
        created_at: '2026-12-16T00:00:00.000Z',
      },
    ],
    homeCookingStats: {
      homeCookedMeals: 6,
      eatingOutMeals: 2,
      totalMeals: 8,
      homeCookedRatioPct: 75,
      cookingStreakDays: 4,
      estimatedMoneySaved: 60,
      homeCookedThisMonth: 6,
    },
    remainingKcal: 850,
    remainingProteinG: 50,
    eatingOutAvgCost: 10,
    diet: 'vegetarian',
    allergies: [],
    cuisines: ['Indian'],
  };

  function renderHub(hideCalories = false) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <CookHubView
          userId="u1"
          todayIso="2026-12-16"
          hideCalories={hideCalories}
          initialData={overview}
        />
      </QueryClientProvider>,
    );
  }

  it('renders suggestions, pantry match badge, home-cooking stats, and switches to Pantry tab', () => {
    renderHub();

    expect(screen.getByText('What can I cook?')).toBeInTheDocument();
    expect(screen.getByText('Paneer Bhurji with Toast')).toBeInTheDocument();
    expect(screen.getByText('Missing 1 (1/2)')).toBeInTheDocument();
    expect(screen.getByText('4 days cooking at home')).toBeInTheDocument();
    expect(screen.getByText(/75% home-cooked/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pantry' }));
    expect(screen.getByText('Paneer')).toBeInTheDocument();
    expect(screen.getByText('1d left')).toBeInTheDocument();
    expect(screen.getByText('Staple')).toBeInTheDocument();
  });

  it('respects hideCalories when displaying recipe summaries', () => {
    renderHub(true);
    expect(screen.queryByText(/410 kcal/)).not.toBeInTheDocument();
    expect(screen.getByText('23g protein')).toBeInTheDocument();
  });
});
