import { AlertTriangle, ExternalLink, RefreshCw } from 'lucide-react';
import type Hls from 'hls.js';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { ExternalProviderInfo, ExternalVideoSource } from '@/types/externalSource';
import { isDirectVideoSourceKind } from './externalPlayerHelpers';

export interface ExternalVideoSurfaceProps {
  source: ExternalVideoSource;
  title: string;
  embedSandboxEnabled?: boolean;
  nextFallbackSource?: ExternalVideoSource | null;
  onTryNextSource?: () => void;
  alternateProvider?: ExternalProviderInfo | null;
  onTryAlternateProvider?: (providerId: string) => void;
  onPlaybackFatalError?: (source: ExternalVideoSource) => void;
}

export const EMBED_SANDBOX_POLICY =
  'allow-scripts allow-same-origin allow-presentation allow-fullscreen';

const KIND_LABELS: Record<ExternalVideoSource['kind'], string> = {
  hls: 'HLS',
  mp4: 'MP4',
  embed: 'Embed',
};

export function ExternalVideoSurface({
  source,
  title,
  embedSandboxEnabled = true,
  nextFallbackSource = null,
  onTryNextSource,
  alternateProvider = null,
  onTryAlternateProvider,
  onPlaybackFatalError,
}: ExternalVideoSurfaceProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [errorState, setErrorState] = useState<{ url: string; message: string } | null>(null);
  const playbackError = errorState?.url === source.url ? errorState.message : null;
  const onFatalRef = useRef(onPlaybackFatalError);
  useEffect(() => {
    onFatalRef.current = onPlaybackFatalError;
  }, [onPlaybackFatalError]);

  const sourceRef = useRef(source);
  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  const isDirect = isDirectVideoSourceKind(source.kind);

  useEffect(() => {
    if (source.kind !== 'hls') {
      return;
    }

    const video = videoRef.current;
    if (!video) {
      return;
    }

    let cancelled = false;
    let hlsInstance: Hls | null = null;
    const currentUrl = source.url;

    if (video.canPlayType('application/vnd.apple.mpegurl') !== '') {
      video.src = currentUrl;
      return () => {
        cancelled = true;
        video.removeAttribute('src');
        video.load();
      };
    }

    void (async () => {
      try {
        const { default: HlsConstructor } = await import('hls.js');
        if (cancelled || !videoRef.current) {
          return;
        }

        if (!HlsConstructor.isSupported()) {
          setErrorState({
            url: currentUrl,
            message:
              'Tu navegador no soporta reproducción HLS integrada. Puedes abrir el enlace en una nueva pestaña.',
          });
          onFatalRef.current?.(sourceRef.current);
          return;
        }

        hlsInstance = new HlsConstructor({ enableWorker: true });
        hlsInstance.on(HlsConstructor.Events.ERROR, (_event, data) => {
          if (!cancelled && data.fatal) {
            setErrorState({
              url: currentUrl,
              message:
                'No se pudo reproducir la transmisión HLS desde este servidor. Prueba otro servidor o ábrelo en una nueva pestaña.',
            });
            onFatalRef.current?.(sourceRef.current);
          }
        });
        hlsInstance.loadSource(currentUrl);
        hlsInstance.attachMedia(videoRef.current);
      } catch {
        if (!cancelled) {
          setErrorState({
            url: currentUrl,
            message: 'No se pudo cargar el módulo de reproducción HLS.',
          });
          onFatalRef.current?.(sourceRef.current);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }
      video.removeAttribute('src');
      video.load();
    };
  }, [source.kind, source.url]);

  return (
    <div className="space-y-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-line bg-black">
        {playbackError ? (
          <div
            role="alert"
            className="flex h-full w-full flex-col items-center justify-center gap-3 bg-surface/95 px-6 text-center"
          >
            <AlertTriangle className="size-6 text-warning" aria-hidden="true" />
            <p className="max-w-md text-sm text-ink">{playbackError}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {nextFallbackSource && onTryNextSource ? (
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                  onClick={onTryNextSource}
                >
                  Probar siguiente servidor ({nextFallbackSource.server})
                </Button>
              ) : alternateProvider && onTryAlternateProvider ? (
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                  onClick={() => onTryAlternateProvider(alternateProvider.id)}
                >
                  Probar en {alternateProvider.name}
                </Button>
              ) : null}

              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-elevated px-3.5 text-xs font-semibold text-accent hover:border-accent/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span>Abrir en nueva pestaña</span>
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        ) : source.kind === 'embed' ? (
          <iframe
            key={`${source.url}::sandbox:${embedSandboxEnabled ? 'on' : 'off'}`}
            src={source.url}
            title={title}
            allowFullScreen
            referrerPolicy="no-referrer"
            sandbox={embedSandboxEnabled ? EMBED_SANDBOX_POLICY : undefined}
            className="h-full w-full border-0"
          />
        ) : source.kind === 'mp4' ? (
          <video
            key={source.url}
            controls
            playsInline
            src={source.url}
            aria-label={title}
            onError={() => {
              setErrorState({
                url: source.url,
                message:
                  'El archivo MP4 no pudo cargarse directamente. Prueba otro servidor o ábrelo en una nueva pestaña.',
              });
              onFatalRef.current?.(sourceRef.current);
            }}
            className="h-full w-full bg-black"
          />
        ) : (
          <video
            ref={videoRef}
            controls
            playsInline
            aria-label={title}
            className="h-full w-full bg-black"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">{KIND_LABELS[source.kind]}</Badge>
          {isDirect ? <Badge variant="jade">Directo</Badge> : null}
          <Badge variant={source.language === 'DUB' ? 'jade' : 'default'}>{source.language}</Badge>
          <span className="font-medium text-ink">{source.server}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {source.kind === 'embed' && !playbackError ? (
            nextFallbackSource && onTryNextSource ? (
              <button
                type="button"
                onClick={onTryNextSource}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line bg-elevated px-3 text-xs font-medium text-ink-secondary hover:border-accent/50 hover:text-accent cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Probar siguiente servidor ({nextFallbackSource.server})</span>
              </button>
            ) : alternateProvider && onTryAlternateProvider ? (
              <button
                type="button"
                onClick={() => onTryAlternateProvider(alternateProvider.id)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line bg-elevated px-3 text-xs font-medium text-ink-secondary hover:border-accent/50 hover:text-accent cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Probar en {alternateProvider.name}</span>
              </button>
            ) : null
          ) : null}

          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line bg-elevated px-3 text-xs font-medium text-ink-secondary hover:border-accent/50 hover:text-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span>Abrir en nueva pestaña</span>
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
