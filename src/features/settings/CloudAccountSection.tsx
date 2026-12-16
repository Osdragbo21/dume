import { AlertTriangle, CheckCircle2, Cloud, CloudOff, LogOut, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/stores/useAuthStore';
import { type CloudSyncStatus, useSyncStore } from '@/stores/useSyncStore';

const STATUS_BADGE_MAP: Record<CloudSyncStatus, { label: string; variant: BadgeVariant }> = {
  idle: { label: 'Conectado', variant: 'default' },
  syncing: { label: 'Sincronizando…', variant: 'accent' },
  synced: { label: 'Sincronizado', variant: 'jade' },
  pending: { label: 'Cambios pendientes offline', variant: 'warning' },
  error: { label: 'Error', variant: 'danger' },
};

function formatLastSynced(iso: string | null): string {
  if (!iso) {
    return 'Aún sin sincronizar en esta sesión';
  }
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) {
    return 'Fecha no disponible';
  }
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

export function CloudAccountSection() {
  const user = useAuthStore((state) => state.user);
  const isConfigured = useAuthStore((state) => state.isConfigured);
  const isInitializing = useAuthStore((state) => state.isInitializing);
  const isSigningIn = useAuthStore((state) => state.isSigningIn);
  const authError = useAuthStore((state) => state.error);
  const signInWithGoogle = useAuthStore((state) => state.signInWithGoogle);
  const signOut = useAuthStore((state) => state.signOut);

  const syncStatus = useSyncStore((state) => state.status);
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const syncError = useSyncStore((state) => state.error);
  const syncNow = useSyncStore((state) => state.syncNow);

  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

  const badgeMeta = STATUS_BADGE_MAP[syncStatus];
  const showAvatar = Boolean(user?.photoURL && failedPhotoUrl !== user.photoURL);
  const initial = (user?.displayName || user?.email || 'D').trim().charAt(0).toUpperCase();

  return (
    <section
      aria-labelledby="cloud-account-heading"
      className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-elevated text-accent">
            <Cloud className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h2 id="cloud-account-heading" className="text-lg font-semibold text-ink">
              Cuenta y Sincronización en la Nube
            </h2>
            <p className="text-xs leading-relaxed text-ink-secondary">
              Sincroniza tu biblioteca y preferencias entre dispositivos con Firebase Auth y Cloud
              Firestore manteniendo tu caché local offline.
            </p>
          </div>
        </div>

        {user ? <Badge variant={badgeMeta.variant}>{badgeMeta.label}</Badge> : null}
      </div>

      {!isConfigured ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-line bg-elevated/60 px-4 py-3 text-xs text-ink-secondary"
        >
          <CloudOff className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
          <p>
            Modo local-first activo. Configura las variables <code>VITE_FIREBASE_*</code> para
            habilitar el inicio de sesión con Google y la sincronización en Cloud Firestore.
          </p>
        </div>
      ) : user ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-4 rounded-xl border border-line bg-elevated/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5">
              {showAvatar && user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? 'Avatar de usuario'}
                  width={44}
                  height={44}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedPhotoUrl(user.photoURL)}
                  className="size-11 shrink-0 rounded-full border border-line-strong object-cover"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex size-11 shrink-0 items-center justify-center rounded-full border border-accent/35 bg-accent-soft text-sm font-bold text-accent"
                >
                  {initial}
                </div>
              )}

              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {user.displayName ?? 'Usuario de Google'}
                </p>
                {user.email ? (
                  <p className="truncate text-xs text-ink-secondary">{user.email}</p>
                ) : null}
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Última sincronización: {formatLastSynced(lastSyncedAt)}
                  {pendingCount > 0 ? ` · ${pendingCount} pendiente(s)` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                isLoading={syncStatus === 'syncing'}
                leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                onClick={() => {
                  void syncNow();
                }}
              >
                Sincronizar ahora
              </Button>

              <Button
                size="sm"
                variant="secondary"
                leftIcon={<LogOut className="size-3.5" aria-hidden="true" />}
                onClick={() => {
                  void signOut();
                }}
              >
                Cerrar sesión
              </Button>
            </div>
          </div>

          <p className="flex items-center gap-1.5 text-xs text-ink-muted">
            <CheckCircle2 className="size-3.5 shrink-0 text-jade" aria-hidden="true" />
            <span>Al cerrar sesión tu biblioteca local se conserva intacta en este navegador.</span>
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-elevated/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-ink">Conecta tu cuenta de Google</p>
            <p className="text-xs text-ink-secondary">
              Tus títulos y progreso locales se fusionarán automáticamente al iniciar sesión.
            </p>
          </div>

          <Button
            variant="primary"
            disabled={isInitializing}
            isLoading={isSigningIn}
            onClick={() => {
              void signInWithGoogle();
            }}
          >
            Continuar con Google
          </Button>
        </div>
      )}

      {authError || syncError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-xs text-ink"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
          <p>{authError ?? syncError}</p>
        </div>
      ) : null}
    </section>
  );
}
