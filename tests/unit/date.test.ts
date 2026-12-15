import { describe, expect, it } from 'vitest';
import {
  formatFriendlyDate,
  formatMonthYear,
  getMonthGridDates,
  getUserLocalDate,
  getWeekDates,
  isValidIsoDate,
  shiftIsoDate,
} from '@/lib/nutrition';

describe('timezone-aware date helpers', () => {
  it('computes user local date across UTC midnight boundaries', () => {
    // 2026-12-15T20:30:00Z is Dec 15 in UTC, but already Dec 16 02:00 in Asia/Kolkata (+05:30)
    const instant = new Date('2026-12-15T20:30:00.000Z');
    expect(getUserLocalDate('UTC', instant)).toBe('2026-12-15');
    expect(getUserLocalDate('Asia/Kolkata', instant)).toBe('2026-12-16');
    expect(getUserLocalDate('America/New_York', instant)).toBe('2026-12-15');
  });

  it('falls back safely to UTC when timezone string is invalid', () => {
    const instant = new Date('2026-12-15T12:00:00.000Z');
    expect(getUserLocalDate('Invalid/Zone', instant)).toBe('2026-12-15');
    expect(getUserLocalDate(null, instant)).toBe('2026-12-15');
  });

  it('shifts ISO dates without DST drift', () => {
    expect(shiftIsoDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftIsoDate('2024-03-01', -1)).toBe('2024-02-29'); // leap year
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('computes Monday-Sunday week dates for any anchor date', () => {
    // 2026-12-16 is a Wednesday
    const week = getWeekDates('2026-12-16');
    expect(week).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
  });

  it('validates ISO dates and formats friendly labels', () => {
    expect(isValidIsoDate('2026-12-16')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(formatFriendlyDate('2026-12-16', '2026-12-16')).toBe('Today, Dec 16');
    expect(formatFriendlyDate('2026-12-15', '2026-12-16')).toBe('Yesterday, Dec 15');
  });

  it('builds a Monday-first month calendar grid', () => {
    expect(formatMonthYear(2026, 11)).toBe('December 2026');
    // Dec 1, 2026 is a Tuesday -> 1 leading day (Mon Nov 30)
    const grid = getMonthGridDates(2026, 11);
    expect(grid[0]).toEqual({ date: '2026-11-30', inMonth: false });
    expect(grid[1]).toEqual({ date: '2026-12-01', inMonth: true });
    expect(grid.filter((d) => d.inMonth)).toHaveLength(31);
  });
});
