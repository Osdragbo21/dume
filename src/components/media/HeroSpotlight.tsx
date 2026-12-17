import { m } from 'framer-motion';
import { Bookmark, Check, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { CategoryBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { fadeIn } from '@/lib/motion';
import type { MediaCategory } from '@/types/media';

export interface HeroSpotlightSlide {
  id: string;
  category: MediaCategory;
  eyebrow: string;
  title: string;
  meta: string;
  synopsis: string;
  ctaLabel: string;
  ctaTo: string;
  imageUrl?: string | null;
  artStyle?: string;
  isInLibrary?: boolean;
  libraryStatusLabel?: string;
  onAddToLibrary?: () => void;
}

export interface HeroSpotlightProps {
  slides: readonly HeroSpotlightSlide[];
  className?: string;
}

/**
 * Full-bleed streaming spotlight banner that sits behind the translucent TopNavbar.
 */
export function HeroSpotlight({ slides, className }: HeroSpotlightProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const navigate = useNavigate();

  const safeIndex = slides.length > 0 ? activeIndex % slides.length : 0;
  const slide = slides[safeIndex];

  if (!slide) {
    return null;
  }

  const isControlled = slide.onAddToLibrary !== undefined || slide.isInLibrary !== undefined;
  const isSaved = isControlled ? Boolean(slide.isInLibrary) : Boolean(savedIds[slide.id]);

  const handlePrev = (): void => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = (): void => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  const handleSecondaryAction = (): void => {
    if (slide.onAddToLibrary) {
      if (!isSaved) {
        slide.onAddToLibrary();
      }
      return;
    }
    setSavedIds((prev) => ({ ...prev, [slide.id]: !prev[slide.id] }));
  };

  return (
    <section
      aria-label="Obras destacadas"
      className={cn(
        'relative isolate min-h-[58vh] w-full overflow-hidden lg:min-h-[70vh]',
        className,
      )}
    >
      {/* Fondo artístico o portada real con transición sutil */}
      <m.div
        key={slide.id}
        variants={fadeIn}
        initial="hidden"
        animate="visible"
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden bg-surface"
        style={!slide.imageUrl && slide.artStyle ? { background: slide.artStyle } : undefined}
      >
        {slide.imageUrl ? (
          <img
            src={slide.imageUrl}
            alt=""
            decoding="async"
            fetchPriority="high"
            className="h-full w-full scale-[1.02] object-cover object-[center_20%] opacity-90 dark:opacity-85"
          />
        ) : null}
      </m.div>

      {/* Brillo ambiental cristalino y scrims direccionales de contraste */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: 'var(--aura-glow)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: 'var(--hero-scrim-x)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: 'var(--hero-scrim-y)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-canvas via-canvas/85 to-transparent md:hidden"
      />

      {/* Flechas laterales de navegación en desktop */}
      {slides.length > 1 ? (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Diapositiva anterior"
            className="hidden md:inline-flex absolute left-4 top-1/2 z-20 size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-overlay/75 text-ink backdrop-blur-md hover:border-accent/50 hover:text-accent cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleNext}
            aria-label="Siguiente diapositiva"
            className="hidden md:inline-flex absolute right-4 top-1/2 z-20 size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-overlay/75 text-ink backdrop-blur-md hover:border-accent/50 hover:text-accent cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </>
      ) : null}

      {/* Contenido editorial alineado al ancho del catálogo */}
      <div className="relative z-10 mx-auto flex min-h-[58vh] w-full max-w-[1400px] flex-col justify-end px-4 pt-12 pb-10 sm:px-6 lg:min-h-[70vh] lg:px-14 lg:pt-28 lg:pb-14">
        <div className="max-w-xl space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <CategoryBadge category={slide.category} />
            <span className="text-xs font-semibold uppercase tracking-wider text-jade">
              {slide.eyebrow}
            </span>
          </div>

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-5xl">
            {slide.title}
          </h1>

          <p className="text-xs font-medium text-ink-secondary sm:text-sm">{slide.meta}</p>

          <p className="line-clamp-3 text-sm leading-relaxed text-ink-secondary sm:text-base">
            {slide.synopsis}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              size="lg"
              leftIcon={<Play className="size-4 fill-current" aria-hidden="true" />}
              onClick={() => navigate(slide.ctaTo)}
            >
              {slide.ctaLabel}
            </Button>

            <Button
              size="lg"
              variant={isSaved ? 'primary' : 'secondary'}
              aria-pressed={isSaved}
              aria-label={
                isSaved
                  ? (slide.libraryStatusLabel ?? 'En tu biblioteca')
                  : `Añadir ${slide.title} a mi biblioteca`
              }
              leftIcon={
                isSaved ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  <Bookmark className="size-4" aria-hidden="true" />
                )
              }
              onClick={handleSecondaryAction}
            >
              {isSaved ? (slide.libraryStatusLabel ?? 'En tu lista') : 'Añadir a biblioteca'}
            </Button>
          </div>

          {/* Indicadores de diapositiva */}
          {slides.length > 1 ? (
            <div
              className="flex items-center gap-2 pt-3"
              role="tablist"
              aria-label="Elegir destacado"
            >
              {slides.map((item, idx) => {
                const selected = idx === safeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-label={`Mostrar ${item.title}`}
                    onClick={() => setActiveIndex(idx)}
                    className="inline-flex min-h-11 items-center px-0.5 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'block h-1.5 rounded-full transition-[width,background-color] duration-200',
                        selected ? 'w-8 bg-accent' : 'w-4 bg-ink-muted/45 hover:bg-ink-secondary',
                      )}
                    />
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
