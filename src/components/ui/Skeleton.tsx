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

/** Geometry-matched skeleton for media grids (2:3 cover ratio to avoid CLS). */
export function MediaCardSkeleton({ className }: MediaCardSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-2.5 shadow-card',
        className,
      )}
    >
      <Skeleton rounded="xl" className="aspect-[2/3] w-full" />
      <div className="space-y-2 px-1 pb-1">
        <Skeleton className="h-4 w-4/5" />
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-3.5 w-16" rounded="full" />
          <Skeleton className="h-3.5 w-10" />
        </div>
      </div>
    </div>
  );
}
