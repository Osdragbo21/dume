import { fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'framer-motion';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { TopNavbar } from '@/components/layout/TopNavbar';
import { HERO_SLIDES } from '@/lib/previewData';
import { EpisodeCard } from './EpisodeCard';
import { HeroSpotlight } from './HeroSpotlight';

function renderWithRouter(ui: React.ReactElement) {
  return render(
    <LazyMotion features={domAnimation}>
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
    renderWithRouter(<HeroSpotlight slides={HERO_SLIDES} />);

    expect(screen.getByRole('heading', { name: HERO_SLIDES[0]?.title })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente diapositiva' }));
    expect(screen.getByRole('heading', { name: HERO_SLIDES[1]?.title })).toBeInTheDocument();
  });

  it('protects episode synopsis with anti-spoilers and reveals it on explicit click', () => {
    const onMarkWatched = vi.fn();

    render(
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
      />,
    );

    expect(screen.getByText('Resumen oculto (anti-spoilers)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Revelar sinopsis' }));
    expect(screen.queryByText('Resumen oculto (anti-spoilers)')).not.toBeInTheDocument();
    expect(screen.getByText('Detalle secreto del episodio 3.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Marcar E3' }));
    expect(onMarkWatched).toHaveBeenCalledWith(3);
  });
});
