import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { MeProfileHub } from '@/features/profile/components/me-profile-hub';
import type { Profile } from '@/types';

const pushMock = vi.fn();
const replaceMock = vi.fn();
const refreshMock = vi.fn();
const signOutMock = vi.fn(async () => ({ error: null }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
    refresh: refreshMock,
  }),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      signOut: signOutMock,
    },
  }),
}));

const sampleProfile: Profile = {
  id: 'user-1',
  username: 'alex',
  display_name: 'Alex Morgan',
  avatar_url: null,
  role: 'user',
  goal: 'maintain',
  sex: null,
  birth_date: null,
  height_cm: null,
  start_weight_kg: null,
  target_weight_kg: null,
  weekly_pace_kg: null,
  activity_level: null,
  calorie_target: 2000,
  protein_target_g: 140,
  carb_target_g: 220,
  fat_target_g: 65,
  water_target_ml: 2500,
  diet: null,
  allergies: null,
  cuisines: null,
  unit_system: 'metric',
  eating_out_avg_cost: null,
  hide_calories: false,
  theme: 'dark',
  timezone: 'UTC',
  onboarded: true,
  created_at: null,
};

describe('ConfirmDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render when closed', () => {
    render(
      <ConfirmDialog
        open={false}
        title="Delete item?"
        description="This cannot be undone."
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders dialog copy and triggers onConfirm and onClose', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Delete meal?"
        description="Remove this meal entry."
        confirmLabel="Remove"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Delete meal?' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('Remove this meal entry.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('disables buttons, shows loadingLabel, and ignores close while loading', () => {
    const onClose = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Log out of Sprout?"
        description="You can sign back in anytime."
        confirmLabel="Log out"
        loadingLabel="Logging out..."
        loading
        error="Temporary network error"
        onConfirm={vi.fn()}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Temporary network error');
    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    const confirmBtn = screen.getByRole('button', { name: 'Logging out...' });

    expect(cancelBtn).toBeDisabled();
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('dialog', { name: 'Log out of Sprout?' }));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('MeProfileHub logout confirmation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requires confirmation before signing out', async () => {
    render(<MeProfileHub profile={sampleProfile} />);

    fireEvent.click(screen.getByRole('button', { name: /Log out/i }));
    expect(signOutMock).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog', { name: 'Log out of Sprout?' });
    expect(dialog).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      screen.queryByRole('dialog', { name: 'Log out of Sprout?' }),
    ).not.toBeInTheDocument();
    expect(signOutMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Log out/i }));
    const confirmDialog = screen.getByRole('dialog', {
      name: 'Log out of Sprout?',
    });
    fireEvent.click(
      within(confirmDialog).getByRole('button', { name: 'Log out' }),
    );

    await waitFor(() => {
      expect(signOutMock).toHaveBeenCalledTimes(1);
      expect(replaceMock).toHaveBeenCalledWith('/login');
    });
  });
});
