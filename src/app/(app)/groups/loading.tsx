import { Skeleton } from '@/components/ui/skeleton';

export default function GroupsLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-12 rounded-full" />
      <Skeleton className="h-44 rounded-[20px]" />
      <Skeleton className="h-44 rounded-[20px]" />
      <div className="flex gap-3">
        <Skeleton className="h-13 flex-1 rounded-full" />
        <Skeleton className="h-13 flex-1 rounded-full" />
      </div>
    </div>
  );
}
