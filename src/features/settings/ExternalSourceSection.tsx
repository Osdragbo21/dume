import { AlertTriangle, CheckCircle2, PlugZap, Server, Unplug } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { checkExternalSourceHealth } from '@/services/mediaService';
import {
  isMixedContentRisk,
  normalizeExternalBaseUrl,
  useExternalSourceStore,
} from '@/stores/useExternalSourceStore';
import type { ExternalHealthResponse } from '@/types/externalSource';

export function ExternalSourceSection() {
  const baseUrl = useExternalSourceStore((state) => state.baseUrl);
  const preferredProvider = useExternalSourceStore((state) => state.preferredProvider);
  const availableProviders = useExternalSourceStore((state) => state.availableProviders);
  const setBaseUrl = useExternalSourceStore((state) => state.setBaseUrl);
  const setPreferredProvider = useExternalSourceStore((state) => state.setPreferredProvider);
  const setAvailableProviders = useExternalSourceStore((state) => state.setAvailableProviders);
  const disconnect = useExternalSourceStore((state) => state.disconnect);

  const [draftUrl, setDraftUrl] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [healthResult, setHealthResult] = useState<ExternalHealthResponse | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const inputUrl = draftUrl ?? baseUrl;
  const showMixedContentWarning = isMixedContentRisk(inputUrl);

  const handleTestConnection = async () => {
    setFeedbackError(null);
    const normalized = normalizeExternalBaseUrl(inputUrl);
    if (!normalized) {
      setHealthResult(null);
      setFeedbackError(
        'Ingresa una URL válida con http:// o https:// (ej. http://localhost:4000).',
      );
      return;
    }

    setTesting(true);
    try {
      const health = await checkExternalSourceHealth(normalized);
      setBaseUrl(normalized);
      setDraftUrl(null);
      if (health.providers.length > 0) {
        setAvailableProviders(health.providers);
      }
      setHealthResult(health);
    } catch (error) {
      setHealthResult(null);
      setFeedbackError(
        error instanceof Error
          ? error.message
          : 'No se pudo conectar con el microservicio externo.',
      );
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = () => {
    disconnect();
    setDraftUrl(null);
    setHealthResult(null);
    setFeedbackError(null);
  };

  return (
    <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink">
              Proveedor de Video Externo (Opcional)
            </h2>
            {baseUrl ? <Badge variant="jade">Configurado</Badge> : <Badge>Opcional</Badge>}
          </div>
          <p className="text-sm text-ink-secondary">
            Conecta un microservicio compatible (como <code>dume-sources</code>) para habilitar el
            botón Reproducir en Anime y Donghua. Esta configuración es opcional y local a este
            dispositivo.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <label htmlFor="external-source-url" className="block text-sm font-medium text-ink">
          URL del servicio externo
        </label>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <input
            id="external-source-url"
            type="url"
            value={inputUrl}
            onChange={(event) => {
              setDraftUrl(event.target.value);
              setFeedbackError(null);
            }}
            placeholder="http://localhost:4000"
            className="min-h-11 w-full flex-1 rounded-xl border border-line bg-elevated px-3.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              isLoading={testing}
              leftIcon={<PlugZap className="size-4" aria-hidden="true" />}
              onClick={() => {
                void handleTestConnection();
              }}
            >
              Probar conexión
            </Button>
            {baseUrl ? (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Unplug className="size-4" aria-hidden="true" />}
                onClick={handleDisconnect}
              >
                Desconectar
              </Button>
            ) : null}
          </div>
        </div>

        {showMixedContentWarning ? (
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs text-ink"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <p>
              Esta app se está ejecutando bajo HTTPS: el navegador bloqueará la conexión hacia{' '}
              <code>http://</code> salvo que uses HTTPS (por ejemplo, un túnel seguro para móvil) o{' '}
              <code>localhost</code> en tu PC.
            </p>
          </div>
        ) : null}

        {feedbackError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger/35 bg-danger-soft/35 px-3.5 py-2.5 text-xs text-ink"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
            <p>{feedbackError}</p>
          </div>
        ) : null}

        {healthResult ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-jade/35 bg-jade/10 px-3.5 py-2.5 text-xs text-ink"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <CheckCircle2 className="size-4 text-jade" aria-hidden="true" />
              Conectado a {healthResult.name} v{healthResult.version}
            </span>
            <span className="text-ink-secondary">
              Proveedores: {healthResult.providers.map((p) => p.name).join(', ')}
            </span>
          </div>
        ) : baseUrl ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
            <Server className="size-3.5 text-accent" aria-hidden="true" />
            Activo en este dispositivo: <code>{baseUrl}</code>
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-ink">Proveedor preferido</p>
          <p className="text-xs text-ink-secondary">
            Fuente inicial al abrir el reproductor de episodios.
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
                className={cn(active && 'shadow-card')}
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
