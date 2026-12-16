import { Settings } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/useAuthStore';
import { type CloudSyncStatus, useSyncStore } from '@/stores/useSyncStore';

const SYNC_DOT_CLASS: Record<CloudSyncStatus, string> = {
  idle: 'bg-ink-muted',
  syncing: 'bg-accent animate-pulse',
  synced: 'bg-jade',
  pending: 'bg-warning',
  error: 'bg-danger',
};

const SYNC_STATUS_LABEL: Record<CloudSyncStatus, string> = {
  idle: 'Cuenta conectada',
  syncing: 'Sincronizando…',
  synced: 'Sincronizado',
  pending: 'Cambios pendientes offline',
  error: 'Error de sincronización',
};

export interface AccountNavButtonProps {
  compactMobile?: boolean;
}

/**
 * Compact header link to `/ajustes` showing the Google avatar/initial and sync status dot when signed in.
 */
export function AccountNavButton({ compactMobile = false }: AccountNavButtonProps) {
  const user = useAuthStore((state) => state.user);
  const syncStatus = useSyncStore((state) => state.status);
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

  const showAvatar = Boolean(user?.photoURL && failedPhotoUrl !== user.photoURL);
  const initial = (user?.displayName || user?.email || 'D').trim().charAt(0).toUpperCase();
  const label = user
    ? `Cuenta de ${user.displayName ?? user.email ?? 'usuario'} — ${SYNC_STATUS_LABEL[syncStatus]}`
    : 'Ajustes';

  return (
    <NavLink
      to="/ajustes"
      aria-label={label}
      title={label}
      className={({ isActive }) =>
        cn(
          'relative inline-flex items-center justify-center rounded-xl transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          compactMobile ? 'min-h-11 min-w-11' : 'size-10',
          isActive
            ? 'bg-accent-soft text-accent'
            : 'text-ink-secondary hover:bg-muted-surface/70 hover:text-ink',
        )
      }
    >
      {user ? (
        <span className="relative inline-flex size-7 items-center justify-center">
          {showAvatar && user.photoURL ? (
            <img
              src={user.photoURL}
              alt=""
              width={28}
              height={28}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailedPhotoUrl(user.photoURL)}
              className="size-7 rounded-full border border-line-strong object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-7 items-center justify-center rounded-full border border-accent/40 bg-accent-soft text-xs font-bold text-accent"
            >
              {initial}
            </span>
          )}
          <span
            aria-hidden="true"
            className={cn(
              'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-surface',
              SYNC_DOT_CLASS[syncStatus],
            )}
          />
        </span>
      ) : (
        <Settings className="size-4.5" aria-hidden="true" />
      )}
    </NavLink>
  );
}
