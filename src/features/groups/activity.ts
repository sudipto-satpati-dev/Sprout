'use client';

import { activityEventSchema, type ActivityEventInput } from '@/features/groups/schemas';
import { createClient } from '@/lib/supabase/client';
import type { Json } from '@/types/database';

/**
 * Best-effort activity event publisher for group feeds.
 * Respects privacy at read time via RLS + group_feed share_settings.
 * Never throws or blocks primary logging flows, and skips when offline.
 */
export async function emitActivityEventClient(
  userId: string,
  input: ActivityEventInput,
): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  try {
    const parsed = activityEventSchema.parse(input);
    const supabase = createClient();
    await supabase.from('activity_events').insert({
      user_id: userId,
      type: parsed.type,
      visibility_key: parsed.visibilityKey,
      payload: parsed.payload as NonNullable<Json>,
    });
  } catch {
    // Best-effort only: never interrupt meal, habit, or workout logging
  }
}
