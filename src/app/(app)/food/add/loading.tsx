import { Skeleton } from '@/components/ui/skeleton';

export default function FoodAddLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-11 w-48" />
      <Skeleton className="h-11 w-full rounded-full" />
      <Skeleton className="h-28 w-full rounded-[20px]" />
      <Skeleton className="h-12 w-full rounded-full" />
      <Skeleton className="h-64 w-full rounded-[20px]" />
    </div>
  );
}
