import { Skeleton } from '@/components/ui/skeleton';

export default function HabitsLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-16 rounded-[20px]" />
      <Skeleton className="h-24 rounded-[20px]" />
      <Skeleton className="h-24 rounded-[20px]" />
      <Skeleton className="h-20 rounded-[20px]" />
    </div>
  );
}
