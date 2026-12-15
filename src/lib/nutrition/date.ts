const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function resolveValidTimeZone(timezone?: string | null): string {
  const candidate = timezone?.trim();
  if (!candidate) return 'UTC';
  try {
    Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return 'UTC';
  }
}

function parseIsoParts(isoDate: string): { y: number; m: number; d: number } | null {
  if (!ISO_DATE_RE.test(isoDate)) return null;
  const parts = isoDate.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return null;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return { y, m, d };
}

/**
 * Returns YYYY-MM-DD in the user's configured IANA timezone.
 */
export function getUserLocalDate(timezone?: string | null, now = new Date()): string {
  const tz = resolveValidTimeZone(timezone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoParts(value) !== null;
}

/**
 * Shifts a YYYY-MM-DD date string by deltaDays using pure UTC calendar math.
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parts = parseIsoParts(isoDate);
  if (!parts) {
    throw new RangeError(`Invalid ISO date: ${isoDate}`);
  }
  const dt = new Date(Date.UTC(parts.y, parts.m - 1, parts.d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * Returns the 7 ISO dates (Monday through Sunday) for the week containing anchorIsoDate.
 */
export function getWeekDates(anchorIsoDate: string): string[] {
  const parts = parseIsoParts(anchorIsoDate);
  if (!parts) {
    throw new RangeError(`Invalid ISO date: ${anchorIsoDate}`);
  }
  const dt = new Date(Date.UTC(parts.y, parts.m - 1, parts.d));
  const dayOfWeek = dt.getUTCDay(); // 0 (Sun) .. 6 (Sat)
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mondayIso = shiftIsoDate(anchorIsoDate, diffToMonday);
  return Array.from({ length: 7 }, (_, i) => shiftIsoDate(mondayIso, i));
}

export function getShortWeekdayLabel(isoDate: string): string {
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate;
  const dt = new Date(Date.UTC(parts.y, parts.m - 1, parts.d));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatFriendlyDate(isoDate: string, todayIsoDate: string): string {
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate;
  const dt = new Date(Date.UTC(parts.y, parts.m - 1, parts.d));
  const monthDay = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);

  if (isoDate === todayIsoDate) {
    return `Today, ${monthDay}`;
  }
  if (isValidIsoDate(todayIsoDate) && isoDate === shiftIsoDate(todayIsoDate, -1)) {
    return `Yesterday, ${monthDay}`;
  }
  if (isValidIsoDate(todayIsoDate) && isoDate === shiftIsoDate(todayIsoDate, 1)) {
    return `Tomorrow, ${monthDay}`;
  }

  const weekday = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(dt);
  return `${weekday}, ${monthDay}`;
}

export function formatHeaderDate(isoDate: string): string {
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate;
  const dt = new Date(Date.UTC(parts.y, parts.m - 1, parts.d));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function getGreetingForTimezone(
  timezone?: string | null,
  now = new Date(),
): string {
  const tz = resolveValidTimeZone(timezone);
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    hour12: false,
  }).format(now);
  const hour = Number.parseInt(hourStr, 10);
  if (!Number.isFinite(hour)) return 'Welcome back';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getDefaultMealForTimezone(
  timezone?: string | null,
  now = new Date(),
): 'breakfast' | 'lunch' | 'dinner' | 'snack' {
  const tz = resolveValidTimeZone(timezone);
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    hour12: false,
  }).format(now);
  const hour = Number.parseInt(hourStr, 10);
  if (!Number.isFinite(hour)) return 'breakfast';
  if (hour >= 5 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 15) return 'lunch';
  if (hour >= 15 && hour < 18) return 'snack';
  return 'dinner';
}

export function parseYearMonthFromIso(isoDate: string): { year: number; month: number } {
  const parts = parseIsoParts(isoDate);
  if (!parts) {
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
  }
  return { year: parts.y, month: parts.m - 1 };
}

export function formatMonthYear(year: number, monthIndex0: number): string {
  const dt = new Date(Date.UTC(year, monthIndex0, 1));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

/**
 * Returns a Monday-first calendar grid (35 or 42 cells) for the given UTC year and 0-based month.
 */
export function getMonthGridDates(
  year: number,
  monthIndex0: number,
): { date: string; inMonth: boolean }[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex0, 1));
  const firstDayIso = firstOfMonth.toISOString().slice(0, 10);
  const dayOfWeek = firstOfMonth.getUTCDay(); // 0 (Sun) .. 6 (Sat)
  const leadingDays = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const totalCells = leadingDays + daysInMonth > 35 ? 42 : 35;

  const gridStartIso = shiftIsoDate(firstDayIso, -leadingDays);
  return Array.from({ length: totalCells }, (_, idx) => {
    const iso = shiftIsoDate(gridStartIso, idx);
    const inMonth = idx >= leadingDays && idx < leadingDays + daysInMonth;
    return { date: iso, inMonth };
  });
}
