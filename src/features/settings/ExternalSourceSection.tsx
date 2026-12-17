import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Laptop,
  Loader2,
  PowerOff,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  getExternalSourcePresets,
  resolveExternalSourceBaseUrl,
  resolveExternalSourceTimeoutMs,
} from '@/config/externalSourcePresets';
import { cn } from '@/lib/cn';
import { isAbortError } from '@/services/api/rateLimiter';
import { checkExternalSourceHealth } from '@/services/mediaService';
import { useExternalSourceStore } from '@/stores/useExternalSourceStore';
import type { ExternalHealthResponse, ExternalSourceMode } from '@/types/externalSource';
import { ExternalSourceInfoPopover } from './ExternalSourceInfoPopover';

function formatHealthFailureMessage(targetMode: Exclude<ExternalSourceMode, 'off'>): string {
  if (targetMode === 'cloud') {
    return 'El servidor en la nube está despertando o tardó demasiado. Intenta de nuevo en unos segundos.';
  }
  return 'El equipo anfitrión parece apagado o inaccesible. Enciéndelo o cambia a Modo Nube.';
}

export function ExternalSourceSection() {
  const mode = useExternalSourceStore((state) => state.mode);
  const baseUrl = useExternalSourceStore((state) => state.baseUrl);
  const preferredProvider = useExternalSourceStore((state) => state.preferredProvider);
  const availableProviders = useExternalSourceStore((state) => state.availableProviders);
  const setMode = useExternalSourceStore((state) => state.setMode);
  const setPreferredProvider = useExternalSourceStore((state) => state.setPreferredProvider);
  const setAvailableProviders = useExternalSourceStore((state) => state.setAvailableProviders);
  const disconnect = useExternalSourceStore((state) => state.disconnect);

  const presets = getExternalSourcePresets();
  const [testingMode, setTestingMode] = useState<Exclude<ExternalSourceMode, 'off'> | null>(null);
  const [healthResult, setHealthResult] = useState<ExternalHealthResponse | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const healthAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      healthAbortRef.current?.abort();
    };
  }, []);

  const runHealthCheck = useCallback(
    async (targetMode: Exclude<ExternalSourceMode, 'off'>) => {
      const targetUrl = resolveExternalSourceBaseUrl(targetMode, presets);
      if (!targetUrl) {
        return;
      }

      healthAbortRef.current?.abort();
      const controller = new AbortController();
      healthAbortRef.current = controller;
      requestSeqRef.current += 1;
      const currentSeq = requestSeqRef.current;

      setTestingMode(targetMode);
      setHealthResult(null);
      setFeedbackError(null);

      try {
        const health = await checkExternalSourceHealth(
          targetUrl,
          controller.signal,
          resolveExternalSourceTimeoutMs(targetMode),
        );
        if (controller.signal.aborted || requestSeqRef.current !== currentSeq) {
          return;
        }
        if (health.providers.length > 0) {
          setAvailableProviders(health.providers);
        }
        setHealthResult(health);
      } catch (error) {
        if (
          isAbortError(error) ||
          controller.signal.aborted ||
          requestSeqRef.current !== currentSeq
        ) {
          return;
        }
        setFeedbackError(formatHealthFailureMessage(targetMode));
      } finally {
        if (requestSeqRef.current === currentSeq) {
          setTestingMode(null);
        }
      }
    },
    [presets, setAvailableProviders],
  );

  const handleSelectMode = (targetMode: Exclude<ExternalSourceMode, 'off'>) => {
    const activated = setMode(targetMode);
    if (!activated) {
      return;
    }
    void runHealthCheck(targetMode);
  };

  const handleDisconnect = () => {
    healthAbortRef.current?.abort();
    requestSeqRef.current += 1;
    disconnect();
    setTestingMode(null);
    setHealthResult(null);
    setFeedbackError(null);
  };

  const statusBadge =
    mode === 'cloud' ? (
      <Badge variant="accent">Modo Nube</Badge>
    ) : mode === 'local' ? (
      <Badge variant="jade">Modo Completo</Badge>
    ) : (
      <Badge>Inactivo</Badge>
    );

  return (
    <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink">Proveedor de Video Externo</h2>
            <ExternalSourceInfoPopover />
            {statusBadge}
          </div>
          <p className="text-sm text-ink-secondary">
            Habilita de forma opcional el reproductor de episodios en Anime y Donghua. Esta
            preferencia es local a este dispositivo.
          </p>
        </div>

        {mode !== 'off' ? (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<PowerOff className="size-3.5" aria-hidden="true" />}
            onClick={handleDisconnect}
          >
            Desactivar
          </Button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={!presets.local}
          aria-pressed={mode === 'local'}
          onClick={() => handleSelectMode('local')}
          className={cn(
            'flex min-h-14 items-start gap-3 rounded-2xl border p-4 text-left transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            !presets.local
              ? 'cursor-not-allowed border-line bg-elevated/45 opacity-60'
              : mode === 'local'
                ? 'cursor-pointer border-jade bg-jade/10'
                : 'cursor-pointer border-line bg-elevated hover:border-line-strong',
          )}
        >
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-jade">
            <Laptop className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Modo Completo</p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {presets.local ? 'Múltiples canales' : 'No configurado en este entorno'}
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={!presets.cloud}
          aria-pressed={mode === 'cloud'}
          onClick={() => handleSelectMode('cloud')}
          className={cn(
            'flex min-h-14 items-start gap-3 rounded-2xl border p-4 text-left transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            !presets.cloud
              ? 'cursor-not-allowed border-line bg-elevated/45 opacity-60'
              : mode === 'cloud'
                ? 'cursor-pointer border-accent bg-accent-soft/50'
                : 'cursor-pointer border-line bg-elevated hover:border-line-strong',
          )}
        >
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
            <Cloud className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Modo Nube</p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {presets.cloud ? 'Disponible 24/7' : 'No configurado en este entorno'}
            </p>
          </div>
        </button>
      </div>

      {testingMode ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-accent/35 bg-accent-soft/35 px-3.5 py-2.5 text-xs text-ink"
        >
          <Loader2 className="size-4 shrink-0 animate-spin text-accent" aria-hidden="true" />
          <p>
            {testingMode === 'cloud'
              ? 'Conectando / despertando servidor en la nube...'
              : 'Verificando conexión con el equipo local...'}
          </p>
        </div>
      ) : feedbackError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger/35 bg-danger-soft/35 px-3.5 py-2.5 text-xs text-ink"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
            <p>{feedbackError}</p>
          </div>
          {mode !== 'off' ? (
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
              onClick={() => void runHealthCheck(mode)}
            >
              Verificar conexión
            </Button>
          ) : null}
        </div>
      ) : healthResult ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-jade/35 bg-jade/10 px-3.5 py-2.5 text-xs text-ink"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4 text-jade" aria-hidden="true" />
            Conectado a {healthResult.name} v{healthResult.version}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-ink-secondary">
              Proveedores: {healthResult.providers.map((p) => p.name).join(', ')}
            </span>
            {mode !== 'off' ? (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                onClick={() => void runHealthCheck(mode)}
              >
                Verificar conexión
              </Button>
            ) : null}
          </div>
        </div>
      ) : mode !== 'off' && baseUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-elevated px-3.5 py-2.5 text-xs text-ink-secondary">
          <span>
            {mode === 'cloud'
              ? 'Modo Nube activo en este dispositivo.'
              : 'Modo Completo activo en este dispositivo.'}
          </span>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
            onClick={() => void runHealthCheck(mode)}
          >
            Verificar conexión
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-ink">Proveedor preferido</p>
          <p className="text-xs text-ink-secondary">
            Canal inicial al abrir el reproductor de episodios.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {availableProviders.map((provider) => {
            const active = preferredProvider === provider.id;
            return (
              <Button
                key={provider.id}
                size="sm"
                variant={active ? 'primary' : 'secondary'}
                aria-pressed={active}
                onClick={() => setPreferredProvider(provider.id)}
              >
                {provider.name}
              </Button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
