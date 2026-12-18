import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import {
  configureLibraryRepository,
  resetLibraryRepository,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { MediaSummary } from '@/types/media';
import { AppShell } from './AppShell';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    searchMedia: vi.fn(),
  };
});

function makeSummary(overrides: Partial<MediaSummary> = {}): MediaSummary {
  const category = overrides.category ?? 'ANIME';
  const anilistId = overrides.anilistId ?? 154587;
  return {
    key: `${category}:${anilistId}`,
    anilistId,
    malId: 52991,
    category,
    format: category === 'MANGA' ? 'MANGA' : 'TV',
    releaseStatus: 'FINISHED',
    titles: {
      romaji: 'Sousou no Frieren',
      english: 'Frieren: Beyond Journey’s End',
      native: '葬送のフリーレン',
    },
    coverImage: {
      large: 'https://cdn.example.com/large.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      accentColor: null,
    },
    genres: ['Adventure', 'Fantasy'],
    averageScore: 91,
    totalEpisodes: category === 'MANGA' ? null : 28,
    totalChapters: category === 'MANGA' ? 140 : null,
    durationMinutes: 24,
    nextAiring: null,
    ...overrides,
  };
}

function LocationSpy() {
  const location = useLocation();
  return <div data-testid="current-location">{`${location.pathname}${location.search}`}</div>;
}

function renderWithAppShell(initialEntry = '/') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domMax}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route
                index
                element={
                  <div>
                    <input aria-label="Campo editable externo" />
                    <LocationSpy />
                  </div>
                }
              />
              <Route path="descubrir" element={<LocationSpy />} />
              <Route path="detalle/:category/:id" element={<LocationSpy />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('CommandPaletteModal & Ctrl+K', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configureLibraryRepository(new LocalLibraryRepository());
    useLibraryStore.setState({ entries: {}, collections: {}, isHydrated: true, error: null });
    usePreferencesStore.setState({ titleLanguage: 'romaji' });
  });

  afterEach(() => {
    vi.useRealTimers();
    resetLibraryRepository();
  });

  it('abre con Ctrl+K (preventDefault), ignora focos editables y permite abrir desde TopNavbar', async () => {
    renderWithAppShell();

    const externalInput = screen.getByLabelText('Campo editable externo');
    externalInput.focus();

    const ignoredEvent = new KeyboardEvent('keydown', {
      key: 'k',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      externalInput.dispatchEvent(ignoredEvent);
    });
    expect(ignoredEvent.defaultPrevented).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    externalInput.blur();
    const openEvent = new KeyboardEvent('keydown', {
      key: 'k',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      window.dispatchEvent(openEvent);
    });
    expect(openEvent.defaultPrevented).toBe(true);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();

    // Esc cierra el modal
    const searchInput = screen.getByLabelText('Buscar en tu biblioteca o en AniList');
    fireEvent.keyDown(searchInput, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Botón de lupa en TopNavbar abre el modal
    fireEvent.click(screen.getByRole('button', { name: 'Buscar rápido (Ctrl+K)' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('filtra biblioteca local al instante, busca en AniList con debounce >= 400ms deduplicando y navega con teclado', async () => {
    const frieren = makeSummary();
    const deletedEntry = makeSummary({
      key: 'ANIME:999',
      anilistId: 999,
      titles: { romaji: 'Frieren Deleted', english: 'Frieren Deleted', native: null },
    });

    useLibraryStore.setState({
      entries: {
        [frieren.key]: {
          id: frieren.key,
          anilistId: frieren.anilistId,
          malId: frieren.malId,
          category: frieren.category,
          status: 'ACTIVE',
          progress: 5,
          progressVolumes: null,
          watchedEpisodes: [1, 2, 3, 4, 5],
          score: null,
          isFavorite: false,
          preferredPlatform: null,
          notes: '',
          startedAt: '2026-01-01T00:00:00.000Z',
          completedAt: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          deletedAt: null,
          syncStatus: 'local',
          snapshot: frieren,
        },
        [deletedEntry.key]: {
          id: deletedEntry.key,
          anilistId: deletedEntry.anilistId,
          malId: null,
          category: 'ANIME',
          status: 'PLANNED',
          progress: 0,
          progressVolumes: null,
          watchedEpisodes: [],
          score: null,
          isFavorite: false,
          preferredPlatform: null,
          notes: '',
          startedAt: null,
          completedAt: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-03T00:00:00.000Z',
          deletedAt: '2026-01-04T00:00:00.000Z',
          syncStatus: 'local',
          snapshot: deletedEntry,
        },
      },
      isHydrated: true,
    });

    const dungeonMeshi = makeSummary({
      key: 'ANIME:153518',
      anilistId: 153518,
      titles: { romaji: 'Dungeon Meshi', english: 'Delicious in Dungeon', native: null },
      totalEpisodes: 24,
    });

    vi.mocked(mediaService.searchMedia).mockResolvedValue({
      items: [frieren, dungeonMeshi],
      pageInfo: {
        total: 2,
        currentPage: 1,
        lastPage: 1,
        hasNextPage: false,
        perPage: 6,
      },
    });

    renderWithAppShell();

    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }),
      );
    });
    const searchInput = await screen.findByLabelText('Buscar en tu biblioteca o en AniList');

    // Filtrado local instantáneo (0 ms) sin llamar todavía a AniList
    fireEvent.change(searchInput, { target: { value: 'Frieren' } });
    expect(screen.getByText('Sousou no Frieren')).toBeInTheDocument();
    expect(screen.getByText('Ep. 5/28')).toBeInTheDocument();
    expect(screen.queryByText('Frieren Deleted')).not.toBeInTheDocument();
    expect(mediaService.searchMedia).not.toHaveBeenCalled();

    // Tras debounce >= 400 ms, llama a searchMedia con AbortSignal y deduplica Sousou no Frieren
    await waitFor(
      () => {
        expect(mediaService.searchMedia).toHaveBeenCalledWith(
          { search: 'Frieren', page: 1, perPage: 6 },
          expect.any(AbortSignal),
        );
      },
      { timeout: 1500 },
    );

    await waitFor(() => {
      expect(screen.getByText('Dungeon Meshi')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Sousou no Frieren')).toHaveLength(1);

    // Navegación con ArrowDown -> scrollIntoView y Enter abre la ruta correspondiente
    const options = screen.getAllByRole('option');
    const scrollSpy = vi.fn();
    for (const option of options) {
      option.scrollIntoView = scrollSpy;
    }

    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest' });

    // Al cambiar el texto se reinicia el índice activo a 0
    fireEvent.change(searchInput, { target: { value: 'Frieren ' } });
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');

    // Navegar hasta la opción final (/descubrir?q=...) y pulsar Enter
    fireEvent.keyDown(searchInput, { key: 'ArrowUp' });
    const discoverOption = screen.getByRole('option', {
      name: /Abrir búsqueda completa «Frieren» en Descubrir/i,
    });
    expect(discoverOption).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(searchInput, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByTestId('current-location')).toHaveTextContent('/descubrir?q=Frieren');
    });
  });
});
