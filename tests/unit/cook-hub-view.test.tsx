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
        verified: true,
        review_status: 'approved',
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
          pantryMatchRatio: 0.78,
          usesExpiringItem: true,
        },
        score: {
          score: 0.85,
          pantryMatch: 0.78,
          calorieFit: 1,
          proteinFit: 0.9,
          timeFit: 1,
          expiryBonus: 1,
        },
      },
      {
        id: 'r2',
        user_id: 'u1',
        title: 'AI Spinach Paneer Wrap',
        description: 'Quick AI idea.',
        cuisine: 'Indian',
        diet: 'vegetarian',
        servings: 2,
        prep_min: 5,
        cook_min: 10,
        difficulty: 'easy',
        ingredients: [{ name: 'Paneer', quantity: 150, unit: 'g', grams: 150 }],
        steps: [{ n: 1, text: 'Cook paneer.', timer_seconds: 120 }],
        tags: ['dinner'],
        kcal_per_serving: 320,
        protein_per_serving: 19,
        carbs_per_serving: 24,
        fat_per_serving: 16,
        source: 'ai',
        verified: false,
        review_status: 'pending_review',
        is_saved: true,
        is_favorite: false,
        pantry_match: {
          have: [
            {
              ingredient: { name: 'Paneer', quantity: 150, unit: 'g', grams: 150 },
              inPantry: true,
              pantryItemId: 'p1',
              matchedViaStaple: false,
              expiringSoon: true,
            },
          ],
          missing: [],
          haveCount: 1,
          totalCount: 1,
          pantryMatchRatio: 1,
          usesExpiringItem: true,
        },
        score: {
          score: 0.88,
          pantryMatch: 1,
          calorieFit: 0.9,
          proteinFit: 0.8,
          timeFit: 1,
          expiryBonus: 1,
        },
      },
      {
        id: 'r3',
        user_id: null,
        title: 'Chickpea & Spinach Bowl',
        description: 'Library bowl.',
        cuisine: 'Mediterranean',
        diet: 'vegan',
        servings: 2,
        prep_min: 8,
        cook_min: 10,
        difficulty: 'easy',
        ingredients: [{ name: 'Chickpeas', quantity: 200, unit: 'g', grams: 200 }],
        steps: [{ n: 1, text: 'Toss chickpeas.', timer_seconds: null }],
        tags: ['lunch'],
        kcal_per_serving: 340,
        protein_per_serving: 15,
        carbs_per_serving: 40,
        fat_per_serving: 10,
        source: 'curated',
        verified: true,
        review_status: 'approved',
        is_saved: false,
        is_favorite: false,
        pantry_match: {
          have: [],
          missing: [
            {
              ingredient: { name: 'Chickpeas', quantity: 200, unit: 'g', grams: 200 },
              inPantry: false,
              pantryItemId: null,
              matchedViaStaple: false,
              expiringSoon: false,
            },
          ],
          haveCount: 0,
          totalCount: 1,
          pantryMatchRatio: 0,
          usesExpiringItem: false,
        },
        score: {
          score: 0.35,
          pantryMatch: 0,
          calorieFit: 0.9,
          proteinFit: 0.7,
          timeFit: 1,
          expiryBonus: 0,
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

  it('renders separated library, AI, and other sections with differentiator badges and switches to Pantry tab', () => {
    renderHub();

    expect(screen.getByText('What can I cook?')).toBeInTheDocument();
    expect(screen.getByText('Recommended from library')).toBeInTheDocument();
    expect(screen.getByText('AI-curated for your pantry')).toBeInTheDocument();
    expect(screen.getByText('More from recipe library')).toBeInTheDocument();
    expect(screen.getByText('Paneer Bhurji with Toast')).toBeInTheDocument();
    expect(screen.getByText('Library · 78%')).toBeInTheDocument();
    expect(screen.getByText('AI Spinach Paneer Wrap')).toBeInTheDocument();
    expect(screen.getByText('Pending library review')).toBeInTheDocument();
    expect(screen.getByText('Chickpea & Spinach Bowl')).toBeInTheDocument();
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
