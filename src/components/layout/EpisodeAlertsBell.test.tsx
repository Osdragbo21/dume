import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import { resetEpisodeAlertsStore } from '@/stores/useEpisodeAlertsStore';
import { resetLibraryRepository, useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { LibraryEntry } from '@/types/library';
import { EpisodeAlertsBell } from './EpisodeAlertsBell';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    fetchAiringStatusBatch: vi.fn(),
  };
});

function makeActiveAnime(anilistId: number, title: string, progress: number): LibraryEntry {
  const id = `ANIME:${anilistId}`;
  return {
    id,
    anilistId,
    malId: anilistId,
    category: 'ANIME',
    status: 'ACTIVE',
    progress,
    progressVolumes: null,
    watchedEpisodes: [],
    score: null,
    isFavorite: false,
    preferredPlatform: null,
    notes: '',
    startedAt: null,
    completedAt: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'local',
    snapshot: {
      key: id,
      anilistId,
      malId: anilistId,
      category: 'ANIME',
      format: 'TV',
      releaseStatus: 'RELEASING',
      titles: { romaji: title, english: null, native: null },
      coverImage: {
        large: 'https://cdn.example.com/l.jpg',
        extraLarge: 'https://cdn.example.com/xl.jpg',
        accentColor: null,
      },
      genres: ['Action'],
      averageScore: 88,
      totalEpisodes: 24,
      totalChapters: null,
      nextAiring: null,
    },
  };
}

function renderBell() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<EpisodeAlertsBell />} />
          <Route path="/detalle/:category/:anilistId" element={<div>Detalle destino</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('EpisodeAlertsBell', () => {
  const fetchAiringStatusBatchMock = vi.mocked(mediaService.fetchAiringStatusBatch);

  beforeEach(() => {
    resetEpisodeAlertsStore();
    useLibraryStore.setState({ entries: {}, isHydrated: true, isLoading: false, error: null });
    usePreferencesStore.setState({ titleLanguage: 'romaji' });
    vi.clearAllMocks();
  });

  afterEach(() => {
    resetEpisodeAlertsStore();
    resetLibraryRepository();
  });

  it('muestra campana limpia cuando no hay episodios pendientes', () => {
    renderBell();

    const button = screen.getByRole('button', { name: 'Avisos de episodios nuevos' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button.textContent).toBe('');

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByText('Estás al día. No tienes episodios nuevos pendientes.'),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('lista avisos pendientes, permite marcar como leídos y cierra popover al navegar', async () => {
    const entry1 = makeActiveAnime(101, 'Frieren', 6);
    const entry2 = makeActiveAnime(102, 'Dandadan', 4);
    useLibraryStore.setState({
      entries: {
        [entry1.id]: entry1,
        [entry2.id]: entry2,
      },
    });

    fetchAiringStatusBatchMock.mockResolvedValue({
      101: {
        anilistId: 101,
        status: 'RELEASING',
        totalEpisodes: 24,
        nextAiring: { episode: 9, airingAt: 1_800_000_000 },
      },
      102: {
        anilistId: 102,
        status: 'RELEASING',
        totalEpisodes: 12,
        nextAiring: { episode: 6, airingAt: 1_800_050_000 },
      },
    });

    renderBell();

    const bellButton = await screen.findByRole('button', {
      name: 'Avisos de episodios nuevos (2 pendientes)',
    });
    expect(bellButton).toHaveTextContent('2');

    fireEvent.click(bellButton);
    const popover = screen.getByRole('region', { name: 'Centro de avisos de episodios' });
    expect(popover.className).toContain('max-w-[calc(100vw-1.5rem)]');
    expect(screen.getByText('+2 nuevos · hasta E8')).toBeInTheDocument();
    expect(screen.getByText('+1 nuevo · E5')).toBeInTheDocument();

    // Silenciar individualmente Dandadan
    fireEvent.click(screen.getByRole('button', { name: 'Silenciar aviso de Dandadan' }));
    expect(screen.queryByText('Dandadan')).not.toBeInTheDocument();

    // Marcar restantes como leídos
    fireEvent.click(screen.getByRole('button', { name: 'Marcar avisos como leídos' }));
    expect(
      screen.getByText('Estás al día. No tienes episodios nuevos pendientes.'),
    ).toBeInTheDocument();

    // Restablecer avisos silenciados manteniendo el popover abierto y navegar a la ficha
    act(() => {
      resetEpisodeAlertsStore();
    });
    const link = await screen.findByRole('link', { name: /Frieren/i });
    expect(link).toHaveAttribute('href', '/detalle/anime/101?tab=episodes');

    fireEvent.click(link);
    await waitFor(() => {
      expect(screen.getByText('Detalle destino')).toBeInTheDocument();
    });
  });
});
