'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  ChefHat,
  Droplets,
  Dumbbell,
  Flame,
  Megaphone,
  Moon,
  Scale,
  Settings,
  Utensils,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  getNotificationsClient,
  markAllNotificationsReadClient,
  markNotificationReadClient,
  notificationQueryKeys,
} from '@/features/notifications/queries';
import { cn } from '@/lib/utils/cn';
import type { NotificationRow } from '@/types';

interface NotificationCenterViewProps {
  userId: string;
  initialNotifications: NotificationRow[];
  todayIso: string;
}

function formatRelativeTime(createdAtIso: string): string {
  const diffMs = Date.now() - Date.parse(createdAtIso);
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
}

function getNotificationVisual(type: string) {
  switch (type) {
    case 'water':
      return {
        icon: Droplets,
        bgClass: 'bg-sky-soft text-sky',
      };
    case 'reaction':
      return {
        icon: Megaphone,
        bgClass: 'bg-primary-soft text-brand-text',
      };
    case 'streak_risk':
      return {
        icon: Flame,
        bgClass: 'bg-coral/15 text-coral',
      };
    case 'gym':
    case 'challenge':
      return {
        icon: Dumbbell,
        bgClass: 'bg-macro-protein/15 text-macro-protein',
      };
    case 'breakfast':
    case 'lunch':
    case 'dinner':
      return {
        icon: Utensils,
        bgClass: 'bg-macro-carbs/15 text-macro-carbs',
      };
    case 'weigh_in':
      return {
        icon: Scale,
        bgClass: 'bg-primary-soft text-brand-text',
      };
    case 'bedtime':
      return {
        icon: Moon,
        bgClass: 'bg-macro-protein/15 text-macro-protein',
      };
    case 'weekly_review':
      return {
        icon: BarChart3,
        bgClass: 'bg-primary-soft text-brand-text',
      };
    case 'cooking':
      return {
        icon: ChefHat,
        bgClass: 'bg-primary-soft text-brand-text',
      };
    default:
      return {
        icon: Bell,
        bgClass: 'bg-muted text-muted-foreground',
      };
  }
}

export function NotificationCenterView({
  userId,
  initialNotifications,
  todayIso,
}: NotificationCenterViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: notifications = initialNotifications } = useQuery({
    queryKey: notificationQueryKeys.list(userId),
    queryFn: () => getNotificationsClient(userId),
    initialData: initialNotifications,
    staleTime: 15_000,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationReadClient(userId, id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: notificationQueryKeys.list(userId) });
      const prev = queryClient.getQueryData<NotificationRow[]>(
        notificationQueryKeys.list(userId),
      );
      const nowIso = new Date().toISOString();
      queryClient.setQueryData<NotificationRow[]>(
        notificationQueryKeys.list(userId),
        (old) =>
          (old ?? []).map((item) =>
            item.id === id ? { ...item, read_at: item.read_at ?? nowIso } : item,
          ),
      );
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(notificationQueryKeys.list(userId), ctx.prev);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: notificationQueryKeys.all });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => markAllNotificationsReadClient(userId),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: notificationQueryKeys.list(userId) });
      const prev = queryClient.getQueryData<NotificationRow[]>(
        notificationQueryKeys.list(userId),
      );
      const nowIso = new Date().toISOString();
      queryClient.setQueryData<NotificationRow[]>(
        notificationQueryKeys.list(userId),
        (old) =>
          (old ?? []).map((item) => ({ ...item, read_at: item.read_at ?? nowIso })),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(notificationQueryKeys.list(userId), ctx.prev);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: notificationQueryKeys.all });
    },
  });

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  const todayItems = notifications.filter((n) => n.created_at.slice(0, 10) >= todayIso);
  const earlierItems = notifications.filter((n) => n.created_at.slice(0, 10) < todayIso);

  function handleItemPress(item: NotificationRow) {
    if (!item.read_at) {
      markReadMutation.mutate(item.id);
    }
    const data = item.data as { href?: unknown } | null;
    if (typeof data?.href === 'string' && data.href.startsWith('/')) {
      router.push(data.href);
    }
  }

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            href="/today"
            aria-label="Back to Today"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </Link>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Notifications
          </h2>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={unreadCount === 0 || markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
            className="text-brand-text disabled:opacity-45"
          >
            Mark all read
          </Button>
          <Link
            href="/settings/reminders"
            aria-label="Reminder settings"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Settings className="h-5 w-5" strokeWidth={1.75} />
          </Link>
        </div>
      </div>

      {notifications.length === 0 ? (
        <Card className="flex flex-col items-center px-6 py-10 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <Bell className="h-8 w-8" strokeWidth={1.75} />
          </div>
          <h3 className="text-lg font-bold text-foreground">All caught up</h3>
          <p className="mt-1.5 max-w-xs text-sm text-muted-foreground">
            Reminders, group cheers, and weekly reviews will appear here.
          </p>
          <Button asChild variant="secondary" className="mt-5">
            <Link href="/settings/reminders">Configure reminders</Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-6">
          {todayItems.length > 0 ? (
            <section aria-labelledby="notif-today-heading" className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3
                  id="notif-today-heading"
                  className="text-sm font-semibold text-muted-foreground"
                >
                  Today
                </h3>
                {unreadCount > 0 ? (
                  <Badge variant="emerald">{unreadCount} new</Badge>
                ) : null}
              </div>

              <div className="space-y-3">
                {todayItems.map((item) => (
                  <NotificationCard
                    key={item.id}
                    item={item}
                    onPress={() => handleItemPress(item)}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {earlierItems.length > 0 ? (
            <section aria-labelledby="notif-earlier-heading" className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3
                  id="notif-earlier-heading"
                  className="text-sm font-semibold text-muted-foreground"
                >
                  Earlier
                </h3>
                {todayItems.length === 0 && unreadCount > 0 ? (
                  <Badge variant="emerald">{unreadCount} new</Badge>
                ) : null}
              </div>

              <div className="space-y-3">
                {earlierItems.map((item) => (
                  <NotificationCard
                    key={item.id}
                    item={item}
                    onPress={() => handleItemPress(item)}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

function NotificationCard({
  item,
  onPress,
}: {
  item: NotificationRow;
  onPress: () => void;
}) {
  const { icon: Icon, bgClass } = getNotificationVisual(item.type);
  const unread = !item.read_at;

  return (
    <button
      type="button"
      onClick={onPress}
      className={cn(
        'flex w-full items-start gap-3 rounded-[20px] border border-border/50 bg-card p-4 text-left ambient-card transition-all active:scale-[0.99]',
        unread && 'ring-1 ring-emerald/30',
      )}
    >
      <div
        className={cn(
          'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
          bgClass,
        )}
      >
        <Icon className="h-5 w-5" strokeWidth={1.75} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">{item.title}</p>
          {unread ? (
            <span
              aria-label="Unread"
              className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald"
            />
          ) : null}
        </div>
        {item.body ? (
          <p className="mt-1 text-sm leading-5 text-muted-foreground">{item.body}</p>
        ) : null}
        <span className="mt-2 inline-block text-xs font-medium text-muted-foreground">
          {formatRelativeTime(item.created_at)}
        </span>
      </div>
    </button>
  );
}
