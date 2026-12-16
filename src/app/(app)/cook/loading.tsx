import { Skeleton } from '@/components/ui/skeleton';

export default function CookLoading() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-32 rounded-lg" />
        <Skeleton className="h-10 w-20 rounded-full" />
      </div>
      <Skeleton className="h-11 rounded-full" />
      <Skeleton className="h-36 rounded-[22px]" />
      <Skeleton className="h-28 rounded-[20px]" />
      <Skeleton className="h-28 rounded-[20px]" />
    </div>
  );
}
