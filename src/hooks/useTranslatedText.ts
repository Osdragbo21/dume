import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { STALE_TIMES, TRANSLATION_GC_TIME, mediaQueryKeys } from '@/lib/queryClient';
import { RateLimitError } from '@/services/api/rateLimiter';
import { getCachedTranslationEntry, setCachedTranslation } from '@/services/api/translate/cache';
import { hashTranslationText } from '@/services/api/translate/client';
import { translateTextToSpanish } from '@/services/mediaService';

export interface UseTranslatedTextOptions {
  text: string | null | undefined;
  cacheKey?: string;
  autoTranslate?: boolean;
  enabled?: boolean;
}

export interface UseTranslatedTextResult {
  displayedText: string;
  isTranslated: boolean;
  isTranslating: boolean;
  isError: boolean;
  isRateLimit: boolean;
  canTranslate: boolean;
  toggleTranslation: () => void;
  retryTranslation: () => void;
}

/**
 * Translates English synopses to Spanish on demand with a 30-day persistent local cache.
 * Automatically resets toggle override whenever the source text changes (e.g. navigating between titles).
 */
export function useTranslatedText({
  text,
  cacheKey,
  autoTranslate = false,
  enabled = true,
}: UseTranslatedTextOptions): UseTranslatedTextResult {
  const originalText = useMemo(() => text?.trim() ?? '', [text]);
  const textHash = useMemo(() => hashTranslationText(originalText), [originalText]);
  const persistentCacheKey = cacheKey ? `${cacheKey}:${textHash}` : textHash;

  const [override, setOverride] = useState<{ hash: string; showTranslated: boolean } | null>(null);

  const canTranslate = enabled && originalText.length > 0;
  const cachedRecord = useMemo(
    () => (canTranslate ? getCachedTranslationEntry(persistentCacheKey) : null),
    [canTranslate, persistentCacheKey],
  );

  const wantsTranslated =
    canTranslate &&
    (override && override.hash === textHash ? override.showTranslated : Boolean(autoTranslate));

  const translationQuery = useQuery<string>({
    queryKey: mediaQueryKeys.translation(persistentCacheKey),
    enabled: wantsTranslated,
    staleTime: STALE_TIMES.TRANSLATION,
    gcTime: TRANSLATION_GC_TIME,
    initialData: cachedRecord?.text ?? undefined,
    initialDataUpdatedAt: cachedRecord?.updatedAt,
    queryFn: async ({ signal }) => {
      const translated = await translateTextToSpanish(originalText, signal);
      if (translated.trim()) {
        setCachedTranslation(persistentCacheKey, translated);
      }
      return translated;
    },
  });

  const translatedValue = translationQuery.data?.trim() ?? '';
  const isTranslated = wantsTranslated && translatedValue.length > 0;
  const displayedText = isTranslated ? translatedValue : originalText;

  const toggleTranslation = () => {
    if (!canTranslate) {
      return;
    }
    setOverride({
      hash: textHash,
      showTranslated: !wantsTranslated,
    });
  };

  const retryTranslation = () => {
    if (!canTranslate) {
      return;
    }
    setOverride({ hash: textHash, showTranslated: true });
    void translationQuery.refetch();
  };

  return {
    displayedText,
    isTranslated,
    isTranslating: wantsTranslated && translationQuery.isFetching,
    isError: wantsTranslated && translationQuery.isError,
    isRateLimit: wantsTranslated && translationQuery.error instanceof RateLimitError,
    canTranslate,
    toggleTranslation,
    retryTranslation,
  };
}
