'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Trash2,
  Trophy,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  deleteWorkoutSessionWithOffline,
  getWorkoutsOverviewClient,
  saveWorkoutsSnapshot,
} from '@/features/workouts/queries';
import type { WorkoutsOverviewData } from '@/features/workouts/types';
import {
  computeWeeklyMuscleVolume,
  formatFriendlyDate,
  formatMuscleLabel,
  getWeekDates,
  kgToLb,
  shiftIsoDate,
} from '@/lib/nutrition';
import type { UnitSystem } from '@/types';

interface WorkoutHistoryViewProps {
  userId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  initialData: WorkoutsOverviewData;
}

function formatVolume(volumeKg: number, unitSystem: UnitSystem): string {
  if (unitSystem === 'imperial') {
    return `${Math.round(kgToLb(volumeKg, 0)).toLocaleString()} lb`;
  }
  return `${Math.round(volumeKg).toLocaleString()} kg`;
}

export function WorkoutHistoryView({
  userId,
  todayIso,
  unitSystem,
  initialData,
}: WorkoutHistoryViewProps) {
  const queryClient = useQueryClient();
  const [weekAnchor, setWeekAnchor] = useState(todayIso);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const workoutsQuery = useQuery({
    queryKey: ['workouts', userId],
    queryFn: () => getWorkoutsOverviewClient(userId, todayIso),
    initialData,
    staleTime: 30 * 1000,
  });

  const data = workoutsQuery.data ?? initialData;
  const weekDates = useMemo(() => getWeekDates(weekAnchor), [weekAnchor]);
  const weekStart = weekDates[0] ?? weekAnchor;
  const weekEnd = weekDates[6] ?? weekAnchor;

  const muscleVolume = useMemo(() => {
    const weekSet = new Set(weekDates);
    const setsInWeek = data.sessions
      .filter((s) => weekSet.has(s.log_date))
      .flatMap((s) =>
        s.sets.map((st) => ({
          primary_muscle: st.exercise?.primary_muscle ?? 'full_body',
          weight_kg: st.weight_kg,
          reps: st.reps,
          is_warmup: st.is_warmup,
        })),
      );

    return computeWeeklyMuscleVolume(setsInWeek);
  }, [data.sessions, weekDates]);

  const maxSets = Math.max(1, ...muscleVolume.map((m) => m.sets));
  const [pendingDeleteSession, setPendingDeleteSession] = useState<{
    id: string;
    name: string;
  } | null>(null);

  async function handleDeleteSession(sessionId: string) {
    setDeletingId(sessionId);
    try {
      await deleteWorkoutSessionWithOffline(userId, sessionId);
      const next: WorkoutsOverviewData = {
        ...data,
        sessions: data.sessions.filter((s) => s.id !== sessionId),
      };
      queryClient.setQueryData(['workouts', userId], next);
      saveWorkoutsSnapshot(userId, next);
      void queryClient.invalidateQueries({ queryKey: ['workouts', userId] });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center justify-between">
        <Link
          href="/workouts"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-foreground hover:text-brand-text"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Workouts
        </Link>
        <span className="text-xs font-medium text-muted-foreground">
          {data.sessions.length} {data.sessions.length === 1 ? 'session' : 'sessions'}
        </span>
      </div>

      {/* Weekly Volume by Muscle Group */}
      <Card className="p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Weekly muscle volume
            </h2>
            <p className="text-xs text-muted-foreground">
              {weekStart.slice(5)} to {weekEnd.slice(5)}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWeekAnchor((cur) => shiftIsoDate(cur, -7))}
              aria-label="Previous week"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted/80"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={weekEnd >= todayIso}
              onClick={() => setWeekAnchor((cur) => shiftIsoDate(cur, 7))}
              aria-label="Next week"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted/80 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {muscleVolume.length === 0 ? (
          <p className="rounded-[14px] bg-muted/50 px-3.5 py-4 text-center text-xs text-muted-foreground">
            No working sets logged during this week.
          </p>
        ) : (
          <div className="space-y-2.5">
            {muscleVolume.map((row) => {
              const pct = Math.max(8, Math.round((row.sets / maxSets) * 100));
              return (
                <div key={row.muscle} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">
                      {formatMuscleLabel(row.muscle)}
                    </span>
                    <span className="text-muted-foreground">
                      {row.sets} {row.sets === 1 ? 'set' : 'sets'}
                      {row.volumeKg > 0
                        ? ` · ${formatVolume(row.volumeKg, unitSystem)}`
                        : ''}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-emerald transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Session History List */}
      <section aria-label="All workout sessions" className="space-y-3">
        <h2 className="text-base font-bold text-foreground">All sessions</h2>

        {data.sessions.length === 0 ? (
          <Card className="p-6 text-center space-y-2.5">
            <Image
              src="/empty-states/no-workouts-yet.png"
              alt="No workouts logged yet"
              width={112}
              height={112}
              className="mx-auto h-24 w-24 object-contain"
            />
            <p className="text-sm font-semibold text-foreground">No workouts yet</p>
            <p className="text-xs text-muted-foreground">
              Completed workouts will appear here with duration, volume, and PRs.
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {data.sessions.map((session) => {
              const durationMin = Math.max(1, Math.round(session.durationSec / 60));
              return (
                <Card
                  key={session.id}
                  className="flex items-center justify-between gap-2 p-4"
                >
                  <Link
                    href={`/workouts/summary/${session.id}`}
                    className="min-w-0 flex-1 hover:opacity-80"
                  >
                    <p className="truncate text-sm font-bold text-foreground">
                      {session.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatFriendlyDate(session.log_date, todayIso)} · {durationMin} min ·{' '}
                      {session.workingSets} sets
                      {session.totalVolumeKg > 0
                        ? ` · ${formatVolume(session.totalVolumeKg, unitSystem)}`
                        : ''}
                    </p>
                  </Link>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {session.prCount > 0 ? (
                      <Badge variant="amber">
                        <Trophy className="h-3 w-3" />
                        {session.prCount}
                      </Badge>
                    ) : null}

                    <button
                      type="button"
                      disabled={deletingId === session.id}
                      onClick={() =>
                        setPendingDeleteSession({
                          id: session.id,
                          name: session.name,
                        })
                      }
                      aria-label={`Delete ${session.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                    >
                      {deletingId === session.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingDeleteSession)}
        title={`Delete "${pendingDeleteSession?.name ?? 'workout'}"?`}
        description="This permanently deletes the logged session and its sets."
        confirmLabel="Delete session"
        loadingLabel="Deleting..."
        loading={Boolean(deletingId)}
        onConfirm={async () => {
          if (!pendingDeleteSession) return;
          const id = pendingDeleteSession.id;
          setPendingDeleteSession(null);
          await handleDeleteSession(id);
        }}
        onClose={() => setPendingDeleteSession(null)}
      />
    </div>
  );
}
