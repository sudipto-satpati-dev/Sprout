import { Skeleton } from '@/components/ui/skeleton';

export default function WorkoutsLoading() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <Skeleton className="h-10 rounded-full" />
        <Skeleton className="h-10 rounded-full" />
      </div>
      <Skeleton className="h-52 rounded-[20px]" />
      <Skeleton className="h-28 rounded-[20px]" />
      <Skeleton className="h-36 rounded-[20px]" />
    </div>
  );
}
