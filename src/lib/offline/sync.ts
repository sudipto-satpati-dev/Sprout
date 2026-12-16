import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { listQueuedMutations, removeQueuedMutation, updateQueuedMutation } from './queue';
import type { QueuedMutation } from './types';

export async function executeQueuedMutation(
  supabase: SupabaseClient<Database>,
  mutation: QueuedMutation,
): Promise<void> {
  switch (mutation.kind) {
    case 'add_meal': {
      const { mealLogId, logDate, meal, isHomeCooked, recipeId, items } =
        mutation.payload;
      const { error: logErr } = await supabase.from('meal_logs').upsert(
        {
          id: mealLogId,
          user_id: mutation.userId,
          log_date: logDate,
          meal,
          is_home_cooked: isHomeCooked,
          ...(recipeId ? { recipe_id: recipeId } : {}),
        },
        { onConflict: 'id' },
      );
      if (logErr) throw new Error(logErr.message);

      if (items.length > 0) {
        const { error: itemsErr } = await supabase.from('meal_log_items').upsert(
          items.map((item) => ({
            id: item.id,
            meal_log_id: mealLogId,
            user_id: mutation.userId,
            food_id: item.food_id,
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            grams: item.grams,
            kcal: item.kcal,
            protein_g: item.protein_g,
            carbs_g: item.carbs_g,
            fat_g: item.fat_g,
            fiber_g: item.fiber_g,
            source: item.source,
            match_confidence: item.match_confidence,
          })),
          { onConflict: 'id' },
        );
        if (itemsErr) throw new Error(itemsErr.message);
      }
      return;
    }

    case 'update_meal_item': {
      const { itemId, quantity, unit, grams, kcal, protein_g, carbs_g, fat_g, fiber_g } =
        mutation.payload;
      const { error } = await supabase
        .from('meal_log_items')
        .update({
          quantity,
          unit,
          grams,
          kcal,
          protein_g,
          carbs_g,
          fat_g,
          fiber_g,
        })
        .eq('id', itemId)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'delete_meal_item': {
      const { error } = await supabase
        .from('meal_log_items')
        .delete()
        .eq('id', mutation.payload.itemId)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'toggle_home_cooked': {
      const { logDate, meal, isHomeCooked } = mutation.payload;
      const { error } = await supabase
        .from('meal_logs')
        .update({ is_home_cooked: isHomeCooked })
        .eq('user_id', mutation.userId)
        .eq('log_date', logDate)
        .eq('meal', meal);
      if (error) throw new Error(error.message);
      return;
    }

    case 'add_water': {
      const { id, logDate, amountMl, createdAt } = mutation.payload;
      const { error } = await supabase.from('water_logs').upsert(
        {
          id,
          user_id: mutation.userId,
          log_date: logDate,
          amount_ml: amountMl,
          created_at: createdAt,
        },
        { onConflict: 'id' },
      );
      if (error) throw new Error(error.message);
      return;
    }

    case 'delete_water': {
      const { error } = await supabase
        .from('water_logs')
        .delete()
        .eq('id', mutation.payload.id)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'upsert_weight': {
      const { id, logDate, weightKg, note } = mutation.payload;
      const { error } = await supabase.from('weight_logs').upsert(
        {
          id,
          user_id: mutation.userId,
          log_date: logDate,
          weight_kg: weightKg,
          note,
        },
        { onConflict: 'user_id,log_date' },
      );
      if (error) throw new Error(error.message);
      return;
    }

    case 'upsert_body_measurement': {
      const {
        id,
        logDate,
        waistCm,
        chestCm,
        hipsCm,
        armCm,
        thighCm,
        bodyFatPct,
      } = mutation.payload;
      const { error } = await supabase.from('body_measurements').upsert(
        {
          id,
          user_id: mutation.userId,
          log_date: logDate,
          waist_cm: waistCm,
          chest_cm: chestCm,
          hips_cm: hipsCm,
          arm_cm: armCm,
          thigh_cm: thighCm,
          body_fat_pct: bodyFatPct,
        },
        { onConflict: 'user_id,log_date' },
      );
      if (error) throw new Error(error.message);
      return;
    }

    case 'delete_body_measurement': {
      const { error } = await supabase
        .from('body_measurements')
        .delete()
        .eq('id', mutation.payload.id)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'upsert_habit_log': {
      const { id, habitId, logDate, value, status } = mutation.payload;
      const { error } = await supabase.from('habit_logs').upsert(
        {
          id,
          habit_id: habitId,
          user_id: mutation.userId,
          log_date: logDate,
          value,
          status,
        },
        { onConflict: 'habit_id,log_date' },
      );
      if (error) throw new Error(error.message);
      return;
    }

    case 'delete_habit_log': {
      const { habitId, logDate } = mutation.payload;
      const { error } = await supabase
        .from('habit_logs')
        .delete()
        .eq('habit_id', habitId)
        .eq('log_date', logDate)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'upsert_daily_checkin': {
      const p = mutation.payload;
      const { error } = await supabase.from('daily_checkins').upsert(
        {
          id: p.id,
          user_id: mutation.userId,
          log_date: p.logDate,
          sleep_hours: p.sleepHours,
          bed_time: p.bedTime,
          wake_time: p.wakeTime,
          mood: p.mood,
          energy: p.energy,
          stress: p.stress,
          steps: p.steps,
          note: p.note,
          is_rest_day: p.isRestDay,
          is_sick_day: p.isSickDay,
        },
        { onConflict: 'user_id,log_date' },
      );
      if (error) throw new Error(error.message);
      return;
    }

    case 'save_workout_session': {
      const p = mutation.payload;
      const { error: sessErr } = await supabase.from('workout_sessions').upsert(
        {
          id: p.sessionId,
          user_id: mutation.userId,
          template_id: p.templateId,
          name: p.name,
          log_date: p.logDate,
          started_at: p.startedAt,
          ended_at: p.endedAt,
          notes: p.notes,
          est_kcal_burned: p.estKcalBurned,
        },
        { onConflict: 'id' },
      );
      if (sessErr) throw new Error(sessErr.message);

      const { error: delSetsErr } = await supabase
        .from('workout_sets')
        .delete()
        .eq('session_id', p.sessionId)
        .eq('user_id', mutation.userId);
      if (delSetsErr) throw new Error(delSetsErr.message);

      if (p.sets.length > 0) {
        const { error: setsErr } = await supabase.from('workout_sets').upsert(
          p.sets.map((s) => ({
            id: s.id,
            session_id: p.sessionId,
            user_id: mutation.userId,
            exercise_id: s.exercise_id,
            exercise_position: s.exercise_position,
            set_index: s.set_index,
            reps: s.reps,
            weight_kg: s.weight_kg,
            duration_sec: s.duration_sec,
            distance_m: s.distance_m,
            rpe: s.rpe,
            is_warmup: s.is_warmup,
            is_pr: s.is_pr,
            est_1rm: s.est_1rm,
          })),
          { onConflict: 'id' },
        );
        if (setsErr) throw new Error(setsErr.message);
      }
      return;
    }

    case 'delete_workout_session': {
      const { error } = await supabase
        .from('workout_sessions')
        .delete()
        .eq('id', mutation.payload.sessionId)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'upsert_workout_template': {
      const p = mutation.payload;
      const { error: tplErr } = await supabase.from('workout_templates').upsert(
        {
          id: p.templateId,
          user_id: mutation.userId,
          name: p.name,
          notes: p.notes,
        },
        { onConflict: 'id' },
      );
      if (tplErr) throw new Error(tplErr.message);

      const { error: delExErr } = await supabase
        .from('workout_template_exercises')
        .delete()
        .eq('template_id', p.templateId);
      if (delExErr) throw new Error(delExErr.message);

      if (p.exercises.length > 0) {
        const { error: insExErr } = await supabase
          .from('workout_template_exercises')
          .insert(
            p.exercises.map((ex) => ({
              id: ex.id,
              template_id: p.templateId,
              exercise_id: ex.exercise_id,
              position: ex.position,
              target_sets: ex.target_sets,
              target_reps_min: ex.target_reps_min,
              target_reps_max: ex.target_reps_max,
              rest_seconds: ex.rest_seconds,
            })),
          );
        if (insExErr) throw new Error(insExErr.message);
      }
      return;
    }

    case 'delete_workout_template': {
      const { error } = await supabase
        .from('workout_templates')
        .delete()
        .eq('id', mutation.payload.templateId)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'create_custom_exercise': {
      const p = mutation.payload;
      const { error } = await supabase.from('exercises').upsert(
        {
          id: p.exerciseId,
          name: p.name,
          primary_muscle: p.primary_muscle,
          secondary_muscles: p.secondary_muscles,
          equipment: p.equipment,
          is_cardio: p.is_cardio,
          met: p.met,
          instructions: p.instructions,
          created_by: mutation.userId,
        },
        { onConflict: 'id' },
      );
      if (error) throw new Error(error.message);
      return;
    }

    case 'upsert_pantry_item': {
      const p = mutation.payload;
      const { error } = await supabase.from('pantry_items').upsert(
        {
          id: p.itemId,
          user_id: mutation.userId,
          food_id: p.food_id,
          name: p.name,
          quantity: p.quantity,
          unit: p.unit,
          grams: p.grams,
          category: p.category,
          expires_on: p.expires_on,
          is_staple: p.is_staple,
          updated_at: p.updated_at,
        },
        { onConflict: 'id' },
      );
      if (error) throw new Error(error.message);
      return;
    }

    case 'delete_pantry_item': {
      const { error } = await supabase
        .from('pantry_items')
        .delete()
        .eq('id', mutation.payload.itemId)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'upsert_shopping_item': {
      const p = mutation.payload;
      const { error } = await supabase.from('shopping_items').upsert(
        {
          id: p.itemId,
          user_id: mutation.userId,
          name: p.name,
          quantity: p.quantity,
          unit: p.unit,
          category: p.category,
          recipe_id: p.recipe_id,
          is_checked: p.is_checked,
        },
        { onConflict: 'id' },
      );
      if (error) throw new Error(error.message);
      return;
    }

    case 'toggle_shopping_item': {
      const { error } = await supabase
        .from('shopping_items')
        .update({ is_checked: mutation.payload.is_checked })
        .eq('id', mutation.payload.itemId)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'delete_shopping_item': {
      const { error } = await supabase
        .from('shopping_items')
        .delete()
        .eq('id', mutation.payload.itemId)
        .eq('user_id', mutation.userId);
      if (error) throw new Error(error.message);
      return;
    }

    case 'log_recipe_cook': {
      const p = mutation.payload;
      const { error } = await supabase.from('recipe_cooks').upsert(
        {
          id: p.cookId,
          user_id: mutation.userId,
          recipe_id: p.recipeId,
          cooked_on: p.cookedOn,
          servings: p.servings,
          rating: p.rating,
        },
        { onConflict: 'id' },
      );
      if (error) throw new Error(error.message);
      return;
    }
  }
}

export interface FlushResult {
  synced: number;
  failed: number;
  remaining: number;
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg =
    err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('load failed') ||
    msg.includes('fetch') ||
    msg.includes('offline')
  );
}

export async function flushOfflineQueue(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<FlushResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const pending = await listQueuedMutations(userId);
    return { synced: 0, failed: 0, remaining: pending.length };
  }

  const queue = await listQueuedMutations(userId);
  let synced = 0;
  let failed = 0;

  for (const mutation of queue) {
    try {
      await executeQueuedMutation(supabase, mutation);
      await removeQueuedMutation(mutation.id);
      synced++;
    } catch (err) {
      failed++;
      const message = err instanceof Error ? err.message : 'Sync failed';
      await updateQueuedMutation({
        ...mutation,
        retryCount: mutation.retryCount + 1,
        lastError: message,
      });

      // Stop flushing further items if network dropped so FIFO order is preserved
      if (isLikelyNetworkError(err)) {
        break;
      }
    }
  }

  const remaining = (await listQueuedMutations(userId)).length;
  return { synced, failed, remaining };
}
