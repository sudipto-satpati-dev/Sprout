import 'server-only';

import {
  buildGroupFeedItems,
  normalizeChallengeRows,
  normalizeFriendRows,
  normalizeGroupIcon,
  normalizeLeaderboardRows,
} from '@/features/groups/normalizers';
import type {
  GroupCardItem,
  GroupDetailData,
  GroupsHomeData,
  GroupSummaryMember,
  InvitePreviewData,
} from '@/features/groups/types';
import {
  getWeekDates,
  normalizeShareSettings,
  type ShareSettings,
} from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/server';
import type { Reaction } from '@/types';

export async function getGroupsHomeServer(
  userId: string,
  todayIso: string,
): Promise<GroupsHomeData> {
  const supabase = await createClient();
  const weekDates = getWeekDates(todayIso);
  const weekStartIso = weekDates[0] ?? todayIso;

  const [membershipsRes, friendsRes] = await Promise.all([
    supabase
      .from('group_members')
      .select('group_id, role, share_settings, joined_at')
      .eq('user_id', userId)
      .order('joined_at', { ascending: false }),
    supabase.rpc('friends_summary'),
  ]);

  const memberships = membershipsRes.data ?? [];
  const groupIds = memberships.map((m) => m.group_id);

  let groupCards: GroupCardItem[] = [];
  if (groupIds.length > 0) {
    const [groupsRes, allMembersRes] = await Promise.all([
      supabase
        .from('groups')
        .select('id, name, description, icon, owner_id, invite_code, created_at')
        .in('id', groupIds)
        .order('created_at', { ascending: false }),
      supabase
        .from('group_members')
        .select('group_id, user_id, role')
        .in('group_id', groupIds),
    ]);

    const memberUserIds = Array.from(
      new Set((allMembersRes.data ?? []).map((m) => m.user_id)),
    );
    const profilesRes =
      memberUserIds.length > 0
        ? await supabase
            .from('public_profiles')
            .select('id, username, display_name, avatar_url')
            .in('id', memberUserIds)
        : { data: [] };

    const profileMap = new Map<
      string,
      { username: string; displayName: string | null; avatarUrl: string | null }
    >();
    for (const p of profilesRes.data ?? []) {
      if (!p.id) continue;
      profileMap.set(p.id, {
        username: p.username ?? 'user',
        displayName: p.display_name,
        avatarUrl: p.avatar_url,
      });
    }

    const membershipMap = new Map(memberships.map((m) => [m.group_id, m]));

    const perGroupExtra = await Promise.all(
      (groupsRes.data ?? []).map(async (g) => {
        const [lbRes, chalRes] = await Promise.all([
          supabase.rpc('group_leaderboard', {
            p_group: g.id,
            p_week_start: weekStartIso,
          }),
          supabase.rpc('group_challenges_progress', {
            p_group: g.id,
          }),
        ]);
        const leaderboard = normalizeLeaderboardRows(
          (lbRes.data ?? []) as Record<string, unknown>[],
        );
        const myRankIndex = leaderboard.findIndex((entry) => entry.userId === userId);
        const challenges = normalizeChallengeRows(
          (chalRes.data ?? []) as Record<string, unknown>[],
        );
        const activeChallenge =
          challenges.find((c) => c.endsOn >= todayIso) ?? challenges[0] ?? null;

        return {
          groupId: g.id,
          myRank: myRankIndex >= 0 ? myRankIndex + 1 : null,
          activeChallenge,
        };
      }),
    );

    const extraByGroupId = new Map(perGroupExtra.map((x) => [x.groupId, x]));

    groupCards = (groupsRes.data ?? []).map((g) => {
      const myMembership = membershipMap.get(g.id);
      const members = (allMembersRes.data ?? [])
        .filter((m) => m.group_id === g.id)
        .map<GroupSummaryMember>((m) => {
          const prof = profileMap.get(m.user_id);
          return {
            userId: m.user_id,
            username: prof?.username ?? 'user',
            displayName: prof?.displayName ?? null,
            avatarUrl: prof?.avatarUrl ?? null,
            role: m.role,
          };
        });
      const extra = extraByGroupId.get(g.id);
      const ac = extra?.activeChallenge ?? null;

      return {
        id: g.id,
        name: g.name,
        description: g.description,
        icon: normalizeGroupIcon(g.icon),
        ownerId: g.owner_id,
        inviteCode: g.invite_code,
        myRole: myMembership?.role ?? 'member',
        myShareSettings: normalizeShareSettings(myMembership?.share_settings),
        memberCount: members.length,
        myRank: extra?.myRank ?? null,
        membersPreview: members.slice(0, 4),
        activeChallenge: ac
          ? {
              id: ac.id,
              title: ac.title,
              metric: ac.metric,
              target: ac.target,
              groupTotal: ac.groupTotal,
              startsOn: ac.startsOn,
              endsOn: ac.endsOn,
            }
          : null,
      };
    });
  }

  const friends = normalizeFriendRows(
    (friendsRes.data ?? []) as Record<string, unknown>[],
  );

  return {
    groups: groupCards,
    friends,
  };
}

export async function getGroupDetailServer(
  groupId: string,
  userId: string,
  todayIso: string,
): Promise<GroupDetailData | null> {
  const supabase = await createClient();
  const weekDates = getWeekDates(todayIso);
  const weekStartIso = weekDates[0] ?? todayIso;
  const weekEndIso = weekDates[6] ?? todayIso;

  const [groupRes, membershipRes] = await Promise.all([
    supabase
      .from('groups')
      .select('id, name, description, icon, owner_id, invite_code')
      .eq('id', groupId)
      .maybeSingle(),
    supabase
      .from('group_members')
      .select('role, share_settings')
      .eq('group_id', groupId)
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (!groupRes.data || !membershipRes.data) {
    return null;
  }

  const [membersRes, lbRes, chalRes, feedRes, reactionsRes] = await Promise.all([
    supabase
      .from('group_members')
      .select('user_id, role')
      .eq('group_id', groupId)
      .order('joined_at', { ascending: true }),
    supabase.rpc('group_leaderboard', {
      p_group: groupId,
      p_week_start: weekStartIso,
    }),
    supabase.rpc('group_challenges_progress', {
      p_group: groupId,
    }),
    supabase.rpc('group_feed', {
      p_group: groupId,
      p_limit: 40,
    }),
    supabase
      .from('reactions')
      .select('*')
      .eq('group_id', groupId)
      .order('created_at', { ascending: true }),
  ]);

  const memberIds = (membersRes.data ?? []).map((m) => m.user_id);
  const profilesRes =
    memberIds.length > 0
      ? await supabase
          .from('public_profiles')
          .select('id, username, display_name, avatar_url')
          .in('id', memberIds)
      : { data: [] };

  const profileMap = new Map<
    string,
    { username: string; displayName: string | null; avatarUrl: string | null }
  >();
  for (const p of profilesRes.data ?? []) {
    if (!p.id) continue;
    profileMap.set(p.id, {
      username: p.username ?? 'user',
      displayName: p.display_name,
      avatarUrl: p.avatar_url,
    });
  }

  const members: GroupSummaryMember[] = (membersRes.data ?? []).map((m) => {
    const prof = profileMap.get(m.user_id);
    return {
      userId: m.user_id,
      username: prof?.username ?? 'user',
      displayName: prof?.displayName ?? null,
      avatarUrl: prof?.avatarUrl ?? null,
      role: m.role,
    };
  });

  const memberNamesById = new Map<string, string>(
    members.map((m) => [m.userId, m.displayName?.trim() || `@${m.username}`]),
  );

  const leaderboard = normalizeLeaderboardRows(
    (lbRes.data ?? []) as Record<string, unknown>[],
  );
  const challenges = normalizeChallengeRows(
    (chalRes.data ?? []) as Record<string, unknown>[],
  );
  const feed = buildGroupFeedItems(
    (feedRes.data ?? []) as Record<string, unknown>[],
    (reactionsRes.data ?? []) as Reaction[],
    userId,
    memberNamesById,
  );

  return {
    group: {
      id: groupRes.data.id,
      name: groupRes.data.name,
      description: groupRes.data.description,
      icon: normalizeGroupIcon(groupRes.data.icon),
      ownerId: groupRes.data.owner_id,
      inviteCode: groupRes.data.invite_code,
      myRole: membershipRes.data.role,
      myShareSettings: normalizeShareSettings(membershipRes.data.share_settings),
    },
    weekStartIso,
    weekEndIso,
    members,
    leaderboard,
    challenges,
    feed,
  };
}

export async function getGroupSharingServer(
  groupId: string,
  userId: string,
): Promise<{
  groupId: string;
  groupName: string;
  shareSettings: ShareSettings;
} | null> {
  const supabase = await createClient();
  const [groupRes, memberRes] = await Promise.all([
    supabase.from('groups').select('id, name').eq('id', groupId).maybeSingle(),
    supabase
      .from('group_members')
      .select('share_settings')
      .eq('group_id', groupId)
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (!groupRes.data || !memberRes.data) {
    return null;
  }

  return {
    groupId: groupRes.data.id,
    groupName: groupRes.data.name,
    shareSettings: normalizeShareSettings(memberRes.data.share_settings),
  };
}

export async function getUserGroupSharingListServer(userId: string): Promise<
  {
    groupId: string;
    groupName: string;
    icon: string;
    shareSettings: ShareSettings;
  }[]
> {
  const supabase = await createClient();
  const { data: memberships } = await supabase
    .from('group_members')
    .select('group_id, share_settings')
    .eq('user_id', userId)
    .order('joined_at', { ascending: false });

  const ids = (memberships ?? []).map((m) => m.group_id);
  if (ids.length === 0) return [];

  const { data: groups } = await supabase
    .from('groups')
    .select('id, name, icon')
    .in('id', ids);

  const memberMap = new Map((memberships ?? []).map((m) => [m.group_id, m]));
  return (groups ?? []).map((g) => ({
    groupId: g.id,
    groupName: g.name,
    icon: g.icon,
    shareSettings: normalizeShareSettings(memberMap.get(g.id)?.share_settings),
  }));
}

export async function getInvitePreviewServer(
  code: string,
): Promise<InvitePreviewData | null> {
  const trimmed = code.trim().toUpperCase();
  if (trimmed.length < 4) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('preview_group_invite', {
    p_code: trimmed,
  });

  if (error || !data || data.length === 0) return null;
  const row = data[0];
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    icon: normalizeGroupIcon(row.icon),
    memberCount: row.member_count,
    alreadyMember: row.already_member,
  };
}
