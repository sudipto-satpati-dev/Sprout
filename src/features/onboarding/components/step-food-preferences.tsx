'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { OnboardingDraft } from '@/features/onboarding/schemas';
import type { DietType } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

interface StepFoodPreferencesProps {
  draft: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}

const DIET_OPTIONS: { value: DietType; label: string }[] = [
  { value: 'omnivore', label: 'Anything' },
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'pescatarian', label: 'Pescatarian' },
  { value: 'keto', label: 'Keto' },
];

const DEFAULT_ALLERGIES = [
  'Peanuts',
  'Tree nuts',
  'Dairy',
  'Gluten',
  'Eggs',
  'Shellfish',
  'Soy',
  'Fish',
];

const CUISINE_OPTIONS = [
  'Indian',
  'Italian',
  'Mexican',
  'Asian',
  'Mediterranean',
  'Continental',
];

export function StepFoodPreferences({ draft, onChange }: StepFoodPreferencesProps) {
  const [addingCustomAllergy, setAddingCustomAllergy] = useState(false);
  const [customAllergyText, setCustomAllergyText] = useState('');

  const allAllergyChips = Array.from(new Set([...DEFAULT_ALLERGIES, ...draft.allergies]));

  function toggleListItem(key: 'allergies' | 'cuisines', item: string) {
    const current = draft[key];
    const exists = current.includes(item);
    onChange({
      [key]: exists ? current.filter((entry) => entry !== item) : [...current, item],
    });
  }

  function handleAddCustomAllergy() {
    const cleaned = customAllergyText.trim();
    if (!cleaned) return;
    if (!draft.allergies.includes(cleaned)) {
      onChange({ allergies: [...draft.allergies, cleaned] });
    }
    setCustomAllergyText('');
    setAddingCustomAllergy(false);
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-foreground">
        Your food preferences
      </h1>

      {/* Diet (Single Select) */}
      <section aria-labelledby="diet-heading" className="space-y-3">
        <h2 id="diet-heading" className="text-base font-semibold text-foreground">
          Diet
        </h2>
        <div role="radiogroup" aria-label="Diet" className="flex flex-wrap gap-2.5">
          {DIET_OPTIONS.map((option) => {
            const active = draft.diet === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ diet: option.value })}
                className={cn(
                  'min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold transition-all active:scale-95',
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'border border-border bg-card text-foreground hover:bg-muted',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Allergies / avoid (Multi Select) */}
      <section aria-labelledby="allergies-heading" className="space-y-3">
        <h2 id="allergies-heading" className="text-base font-semibold text-foreground">
          Allergies / avoid
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {allAllergyChips.map((item) => {
            const selected = draft.allergies.includes(item);
            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleListItem('allergies', item)}
                className={cn(
                  'min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold transition-all active:scale-95',
                  selected
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'border border-border bg-card text-foreground hover:bg-muted',
                )}
              >
                {item}
              </button>
            );
          })}

          {!addingCustomAllergy ? (
            <button
              type="button"
              onClick={() => setAddingCustomAllergy(true)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-dashed border-border bg-transparent px-4 py-2 text-sm font-semibold text-muted-foreground transition-all hover:bg-muted hover:text-foreground active:scale-95"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              Add other
            </button>
          ) : null}
        </div>

        {addingCustomAllergy ? (
          <div className="flex items-center gap-2 pt-1">
            <Input
              type="text"
              aria-label="Custom allergy or ingredient to avoid"
              placeholder="e.g. Sesame, Mustard"
              value={customAllergyText}
              onChange={(e) => setCustomAllergyText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomAllergy();
                }
              }}
              autoFocus
            />
            <Button type="button" size="sm" onClick={handleAddCustomAllergy}>
              Add
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setAddingCustomAllergy(false);
                setCustomAllergyText('');
              }}
            >
              Cancel
            </Button>
          </div>
        ) : null}
      </section>

      {/* Favorite cuisines (Multi Select) */}
      <section aria-labelledby="cuisines-heading" className="space-y-3">
        <h2 id="cuisines-heading" className="text-base font-semibold text-foreground">
          Favorite cuisines
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {CUISINE_OPTIONS.map((cuisine) => {
            const selected = draft.cuisines.includes(cuisine);
            return (
              <button
                key={cuisine}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleListItem('cuisines', cuisine)}
                className={cn(
                  'min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold transition-all active:scale-95',
                  selected
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'border border-border bg-card text-foreground hover:bg-muted',
                )}
              >
                {cuisine}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
