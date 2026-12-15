import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function FoodDetailLoading() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Skeleton className="h-11 w-11 rounded-full" />
        <Skeleton className="h-10 w-28 rounded-full" />
      </div>

      <div className="space-y-2">
        <Skeleton className="h-6 w-36 rounded-full" />
        <Skeleton className="h-8 w-64" />
      </div>

      <Card className="p-5">
        <Skeleton className="h-12 w-36" />
        <Skeleton className="mt-2 h-4 w-44" />
      </Card>

      <Card className="space-y-3 p-4">
        <Skeleton className="h-5 w-28" />
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-11 rounded-full" />
          <Skeleton className="h-11 rounded-full" />
        </div>
      </Card>
    </div>
  );
}
