import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GroupDetailView } from '@/features/groups/components/group-detail-view';
import { GroupMembersSheet } from '@/features/groups/components/group-members-sheet';
import { GroupSharingView } from '@/features/groups/components/group-sharing-view';
import { GroupsHomeView } from '@/features/groups/components/groups-home-view';
import type { GroupDetailData, GroupsHomeData } from '@/features/groups/types';
import { DEFAULT_SHARE_SETTINGS } from '@/lib/nutrition';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => {
    const channelMock = {
      on: () => channelMock,
      subscribe: () => channelMock,
    };
    return {
      channel: () => channelMock,
      removeChannel: vi.fn().mockResolvedValue('ok'),
    };
  },
}));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('Phase 8 Groups UI components', () => {
  it('switches between Groups and Friends tabs in GroupsHomeView and hides null streaks', () => {
    const homeData: GroupsHomeData = {
      groups: [
        {
          id: 'g1',
          name: 'Morning Warriors',
          description: 'Early risers',
          icon: 'run',
          ownerId: 'u1',
          inviteCode: 'WARR1234',
          myRole: 'owner',
          myShareSettings: DEFAULT_SHARE_SETTINGS,
          memberCount: 2,
          myRank: 1,
          membersPreview: [
            {
              userId: 'u1',
              username: 'arjun',
              displayName: 'Arjun',
              avatarUrl: null,
              role: 'owner',
            },
            {
              userId: 'u2',
              username: 'priya',
              displayName: 'Priya',
              avatarUrl: null,
              role: 'member',
            },
          ],
          activeChallenge: {
            id: 'c1',
            title: '5 Workouts This Week',
            metric: 'workouts',
            target: 5,
            groupTotal: 3,
            startsOn: '2026-12-14',
            endsOn: '2026-12-20',
          },
        },
      ],
      friends: [
        {
          friendshipId: 'f1',
          friendId: 'u2',
          username: 'priya',
          displayName: 'Priya',
          avatarUrl: null,
          status: 'accepted',
          direction: 'incoming',
          streak: null, // private / not shared
          createdAt: '2026-12-15T08:00:00.000Z',
        },
        {
          friendshipId: 'f2',
          friendId: 'u3',
          username: 'maya',
          displayName: 'Maya',
          avatarUrl: null,
          status: 'pending',
          direction: 'incoming',
          streak: null,
          createdAt: '2026-12-16T08:00:00.000Z',
        },
      ],
    };

    renderWithQuery(
      <GroupsHomeView
        userId="u1"
        todayIso="2026-12-16"
        initialData={homeData}
      />,
    );

    expect(screen.getByText('Morning Warriors')).toBeInTheDocument();
    expect(screen.getByText("You're #1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Friends/i }));

    expect(screen.getByText('Priya')).toBeInTheDocument();
    expect(screen.getByText('1 pending request')).toBeInTheDocument();
    // Friend with null streak must not show a streak label
    expect(screen.queryByText(/d streak/i)).not.toBeInTheDocument();
  });

  it('renders only shared metrics in GroupDetailView leaderboard and opens Cheer chips on Feed', () => {
    const detailData: GroupDetailData = {
      group: {
        id: 'g1',
        name: 'Morning Warriors',
        description: null,
        icon: 'run',
        ownerId: 'u1',
        inviteCode: 'WARR1234',
        myRole: 'owner',
        myShareSettings: DEFAULT_SHARE_SETTINGS,
      },
      weekStartIso: '2026-12-14',
      weekEndIso: '2026-12-20',
      members: [
        {
          userId: 'u1',
          username: 'arjun',
          displayName: 'Arjun',
          avatarUrl: null,
          role: 'owner',
        },
        {
          userId: 'u2',
          username: 'priya',
          displayName: 'Priya',
          avatarUrl: null,
          role: 'member',
        },
      ],
      leaderboard: [
        {
          userId: 'u2',
          username: 'priya',
          displayName: 'Priya',
          avatarUrl: null,
          role: 'member',
          shareSettings: {
            ...DEFAULT_SHARE_SETTINGS,
            workouts: false,
            habits: true,
          },
          score: 45,
          workouts: null, // private!
          habitPct: 90,
          waterDays: null,
          loggingDays: null,
          streak: 7,
          homeMeals: null,
        },
        {
          userId: 'u1',
          username: 'arjun',
          displayName: 'Arjun',
          avatarUrl: null,
          role: 'owner',
          shareSettings: DEFAULT_SHARE_SETTINGS,
          score: 30,
          workouts: 3,
          habitPct: null,
          waterDays: null,
          loggingDays: null,
          streak: null,
          homeMeals: null,
        },
      ],
      challenges: [
        {
          id: 'c1',
          groupId: 'g1',
          title: '5 Workouts This Week',
          metric: 'workouts',
          target: 5,
          startsOn: '2026-12-14',
          endsOn: '2026-12-20',
          createdBy: 'u1',
          myProgress: 3,
          groupTotal: 3,
          sharingMemberCount: 1,
        },
      ],
      feed: [
        {
          id: 'ev1',
          userId: 'u2',
          username: 'priya',
          displayName: 'Priya',
          avatarUrl: null,
          type: 'streak_milestone',
          payload: { days: 7 },
          visibilityKey: 'streaks',
          createdAt: '2026-12-16T07:30:00.000Z',
          reactions: [
            { emoji: '🔥', count: 2, reactedByMe: false, myReactionId: null },
            { emoji: '👏', count: 1, reactedByMe: false, myReactionId: null },
          ],
          cheers: [],
        },
      ],
    };

    renderWithQuery(
      <GroupDetailView
        groupId="g1"
        userId="u1"
        todayIso="2026-12-16"
        initialData={detailData}
      />,
    );

    expect(screen.getAllByText('45 pts')).toHaveLength(2);
    expect(screen.getByText('90%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Feed' }));
    expect(screen.getByText('Priya reached a 7-day streak')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cheer' }));
    expect(screen.getByText('Great job!')).toBeInTheDocument();
    expect(screen.getByText('Keep going!')).toBeInTheDocument();
  });

  it('toggles sharing switches in GroupSharingView', () => {
    renderWithQuery(
      <GroupSharingView
        groupId="g1"
        groupName="Morning Warriors"
        userId="u1"
        initialSettings={DEFAULT_SHARE_SETTINGS}
      />,
    );

    const weightSwitch = screen.getByRole('switch', { name: 'Share Weight' });
    const workoutsSwitch = screen.getByRole('switch', { name: 'Share Workouts' });

    expect(weightSwitch).toHaveAttribute('aria-checked', 'false');
    expect(workoutsSwitch).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(weightSwitch);
    expect(weightSwitch).toHaveAttribute('aria-checked', 'true');
  });

  it('copies invite code and share link via fallback when navigator.clipboard is unavailable', async () => {
    const execMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      value: execMock,
      configurable: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });

    renderWithQuery(
      <GroupMembersSheet
        open
        groupId="g1"
        groupName="Morning Warriors"
        inviteCode="WARR1234"
        currentUserId="u1"
        myRole="owner"
        members={[
          {
            userId: 'u1',
            username: 'arjun',
            displayName: 'Arjun',
            avatarUrl: null,
            role: 'owner',
          },
        ]}
        onClose={vi.fn()}
        onMembersChanged={vi.fn()}
        onLeftOrDeleted={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(screen.getByText('Copied')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Share invite link' }));
    await waitFor(() => {
      expect(screen.getByText('Link copied!')).toBeInTheDocument();
    });
    expect(execMock).toHaveBeenCalledWith('copy');
  });
});
