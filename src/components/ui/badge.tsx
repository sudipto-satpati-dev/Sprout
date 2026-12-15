import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-primary-soft text-brand-text',
        emerald: 'bg-emerald/15 text-brand-text border border-emerald/40',
        coral: 'bg-coral/15 text-rose-700 dark:text-coral border border-coral/35',
        sky: 'bg-sky-soft text-sky-800 dark:text-sky border border-sky/40',
        amber:
          'bg-macro-carbs/15 text-amber-800 dark:text-amber-300 border border-macro-carbs/40',
        outline: 'border border-border text-muted-foreground bg-transparent',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
