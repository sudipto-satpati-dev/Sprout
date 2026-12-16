import type { GroupIcon } from '@/features/groups/schemas';
import type { ChallengeMetric, ShareSettings } from '@/lib/nutrition';
import type { GroupRoleEnum } from '@/types';

export interface GroupSummaryMember {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  role: GroupRoleEnum;
}

export interface GroupCardItem {
  id: string;
  name: string;
  description: string | null;
  icon: GroupIcon;
  ownerId: string;
  inviteCode: string;
  myRole: GroupRoleEnum;
  myShareSettings: ShareSettings;
  memberCount: number;
  myRank: number | null;
  membersPreview: GroupSummaryMember[];
  activeChallenge: {
    id: string;
    title: string;
    metric: ChallengeMetric;
    target: number;
    groupTotal: number;
    startsOn: string;
    endsOn: string;
  } | null;
}

export interface FriendSummaryItem {
  friendshipId: string;
  friendId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing';
  streak: number | null;
  createdAt: string;
}

export interface GroupsHomeData {
  groups: GroupCardItem[];
  friends: FriendSummaryItem[];
}

export interface LeaderboardEntry {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  role: GroupRoleEnum;
  shareSettings: ShareSettings;
  score: number;
  workouts: number | null;
  habitPct: number | null;
  waterDays: number | null;
  loggingDays: number | null;
  streak: number | null;
  homeMeals: number | null;
}

export interface GroupChallengeItem {
  id: string;
  groupId: string;
  title: string;
  metric: ChallengeMetric;
  target: number;
  startsOn: string;
  endsOn: string;
  createdBy: string | null;
  myProgress: number;
  groupTotal: number;
  sharingMemberCount: number;
}

export interface GroupFeedReactionCount {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  myReactionId: string | null;
}

export interface GroupFeedCheer {
  id: string;
  fromUser: string;
  fromName: string;
  message: string;
  createdAt: string;
}

export interface GroupFeedItem {
  id: string;
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  type: string;
  payload: Record<string, unknown>;
  visibilityKey: string;
  createdAt: string;
  reactions: GroupFeedReactionCount[];
  cheers: GroupFeedCheer[];
}

export interface GroupDetailData {
  group: {
    id: string;
    name: string;
    description: string | null;
    icon: GroupIcon;
    ownerId: string;
    inviteCode: string;
    myRole: GroupRoleEnum;
    myShareSettings: ShareSettings;
  };
  weekStartIso: string;
  weekEndIso: string;
  members: GroupSummaryMember[];
  leaderboard: LeaderboardEntry[];
  challenges: GroupChallengeItem[];
  feed: GroupFeedItem[];
}

export interface InvitePreviewData {
  id: string;
  name: string;
  description: string | null;
  icon: GroupIcon;
  memberCount: number;
  alreadyMember: boolean;
}
