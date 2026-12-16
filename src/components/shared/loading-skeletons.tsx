import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function GenericPageSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-9 w-20 rounded-full" />
      </div>
      {Array.from({ length: cards }, (_, idx) => (
        <Card key={idx} className="space-y-2.5 p-4">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </Card>
      ))}
    </div>
  );
}
