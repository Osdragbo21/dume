import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { TopNavbar } from '@/components/layout/TopNavbar';
import { EpisodeCard } from './EpisodeCard';
import { HeroSpotlight, type HeroSpotlightSlide } from './HeroSpotlight';

const TEST_HERO_SLIDES: readonly HeroSpotlightSlide[] = [
  {
    id: 'slide-1',
    category: 'ANIME',
    eyebrow: 'Destacado de temporada',
    title: 'Sousou no Frieren',
    meta: 'TV · 28 episodios · 91%',
    synopsis: 'Aventura fantástica tras derrotar al Rey Demonio.',
    ctaLabel: 'Ver ficha',
    ctaTo: '/detalle/anime/154587',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587.jpg',
    artStyle: 'linear-gradient(135deg, #071117, #0e3a52)',
  },
  {
    id: 'slide-2',
    category: 'DONGHUA',
    eyebrow: 'Tendencia global',
    title: 'Shiguang Dailiren',
    meta: 'ONA · 12 episodios · 87%',
    synopsis: 'Viajes a través de fotografías en el estudio Time Photo.',
    ctaLabel: 'Ver ficha',
    ctaTo: '/detalle/donghua/126403',
    artStyle: 'linear-gradient(135deg, #071117, #0b4a42)',
  },
];

function renderWithRouter(ui: React.ReactElement) {
  return render(
    <LazyMotion features={domMax} strict>
      <MemoryRouter>{ui}</MemoryRouter>
    </LazyMotion>,
  );
}

describe('Streaming/Catalog components', () => {
  it('renders TopNavbar with Dume brand, primary links, and theme toggle', () => {
    renderWithRouter(<TopNavbar />);

    expect(screen.getByText('Dume')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inicio' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Descubrir' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cambiar tema/i })).toBeInTheDocument();
  });

  it('renders HeroSpotlight and cycles slides when clicking Siguiente diapositiva', () => {
    const { container } = renderWithRouter(<HeroSpotlight slides={TEST_HERO_SLIDES} />);

    expect(screen.getByRole('heading', { name: TEST_HERO_SLIDES[0]?.title })).toBeInTheDocument();
    const heroImages = container.querySelectorAll('img');
    expect(heroImages).toHaveLength(1);
    expect(heroImages[0]).toHaveAttribute('fetchpriority', 'high');
    expect(heroImages[0]).toHaveAttribute('decoding', 'async');

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente diapositiva' }));
    expect(screen.getByRole('heading', { name: TEST_HERO_SLIDES[1]?.title })).toBeInTheDocument();
  });

  it('protects episode synopsis with anti-spoilers and reveals it on explicit click', () => {
    const onMarkWatched = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <EpisodeCard
          number={3}
          seriesTitle="Sousou no Frieren"
          title="Magia asesina"
          airedAt="29/09/2023"
          duration="24m"
          synopsis="Detalle secreto del episodio 3."
          userProgress={2}
          hideEpisodeSpoilers={true}
          onMarkWatched={onMarkWatched}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText('Resumen oculto (anti-spoilers)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Revelar sinopsis' }));
    expect(screen.queryByText('Resumen oculto (anti-spoilers)')).not.toBeInTheDocument();
    expect(screen.getByText('Detalle secreto del episodio 3.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Marcar E3' }));
    expect(onMarkWatched).toHaveBeenCalledWith(3);
  });

  it('hace clicable el botón central de Play cuando hay onPlayEpisode, usa streamUrl si existe, o lo oculta', () => {
    const onPlayEpisode = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <EpisodeCard
          number={4}
          seriesTitle="Sousou no Frieren"
          title="La tierra donde descansan las almas"
          airedAt={null}
          duration={null}
          synopsis=""
          userProgress={0}
          hideEpisodeSpoilers={false}
          imageUrl="https://cdn.example.com/banner.jpg"
          onToggleExpand={vi.fn()}
          onPlayEpisode={onPlayEpisode}
        />
      </QueryClientProvider>,
    );

    expect(screen.queryByText('Duración N/D')).not.toBeInTheDocument();
    expect(screen.queryByText('Fecha por confirmar')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reproducir episodio 4' }));
    expect(onPlayEpisode).toHaveBeenCalledWith(4);

    rerender(
      <QueryClientProvider client={queryClient}>
        <EpisodeCard
          number={4}
          seriesTitle="Sousou no Frieren"
          title="La tierra donde descansan las almas"
          airedAt={null}
          duration={null}
          synopsis=""
          userProgress={0}
          hideEpisodeSpoilers={false}
          imageUrl="https://cdn.example.com/banner.jpg"
          streamUrl="https://www.crunchyroll.com/watch/ep4"
          onToggleExpand={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.queryByRole('button', { name: 'Reproducir episodio 4' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Abrir episodio 4 en enlace oficial' }),
    ).toHaveAttribute('href', 'https://www.crunchyroll.com/watch/ep4');

    rerender(
      <QueryClientProvider client={queryClient}>
        <EpisodeCard
          number={4}
          seriesTitle="Sousou no Frieren"
          title="La tierra donde descansan las almas"
          airedAt={null}
          duration={null}
          synopsis=""
          userProgress={0}
          hideEpisodeSpoilers={false}
          onToggleExpand={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.queryByRole('button', { name: 'Reproducir episodio 4' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Abrir episodio 4 en enlace oficial' }),
    ).not.toBeInTheDocument();
  });
});
