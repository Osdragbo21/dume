import { Play, Video } from 'lucide-react';
import { useState } from 'react';
import type { MediaTrailer } from '@/types/media';

export interface MediaTrailerFacadeProps {
  trailer: MediaTrailer;
  title: string;
}

function resolveSafeTrailerThumbnail(trailer: MediaTrailer): string {
  const trimmed = trailer.thumbnail.trim();
  if (trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://i.ytimg.com/vi/${trailer.id}/hqdefault.jpg`;
}

export function MediaTrailerFacade({ trailer, title }: MediaTrailerFacadeProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const thumbnailUrl = resolveSafeTrailerThumbnail(trailer);

  return (
    <section
      aria-labelledby="detail-trailer-heading"
      className="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex items-center gap-2">
        <Video className="size-4 text-accent" aria-hidden="true" />
        <h2 id="detail-trailer-heading" className="text-base font-bold text-ink">
          Tráiler promocional
        </h2>
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-line bg-black">
        {isPlaying ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${trailer.id}?autoplay=1`}
            title={`Tráiler de ${title}`}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        ) : (
          <>
            <img
              src={thumbnailUrl}
              alt={`Miniatura del tráiler de ${title}`}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/15" />
            <div className="absolute inset-0 flex items-center justify-center p-4">
              <button
                type="button"
                onClick={() => setIsPlaying(true)}
                aria-label={`Ver tráiler de ${title}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent shadow-lg cursor-pointer transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Play className="size-4 fill-current" aria-hidden="true" />
                <span>Ver tráiler</span>
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
