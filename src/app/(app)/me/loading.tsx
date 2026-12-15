import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function MeLoading() {
  return (
    <div className="space-y-4">
      <Card className="flex items-center justify-between p-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-14 w-14 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
        <Skeleton className="h-11 w-20 rounded-full" />
      </Card>

      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-24 rounded-[20px]" />
        <Skeleton className="h-24 rounded-[20px]" />
        <Skeleton className="h-24 rounded-[20px]" />
      </div>

      <Skeleton className="h-40 rounded-[20px]" />
      <Skeleton className="h-40 rounded-[20px]" />
    </div>
  );
}
