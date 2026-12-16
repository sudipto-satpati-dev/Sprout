import { Skeleton } from '@/components/ui/skeleton';

export default function GroupSharingLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-12 rounded-2xl" />
      <Skeleton className="h-96 rounded-[20px]" />
      <Skeleton className="h-14 rounded-[20px]" />
      <Skeleton className="h-13 rounded-full" />
    </div>
  );
}
