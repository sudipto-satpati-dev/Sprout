import { Skeleton } from '@/components/ui/skeleton';

export default function GroupDetailLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-12 rounded-2xl" />
      <Skeleton className="h-11 rounded-full" />
      <Skeleton className="h-44 rounded-[20px]" />
      <Skeleton className="h-64 rounded-[20px]" />
    </div>
  );
}
