import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { registerPwaServiceWorker } from '@/lib/pwa';

export interface AppStatusBannerProps {
  /** Optional controlled override useful for deterministic testing. */
  initialNeedRefresh?: boolean;
  onApplyUpdate?: () => Promise<void> | void;
}

/**
 * Discreet bottom status indicator for offline availability and pending PWA updates.
 * Positioned on the left on desktop so it never collides with bottom-right Toasts.
 */
export function AppStatusBanner({
  initialNeedRefresh = false,
  onApplyUpdate,
}: AppStatusBannerProps) {
  const isOnline = useOnlineStatus();
  const [needRefresh, setNeedRefresh] = useState(initialNeedRefresh);
  const [updateHandler, setUpdateHandler] = useState<(() => Promise<void> | void) | null>(
    () => onApplyUpdate ?? null,
  );
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (onApplyUpdate || initialNeedRefresh) {
      return;
    }

    let dispose: (() => void) | undefined;

    void registerPwaServiceWorker({
      onNeedRefresh: (applySwUpdate) => {
        setUpdateHandler(() => () => applySwUpdate(true));
        setNeedRefresh(true);
      },
    }).then((cleanup) => {
      dispose = cleanup;
    });

    return () => {
      dispose?.();
    };
  }, [initialNeedRefresh, onApplyUpdate]);

  const handleUpdateClick = async () => {
    const handler = onApplyUpdate ?? updateHandler;
    if (!handler) {
      return;
    }
    setIsUpdating(true);
    try {
      await handler();
    } finally {
      setIsUpdating(false);
    }
  };

  if (isOnline && !needRefresh) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-20 z-40 flex flex-col items-start gap-2 sm:inset-x-auto sm:bottom-6 sm:left-6">
      {!isOnline ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto inline-flex max-w-sm items-center gap-2 rounded-full border border-warning/40 bg-overlay px-3.5 py-2 text-xs font-medium text-ink shadow-elevated backdrop-blur-md"
        >
          <WifiOff className="size-3.5 shrink-0 text-warning" aria-hidden="true" />
          <span>Sin conexión · Mi Biblioteca sigue disponible offline</span>
        </div>
      ) : null}

      {needRefresh ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl border border-accent/45 bg-overlay px-3.5 py-2.5 text-xs text-ink shadow-elevated backdrop-blur-md"
        >
          <RefreshCw className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span className="font-medium">Nueva versión de Dume disponible</span>
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => {
              void handleUpdateClick();
            }}
            className="shrink-0 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent/20 disabled:opacity-60 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {isUpdating ? 'Actualizando…' : 'Actualizar'}
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label="Cerrar aviso de actualización"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
