import { beforeEach, describe, expect, it } from 'vitest';
import {
  enqueueMutation,
  listQueuedMutations,
  removeQueuedMutation,
} from '@/lib/offline/queue';
import { flushOfflineQueue } from '@/lib/offline/sync';

function createMockSupabase(failOnSecond = false) {
  let callCount = 0;
  const recorded: string[] = [];

  return {
    recorded,
    client: {
      from: (table: string) => ({
        upsert: async (payload: unknown) => {
          callCount++;
          if (failOnSecond && callCount === 2) {
            throw new Error('Failed to fetch');
          }
          recorded.push(`upsert:${table}:${JSON.stringify(payload)}`);
          return { error: null };
        },
        delete: () => ({
          eq: () => ({
            eq: async () => {
              recorded.push(`delete:${table}`);
              return { error: null };
            },
          }),
        }),
        update: () => ({
          eq: () => ({
            eq: async () => {
              recorded.push(`update:${table}`);
              return { error: null };
            },
          }),
        }),
      }),
    },
  };
}

describe('offline mutation queue & sync engine', () => {
  const userId = 'user-offline-1';

  beforeEach(async () => {
    window.localStorage.clear();
    const existing = await listQueuedMutations(userId);
    for (const item of existing) {
      await removeQueuedMutation(item.id);
    }
  });

  it('enqueues mutations in FIFO order and flushes them cleanly when online', async () => {
    await enqueueMutation({
      id: 'mut-1',
      userId,
      kind: 'add_water',
      createdAt: '2026-12-16T08:00:00.000Z',
      retryCount: 0,
      payload: {
        id: 'w-1',
        logDate: '2026-12-16',
        amountMl: 250,
        createdAt: '2026-12-16T08:00:00.000Z',
      },
    });

    await enqueueMutation({
      id: 'mut-2',
      userId,
      kind: 'upsert_weight',
      createdAt: '2026-12-16T08:05:00.000Z',
      retryCount: 0,
      payload: {
        id: 'wt-1',
        logDate: '2026-12-16',
        weightKg: 74.1,
        note: null,
      },
    });

    expect(await listQueuedMutations(userId)).toHaveLength(2);

    const mock = createMockSupabase(false);
    const result = await flushOfflineQueue(
      mock.client as unknown as Parameters<typeof flushOfflineQueue>[0],
      userId,
    );

    expect(result).toEqual({ synced: 2, failed: 0, remaining: 0 });
    expect(mock.recorded[0]).toContain('upsert:water_logs');
    expect(mock.recorded[1]).toContain('upsert:weight_logs');
    expect(await listQueuedMutations(userId)).toHaveLength(0);
  });

  it('halts flush on network error so FIFO order is preserved', async () => {
    await enqueueMutation({
      id: 'mut-a',
      userId,
      kind: 'add_water',
      createdAt: '2026-12-16T08:00:00.000Z',
      retryCount: 0,
      payload: {
        id: 'w-a',
        logDate: '2026-12-16',
        amountMl: 250,
        createdAt: '2026-12-16T08:00:00.000Z',
      },
    });

    await enqueueMutation({
      id: 'mut-b',
      userId,
      kind: 'upsert_weight',
      createdAt: '2026-12-16T08:05:00.000Z',
      retryCount: 0,
      payload: {
        id: 'wt-b',
        logDate: '2026-12-16',
        weightKg: 74.0,
        note: null,
      },
    });

    const mock = createMockSupabase(true);
    const result = await flushOfflineQueue(
      mock.client as unknown as Parameters<typeof flushOfflineQueue>[0],
      userId,
    );

    expect(result).toEqual({ synced: 1, failed: 1, remaining: 1 });
    const remaining = await listQueuedMutations(userId);
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe('mut-b');
    expect(remaining[0]?.retryCount).toBe(1);
  });
});
