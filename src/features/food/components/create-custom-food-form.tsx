'use client';

import { ArrowLeft, Check, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { createCustomFoodClient } from '@/features/food/client-queries';
import {
  createCustomFoodSchema,
  SERVING_UNITS,
  type ServingUnitOption,
} from '@/features/food/schemas';
import {
  computePer100gFromServing,
  GENERIC_UNIT_GRAMS,
  MAX_FOOD_KCAL_PER_100G,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

interface CreateCustomFoodFormProps {
  userId: string;
  initialName?: string;
}

const DEFAULT_GRAMS_BY_UNIT: Record<ServingUnitOption, number> = {
  g: 1,
  ml: 1,
  piece: 50,
  slice: 30,
  bowl: GENERIC_UNIT_GRAMS.bowl ?? 250,
  cup: GENERIC_UNIT_GRAMS.cup ?? 240,
  tbsp: GENERIC_UNIT_GRAMS.tbsp ?? 15,
  tsp: GENERIC_UNIT_GRAMS.tsp ?? 5,
  serving: 100,
};

export function CreateCustomFoodForm({
  userId,
  initialName = '',
}: CreateCustomFoodFormProps) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [brand, setBrand] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [servingAmount, setServingAmount] = useState('100');
  const [servingUnit, setServingUnit] = useState<ServingUnitOption>('g');
  const [gramsPerUnit, setGramsPerUnit] = useState('1');
  const [kcal, setKcal] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [carbsG, setCarbsG] = useState('');
  const [fatG, setFatG] = useState('');
  const [fiberG, setFiberG] = useState('');
  const [aliasesRaw, setAliasesRaw] = useState('');
  const [shareWithCommunity, setShareWithCommunity] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const isWeightOrVolume = servingUnit === 'g' || servingUnit === 'ml';

  function handleUnitChange(nextUnit: ServingUnitOption) {
    setServingUnit(nextUnit);
    if (nextUnit === 'g' || nextUnit === 'ml') {
      setGramsPerUnit('1');
      if (servingAmount === '1') {
        setServingAmount('100');
      }
    } else {
      setGramsPerUnit(String(DEFAULT_GRAMS_BY_UNIT[nextUnit]));
      if (servingAmount === '100') {
        setServingAmount('1');
      }
    }
  }

  const preview = useMemo(() => {
    const amountNum = Number.parseFloat(servingAmount);
    const unitGramsNum = Number.parseFloat(gramsPerUnit);
    const totalGrams = isWeightOrVolume
      ? amountNum
      : amountNum * (Number.isFinite(unitGramsNum) ? unitGramsNum : 0);

    if (!Number.isFinite(totalGrams) || totalGrams <= 0) {
      return {
        kcal_100: 0,
        protein_100: 0,
        carbs_100: 0,
        fat_100: 0,
        fiber_100: 0,
      };
    }

    return computePer100gFromServing({
      servingGrams: totalGrams,
      kcal: Math.max(0, Number.parseFloat(kcal) || 0),
      proteinG: Math.max(0, Number.parseFloat(proteinG) || 0),
      carbsG: Math.max(0, Number.parseFloat(carbsG) || 0),
      fatG: Math.max(0, Number.parseFloat(fatG) || 0),
      fiberG: Math.max(0, Number.parseFloat(fiberG) || 0),
    });
  }, [
    carbsG,
    fatG,
    fiberG,
    gramsPerUnit,
    isWeightOrVolume,
    kcal,
    proteinG,
    servingAmount,
  ]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const candidate = {
      name,
      brand,
      cuisine,
      servingAmount: Number.parseFloat(servingAmount),
      servingUnit,
      gramsPerUnit: isWeightOrVolume ? 1 : Number.parseFloat(gramsPerUnit),
      kcal: Number.parseFloat(kcal),
      proteinG: Number.parseFloat(proteinG || '0'),
      carbsG: Number.parseFloat(carbsG || '0'),
      fatG: Number.parseFloat(fatG || '0'),
      fiberG: Number.parseFloat(fiberG || '0'),
      aliasesRaw,
      shareWithCommunity,
    };

    const parsed = createCustomFoodSchema.safeParse(candidate);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: flat.name?.[0],
        brand: flat.brand?.[0],
        servingAmount: flat.servingAmount?.[0],
        gramsPerUnit: flat.gramsPerUnit?.[0],
        kcal: flat.kcal?.[0],
        proteinG: flat.proteinG?.[0],
        carbsG: flat.carbsG?.[0],
        fatG: flat.fatG?.[0],
        fiberG: flat.fiberG?.[0],
      });
      return;
    }

    setSaving(true);
    try {
      const created = await createCustomFoodClient(userId, parsed.data);
      setSavedToast(true);
      router.push(`/food/${created.id}`);
      router.refresh();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not save food. Please try again.',
      );
      setSaving(false);
    }
  }

  const exceedsDensity = preview.kcal_100 > MAX_FOOD_KCAL_PER_100G;

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="flex items-center gap-2">
        <Link
          href="/food"
          aria-label="Back to Food search"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Create custom food
        </h2>
      </div>

      {formError ? (
        <div
          role="alert"
          className="rounded-[14px] border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          {formError}
        </div>
      ) : null}

      {savedToast ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[14px] border border-emerald/35 bg-primary-soft px-4 py-3 text-sm font-medium text-brand-text"
        >
          <Check className="h-4 w-4 shrink-0" />
          Nice work! Food saved.
        </div>
      ) : null}

      <Card className="space-y-4 p-4">
        <div>
          <label
            htmlFor="custom-food-name"
            className="mb-1.5 block text-xs font-semibold text-foreground"
          >
            Food name
          </label>
          <Input
            id="custom-food-name"
            type="text"
            placeholder="e.g. Homemade Masala Oats"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          {fieldErrors.name ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="custom-food-brand"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Brand <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Input
              id="custom-food-brand"
              type="text"
              placeholder="e.g. Homemade"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="custom-food-cuisine"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Category{' '}
              <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Input
              id="custom-food-cuisine"
              type="text"
              placeholder="e.g. Indian"
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="custom-food-serving-amount"
            className="mb-1.5 block text-xs font-semibold text-foreground"
          >
            Serving size
          </label>
          <div className="grid grid-cols-12 gap-3">
            <div className="col-span-7">
              <Input
                id="custom-food-serving-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0.1"
                placeholder="100"
                value={servingAmount}
                onChange={(e) => setServingAmount(e.target.value)}
                required
              />
            </div>
            <div className="col-span-5">
              <select
                aria-label="Serving unit"
                value={servingUnit}
                onChange={(e) => handleUnitChange(e.target.value as ServingUnitOption)}
                className="min-h-[48px] w-full rounded-[14px] border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {SERVING_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {fieldErrors.servingAmount ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {fieldErrors.servingAmount}
            </p>
          ) : null}
        </div>

        {!isWeightOrVolume ? (
          <div>
            <label
              htmlFor="custom-food-unit-grams"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Weight per 1 {servingUnit} (grams)
            </label>
            <Input
              id="custom-food-unit-grams"
              type="number"
              inputMode="decimal"
              step="any"
              min="1"
              placeholder="50"
              value={gramsPerUnit}
              onChange={(e) => setGramsPerUnit(e.target.value)}
              required
            />
            {fieldErrors.gramsPerUnit ? (
              <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
                {fieldErrors.gramsPerUnit}
              </p>
            ) : null}
          </div>
        ) : null}

        <div>
          <label
            htmlFor="custom-food-kcal"
            className="mb-1.5 block text-xs font-semibold text-foreground"
          >
            Calories per serving
          </label>
          <div className="relative">
            <Input
              id="custom-food-kcal"
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder="165"
              value={kcal}
              onChange={(e) => setKcal(e.target.value)}
              className="pr-14"
              required
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
              kcal
            </span>
          </div>
          {fieldErrors.kcal ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {fieldErrors.kcal}
            </p>
          ) : null}
        </div>

        <div className="space-y-2 pt-1">
          <span className="block text-xs font-semibold text-foreground">
            Macros per serving
          </span>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="custom-food-protein"
                className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-macro-protein" />
                Protein (g)
              </label>
              <Input
                id="custom-food-protein"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                placeholder="0"
                value={proteinG}
                onChange={(e) => setProteinG(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="custom-food-carbs"
                className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-macro-carbs" />
                Carbs (g)
              </label>
              <Input
                id="custom-food-carbs"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                placeholder="0"
                value={carbsG}
                onChange={(e) => setCarbsG(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="custom-food-fat"
                className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-macro-fat" />
                Fat (g)
              </label>
              <Input
                id="custom-food-fat"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                placeholder="0"
                value={fatG}
                onChange={(e) => setFatG(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="custom-food-fiber"
                className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-macro-fiber" />
                Fiber (g)
              </label>
              <Input
                id="custom-food-fiber"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                placeholder="0"
                value={fiberG}
                onChange={(e) => setFiberG(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="custom-food-aliases"
            className="mb-1.5 block text-xs font-semibold text-foreground"
          >
            Alternate names{' '}
            <span className="font-normal text-muted-foreground">
              (optional, comma-separated)
            </span>
          </label>
          <Input
            id="custom-food-aliases"
            type="text"
            placeholder="e.g. masala oats, savory oatmeal"
            value={aliasesRaw}
            onChange={(e) => setAliasesRaw(e.target.value)}
          />
        </div>
      </Card>

      {/* Community Share Toggle */}
      <Card className="flex items-center justify-between gap-3 p-4">
        <span className="text-sm text-foreground">
          Share with community database (after review)
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={shareWithCommunity}
          aria-label="Share with community database (after review)"
          onClick={() => setShareWithCommunity((prev) => !prev)}
          className={cn(
            'relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            shareWithCommunity ? 'bg-primary' : 'bg-muted',
          )}
        >
          <span
            className={cn(
              'pointer-events-none inline-block h-5 w-5 translate-y-1 transform rounded-full bg-card shadow-xs transition duration-200',
              shareWithCommunity ? 'translate-x-6' : 'translate-x-1',
            )}
          />
        </button>
      </Card>

      {/* Live Per 100 g Preview Card */}
      <Card
        className={cn(
          'p-4 border',
          exceedsDensity
            ? 'border-destructive/40 bg-destructive/5'
            : 'border-emerald/25 bg-card',
        )}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            Per {servingUnit === 'ml' ? '100 ml' : '100 g'} preview
          </h3>
          <span
            className={cn(
              'text-base font-bold',
              exceedsDensity ? 'text-destructive' : 'text-brand-text',
            )}
          >
            {Math.round(preview.kcal_100)} kcal
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 border-t border-border/60 pt-2.5 text-left">
          <div>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-macro-protein" />
              Protein
            </span>
            <span className="mt-0.5 block text-xs font-bold text-foreground">
              {preview.protein_100} g
            </span>
          </div>
          <div>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-macro-carbs" />
              Carbs
            </span>
            <span className="mt-0.5 block text-xs font-bold text-foreground">
              {preview.carbs_100} g
            </span>
          </div>
          <div>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-macro-fat" />
              Fat
            </span>
            <span className="mt-0.5 block text-xs font-bold text-foreground">
              {preview.fat_100} g
            </span>
          </div>
          <div>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-macro-fiber" />
              Fiber
            </span>
            <span className="mt-0.5 block text-xs font-bold text-foreground">
              {preview.fiber_100} g
            </span>
          </div>
        </div>
      </Card>

      <Button type="submit" disabled={saving} className="w-full">
        {saving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : (
          'Save food'
        )}
      </Button>
    </form>
  );
}
