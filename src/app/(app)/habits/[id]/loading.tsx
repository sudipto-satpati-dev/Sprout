import { Skeleton } from '@/components/ui/skeleton';

export default function HabitDetailLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-44 rounded-[20px]" />
      <Skeleton className="h-72 rounded-[20px]" />
    </div>
  );
}
