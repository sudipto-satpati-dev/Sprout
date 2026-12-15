export const MIN_DAYS_FOR_CORRELATIONS = 14;
export const GOOD_SLEEP_THRESHOLD_HOURS = 7;
export const MIN_BUCKET_SIZE = 3;
export const MIN_METRIC_DIFF = 0.3;

export interface CheckinCorrelationEntry {
  log_date: string;
  sleep_hours: number | null;
  mood: number | null;
  energy: number | null;
  stress: number | null;
}

export interface CheckinInsight {
  id: string;
  title: string;
  description: string;
  kind: 'positive' | 'neutral';
}

export interface CheckinCorrelationsResult {
  ready: boolean;
  daysLogged: number;
  daysRemaining: number;
  averages: {
    sleepHours: number | null;
    mood: number | null;
    energy: number | null;
    stress: number | null;
  };
  insights: CheckinInsight[];
}

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sum = nums.reduce((acc, n) => acc + n, 0);
  return Math.round((sum / nums.length) * 10) / 10;
}

function collectValidNumbers(
  entries: readonly CheckinCorrelationEntry[],
  pick: (e: CheckinCorrelationEntry) => number | null,
): number[] {
  const out: number[] = [];
  for (const e of entries) {
    const val = pick(e);
    if (val !== null && Number.isFinite(val)) {
      out.push(val);
    }
  }
  return out;
}

/**
 * Computes simple, encouraging sleep/mood/energy/stress insights once 14+ days
 * of check-ins are logged.
 */
export function computeCheckinCorrelations(
  entries: readonly CheckinCorrelationEntry[],
): CheckinCorrelationsResult {
  // Deduplicate by log_date
  const byDate = new Map<string, CheckinCorrelationEntry>();
  for (const entry of entries) {
    byDate.set(entry.log_date, entry);
  }
  const unique = Array.from(byDate.values());
  const daysLogged = unique.length;

  const averages = {
    sleepHours: avg(collectValidNumbers(unique, (e) => e.sleep_hours)),
    mood: avg(collectValidNumbers(unique, (e) => e.mood)),
    energy: avg(collectValidNumbers(unique, (e) => e.energy)),
    stress: avg(collectValidNumbers(unique, (e) => e.stress)),
  };

  if (daysLogged < MIN_DAYS_FOR_CORRELATIONS) {
    return {
      ready: false,
      daysLogged,
      daysRemaining: MIN_DAYS_FOR_CORRELATIONS - daysLogged,
      averages,
      insights: [],
    };
  }

  const insights: CheckinInsight[] = [];

  const wellSlept = unique.filter(
    (e) => e.sleep_hours !== null && e.sleep_hours >= GOOD_SLEEP_THRESHOLD_HOURS,
  );
  const shortSlept = unique.filter(
    (e) => e.sleep_hours !== null && e.sleep_hours < GOOD_SLEEP_THRESHOLD_HOURS,
  );

  // 1. Sleep >= 7h vs Energy
  const wellEnergy = collectValidNumbers(wellSlept, (e) => e.energy);
  const shortEnergy = collectValidNumbers(shortSlept, (e) => e.energy);
  if (wellEnergy.length >= MIN_BUCKET_SIZE && shortEnergy.length >= MIN_BUCKET_SIZE) {
    const avgWell = avg(wellEnergy);
    const avgShort = avg(shortEnergy);
    if (avgWell !== null && avgShort !== null && avgWell - avgShort >= MIN_METRIC_DIFF) {
      insights.push({
        id: 'sleep-energy',
        title: `Energy is higher after ${GOOD_SLEEP_THRESHOLD_HOURS}+ hours of sleep`,
        description: `You average ${avgWell}/5 energy on ${GOOD_SLEEP_THRESHOLD_HOURS}+ h nights compared to ${avgShort}/5 on shorter nights.`,
        kind: 'positive',
      });
    }
  }

  // 2. Sleep >= 7h vs Mood
  const wellMood = collectValidNumbers(wellSlept, (e) => e.mood);
  const shortMood = collectValidNumbers(shortSlept, (e) => e.mood);
  if (wellMood.length >= MIN_BUCKET_SIZE && shortMood.length >= MIN_BUCKET_SIZE) {
    const avgWell = avg(wellMood);
    const avgShort = avg(shortMood);
    if (avgWell !== null && avgShort !== null && avgWell - avgShort >= MIN_METRIC_DIFF) {
      insights.push({
        id: 'sleep-mood',
        title: `Mood lifts with ${GOOD_SLEEP_THRESHOLD_HOURS}+ hours of sleep`,
        description: `Your mood averages ${avgWell}/5 after ${GOOD_SLEEP_THRESHOLD_HOURS}+ h of sleep vs ${avgShort}/5 with less.`,
        kind: 'positive',
      });
    }
  }

  // 3. Sleep >= 7h vs Stress (lower is calmer)
  const wellStress = collectValidNumbers(wellSlept, (e) => e.stress);
  const shortStress = collectValidNumbers(shortSlept, (e) => e.stress);
  if (wellStress.length >= MIN_BUCKET_SIZE && shortStress.length >= MIN_BUCKET_SIZE) {
    const avgWell = avg(wellStress);
    const avgShort = avg(shortStress);
    if (avgWell !== null && avgShort !== null && avgShort - avgWell >= MIN_METRIC_DIFF) {
      insights.push({
        id: 'sleep-stress',
        title: `Stress feels lighter after ${GOOD_SLEEP_THRESHOLD_HOURS}+ hours of sleep`,
        description: `Average stress is ${avgWell}/5 on well-rested days vs ${avgShort}/5 after shorter sleep.`,
        kind: 'positive',
      });
    }
  }

  // Fallback factual summary if patterns are steady
  if (insights.length === 0 && averages.sleepHours !== null) {
    insights.push({
      id: 'steady-summary',
      title: `Averaging ${averages.sleepHours} h of sleep across ${daysLogged} check-ins`,
      description:
        averages.energy !== null && averages.mood !== null
          ? `Your mood averages ${averages.mood}/5 and energy averages ${averages.energy}/5. Keep noticing what helps you feel your best.`
          : 'Keep checking in daily to spot patterns across sleep, mood, and energy.',
      kind: 'neutral',
    });
  }

  return {
    ready: true,
    daysLogged,
    daysRemaining: 0,
    averages,
    insights,
  };
}
