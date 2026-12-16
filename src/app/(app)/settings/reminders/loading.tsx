import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function RemindersLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-7 w-36" />
      <Card className="p-4">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-9 w-20 rounded-full" />
        </div>
      </Card>
      <Card className="divide-y divide-border/60 p-0">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
            </div>
            <Skeleton className="h-8 w-14 rounded-full" />
          </div>
        ))}
      </Card>
    </div>
  );
}
