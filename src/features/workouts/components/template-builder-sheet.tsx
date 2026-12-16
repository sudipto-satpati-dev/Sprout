'use client';

import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ExercisePickerSheet } from '@/features/workouts/components/exercise-picker-sheet';
import {
  deleteWorkoutTemplateWithOffline,
  upsertWorkoutTemplateWithOffline,
} from '@/features/workouts/queries';
import type { WorkoutTemplateWithExercises } from '@/features/workouts/types';
import { DEFAULT_REST_SECONDS, formatMuscleLabel } from '@/lib/nutrition';
import type { Exercise } from '@/types';

interface BuilderExerciseRow {
  id?: string;
  exercise: Exercise;
  target_sets: number;
  target_reps_min: number;
  target_reps_max: number;
  rest_seconds: number;
}

interface TemplateBuilderSheetProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  exercises: Exercise[];
  initialTemplate?: WorkoutTemplateWithExercises | null;
  onExerciseCreated?: (exercise: Exercise) => void;
  onSaved: (template: WorkoutTemplateWithExercises) => void;
  onDeleted?: (templateId: string) => void;
}

export function TemplateBuilderSheet({
  open,
  onClose,
  userId,
  exercises,
  initialTemplate,
  onExerciseCreated,
  onSaved,
  onDeleted,
}: TemplateBuilderSheetProps) {
  const [name, setName] = useState(initialTemplate?.name ?? '');
  const [notes, setNotes] = useState(initialTemplate?.notes ?? '');
  const [rows, setRows] = useState<BuilderExerciseRow[]>(
    initialTemplate?.exercises.map((item) => ({
      id: item.id,
      exercise: item.exercise,
      target_sets: item.target_sets,
      target_reps_min: item.target_reps_min,
      target_reps_max: item.target_reps_max,
      rest_seconds: item.rest_seconds,
    })) ?? [],
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function moveRow(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    setRows((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(target, 0, moved);
      return next;
    });
  }

  function removeRow(index: number) {
    setRows((prev) => prev.filter((_, idx) => idx !== index));
  }

  function updateRow(index: number, patch: Partial<BuilderExerciseRow>) {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Enter a template name');
      return;
    }
    if (rows.length === 0) {
      setError('Add at least one exercise to your template');
      return;
    }

    setSaving(true);
    try {
      const exerciseById = new Map<string, Exercise>(exercises.map((ex) => [ex.id, ex]));
      for (const r of rows) {
        exerciseById.set(r.exercise.id, r.exercise);
      }

      const { template } = await upsertWorkoutTemplateWithOffline(
        userId,
        {
          id: initialTemplate?.id,
          name: name.trim(),
          notes: notes.trim() || null,
          exercises: rows.map((r, idx) => ({
            id: r.id,
            exercise_id: r.exercise.id,
            position: idx,
            target_sets: Math.max(1, Math.min(30, r.target_sets)),
            target_reps_min: Math.max(1, Math.min(200, r.target_reps_min)),
            target_reps_max: Math.max(
              r.target_reps_min,
              Math.min(200, r.target_reps_max),
            ),
            rest_seconds: Math.max(0, Math.min(600, r.rest_seconds)),
          })),
        },
        exerciseById,
      );
      onSaved(template);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save template');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!initialTemplate) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteWorkoutTemplateWithOffline(userId, initialTemplate.id);
      onDeleted?.(initialTemplate.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete template');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <BottomSheetBackdrop
        ariaLabel={initialTemplate ? 'Edit workout template' : 'New workout template'}
        onClose={onClose}
      >
        <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border-t border-border bg-card px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
          <div className="mx-auto h-1 w-10 rounded-full bg-border" />
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">
              {initialTemplate ? 'Edit template' : 'New workout template'}
            </h2>
            <div className="flex items-center gap-1">
              {initialTemplate ? (
                <button
                  type="button"
                  disabled={saving || deleting}
                  onClick={() => setConfirmDeleteOpen(true)}
                  aria-label="Delete template"
                  title="Delete template"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  {deleting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close template builder"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="tpl-name" className="text-xs font-semibold text-foreground">
                Template name
              </label>
              <Input
                id="tpl-name"
                placeholder="e.g. Push Day"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tpl-notes"
                className="text-xs font-semibold text-foreground"
              >
                Notes (optional)
              </label>
              <Input
                id="tpl-notes"
                placeholder="Chest, shoulders & triceps"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Exercises ({rows.length})
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-9"
                  onClick={() => setPickerOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add exercises
                </Button>
              </div>

              {rows.length === 0 ? (
                <div className="rounded-[16px] border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Tap &ldquo;Add exercises&rdquo; to build your routine.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {rows.map((row, idx) => (
                    <div
                      key={`${row.exercise.id}-${idx}`}
                      className="rounded-[16px] border border-border bg-background p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {row.exercise.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatMuscleLabel(row.exercise.primary_muscle)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveRow(idx, -1)}
                            aria-label={`Move ${row.exercise.name} up`}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted disabled:opacity-30"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === rows.length - 1}
                            onClick={() => moveRow(idx, 1)}
                            aria-label={`Move ${row.exercise.name} down`}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted disabled:opacity-30"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            aria-label={`Remove ${row.exercise.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <label className="space-y-1 text-[11px] text-muted-foreground">
                          <span>Sets</span>
                          <Input
                            type="number"
                            min={1}
                            max={30}
                            className="h-9 text-center text-sm"
                            value={row.target_sets}
                            onChange={(e) =>
                              updateRow(idx, {
                                target_sets: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-muted-foreground">
                          <span>Target reps</span>
                          <Input
                            type="number"
                            min={1}
                            max={200}
                            className="h-9 text-center text-sm"
                            value={row.target_reps_min}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              updateRow(idx, {
                                target_reps_min: val,
                                target_reps_max: Math.max(val, row.target_reps_max),
                              });
                            }}
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-muted-foreground">
                          <span>Rest (sec)</span>
                          <Input
                            type="number"
                            min={0}
                            max={600}
                            step={15}
                            className="h-9 text-center text-sm"
                            value={row.rest_seconds}
                            onChange={(e) =>
                              updateRow(idx, {
                                rest_seconds: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error ? (
              <p className="rounded-[12px] bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                {error}
              </p>
            ) : null}

            <div className="space-y-2 pt-1">
              <Button type="submit" disabled={saving || deleting} className="w-full">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save template
              </Button>
              {initialTemplate ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={saving || deleting}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Delete template
                </Button>
              ) : null}
            </div>
          </form>
        </div>
      </BottomSheetBackdrop>

      <ExercisePickerSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        userId={userId}
        exercises={exercises}
        alreadyAddedIds={new Set(rows.map((r) => r.exercise.id))}
        onExerciseCreated={onExerciseCreated}
        onConfirmSelection={(picked) => {
          setRows((prev) => [
            ...prev,
            ...picked.map((ex) => ({
              exercise: ex,
              target_sets: 3,
              target_reps_min: ex.is_cardio ? 15 : 8,
              target_reps_max: ex.is_cardio ? 30 : 12,
              rest_seconds: DEFAULT_REST_SECONDS,
            })),
          ]);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteOpen && Boolean(initialTemplate)}
        title={`Delete "${initialTemplate?.name ?? 'template'}"?`}
        description="Past workout sessions using this template are kept."
        confirmLabel="Delete template"
        loadingLabel="Deleting..."
        loading={deleting}
        onConfirm={async () => {
          setConfirmDeleteOpen(false);
          await handleDelete();
        }}
        onClose={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
