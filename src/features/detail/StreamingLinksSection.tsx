import { ExternalLink, Tv } from 'lucide-react';
import type { MediaCategory, StreamingLink } from '@/types/media';

export interface StreamingLinksSectionProps {
  links: readonly StreamingLink[];
  category: MediaCategory;
  isEnriching?: boolean;
}

export function StreamingLinksSection({
  links,
  category,
  isEnriching = false,
}: StreamingLinksSectionProps) {
  const heading = category === 'MANGA' ? 'Dónde leer' : 'Dónde ver';

  return (
    <section
      aria-label={heading}
      className="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card"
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

      {links.length > 0 ? (
        <div className="flex flex-wrap gap-2.5">
          {links.map((link) => (
            <a
              key={`${link.source}-${link.site}-${link.url}`}
              href={link.url}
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
              <ExternalLink className="size-3.5 text-ink-muted" aria-hidden="true" />
            </a>
          ))}
        </div>
      ) : (
        <p className="text-sm text-ink-secondary">
          No hay plataformas oficiales registradas para este título todavía.
        </p>
      )}
    </section>
  );
}
