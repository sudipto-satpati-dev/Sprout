import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm space-y-4 p-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-text">
          404
        </p>
        <h1 className="text-xl font-bold text-foreground">Page not found</h1>
        <p className="text-sm text-muted-foreground">
          That link doesn&apos;t seem to exist anymore. Let&apos;s get you back on track.
        </p>
        <Button asChild className="w-full">
          <Link href="/today">Go to Today</Link>
        </Button>
      </Card>
    </div>
  );
}
