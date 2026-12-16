import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function WeeklyReviewLoading() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Skeleton className="h-10 w-10 rounded-full" />
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-10 w-10 rounded-full" />
      </div>
      <Card className="p-4 space-y-4">
        <Skeleton className="h-7 w-32" />
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      </Card>
      <Card className="p-4 space-y-3">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-36 w-full rounded-xl" />
      </Card>
      <Card className="p-4 space-y-3">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </Card>
    </div>
  );
}
