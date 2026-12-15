import { Skeleton } from '@/components/ui/skeleton';

export default function SettingsLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-11 w-44 rounded-full" />
      <Skeleton className="h-56 rounded-[20px]" />
      <Skeleton className="h-44 rounded-[20px]" />
    </div>
  );
}
