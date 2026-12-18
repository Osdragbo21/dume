import { Activity, AlertTriangle, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { resolveExternalSourceTimeoutMs } from '@/config/externalSourcePresets';
import { isAbortError } from '@/services/api/rateLimiter';
import { getExternalSourceDiagnostics } from '@/services/mediaService';
import type {
  ExternalDiagnosticStatus,
  ExternalDiagnosticsResponse,
  ExternalProviderInfo,
  ExternalSourceMode,
} from '@/types/externalSource';

export interface ExternalDiagnosticsPanelProps {
  mode: Exclude<ExternalSourceMode, 'off'>;
  baseUrl: string;
  healthProviders: readonly ExternalProviderInfo[];
}

const DIAGNOSTIC_STATUS_META: Record<
  ExternalDiagnosticStatus,
  { label: string; variant: BadgeVariant }
> = {
  ok: { label: 'OK', variant: 'jade' },
  blocked: { label: 'Bloqueado', variant: 'danger' },
  timeout: { label: 'Timeout', variant: 'warning' },
  maintenance: { label: 'Mantenimiento', variant: 'warning' },
  error: { label: 'Error', variant: 'danger' },
};

export function ExternalDiagnosticsPanel({
  mode,
  baseUrl,
  healthProviders,
}: ExternalDiagnosticsPanelProps) {
  const [isTesting, setIsTesting] = useState(false);
  const [hasChecked, setHasChecked] = useState(false);
  const [diagnostics, setDiagnostics] = useState<ExternalDiagnosticsResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleRunDiagnostics = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;

    setIsTesting(true);
    setErrorMessage(null);

    try {
      const response = await getExternalSourceDiagnostics(
        baseUrl,
        controller.signal,
        resolveExternalSourceTimeoutMs(mode),
      );
      if (controller.signal.aborted || requestSeqRef.current !== seq) {
        return;
      }
      setDiagnostics(response);
      setHasChecked(true);
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted || requestSeqRef.current !== seq) {
        return;
      }
      setDiagnostics(null);
      setHasChecked(true);
      setErrorMessage(
        error instanceof Error && error.message
          ? error.message
          : 'No se pudo ejecutar el diagnóstico de canales.',
      );
    } finally {
      if (requestSeqRef.current === seq) {
        setIsTesting(false);
      }
    }
  }, [baseUrl, mode]);

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-ink">Diagnóstico de canales</p>
          <p className="text-xs text-ink-secondary">
            Prueba bajo demanda la respuesta HTTP y latencia de cada proveedor activo.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={isTesting}
          leftIcon={
            isTesting ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Activity className="size-3.5" aria-hidden="true" />
            )
          }
          onClick={() => {
            void handleRunDiagnostics();
          }}
        >
          {isTesting ? 'Probando canales...' : 'Probar canales'}
        </Button>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger-soft/30 px-3 py-2 text-xs text-ink"
        >
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {hasChecked && !errorMessage && diagnostics === null ? (
        <div
          role="status"
          className="space-y-2 rounded-xl border border-line bg-elevated px-3.5 py-2.5 text-xs text-ink-secondary"
        >
          <p>
            El microservicio conectado aún no expone{' '}
            <code className="text-ink">/api/diagnostics</code> (HTTP 404). Canales reportados por
            salud básica:{' '}
            <span className="font-medium text-ink">
              {healthProviders.map((provider) => provider.name).join(', ') || 'Ninguno'}
            </span>
            .
          </p>
        </div>
      ) : null}

      {diagnostics && diagnostics.providers.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-elevated">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-[11px] uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">Canal</th>
                <th className="px-3 py-2 font-semibold">Estado</th>
                <th className="px-3 py-2 font-semibold">HTTP</th>
                <th className="px-3 py-2 text-right font-semibold">Latencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {diagnostics.providers.map((item) => {
                const statusMeta = DIAGNOSTIC_STATUS_META[item.status];
                return (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-ink">{item.name}</p>
                      {item.message ? (
                        <p className="text-[11px] text-ink-muted">{item.message}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                    </td>
                    <td className="px-3 py-2 font-mono text-ink-secondary">
                      {item.httpStatus !== null ? item.httpStatus : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-ink-secondary">
                      {item.latencyMs !== null ? `${Math.round(item.latencyMs)} ms` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
