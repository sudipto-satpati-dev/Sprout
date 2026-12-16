import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      <Skeleton className="h-10 w-64" />
      <Card className="p-4">
        <Skeleton className="h-10 w-full" />
      </Card>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7 space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </Card>
        <Card className="p-5 lg:col-span-5 space-y-3">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-full rounded-full" />
        </Card>
      </div>
    </div>
  );
}
