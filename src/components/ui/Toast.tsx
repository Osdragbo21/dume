import { AnimatePresence, m } from 'framer-motion';
import { CheckCircle2, Info, X } from 'lucide-react';
import { useEffect } from 'react';
import { cn } from '@/lib/cn';
import { MOTION_DURATION, easeOutCurve } from '@/lib/motion';

export interface ToastMessage {
  id: string;
  message: string;
  variant?: 'success' | 'info' | 'warning';
  actionLabel?: string;
  onAction?: () => void;
}

export interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  durationMs?: number;
}

/**
 * Floating non-blocking status toast with optional immediate undo action.
 */
export function Toast({ toast, onDismiss, durationMs = 3600 }: ToastProps) {
  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);

    return () => {
      clearTimeout(timer);
    };
  }, [toast, durationMs, onDismiss]);

  const handleActionClick = () => {
    if (!toast?.onAction) {
      return;
    }
    const action = toast.onAction;
    onDismiss();
    action();
  };

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex justify-center sm:inset-x-auto sm:bottom-6 sm:right-6">
      <AnimatePresence mode="wait">
        {toast ? (
          <m.div
            key={toast.id}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: MOTION_DURATION.fast, ease: easeOutCurve }}
            className={cn(
              'pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border bg-surface/95 px-4 py-3 text-sm text-ink shadow-elevated backdrop-blur-md',
              toast.variant === 'warning'
                ? 'border-warning/45'
                : toast.variant === 'info'
                  ? 'border-accent/45'
                  : 'border-jade/45',
            )}
          >
            {toast.variant === 'info' ? (
              <Info className="size-4 shrink-0 text-accent" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-jade" aria-hidden="true" />
            )}

            <p className="min-w-0 flex-1 text-xs font-medium leading-snug sm:text-sm">
              {toast.message}
            </p>

            {toast.actionLabel && toast.onAction ? (
              <button
                type="button"
                onClick={handleActionClick}
                className="shrink-0 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent/20 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {toast.actionLabel}
              </button>
            ) : null}

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Cerrar aviso"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
