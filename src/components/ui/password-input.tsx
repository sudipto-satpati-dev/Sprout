'use client';

import { Eye, EyeOff } from 'lucide-react';
import * as React from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils/cn';

export interface PasswordInputProps extends Omit<React.ComponentProps<'input'>, 'type'> {
  visible?: boolean;
  onVisibilityChange?: (visible: boolean) => void;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, visible, onVisibilityChange, ...props }, ref) => {
    const [internalVisible, setInternalVisible] = React.useState(false);
    const isControlled = visible !== undefined;
    const isVisible = isControlled ? visible : internalVisible;

    function handleToggle() {
      const next = !isVisible;
      if (!isControlled) {
        setInternalVisible(next);
      }
      onVisibilityChange?.(next);
    }

    return (
      <div className="relative w-full">
        <Input
          ref={ref}
          type={isVisible ? 'text' : 'password'}
          className={cn('pr-12', className)}
          {...props}
        />
        <button
          type="button"
          aria-label={isVisible ? 'Hide password' : 'Show password'}
          aria-pressed={isVisible}
          onMouseDown={(event) => event.preventDefault()}
          onClick={handleToggle}
          className="absolute right-1 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {isVisible ? (
            <EyeOff className="pointer-events-none h-5 w-5" strokeWidth={1.75} />
          ) : (
            <Eye className="pointer-events-none h-5 w-5" strokeWidth={1.75} />
          )}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';
