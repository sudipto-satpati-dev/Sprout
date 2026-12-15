import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function FoodDatabaseLoading() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-3.5 w-52" />
        </div>
        <Skeleton className="h-10 w-28 rounded-full" />
      </div>

      <Skeleton className="h-12 w-full rounded-full" />
      <Skeleton className="h-12 w-full rounded-[14px]" />

      <Card className="divide-y divide-border/60 p-0 overflow-hidden">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 p-4">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-56" />
            </div>
            <Skeleton className="h-9 w-9 rounded-full" />
          </div>
        ))}
      </Card>
    </div>
  );
}
