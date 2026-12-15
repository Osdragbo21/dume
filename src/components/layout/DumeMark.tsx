import { cn } from '@/lib/cn';

/** Brand monogram shared between desktop top navbar and mobile header. */
export function DumeMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-gradient-to-br from-accent/25 via-accent-soft to-jade/25 font-display text-base font-extrabold tracking-tight text-ink shadow-xs',
        className,
      )}
      aria-hidden="true"
    >
      D
    </div>
  );
}
