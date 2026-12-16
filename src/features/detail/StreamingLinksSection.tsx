import { ExternalLink, Search, Tv } from 'lucide-react';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/Badge';
import { buildSpanishSearchLinks, enrichAndSortStreamingLinks } from '@/lib/streaming';
import type { MediaCategory, StreamingLink } from '@/types/media';

export interface StreamingLinksSectionProps {
  links: readonly StreamingLink[];
  category: MediaCategory;
  mediaTitle?: string;
  isEnriching?: boolean;
}

export function StreamingLinksSection({
  links,
  category,
  mediaTitle,
  isEnriching = false,
}: StreamingLinksSectionProps) {
  const heading = category === 'MANGA' ? 'Dónde leer' : 'Dónde ver';

  const enhancedLinks = useMemo(() => enrichAndSortStreamingLinks(links), [links]);
  const hasSpanishOfficial = enhancedLinks.some((link) => link.hasSpanishAvailability);
  const spanishSearchLinks = useMemo(
    () => (!hasSpanishOfficial && mediaTitle ? buildSpanishSearchLinks(mediaTitle, category) : []),
    [hasSpanishOfficial, mediaTitle, category],
  );

  return (
    <section
      aria-label={heading}
      className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Tv className="size-4 text-accent" aria-hidden="true" />
          <h2 className="text-base font-bold text-ink">{heading}</h2>
        </div>
        {isEnriching ? (
          <span className="text-xs text-ink-muted">Buscando plataformas adicionales…</span>
        ) : null}
      </div>

      {enhancedLinks.length > 0 ? (
        <div className="flex flex-wrap gap-2.5">
          {enhancedLinks.map((link) => (
            <a
              key={`${link.source}-${link.site}-${link.url}`}
              href={link.localizedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2.5 rounded-xl border border-line-strong bg-elevated px-3.5 py-2 text-sm font-semibold text-ink hover:border-accent/55 hover:bg-accent-soft/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {link.icon ? (
                <img
                  src={link.icon}
                  alt=""
                  width={16}
                  height={16}
                  loading="lazy"
                  decoding="async"
                  className="size-4 rounded-sm object-contain"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full bg-accent"
                  style={link.color ? { backgroundColor: link.color } : undefined}
                />
              )}
              <span>{link.site}</span>
              <Badge
                variant={link.hasSpanishAvailability ? 'jade' : 'default'}
                className="px-2 py-0 text-[10px]"
              >
                {link.regionLabel}
              </Badge>
              <ExternalLink className="size-3.5 text-ink-muted" aria-hidden="true" />
            </a>
          ))}
        </div>
      ) : (
        <p className="text-sm text-ink-secondary">
          No hay plataformas oficiales registradas para este título todavía.
        </p>
      )}

      {spanishSearchLinks.length > 0 ? (
        <div className="space-y-2.5 border-t border-line pt-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
            <Search className="size-3.5 text-jade" aria-hidden="true" />
            <span>Buscar en español</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {spanishSearchLinks.map((item) => (
              <a
                key={item.site}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-jade/30 bg-jade-soft/40 px-3 py-1.5 text-xs font-semibold text-jade hover:border-jade/60 hover:bg-jade-soft transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span>{item.site}</span>
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
