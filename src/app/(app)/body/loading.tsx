import { Skeleton } from '@/components/ui/skeleton';

export default function BodyLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-11 rounded-full" />
      <Skeleton className="h-32 rounded-[20px]" />
      <Skeleton className="h-52 rounded-[20px]" />
      <Skeleton className="h-24 rounded-[20px]" />
    </div>
  );
}
