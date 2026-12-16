import { describe, expect, it } from 'vitest';
import {
  adminModerationActionSchema,
  checkMacroCalorieAlignment,
  computeAtwaterKcal,
} from '@/features/admin/schemas';
import { reminderSettingUpdateSchema } from '@/features/notifications/schemas';
import { buildUserExportCsv, escapeCsvCell } from '@/lib/export/user-data';
import {
  formatMinutes12h,
  getUserLocalTimeSlot,
  isReminderDueNow,
} from '@/lib/push/schedule';

describe('Phase 9 reminder schedule evaluation', () => {
  it('detects due reminders in the user local timezone and deduplicates same slot', () => {
    // 2026-12-16T03:05:00Z is 08:35 IST (Asia/Kolkata, +05:30), Wednesday (weekday 3)
    const now = new Date('2026-12-16T03:05:00.000Z');
    const slot = getUserLocalTimeSlot('Asia/Kolkata', now);

    expect(slot.dateIso).toBe('2026-12-16');
    expect(slot.isoWeekday).toBe(3);
    expect(slot.slotKey).toBe('2026-12-16T08:30');

    expect(
      isReminderDueNow(
        {
          type: 'breakfast',
          enabled: true,
          time_local: '08:30',
          end_time_local: null,
          interval_minutes: null,
          days: [1, 2, 3, 4, 5],
          last_sent_slot: null,
        },
        slot,
      ),
    ).toBe(true);

    // Already sent in this slot
    expect(
      isReminderDueNow(
        {
          type: 'breakfast',
          enabled: true,
          time_local: '08:30',
          end_time_local: null,
          interval_minutes: null,
          days: [1, 2, 3, 4, 5],
          last_sent_slot: '2026-12-16T08:30',
        },
        slot,
      ),
    ).toBe(false);

    // Not scheduled on Wednesday
    expect(
      isReminderDueNow(
        {
          type: 'breakfast',
          enabled: true,
          time_local: '08:30',
          end_time_local: null,
          interval_minutes: null,
          days: [1, 5],
          last_sent_slot: null,
        },
        slot,
      ),
    ).toBe(false);
  });

  it('evaluates recurring water interval windows accurately', () => {
    const slotAt10 = getUserLocalTimeSlot(
      'UTC',
      new Date('2026-12-16T10:05:00.000Z'),
    );
    const slotAt11 = getUserLocalTimeSlot(
      'UTC',
      new Date('2026-12-16T11:05:00.000Z'),
    );

    const waterSetting = {
      type: 'water' as const,
      enabled: true,
      time_local: '08:00',
      end_time_local: '20:00',
      interval_minutes: 120,
      days: [1, 2, 3, 4, 5, 6, 7],
      last_sent_slot: null,
    };

    expect(isReminderDueNow(waterSetting, slotAt10)).toBe(true);
    expect(isReminderDueNow(waterSetting, slotAt11)).toBe(false);
    expect(formatMinutes12h('19:30')).toBe('7:30 pm');
  });

  it('validates reminder settings payloads', () => {
    const ok = reminderSettingUpdateSchema.safeParse({
      type: 'weigh_in',
      enabled: true,
      time_local: '07:00',
      days: [1, 3, 5],
    });
    expect(ok.success).toBe(true);

    const bad = reminderSettingUpdateSchema.safeParse({
      type: 'weigh_in',
      enabled: true,
      time_local: '07:00',
      days: [],
    });
    expect(bad.success).toBe(false);
  });
});

describe('Phase 9 data export & admin moderation helpers', () => {
  it('neutralizes CSV formula injection and serializes multi-section export', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(escapeCsvCell('Hello, world')).toBe('"Hello, world"');

    const csv = buildUserExportCsv({
      exportedAt: '2026-12-16T00:00:00.000Z',
      userId: 'user-1',
      profile: { username: 'arjun', calorie_target: 2100 },
      tables: {
        water_logs: [{ log_date: '2026-12-16', amount_ml: 250 }],
      },
    });

    expect(csv).toContain('section,username,calorie_target,log_date,amount_ml');
    expect(csv).toContain('profile,arjun,2100,,');
    expect(csv).toContain('water_logs,,,2026-12-16,250');
  });

  it('checks Atwater macro-to-calorie alignment and validates admin moderation payloads', () => {
    expect(computeAtwaterKcal(14, 58, 8)).toBe(360);
    expect(
      checkMacroCalorieAlignment({
        kcal100: 320,
        protein100: 14,
        carbs100: 58,
        fat100: 8,
      }).aligned,
    ).toBe(true);

    expect(
      checkMacroCalorieAlignment({
        kcal100: 120,
        protein100: 14,
        carbs100: 58,
        fat100: 8,
      }).aligned,
    ).toBe(false);

    const parsed = adminModerationActionSchema.safeParse({
      action: 'merge',
      sourceId: '11111111-1111-4111-8111-111111111111',
      targetId: '22222222-2222-4222-8222-222222222222',
    });
    expect(parsed.success).toBe(true);
  });
});
