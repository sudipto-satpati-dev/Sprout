'use client';

import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';

export function DataAccountView() {
  const router = useRouter();
  const [exportingFormat, setExportingFormat] = useState<'json' | 'csv' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleExport(format: 'json' | 'csv') {
    setExportingFormat(format);
    setExportError(null);
    try {
      const res = await fetch(`/api/account/export?format=${format}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(body?.error?.message ?? 'Export failed.');
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const today = new Date().toISOString().slice(0, 10);
      anchor.href = url;
      anchor.download = `sprout-export-${today}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Could not download your export right now.',
      );
    } finally {
      setExportingFormat(null);
    }
  }

  async function handleConfirmDelete() {
    if (confirmText.trim() !== 'DELETE') return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: 'DELETE' }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(body?.error?.message ?? 'Account deletion failed.');
      }

      const supabase = createClient();
      await supabase.auth.signOut().catch(() => undefined);
      router.replace('/welcome');
      router.refresh();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Could not delete account right now.',
      );
      setDeleting(false);
    }
  }

  const canDelete = confirmText.trim() === 'DELETE' && !deleting;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-2">
        <Link
          href="/me"
          aria-label="Back to Me"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Data and account
        </h2>
      </div>

      {/* Export My Data */}
      <Card className="space-y-4 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <Download className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h3 className="text-base font-bold text-foreground">Export my data</h3>
        </div>

        <p className="text-sm leading-5 text-muted-foreground">
          Download a complete copy of your food logs, workouts, weight history, habits,
          pantry, and recipes.
        </p>

        {exportError ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {exportError}
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-3 pt-1">
          <Button
            type="button"
            variant="secondary"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('json')}
          >
            {exportingFormat === 'json' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileJson className="h-4 w-4" strokeWidth={1.75} />
            )}
            Export JSON
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('csv')}
          >
            {exportingFormat === 'csv' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
            )}
            Export CSV
          </Button>
        </div>
      </Card>

      {/* Danger Zone */}
      <section aria-labelledby="danger-zone-heading" className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <h3
            id="danger-zone-heading"
            className="text-xs font-semibold tracking-wide text-destructive"
          >
            Danger zone
          </h3>
          <div className="h-px flex-1 bg-destructive/20" />
        </div>

        <Card className="space-y-4 border-destructive/30 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/15 text-destructive">
              <AlertTriangle className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <h4 className="text-base font-bold text-foreground">Delete account</h4>
          </div>

          <p className="text-sm leading-5 text-muted-foreground">
            All your data — including meals, workouts, progress photos, and group
            history — will be permanently removed. This action cannot be undone.
          </p>

          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setConfirmText('');
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            className="w-full border-destructive text-destructive hover:bg-destructive/10"
          >
            Delete account
          </Button>
        </Card>
      </section>

      {/* Delete Confirmation Dialog */}
      {deleteOpen ? (
        <BottomSheetBackdrop
          ariaLabel="Delete your account?"
          onClose={() => {
            if (!deleting) setDeleteOpen(false);
          }}
        >
          <Card className="relative z-10 mb-4 w-full max-w-[358px] space-y-4 p-5 sm:mb-auto sm:mt-auto">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/15 text-destructive">
                <Trash2 className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <h3 id="delete-dialog-title" className="text-lg font-bold text-foreground">
                Delete your account?
              </h3>
            </div>

            <p className="text-sm leading-5 text-muted-foreground">
              Type <span className="font-semibold text-foreground">DELETE</span> to
              confirm permanent account deletion.
            </p>

            <Input
              autoFocus
              autoComplete="off"
              aria-label="Type DELETE to confirm"
              placeholder="DELETE"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
            />

            {deleteError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {deleteError}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={deleting}
                onClick={() => setDeleteOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!canDelete}
                onClick={handleConfirmDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Permanently delete'
                )}
              </Button>
            </div>
          </Card>
        </BottomSheetBackdrop>
      ) : null}
    </div>
  );
}
