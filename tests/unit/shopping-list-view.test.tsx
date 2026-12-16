import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ShoppingListView } from '@/features/cook/components/shopping-list-view';
import * as cookQueries from '@/features/cook/queries';
import type { ShoppingItemView } from '@/features/cook/types';

vi.mock('@/features/cook/queries', async () => {
  const actual = await vi.importActual<typeof import('@/features/cook/queries')>(
    '@/features/cook/queries',
  );
  return {
    ...actual,
    getShoppingListClient: vi.fn(),
    updateShoppingItemWithOffline: vi.fn().mockResolvedValue({ queued: false }),
  };
});

describe('ShoppingListView editing', () => {
  it('opens the edit sheet and updates item quantity, unit, and name', async () => {
    const initialItems: ShoppingItemView[] = [
      {
        id: '00000000-0000-4000-8000-000000000010',
        user_id: 'u1',
        name: 'Spinach',
        quantity: 200,
        unit: 'g',
        category: 'Vegetables',
        recipe_id: null,
        recipe_title: null,
        is_checked: false,
        created_at: '2026-12-16T00:00:00.000Z',
      },
    ];

    vi.mocked(cookQueries.getShoppingListClient).mockResolvedValue([
      {
        ...initialItems[0]!,
        name: 'Baby spinach',
        quantity: 350,
        unit: 'g',
      },
    ]);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ShoppingListView userId="u1" initialItems={initialItems} />
      </QueryClientProvider>,
    );

    expect(screen.getByText('Spinach')).toBeInTheDocument();
    expect(screen.getByText('200 g')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Spinach' }));

    const nameInput = screen.getByLabelText('Item name');
    const qtyInput = screen.getByLabelText('Quantity');

    fireEvent.change(nameInput, { target: { value: 'Baby spinach' } });
    fireEvent.change(qtyInput, { target: { value: '350' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(cookQueries.updateShoppingItemWithOffline).toHaveBeenCalledWith(
        'u1',
        expect.objectContaining({
          id: '00000000-0000-4000-8000-000000000010',
          name: 'Baby spinach',
          quantity: 350,
          unit: 'g',
          category: 'Vegetables',
        }),
      );
    });

    expect(await screen.findByText('Baby spinach')).toBeInTheDocument();
    expect(screen.getByText('350 g')).toBeInTheDocument();
  });
});
