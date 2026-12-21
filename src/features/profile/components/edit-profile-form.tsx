'use client';

import { ArrowLeft, Camera, Check, Globe, Loader2, Trash2, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  UsernameField,
  type UsernameAvailabilityStatus,
} from '@/features/auth/components/username-field';
import { removeUserAvatar, uploadUserAvatar } from '@/features/profile/avatar';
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

function getInitials(displayName?: string | null, username?: string | null): string {
  const source = (displayName?.trim() || username?.trim() || '').trim();
  if (!source) return '';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function EditProfileForm({ profile }: EditProfileFormProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatar_url ?? null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarMessage, setAvatarMessage] = useState<string | null>(null);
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

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || avatarBusy) return;

    const localPreview = URL.createObjectURL(file);
    setPreviewUrl(localPreview);
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarMessage(null);

    try {
      const nextUrl = await uploadUserAvatar(profile.id, file, avatarUrl);
      setAvatarUrl(nextUrl);
      setAvatarMessage('Photo updated');
      router.refresh();
    } catch (err) {
      setAvatarError(
        err instanceof Error
          ? err.message
          : 'Could not upload profile photo. Please try again.',
      );
    } finally {
      setPreviewUrl(null);
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!avatarUrl || avatarBusy) return;
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarMessage(null);

    try {
      await removeUserAvatar(profile.id, avatarUrl);
      setAvatarUrl(null);
      setAvatarMessage('Photo removed');
      router.refresh();
    } catch (err) {
      setAvatarError(
        err instanceof Error
          ? err.message
          : 'Could not remove profile photo. Please try again.',
      );
    } finally {
      setAvatarBusy(false);
    }
  }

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
      avatarUrl,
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
          avatar_url: parsed.data.avatarUrl ?? null,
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
        <div className="border-b border-border/60 pb-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label="Upload profile photo"
            onChange={handleAvatarChange}
          />
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full ring-1 ring-border/70">
              {previewUrl || avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl ?? avatarUrl ?? ''}
                  alt={displayName.trim() || `@${username}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-primary-soft text-xl font-bold text-brand-text">
                  {getInitials(displayName, username) || (
                    <User className="h-7 w-7" strokeWidth={1.75} />
                  )}
                </div>
              )}
              {avatarBusy ? (
                <div
                  aria-label="Uploading photo"
                  className="absolute inset-0 flex items-center justify-center bg-black/45"
                >
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                </div>
              ) : null}
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={avatarBusy || saving}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera className="h-4 w-4" />
                  {avatarUrl ? 'Change photo' : 'Upload photo'}
                </Button>
                {avatarUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={avatarBusy || saving}
                    onClick={handleRemoveAvatar}
                  >
                    <Trash2 className="h-4 w-4" />
                    Remove
                  </Button>
                ) : null}
              </div>

              {avatarError ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {avatarError}
                </p>
              ) : avatarMessage ? (
                <p className="text-xs font-medium text-brand-text">{avatarMessage}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  JPG, PNG, or WebP · Cropped to a square avatar
                </p>
              )}
            </div>
          </div>
        </div>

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

      <Button type="submit" disabled={saving || avatarBusy} className="w-full">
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
