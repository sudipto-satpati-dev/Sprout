import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BottomNav } from '@/components/shared/bottom-nav';
import { QuickAddFab } from '@/components/shared/quick-add-fab';
import { TopBar } from '@/components/shared/top-bar';

let mockPathname = '/today';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({
    resolvedTheme: 'light',
    setTheme: vi.fn(),
  }),
}));

vi.mock('@/features/notifications/queries', () => ({
  notificationQueryKeys: {
    unreadCount: (userId: string) => ['notifications', 'unread', userId],
  },
  getUnreadNotificationsCountClient: vi.fn().mockResolvedValue(0),
}));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('Navigation shell (TopBar profile avatar & BottomNav More menu)', () => {
  it('renders profile avatar initials in TopBar upper-right linking to /me', () => {
    mockPathname = '/today';
    renderWithQuery(
      <TopBar
        userId="u1"
        username="arjun_fit"
        displayName="Arjun Kapoor"
        avatarUrl={null}
      />,
    );

    const profileLink = screen.getByRole('link', {
      name: 'Open profile (Arjun Kapoor)',
    });
    expect(profileLink).toHaveAttribute('href', '/me');
    expect(profileLink).toHaveTextContent('AK');
  });

  it('renders avatar image in TopBar when avatarUrl is provided and marks /me active', () => {
    mockPathname = '/me';
    renderWithQuery(
      <TopBar
        userId="u1"
        username="priya"
        displayName="Priya Sharma"
        avatarUrl="https://example.com/avatar.jpg"
      />,
    );

    const profileLink = screen.getByRole('link', {
      name: 'Open profile (Priya Sharma)',
    });
    expect(profileLink).toHaveAttribute('aria-current', 'page');
    const img = screen.getByAltText('Priya Sharma');
    expect(img).toHaveAttribute('src', 'https://example.com/avatar.jpg');
  });

  it('replaces Me tab in BottomNav with More hamburger menu and opens expandable options', () => {
    mockPathname = '/today';
    render(<BottomNav isAdmin />);

    const todayLink = screen.getByRole('link', { name: 'Today' });
    expect(todayLink).toHaveAttribute('href', '/today');
    expect(todayLink).toHaveAttribute('aria-current', 'page');
    expect(todayLink.className).toContain('glass-nav-pill-active');
    expect(screen.getByRole('link', { name: 'Food' })).toHaveAttribute('href', '/food');
    expect(screen.getByRole('link', { name: 'Workouts' })).toHaveAttribute(
      'href',
      '/workouts',
    );
    expect(screen.getByRole('link', { name: 'Cook' })).toHaveAttribute('href', '/cook');
    expect(screen.queryByRole('link', { name: 'Me' })).not.toBeInTheDocument();

    const moreButton = screen.getByRole('button', { name: 'Open more menu' });
    expect(moreButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(moreButton);

    expect(screen.getByRole('dialog', { name: 'More pages menu' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Weight & Body/i })).toHaveAttribute(
      'href',
      '/body',
    );
    expect(screen.getByRole('link', { name: /Habits/i })).toHaveAttribute(
      'href',
      '/habits',
    );
    expect(screen.getByRole('link', { name: /Groups/i })).toHaveAttribute(
      'href',
      '/groups',
    );
    expect(screen.getByRole('link', { name: /Weekly Review/i })).toHaveAttribute(
      'href',
      '/review',
    );

    const accordionBtn = screen.getByRole('button', { name: /Settings & tools/i });
    expect(accordionBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(accordionBtn);
    expect(accordionBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Admin food review' })).toHaveAttribute(
      'href',
      '/admin',
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('dialog', { name: 'More pages menu' }),
    ).not.toBeInTheDocument();
  });

  it('opens and closes QuickAddFab with animated menu drawer on /today and /food', () => {
    mockPathname = '/food';
    renderWithQuery(<QuickAddFab userContext={null} />);

    const fab = screen.getByRole('button', { name: 'Open quick add menu' });
    expect(fab).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(fab);
    expect(screen.getByRole('dialog', { name: 'Quick add menu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log food' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add water' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('dialog', { name: 'Quick add menu' }),
    ).not.toBeInTheDocument();
  });
});
