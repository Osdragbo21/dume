import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { buildMangaImageProxyUrl } from '@/services/api/externalSources/mangaClient';
import type { ExternalMangaPageItem, MangaFitMode, MangaReadingMode } from '@/types/externalSource';

export interface MangaReaderPageImageProps {
  page: ExternalMangaPageItem;
  baseUrl: string;
  provider: string;
  fitMode: MangaFitMode;
  readingMode: MangaReadingMode;
  pageLabel: string;
  onImageClick?: (side: 'prev' | 'next') => void;
}

interface ImageFallbackState {
  url: string;
  useProxy: boolean;
  hasError: boolean;
  retryCount: number;
}

export function MangaReaderPageImage({
  page,
  baseUrl,
  provider,
  fitMode,
  readingMode,
  pageLabel,
  onImageClick,
}: MangaReaderPageImageProps) {
  const proxyUrl = buildMangaImageProxyUrl(baseUrl, page.url, provider);
  const initialUseProxy = page.requiresProxy && Boolean(proxyUrl);

  const [state, setState] = useState<ImageFallbackState>(() => ({
    url: page.url,
    useProxy: initialUseProxy,
    hasError: false,
    retryCount: 0,
  }));

  // Reset image fallback state synchronously whenever `page.url` changes.
  const effectiveState: ImageFallbackState =
    state.url === page.url
      ? state
      : {
          url: page.url,
          useProxy: initialUseProxy,
          hasError: false,
          retryCount: 0,
        };

  const resolvedSrc = effectiveState.useProxy && proxyUrl ? proxyUrl : page.url;

  const handleError = () => {
    if (!effectiveState.useProxy && proxyUrl) {
      setState({
        url: page.url,
        useProxy: true,
        hasError: false,
        retryCount: effectiveState.retryCount,
      });
      return;
    }

    setState({
      url: page.url,
      useProxy: effectiveState.useProxy,
      hasError: true,
      retryCount: effectiveState.retryCount,
    });
  };

  const handleRetry = () => {
    setState({
      url: page.url,
      useProxy: Boolean(proxyUrl),
      hasError: false,
      retryCount: effectiveState.retryCount + 1,
    });
  };

  if (effectiveState.hasError) {
    return (
      <div
        role="alert"
        className="mx-auto flex min-h-48 w-full max-w-xl flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface px-4 py-8 text-center"
      >
        <AlertTriangle className="size-5 text-warning" aria-hidden="true" />
        <p className="text-xs text-ink-secondary">
          No se pudo cargar la {pageLabel.toLowerCase()}.
        </p>
        <Button
          size="sm"
          variant="secondary"
          leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
          onClick={handleRetry}
        >
          Reintentar página
        </Button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative flex w-full justify-center',
        readingMode === 'single' && 'min-h-[60vh] items-center',
      )}
    >
      <img
        key={`${resolvedSrc}::${effectiveState.retryCount}`}
        src={resolvedSrc}
        alt={pageLabel}
        referrerPolicy="no-referrer"
        loading={readingMode === 'cascade' ? 'lazy' : 'eager'}
        decoding="async"
        onError={handleError}
        onClick={(event) => {
          if (!onImageClick) {
            return;
          }
          const rect = event.currentTarget.getBoundingClientRect();
          const clickX = event.clientX - rect.left;
          onImageClick(clickX < rect.width * 0.35 ? 'prev' : 'next');
        }}
        className={cn(
          'block select-none bg-black/40',
          onImageClick && 'cursor-pointer',
          fitMode === 'contain'
            ? readingMode === 'single'
              ? 'max-h-[calc(100vh-11rem)] w-auto max-w-full object-contain'
              : 'h-auto max-w-3xl w-full object-contain'
            : 'h-auto w-full max-w-4xl',
        )}
      />
    </div>
  );
}
