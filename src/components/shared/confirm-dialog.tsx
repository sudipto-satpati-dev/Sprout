'use client';

import { AlertTriangle, Loader2, LogOut, Trash2 } from 'lucide-react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  loadingLabel?: string;
  cancelLabel?: string;
  variant?: 'destructive' | 'default';
  icon?: 'trash' | 'logout' | 'warning';
  loading?: boolean;
  error?: string | null;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  loadingLabel = 'Working...',
  cancelLabel = 'Cancel',
  variant = 'destructive',
  icon = 'trash',
  loading = false,
  error = null,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  if (!open) return null;

  const isDestructive = variant === 'destructive';
  const Icon =
    icon === 'logout'
      ? LogOut
      : icon === 'warning'
        ? AlertTriangle
        : Trash2;

  return (
    <BottomSheetBackdrop
      ariaLabel={title}
      zIndexClassName="z-[70]"
      onClose={() => {
        if (!loading) onClose();
      }}
    >
      <div className="mb-4 w-full max-w-[360px] rounded-[24px] border border-border bg-card p-5 shadow-2xl space-y-4 sm:my-auto animate-sprout-menu-pop more-menu-animate">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
              isDestructive
                ? 'bg-destructive/15 text-destructive'
                : 'bg-primary-soft text-brand-text',
            )}
          >
            <Icon className="h-5 w-5" strokeWidth={1.85} />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-base font-bold leading-snug text-foreground">
              {title}
            </h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-[12px] bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={onClose}
            className="min-h-[44px] rounded-full"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={isDestructive ? 'destructive' : 'default'}
            disabled={loading}
            onClick={() => void onConfirm()}
            className="min-h-[44px] rounded-full"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{loadingLabel}</span>
              </>
            ) : (
              <span>{confirmLabel}</span>
            )}
          </Button>
        </div>
      </div>
    </BottomSheetBackdrop>
  );
}
