import * as React from 'react';
import { cva } from 'class-variance-authority';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

export type StatTrend = 'up' | 'down' | 'flat';

export interface StatTileProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  delta?: { value: string; trend: StatTrend };
  description?: React.ReactNode;
  loading?: boolean;
}

const deltaVariants = cva('inline-flex items-center gap-0.5 text-xs font-medium', {
  variants: {
    trend: {
      up: 'text-primary',
      down: 'text-destructive',
      flat: 'text-muted-foreground',
    },
  },
});

const TREND_ICON = { up: ArrowUpRight, down: ArrowDownRight, flat: ArrowRight } as const;
const TREND_TEXT = { up: 'Up', down: 'Down', flat: 'No change' } as const;

const StatTile = React.forwardRef<HTMLDivElement, StatTileProps>(
  ({ label, value, icon, delta, description, loading, className, ...props }, ref) => {
    const TrendIcon = delta ? TREND_ICON[delta.trend] : null;
    return (
      <div
        ref={ref}
        aria-busy={loading || undefined}
        className={cn('rounded-lg border bg-card p-5 text-card-foreground shadow-sm', className)}
        {...props}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          {icon ? (
            <span aria-hidden="true" className="text-muted-foreground [&_svg]:h-4 [&_svg]:w-4">
              {icon}
            </span>
          ) : null}
        </div>
        {loading ? (
          <div className="mt-2 space-y-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-3 w-32" />
            <span className="sr-only">Loading {label}</span>
          </div>
        ) : (
          <>
            <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
            {delta || description ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {delta && TrendIcon ? (
                  <span className={deltaVariants({ trend: delta.trend })}>
                    <TrendIcon aria-hidden="true" className="h-3.5 w-3.5" />
                    <span className="sr-only">{`${TREND_TEXT[delta.trend]} `}</span>
                    {delta.value}
                  </span>
                ) : null}
                {description ? <span>{description}</span> : null}
              </div>
            ) : null}
          </>
        )}
      </div>
    );
  }
);
StatTile.displayName = 'StatTile';

export { StatTile };
