import { GROUP_ICONS, type GroupIcon } from '@/features/groups/schemas';
import type {
  FriendSummaryItem,
  GroupChallengeItem,
  GroupFeedCheer,
  GroupFeedItem,
  GroupFeedReactionCount,
  LeaderboardEntry,
} from '@/features/groups/types';
import {
  CHALLENGE_METRICS,
  normalizeShareSettings,
  type ChallengeMetric,
} from '@/lib/nutrition';
import type { Reaction } from '@/types';

export const DEFAULT_FEED_EMOJIS = ['🔥', '👏', '💪'] as const;

export const QUICK_CHEER_MESSAGES = ['Great job!', 'Keep going!', 'Beast mode!'] as const;

export function normalizeGroupIcon(value: string | null | undefined): GroupIcon {
  if (value && (GROUP_ICONS as readonly string[]).includes(value)) {
    return value as GroupIcon;
  }
  return 'run';
}

export function normalizeChallengeMetric(value: string): ChallengeMetric {
  if ((CHALLENGE_METRICS as readonly string[]).includes(value)) {
    return value as ChallengeMetric;
  }
  return 'workouts';
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export function normalizeLeaderboardRows(
  rows: Record<string, unknown>[],
): LeaderboardEntry[] {
  return rows.map((row) => ({
    userId: String(row.user_id),
    username: String(row.username ?? 'user'),
    displayName: typeof row.display_name === 'string' ? row.display_name : null,
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    role:
      row.role === 'owner' || row.role === 'admin' || row.role === 'member'
        ? row.role
        : 'member',
    shareSettings: normalizeShareSettings(row.share_settings),
    score: Number(row.score ?? 0),
    workouts: toNullableNumber(row.workouts),
    habitPct: toNullableNumber(row.habit_pct),
    waterDays: toNullableNumber(row.water_days),
    loggingDays: toNullableNumber(row.logging_days),
    streak: toNullableNumber(row.streak),
    homeMeals: toNullableNumber(row.home_meals),
  }));
}

export function normalizeChallengeRows(
  rows: Record<string, unknown>[],
): GroupChallengeItem[] {
  return rows.map((row) => ({
    id: String(row.id),
    groupId: String(row.group_id),
    title: String(row.title ?? ''),
    metric: normalizeChallengeMetric(String(row.metric ?? 'workouts')),
    target: Number(row.target ?? 1),
    startsOn: String(row.starts_on ?? ''),
    endsOn: String(row.ends_on ?? ''),
    createdBy: typeof row.created_by === 'string' ? row.created_by : null,
    myProgress: Number(row.my_progress ?? 0),
    groupTotal: Number(row.group_total ?? 0),
    sharingMemberCount: Number(row.sharing_member_count ?? 0),
  }));
}

export function normalizeFriendRows(
  rows: Record<string, unknown>[],
): FriendSummaryItem[] {
  return rows.map((row) => ({
    friendshipId: String(row.friendship_id),
    friendId: String(row.friend_id),
    username: String(row.username ?? 'user'),
    displayName: typeof row.display_name === 'string' ? row.display_name : null,
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    status: row.status === 'accepted' ? 'accepted' : 'pending',
    direction: row.direction === 'outgoing' ? 'outgoing' : 'incoming',
    streak: toNullableNumber(row.streak),
    createdAt: String(row.created_at ?? ''),
  }));
}

export function buildGroupFeedItems(
  events: Record<string, unknown>[],
  reactions: Reaction[],
  currentUserId: string,
  memberNamesById: Map<string, string>,
): GroupFeedItem[] {
  const reactionsByEventId = new Map<string, Reaction[]>();
  for (const reaction of reactions) {
    if (!reaction.event_ref) continue;
    const list = reactionsByEventId.get(reaction.event_ref) ?? [];
    list.push(reaction);
    reactionsByEventId.set(reaction.event_ref, list);
  }

  return events.map((ev) => {
    const id = String(ev.id);
    const eventReactions = reactionsByEventId.get(id) ?? [];

    const emojiCounts = new Map<
      string,
      { count: number; reactedByMe: boolean; myReactionId: string | null }
    >();
    for (const defaultEmoji of DEFAULT_FEED_EMOJIS) {
      emojiCounts.set(defaultEmoji, {
        count: 0,
        reactedByMe: false,
        myReactionId: null,
      });
    }

    const cheers: GroupFeedCheer[] = [];

    for (const r of eventReactions) {
      if (r.emoji) {
        const current = emojiCounts.get(r.emoji) ?? {
          count: 0,
          reactedByMe: false,
          myReactionId: null,
        };
        current.count += 1;
        if (r.from_user === currentUserId) {
          current.reactedByMe = true;
          current.myReactionId = r.id;
        }
        emojiCounts.set(r.emoji, current);
      }
      if (r.message && r.message.trim().length > 0) {
        cheers.push({
          id: r.id,
          fromUser: r.from_user,
          fromName: memberNamesById.get(r.from_user) ?? 'Member',
          message: r.message,
          createdAt: r.created_at,
        });
      }
    }

    const reactionList: GroupFeedReactionCount[] = Array.from(emojiCounts.entries()).map(
      ([emoji, info]) => ({
        emoji,
        count: info.count,
        reactedByMe: info.reactedByMe,
        myReactionId: info.myReactionId,
      }),
    );

    const payload =
      ev.payload && typeof ev.payload === 'object' && !Array.isArray(ev.payload)
        ? (ev.payload as Record<string, unknown>)
        : {};

    return {
      id,
      userId: String(ev.user_id),
      username: String(ev.username ?? 'user'),
      displayName: typeof ev.display_name === 'string' ? ev.display_name : null,
      avatarUrl: typeof ev.avatar_url === 'string' ? ev.avatar_url : null,
      type: String(ev.type ?? 'activity'),
      payload,
      visibilityKey: String(ev.visibility_key ?? 'habits'),
      createdAt: String(ev.created_at ?? ''),
      reactions: reactionList,
      cheers,
    };
  });
}

export function formatFeedHeadline(item: GroupFeedItem): {
  title: string;
  subtitle: string | null;
  highlightBadge: string | null;
} {
  const actor = item.displayName?.trim() || `@${item.username}`;
  const p = item.payload;

  switch (item.type) {
    case 'workout_done': {
      const name = typeof p.session_name === 'string' ? p.session_name : 'a workout';
      const volumeKg = typeof p.total_volume_kg === 'number' ? p.total_volume_kg : null;
      const sets = typeof p.total_sets === 'number' ? p.total_sets : null;
      const parts: string[] = [];
      if (volumeKg && volumeKg > 0)
        parts.push(`${Math.round(volumeKg).toLocaleString()} kg volume`);
      else if (sets && sets > 0) parts.push(`${sets} sets`);
      return {
        title: `${actor} finished ${name}`,
        subtitle: parts.length > 0 ? parts.join(' • ') : 'Workout logged',
        highlightBadge: null,
      };
    }
    case 'pr': {
      const exercise = typeof p.exercise_name === 'string' ? p.exercise_name : 'lift';
      const weight = typeof p.weight_kg === 'number' ? p.weight_kg : null;
      const reps = typeof p.reps === 'number' ? p.reps : null;
      const badge =
        weight !== null && reps !== null
          ? `${weight} kg × ${reps}`
          : weight !== null
            ? `${weight} kg`
            : 'New PR';
      return {
        title: `${actor} hit a new ${exercise} PR`,
        subtitle: null,
        highlightBadge: badge,
      };
    }
    case 'streak_milestone': {
      const days = typeof p.days === 'number' ? p.days : null;
      return {
        title: days
          ? `${actor} reached a ${days}-day streak`
          : `${actor} reached a streak milestone`,
        subtitle: null,
        highlightBadge: null,
      };
    }
    case 'home_meal': {
      const mealTitle = typeof p.title === 'string' ? p.title : 'a home-cooked meal';
      return {
        title: `${actor} cooked ${mealTitle}`,
        subtitle: 'Home-cooked meal',
        highlightBadge: null,
      };
    }
    case 'water_goal': {
      return {
        title: `${actor} hit their daily water goal`,
        subtitle: 'Hydration target complete',
        highlightBadge: null,
      };
    }
    case 'habit_done': {
      const habitName = typeof p.habit_name === 'string' ? p.habit_name : 'daily habits';
      return {
        title: `${actor} checked in on ${habitName}`,
        subtitle: null,
        highlightBadge: null,
      };
    }
    case 'challenge_created': {
      const challengeTitle =
        typeof p.title === 'string' ? p.title : 'a new group challenge';
      return {
        title: `${actor} started ${challengeTitle}`,
        subtitle: 'Group challenge',
        highlightBadge: null,
      };
    }
    default: {
      return {
        title: `${actor} logged progress`,
        subtitle: null,
        highlightBadge: null,
      };
    }
  }
}
