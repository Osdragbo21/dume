import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

const ROUNDED_CLASSES: Record<NonNullable<SkeletonProps['rounded']>, string> = {
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-2xl',
  full: 'rounded-full',
};

export function Skeleton({ rounded = 'lg', className, ...rest }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse bg-muted-surface', ROUNDED_CLASSES[rounded], className)}
      {...rest}
    />
  );
}

export interface MediaCardSkeletonProps {
  className?: string;
}

/** Clean borderless poster skeleton (2:3 ratio to avoid CLS). */
export function MediaCardSkeleton({ className }: MediaCardSkeletonProps) {
  return (
    <div aria-hidden="true" className={cn('flex flex-col gap-2.5', className)}>
      <Skeleton rounded="xl" className="aspect-[2/3] w-full" />
      <div className="space-y-1.5 px-0.5">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}

/** Split seasonal card skeleton matching SplitMediaCard geometry. */
export function SplitCardSkeleton({ className }: MediaCardSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'grid grid-cols-[124px_1fr] overflow-hidden rounded-2xl border border-line bg-surface shadow-card sm:grid-cols-[148px_1fr]',
        className,
      )}
    >
      <Skeleton rounded="sm" className="aspect-[2/3] h-full w-full rounded-none" />
      <div className="flex flex-col justify-between gap-3 p-4">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-16" rounded="full" />
          <Skeleton className="h-5 w-16" rounded="full" />
        </div>
      </div>
    </div>
  );
}

/** Ranking/list row skeleton matching MediaListRow geometry. */
export function ListRowSkeleton({ className }: MediaCardSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-3',
        className,
      )}
    >
      <Skeleton className="h-6 w-8 shrink-0" />
      <Skeleton rounded="md" className="h-16 w-11 shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-48 max-w-full" />
        <div className="flex gap-2">
          <Skeleton className="h-4 w-14" rounded="full" />
          <Skeleton className="h-4 w-14" rounded="full" />
        </div>
      </div>
      <Skeleton className="hidden h-5 w-14 sm:block" />
    </div>
  );
}
