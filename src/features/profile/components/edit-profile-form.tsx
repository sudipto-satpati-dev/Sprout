'use client';

import { ArrowLeft, Check, Globe, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  UsernameField,
  type UsernameAvailabilityStatus,
} from '@/features/auth/components/username-field';
import { profileUpdateSchema } from '@/features/profile/schemas';
import type { DietType } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';
import type { Profile } from '@/types';

interface EditProfileFormProps {
  profile: Profile;
}

const DIET_OPTIONS: { value: DietType; label: string }[] = [
  { value: 'omnivore', label: 'Anything' },
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'pescatarian', label: 'Pescatarian' },
  { value: 'keto', label: 'Keto' },
  { value: 'other', label: 'Other' },
];

export function EditProfileForm({ profile }: EditProfileFormProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(profile.display_name ?? '');
  const [username, setUsername] = useState(profile.username);
  const [diet, setDiet] = useState<DietType>(profile.diet ?? 'omnivore');
  const [timezone, setTimezone] = useState(profile.timezone || 'UTC');
  const [usernameStatus, setUsernameStatus] =
    useState<UsernameAvailabilityStatus>('unchanged');
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    username?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSaved(false);

    const parsed = profileUpdateSchema.safeParse({
      displayName,
      username,
      diet,
      timezone,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        displayName: flat.displayName?.[0],
        username: flat.username?.[0],
      });
      return;
    }

    if (usernameStatus === 'taken') {
      setFieldErrors({
        username: `@${parsed.data.username} is already taken.`,
      });
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();

      if (parsed.data.username !== profile.username.toLowerCase()) {
        const { data: available } = await supabase.rpc('is_username_available', {
          p_username: parsed.data.username,
        });
        if (available === false) {
          setFieldErrors({
            username: `@${parsed.data.username} is already taken.`,
          });
          setSaving(false);
          return;
        }
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: parsed.data.displayName?.trim() || null,
          username: parsed.data.username,
          diet: parsed.data.diet,
          timezone: parsed.data.timezone,
        })
        .eq('id', profile.id);

      if (error) {
        setFormError(error.message);
        setSaving(false);
        return;
      }

      setSaving(false);
      setSaved(true);
      router.refresh();
    } catch {
      setFormError('Could not save profile changes. Please try again.');
      setSaving(false);
    }
  }

  function handleSyncTimezone() {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected) {
      setTimezone(detected);
      setSaved(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="flex items-center gap-2">
        <Link
          href="/me"
          aria-label="Back to Me"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-foreground">Edit profile</h2>
      </div>

      {formError ? (
        <div
          role="alert"
          className="rounded-[14px] border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          {formError}
        </div>
      ) : null}

      <Card className="space-y-4 p-4">
        <div>
          <label
            htmlFor="edit-display-name"
            className="mb-1.5 block text-xs font-medium text-muted-foreground"
          >
            Display name
          </label>
          <Input
            id="edit-display-name"
            type="text"
            placeholder="Your name"
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              setSaved(false);
            }}
          />
          {fieldErrors.displayName ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {fieldErrors.displayName}
            </p>
          ) : null}
        </div>

        <UsernameField
          id="edit-username"
          value={username}
          currentUsername={profile.username}
          onChange={(next) => {
            setUsername(next);
            setSaved(false);
          }}
          externalError={fieldErrors.username}
          onAvailabilityChange={setUsernameStatus}
        />

        <div>
          <span className="mb-2 block text-xs font-medium text-muted-foreground">
            Diet preference
          </span>
          <div className="flex flex-wrap gap-2">
            {DIET_OPTIONS.map((option) => {
              const active = diet === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setDiet(option.value);
                    setSaved(false);
                  }}
                  className={cn(
                    'min-h-[44px] rounded-full px-3.5 text-xs font-semibold transition-all',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-card text-foreground hover:bg-muted',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-border/60 pt-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Timezone</p>
              <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
                <Globe className="h-4 w-4 text-brand-text" strokeWidth={1.75} />
                {timezone}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleSyncTimezone}
            >
              Detect
            </Button>
          </div>
        </div>
      </Card>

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
          'Save profile'
        )}
      </Button>
    </form>
  );
}
