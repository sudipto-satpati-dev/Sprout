'use client';

import { ArrowLeft, Check, Globe, Loader2, Monitor, Moon, Sun } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { preferencesUpdateSchema } from '@/features/profile/schemas';
import type { UnitSystem } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';
import type { Profile, ThemePreference } from '@/types';

interface PreferencesFormProps {
  profile: Profile;
}

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}[] = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

export function PreferencesForm({ profile }: PreferencesFormProps) {
  const router = useRouter();
  const { setTheme: applyTheme } = useTheme();
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(
    profile.unit_system === 'imperial' ? 'imperial' : 'metric',
  );
  const [theme, setTheme] = useState<ThemePreference>(
    profile.theme === 'light' || profile.theme === 'dark' ? profile.theme : 'system',
  );
  const [timezone, setTimezone] = useState(profile.timezone || 'UTC');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSaved(false);

    const parsed = preferencesUpdateSchema.safeParse({
      unitSystem,
      theme,
      timezone,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid preferences.');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({
          unit_system: parsed.data.unitSystem,
          theme: parsed.data.theme,
          timezone: parsed.data.timezone,
        })
        .eq('id', profile.id);

      if (error) {
        setFormError(error.message);
        setSaving(false);
        return;
      }

      applyTheme(parsed.data.theme);
      setSaving(false);
      setSaved(true);
      router.refresh();
    } catch {
      setFormError('Could not save preferences right now.');
      setSaving(false);
    }
  }

  function handleDetectTimezone() {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected) {
      setTimezone(detected);
      setSaved(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <div className="flex items-center gap-2">
        <Link
          href="/me"
          aria-label="Back to Me"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Units &amp; theme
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

      <section aria-labelledby="units-heading" className="space-y-3">
        <h3 id="units-heading" className="px-1 text-base font-semibold text-foreground">
          Measurement units
        </h3>
        <Card className="space-y-2 p-2">
          <button
            type="button"
            onClick={() => {
              setUnitSystem('metric');
              setSaved(false);
            }}
            className={cn(
              'flex min-h-[52px] w-full items-center justify-between rounded-[14px] px-3.5 py-2.5 text-left transition-colors',
              unitSystem === 'metric'
                ? 'bg-primary-soft text-foreground'
                : 'hover:bg-muted',
            )}
          >
            <div>
              <p className="text-sm font-semibold">Metric</p>
              <p className="text-xs text-muted-foreground">kg, cm, ml</p>
            </div>
            {unitSystem === 'metric' ? (
              <Check className="h-5 w-5 text-brand-text" />
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => {
              setUnitSystem('imperial');
              setSaved(false);
            }}
            className={cn(
              'flex min-h-[52px] w-full items-center justify-between rounded-[14px] px-3.5 py-2.5 text-left transition-colors',
              unitSystem === 'imperial'
                ? 'bg-primary-soft text-foreground'
                : 'hover:bg-muted',
            )}
          >
            <div>
              <p className="text-sm font-semibold">Imperial</p>
              <p className="text-xs text-muted-foreground">lb, ft / in, fl oz</p>
            </div>
            {unitSystem === 'imperial' ? (
              <Check className="h-5 w-5 text-brand-text" />
            ) : null}
          </button>
        </Card>
      </section>

      <section aria-labelledby="theme-heading" className="space-y-3">
        <h3 id="theme-heading" className="px-1 text-base font-semibold text-foreground">
          Appearance
        </h3>
        <Card className="p-2">
          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-1.5">
            {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
              const active = theme === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setTheme(value);
                    applyTheme(value);
                    setSaved(false);
                  }}
                  className={cn(
                    'flex min-h-[48px] items-center justify-center gap-1.5 rounded-[14px] text-sm font-semibold transition-all',
                    active
                      ? 'bg-primary text-primary-foreground shadow-2xs'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </Card>
      </section>

      <section aria-labelledby="timezone-heading" className="space-y-3">
        <h3
          id="timezone-heading"
          className="px-1 text-base font-semibold text-foreground"
        >
          Timezone
        </h3>
        <Card className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
              <Globe className="h-4 w-4 text-brand-text" strokeWidth={1.75} />
              {timezone}
            </p>
            <p className="text-xs text-muted-foreground">
              Used for your daily log dates and reminders
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleDetectTimezone}
          >
            Sync
          </Button>
        </Card>
      </section>

      <Button type="submit" disabled={saving} className="w-full">
        {saving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : saved ? (
          <>
            <Check className="h-4 w-4" />
            Saved
          </>
        ) : (
          'Save preferences'
        )}
      </Button>
    </form>
  );
}
