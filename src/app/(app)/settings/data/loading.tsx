import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function DataAccountLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-7 w-44" />
      <Card className="p-4 space-y-3">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-10 w-full" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-11 w-full rounded-full" />
          <Skeleton className="h-11 w-full rounded-full" />
        </div>
      </Card>
      <Card className="p-4 space-y-3">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-11 w-full rounded-full" />
      </Card>
    </div>
  );
}
