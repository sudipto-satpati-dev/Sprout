import { Skeleton } from '@/components/ui/skeleton';

export default function WaterLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-11 w-40" />
      <Skeleton className="h-72 w-full rounded-[20px]" />
      <Skeleton className="h-12 w-full rounded-full" />
      <Skeleton className="h-40 w-full rounded-[20px]" />
    </div>
  );
}
