'use client';

import * as Sentry from '@sentry/nextjs';
import { AlertCircle, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function AppSegmentError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
      Sentry.captureException(error);
    }
  }, [error]);

  return (
    <div className="py-8">
      <Card className="mx-auto max-w-sm space-y-4 p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle className="h-6 w-6" strokeWidth={1.75} />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-foreground">Something went wrong</h2>
          <p className="text-sm text-muted-foreground">
            We hit an unexpected snag loading this screen. Your saved logs are safe.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Button type="button" onClick={() => retry()} className="w-full">
            <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
            Try again
          </Button>
          <Button asChild variant="ghost" className="w-full">
            <Link href="/today">Go to Today</Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
