import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'framer-motion';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import {
  configureLibraryRepository,
  resetLibraryRepository,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { LibraryEntry } from '@/types/library';
import LibraryPage from './LibraryPage';

function makeLibraryEntry(overrides: Partial<LibraryEntry> = {}): LibraryEntry {
  const category = overrides.category ?? 'ANIME';
  const anilistId = overrides.anilistId ?? 1;
  const key = `${category}:${anilistId}`;
  return {
    id: key,
    anilistId,
    malId: anilistId * 10,
    category,
    status: 'ACTIVE',
    progress: 3,
    progressVolumes: null,
    watchedEpisodes: [1, 2, 3],
    score: 8,
    isFavorite: false,
    preferredPlatform: null,
    notes: '',
    startedAt: '2026-10-01T00:00:00.000Z',
    completedAt: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-10T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'local',
    snapshot: {
      key,
      anilistId,
      malId: anilistId * 10,
      category,
      format: category === 'MANGA' ? 'MANGA' : 'TV',
      releaseStatus: 'RELEASING',
      titles: {
        romaji: `Obra ${anilistId}`,
        english: null,
        native: null,
      },
      coverImage: {
        large: 'https://cdn.example.com/large.jpg',
        extraLarge: 'https://cdn.example.com/xl.jpg',
        accentColor: '#38bdf8',
      },
      genres: ['Fantasy'],
      averageScore: 86,
      totalEpisodes: category === 'MANGA' ? null : 12,
      totalChapters: category === 'MANGA' ? 50 : null,
      nextAiring: null,
    },
    ...overrides,
  };
}

function renderLibrary() {
  return render(
    <LazyMotion features={domAnimation}>
      <MemoryRouter initialEntries={['/biblioteca']}>
        <Routes>
          <Route path="/biblioteca" element={<LibraryPage />} />
          <Route path="/descubrir" element={<div>Explorar</div>} />
          <Route path="/detalle/:category/:anilistId" element={<div>Detalle</div>} />
        </Routes>
      </MemoryRouter>
    </LazyMotion>,
  );
}

describe('LibraryPage', () => {
  let repo: LocalLibraryRepository;

  beforeEach(() => {
    repo = new LocalLibraryRepository(async () => null);
    configureLibraryRepository(repo);
    useLibraryStore.setState({
      entries: {},
      isHydrated: true,
      isLoading: false,
      error: null,
    });
    usePreferencesStore.setState({
      theme: 'dark',
      titleLanguage: 'romaji',
      hideEpisodeSpoilers: true,
      defaultLibraryView: 'grid',
    });
  });

  afterEach(() => {
    resetLibraryRepository();
  });

  it('muestra estado vacío cuando no hay entradas en biblioteca', () => {
    renderLibrary();

    expect(screen.getByText('Tu biblioteca está vacía')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explorar catálogo' })).toBeInTheDocument();
  });

  it('filtra por categoría con contadores reales, estado, búsqueda local y alterna Cuadrícula/Lista', () => {
    const anime = makeLibraryEntry({
      anilistId: 1,
      category: 'ANIME',
      status: 'ACTIVE',
      snapshot: {
        ...makeLibraryEntry({ anilistId: 1, category: 'ANIME' }).snapshot,
        titles: { romaji: 'Sousou no Frieren', english: 'Frieren', native: null },
      },
    });
    const donghua = makeLibraryEntry({
      anilistId: 2,
      category: 'DONGHUA',
      status: 'PLANNED',
      progress: 0,
      snapshot: {
        ...makeLibraryEntry({ anilistId: 2, category: 'DONGHUA' }).snapshot,
        titles: { romaji: 'Shiguang Dailiren', english: 'Link Click', native: null },
      },
    });
    const manga = makeLibraryEntry({
      anilistId: 3,
      category: 'MANGA',
      status: 'COMPLETED',
      progress: 50,
      snapshot: {
        ...makeLibraryEntry({ anilistId: 3, category: 'MANGA' }).snapshot,
        titles: { romaji: 'Witch Hat Atelier', english: null, native: null },
      },
    });

    useLibraryStore.setState({
      entries: {
        [anime.id]: anime,
        [donghua.id]: donghua,
        [manga.id]: manga,
      },
    });

    renderLibrary();

    expect(screen.getByRole('tab', { name: /Todos\s*3/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Anime\s*1/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Donghua\s*1/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Manga\s*1/i })).toBeInTheDocument();

    // Enlace a ficha de detalle preparado
    expect(screen.getByRole('link', { name: /Shiguang Dailiren/i })).toHaveAttribute(
      'href',
      '/detalle/donghua/2',
    );

    // Búsqueda local instantánea
    fireEvent.change(screen.getByLabelText('Buscar en mi biblioteca'), {
      target: { value: 'Link Click' },
    });
    expect(screen.getByText('Shiguang Dailiren')).toBeInTheDocument();
    expect(screen.queryByText('Sousou no Frieren')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda local' }));
    expect(screen.getByText('Sousou no Frieren')).toBeInTheDocument();

    // Filtro por categoría + cambio a vista Lista sincronizado con preferencias
    fireEvent.click(screen.getByRole('tab', { name: /Donghua/i }));
    expect(screen.queryByText('Sousou no Frieren')).not.toBeInTheDocument();
    expect(screen.getByText('Shiguang Dailiren')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    expect(usePreferencesStore.getState().defaultLibraryView).toBe('list');
    expect(screen.getByText('#1')).toBeInTheDocument();
  });

  it('permite +1 con autocompletado a COMPLETED y deshacer mediante Toast', async () => {
    const anime = makeLibraryEntry({
      anilistId: 10,
      category: 'ANIME',
      status: 'ACTIVE',
      progress: 11,
      snapshot: {
        ...makeLibraryEntry({ anilistId: 10, category: 'ANIME' }).snapshot,
        titles: { romaji: 'Dungeon Meshi', english: null, native: null },
        totalEpisodes: 12,
      },
    });

    await repo.upsertEntry(anime);
    useLibraryStore.setState({ entries: { [anime.id]: anime } });

    renderLibrary();

    fireEvent.click(screen.getByRole('button', { name: 'Sumar +1 progreso a Dungeon Meshi' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.id]?.status).toBe('COMPLETED');
    });
    expect(useLibraryStore.getState().entries[anime.id]?.progress).toBe(12);
    expect(useLibraryStore.getState().entries[anime.id]?.completedAt).not.toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('¡Completaste «Dungeon Meshi»');

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.id]?.progress).toBe(11);
    });
    expect(useLibraryStore.getState().entries[anime.id]?.status).toBe('ACTIVE');
  });

  it('limita el progreso en LibraryEditModal y sincroniza progreso + completedAt al marcar COMPLETED', async () => {
    const anime = makeLibraryEntry({
      anilistId: 22,
      category: 'ANIME',
      status: 'ACTIVE',
      progress: 4,
      snapshot: {
        ...makeLibraryEntry({ anilistId: 22, category: 'ANIME' }).snapshot,
        titles: { romaji: 'Bocchi the Rock!', english: null, native: null },
        totalEpisodes: 12,
      },
    });

    await repo.upsertEntry(anime);
    useLibraryStore.setState({ entries: { [anime.id]: anime } });

    renderLibrary();

    fireEvent.click(screen.getByRole('button', { name: 'Editar Bocchi the Rock!' }));

    const dialog = screen.getByRole('dialog');
    const progressInput = within(dialog).getByLabelText('Progreso actual') as HTMLInputElement;

    // Intenta superar el total (12) -> se limita a 12
    fireEvent.change(progressInput, { target: { value: '99' } });
    expect(progressInput.value).toBe('12');

    fireEvent.change(progressInput, { target: { value: '5' } });
    expect(progressInput.value).toBe('5');

    // Al cambiar estado a COMPLETED con total conocido -> sincroniza progreso a 12
    fireEvent.change(within(dialog).getByLabelText('Estado de seguimiento'), {
      target: { value: 'COMPLETED' },
    });
    expect(progressInput.value).toBe('12');

    fireEvent.change(within(dialog).getByLabelText('Puntuación personal'), {
      target: { value: '9.5' },
    });
    fireEvent.change(within(dialog).getByLabelText('Notas personales'), {
      target: { value: 'Excelente banda sonora' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.id]?.status).toBe('COMPLETED');
    });
    const saved = useLibraryStore.getState().entries[anime.id];
    expect(saved?.progress).toBe(12);
    expect(saved?.completedAt).not.toBeNull();
    expect(saved?.score).toBe(9.5);
    expect(saved?.notes).toBe('Excelente banda sonora');
  });
});
