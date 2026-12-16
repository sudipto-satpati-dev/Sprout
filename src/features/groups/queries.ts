'use client';

import {
  buildGroupFeedItems,
  normalizeChallengeRows,
  normalizeFriendRows,
  normalizeGroupIcon,
  normalizeLeaderboardRows,
} from '@/features/groups/normalizers';
import {
  createChallengeSchema,
  createGroupSchema,
  friendUsernameQuerySchema,
  joinGroupSchema,
  reactionInputSchema,
  sendFriendRequestSchema,
  shareSettingsSchema,
  type CreateChallengeInput,
  type CreateGroupInput,
  type ReactionInput,
  type ShareSettingsInput,
} from '@/features/groups/schemas';
import type {
  GroupCardItem,
  GroupDetailData,
  GroupsHomeData,
  GroupSummaryMember,
} from '@/features/groups/types';
import { getWeekDates, normalizeShareSettings } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import type { Reaction } from '@/types';

export async function getGroupsHomeClient(
  userId: string,
  todayIso: string,
): Promise<GroupsHomeData> {
  const supabase = createClient();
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

  if (membershipsRes.error) throw new Error(membershipsRes.error.message);
  if (friendsRes.error) throw new Error(friendsRes.error.message);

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

    if (groupsRes.error) throw new Error(groupsRes.error.message);
    if (allMembersRes.error) throw new Error(allMembersRes.error.message);

    const memberUserIds = Array.from(
      new Set((allMembersRes.data ?? []).map((m) => m.user_id)),
    );
    const profilesRes =
      memberUserIds.length > 0
        ? await supabase
            .from('public_profiles')
            .select('id, username, display_name, avatar_url')
            .in('id', memberUserIds)
        : { data: [], error: null };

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

  return {
    groups: groupCards,
    friends: normalizeFriendRows(
      (friendsRes.data ?? []) as Record<string, unknown>[],
    ),
  };
}

export async function getGroupDetailClient(
  groupId: string,
  userId: string,
  todayIso: string,
): Promise<GroupDetailData | null> {
  const supabase = createClient();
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

  if (groupRes.error) throw new Error(groupRes.error.message);
  if (membershipRes.error) throw new Error(membershipRes.error.message);

  if (!groupRes.data || !membershipRes.data) return null;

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

  if (membersRes.error) throw new Error(membersRes.error.message);
  if (lbRes.error) throw new Error(lbRes.error.message);
  if (chalRes.error) throw new Error(chalRes.error.message);
  if (feedRes.error) throw new Error(feedRes.error.message);
  if (reactionsRes.error) throw new Error(reactionsRes.error.message);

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
    leaderboard: normalizeLeaderboardRows(
      (lbRes.data ?? []) as Record<string, unknown>[],
    ),
    challenges: normalizeChallengeRows(
      (chalRes.data ?? []) as Record<string, unknown>[],
    ),
    feed: buildGroupFeedItems(
      (feedRes.data ?? []) as Record<string, unknown>[],
      (reactionsRes.data ?? []) as Reaction[],
      userId,
      memberNamesById,
    ),
  };
}

export async function createGroupClient(
  userId: string,
  input: CreateGroupInput,
): Promise<{ id: string; inviteCode: string; name: string }> {
  const parsed = createGroupSchema.parse(input);
  const supabase = createClient();

  const { data, error } = await supabase
    .from('groups')
    .insert({
      name: parsed.name,
      description: parsed.description,
      icon: parsed.icon,
      owner_id: userId,
    })
    .select('id, invite_code, name')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not create group.');
  }

  return {
    id: data.id,
    inviteCode: data.invite_code,
    name: data.name,
  };
}

export async function joinGroupClient(codeInput: string): Promise<string> {
  const parsed = joinGroupSchema.parse({ code: codeInput });
  const supabase = createClient();

  const { data, error } = await supabase.rpc('join_group', {
    p_code: parsed.code,
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not join group. Check the invite code.');
  }

  return data;
}

export async function leaveGroupClient(
  groupId: string,
  userId: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function removeGroupMemberClient(
  groupId: string,
  targetUserId: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', targetUserId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteGroupClient(groupId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('groups').delete().eq('id', groupId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function updateGroupShareSettingsClient(
  groupId: string,
  userId: string,
  input: ShareSettingsInput,
): Promise<void> {
  const parsed = shareSettingsSchema.parse(input);
  const supabase = createClient();
  const { error } = await supabase
    .from('group_members')
    .update({ share_settings: parsed })
    .eq('group_id', groupId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function createChallengeClient(
  userId: string,
  input: CreateChallengeInput,
): Promise<string> {
  const parsed = createChallengeSchema.parse(input);
  const supabase = createClient();

  const { data, error } = await supabase
    .from('challenges')
    .insert({
      group_id: parsed.groupId,
      title: parsed.title,
      metric: parsed.metric,
      target: parsed.target,
      starts_on: parsed.startsOn,
      ends_on: parsed.endsOn,
      created_by: userId,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not start challenge.');
  }

  return data.id;
}

export async function deleteChallengeClient(challengeId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('challenges').delete().eq('id', challengeId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function toggleFeedReactionClient(
  fromUserId: string,
  params: {
    groupId: string;
    toUserId: string;
    eventRef: string;
    emoji: string;
    existingReactionId: string | null;
  },
): Promise<void> {
  const supabase = createClient();
  if (params.existingReactionId) {
    const { error } = await supabase
      .from('reactions')
      .delete()
      .eq('id', params.existingReactionId)
      .eq('from_user', fromUserId);
    if (error) throw new Error(error.message);
    return;
  }

  const parsed = reactionInputSchema.parse({
    groupId: params.groupId,
    toUserId: params.toUserId,
    eventType: 'feed_event',
    eventRef: params.eventRef,
    emoji: params.emoji,
    message: null,
  });

  const { error } = await supabase.from('reactions').insert({
    group_id: parsed.groupId,
    from_user: fromUserId,
    to_user: parsed.toUserId,
    event_type: parsed.eventType,
    event_ref: parsed.eventRef,
    emoji: parsed.emoji,
    message: null,
  });

  if (error) throw new Error(error.message);
}

export async function sendCheerClient(
  fromUserId: string,
  input: ReactionInput,
): Promise<void> {
  const parsed = reactionInputSchema.parse(input);
  const supabase = createClient();

  const { error } = await supabase.from('reactions').insert({
    group_id: parsed.groupId,
    from_user: fromUserId,
    to_user: parsed.toUserId,
    event_type: parsed.eventType,
    event_ref: parsed.eventRef,
    emoji: parsed.emoji,
    message: parsed.message,
  });

  if (error) throw new Error(error.message);
}

export async function searchProfilesByUsernameClient(
  currentUserId: string,
  rawQuery: string,
): Promise<
  {
    id: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
  }[]
> {
  const parsed = friendUsernameQuerySchema.safeParse({ query: rawQuery });
  if (!parsed.success) return [];

  const supabase = createClient();
  const clean = parsed.data.query.replace(/[%_]/g, '');
  if (!clean) return [];

  const { data, error } = await supabase
    .from('public_profiles')
    .select('id, username, display_name, avatar_url')
    .ilike('username', `%${clean}%`)
    .neq('id', currentUserId)
    .limit(8);

  if (error || !data) return [];

  return data
    .filter((row): row is typeof row & { id: string; username: string } =>
      Boolean(row.id && row.username),
    )
    .map((row) => ({
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
    }));
}

export async function sendFriendRequestClient(
  requesterId: string,
  target: { userId?: string; username?: string },
): Promise<void> {
  const supabase = createClient();
  let addresseeId = target.userId;

  if (!addresseeId) {
    const parsed = sendFriendRequestSchema.parse({ username: target.username ?? '' });
    const { data: profile, error: lookupError } = await supabase
      .from('public_profiles')
      .select('id')
      .eq('username', parsed.username)
      .maybeSingle();

    if (lookupError || !profile?.id) {
      throw new Error(`No Sprout user found with @${parsed.username}.`);
    }
    addresseeId = profile.id;
  }

  if (addresseeId === requesterId) {
    throw new Error('You cannot add yourself as a friend.');
  }

  const { error } = await supabase.from('friendships').insert({
    requester_id: requesterId,
    addressee_id: addresseeId,
    status: 'pending',
  });

  if (error) {
    if (error.code === '23505') {
      throw new Error('A friend connection or request already exists.');
    }
    throw new Error(error.message);
  }
}

export async function respondFriendRequestClient(
  friendshipId: string,
  action: 'accept' | 'decline',
): Promise<void> {
  const supabase = createClient();
  if (action === 'decline') {
    const { error } = await supabase
      .from('friendships')
      .delete()
      .eq('id', friendshipId);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase
    .from('friendships')
    .update({ status: 'accepted' })
    .eq('id', friendshipId);
  if (error) throw new Error(error.message);
}

export async function removeFriendshipClient(friendshipId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
  if (error) throw new Error(error.message);
}
