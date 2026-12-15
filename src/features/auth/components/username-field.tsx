'use client';

import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { USERNAME_REGEX } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';

export type UsernameAvailabilityStatus =
  'idle' | 'invalid' | 'checking' | 'available' | 'taken' | 'unchanged' | 'error';

interface UsernameFieldProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  currentUsername?: string;
  externalError?: string;
  onAvailabilityChange?: (status: UsernameAvailabilityStatus) => void;
}

export function UsernameField({
  id = 'username',
  value,
  onChange,
  currentUsername,
  externalError,
  onAvailabilityChange,
}: UsernameFieldProps) {
  const normalized = value.trim().toLowerCase();
  const [status, setStatus] = useState<UsernameAvailabilityStatus>('idle');

  useEffect(() => {
    let active = true;

    const report = (nextStatus: UsernameAvailabilityStatus) => {
      if (!active) return;
      setStatus(nextStatus);
      onAvailabilityChange?.(nextStatus);
    };

    if (!normalized) {
      report('idle');
      return () => {
        active = false;
      };
    }

    if (currentUsername && normalized === currentUsername.toLowerCase()) {
      report('unchanged');
      return () => {
        active = false;
      };
    }

    if (!USERNAME_REGEX.test(normalized)) {
      report('invalid');
      return () => {
        active = false;
      };
    }

    report('checking');

    const timer = setTimeout(async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc('is_username_available', {
          p_username: normalized,
        });
        if (!active) return;
        if (error) {
          report('error');
          return;
        }
        report(data === true ? 'available' : 'taken');
      } catch {
        if (active) report('error');
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [normalized, currentUsername, onAvailabilityChange]);

  const showErrorBorder =
    Boolean(externalError) || status === 'invalid' || status === 'taken';
  const showSuccessBorder = status === 'available';

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-medium text-muted-foreground"
      >
        Username
      </label>
      <div className="relative flex items-center">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-4 select-none text-sm text-muted-foreground"
        >
          @
        </span>
        <Input
          id={id}
          name="username"
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="maya_lin"
          value={value}
          onChange={(e) => onChange(e.target.value.toLowerCase())}
          aria-invalid={showErrorBorder}
          className={cn(
            'pl-8 pr-11',
            showSuccessBorder && 'border-emerald focus-visible:ring-emerald',
            showErrorBorder && 'border-destructive focus-visible:ring-destructive',
          )}
        />
        <span className="pointer-events-none absolute right-3.5 flex items-center">
          {status === 'checking' ? (
            <Loader2
              aria-label="Checking availability"
              className="h-4 w-4 animate-spin text-muted-foreground"
            />
          ) : status === 'available' ? (
            <CheckCircle2
              aria-label="Username available"
              className="h-5 w-5 text-brand-text"
            />
          ) : status === 'taken' || status === 'invalid' ? (
            <AlertCircle
              aria-label="Username unavailable"
              className="h-5 w-5 text-destructive"
            />
          ) : null}
        </span>
      </div>

      {externalError ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
          {externalError}
        </p>
      ) : status === 'invalid' ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
          Use 3–20 lowercase letters, numbers, or underscores.
        </p>
      ) : status === 'taken' ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
          @{normalized} is already taken. Try another one.
        </p>
      ) : status === 'available' ? (
        <p className="mt-1.5 text-xs font-medium text-brand-text">
          @{normalized} is available
        </p>
      ) : status === 'error' ? (
        <p className="mt-1.5 text-xs text-muted-foreground">
          Could not check availability right now.
        </p>
      ) : (
        <p className="mt-1.5 text-xs text-muted-foreground">
          Friends find you by this (3–20 letters, numbers, or underscores)
        </p>
      )}
    </div>
  );
}
