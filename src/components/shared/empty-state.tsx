import Image from 'next/image';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

interface EmptyStateProps {
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
  phaseLabel?: string;
  action?: ReactNode;
}

export function EmptyState({
  title,
  description,
  imageSrc,
  imageAlt,
  phaseLabel,
  action,
}: EmptyStateProps) {
  return (
    <Card className="flex flex-col items-center px-6 py-8 text-center">
      <div className="mb-4 flex h-40 w-40 items-center justify-center rounded-3xl bg-muted/60 p-2">
        <Image
          src={imageSrc}
          alt={imageAlt}
          width={144}
          height={144}
          className="h-full w-full object-contain"
        />
      </div>
      {phaseLabel ? (
        <Badge variant="emerald" className="mb-3">
          {phaseLabel}
        </Badge>
      ) : null}
      <h2 className="text-lg font-bold tracking-tight text-foreground">{title}</h2>
      <p className="mt-1.5 max-w-xs text-sm leading-5 text-muted-foreground">
        {description}
      </p>
      {action ? <div className="mt-5 w-full max-w-xs">{action}</div> : null}
    </Card>
  );
}
