'use client';

import { RefreshCw } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 py-8">
      <Card className="w-full flex flex-col items-center px-6 py-8 text-center">
        <div className="mb-4 flex h-40 w-40 items-center justify-center rounded-3xl bg-muted/60 p-4">
          <Image
            src="/empty-states/offline.png"
            alt="Sprout offline illustration"
            width={140}
            height={140}
            className="h-full w-full object-contain"
            priority
          />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          You&apos;re offline
        </h1>
        <p className="mt-2 max-w-xs text-sm leading-5 text-muted-foreground">
          No worries — your Sprout shell is ready. Reconnect to sync your latest logs or
          head back to your cached pages.
        </p>
        <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
          <Button type="button" onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
            Try again
          </Button>
          <Button asChild variant="secondary">
            <Link href="/today">Go to Today</Link>
          </Button>
        </div>
      </Card>
    </main>
  );
}
