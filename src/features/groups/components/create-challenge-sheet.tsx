'use client';

import { ChevronDown, Loader2, Minus, Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createChallengeClient } from '@/features/groups/queries';
import { createChallengeSchema } from '@/features/groups/schemas';
import {
  CHALLENGE_METRICS,
  getChallengeMetricLabel,
  getWeekDates,
  type ChallengeMetric,
} from '@/lib/nutrition';

interface CreateChallengeSheetProps {
  open: boolean;
  groupId: string;
  userId: string;
  todayIso: string;
  onClose: () => void;
  onCreated: (title: string, metric: ChallengeMetric) => void;
}

export function CreateChallengeSheet({
  open,
  groupId,
  userId,
  todayIso,
  onClose,
  onCreated,
}: CreateChallengeSheetProps) {
  const weekDates = getWeekDates(todayIso);
  const defaultStart = weekDates[0] ?? todayIso;
  const defaultEnd = weekDates[6] ?? todayIso;

  const [title, setTitle] = useState('5 Workouts This Week');
  const [metric, setMetric] = useState<ChallengeMetric>('workouts');
  const [target, setTarget] = useState<number>(5);
  const [startsOn, setStartsOn] = useState(defaultStart);
  const [endsOn, setEndsOn] = useState(defaultEnd);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const metricMeta = getChallengeMetricLabel(metric);
  const stepAmount = metric === 'steps' ? 5000 : 1;

  function handleMetricChange(nextMetric: ChallengeMetric) {
    setMetric(nextMetric);
    const meta = getChallengeMetricLabel(nextMetric);
    setTarget(meta.defaultTarget);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = createChallengeSchema.safeParse({
      groupId,
      title,
      metric,
      target,
      startsOn,
      endsOn,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check challenge fields.');
      return;
    }

    setSubmitting(true);
    try {
      await createChallengeClient(userId, parsed.data);
      onCreated(parsed.data.title, parsed.data.metric);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create challenge.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <BottomSheetBackdrop onClose={onClose} ariaLabel="Create challenge">
      <div className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto safe-bottom">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />

        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Create challenge
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create challenge sheet"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="challenge-title"
              className="text-xs font-medium text-muted-foreground"
            >
              Challenge title
            </label>
            <Input
              id="challenge-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="challenge-metric"
              className="text-xs font-medium text-muted-foreground"
            >
              Metric
            </label>
            <div className="relative">
              <select
                id="challenge-metric"
                value={metric}
                onChange={(e) => handleMetricChange(e.target.value as ChallengeMetric)}
                className="h-12 w-full appearance-none rounded-[14px] border border-input bg-background pl-3.5 pr-10 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {CHALLENGE_METRICS.map((m) => (
                  <option key={m} value={m}>
                    {getChallengeMetricLabel(m).label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-[16px] bg-muted/60 p-3.5">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Target</p>
              <p className="text-sm font-semibold text-brand-text">
                {target.toLocaleString()}{' '}
                {target === 1 ? metricMeta.unitSingular : metricMeta.unitPlural}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease target"
                onClick={() => setTarget((prev) => Math.max(1, prev - stepAmount))}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted active:scale-95"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-[2.5rem] text-center text-xl font-bold text-foreground tabular-nums">
                {target >= 1000 ? `${Math.round(target / 1000)}k` : target}
              </span>
              <button
                type="button"
                aria-label="Increase target"
                onClick={() => setTarget((prev) => prev + stepAmount)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary-pressed active:scale-95"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="challenge-start"
                className="text-xs font-medium text-muted-foreground"
              >
                Start date
              </label>
              <Input
                id="challenge-start"
                type="date"
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="challenge-end"
                className="text-xs font-medium text-muted-foreground"
              >
                End date
              </label>
              <Input
                id="challenge-end"
                type="date"
                value={endsOn}
                onChange={(e) => setEndsOn(e.target.value)}
                required
              />
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] w-full rounded-full"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Starting...</span>
              </>
            ) : (
              <span>Start challenge</span>
            )}
          </Button>
        </form>
      </div>
    </BottomSheetBackdrop>
  );
}
