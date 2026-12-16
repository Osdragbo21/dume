import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import {
  configureLibraryRepository,
  resetLibraryRepository,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { BackupPayload } from '@/types/library';
import SettingsPage from './SettingsPage';

function makeBackupPayload(): BackupPayload {
  return {
    schemaVersion: 1,
    exportedAt: '2026-12-10T00:00:00.000Z',
    preferences: {
      theme: 'light',
      titleLanguage: 'english',
      hideEpisodeSpoilers: false,
      defaultLibraryView: 'list',
    },
    entries: [
      {
        id: 'DONGHUA:321',
        anilistId: 321,
        malId: null,
        category: 'DONGHUA',
        status: 'ACTIVE',
        progress: 6,
        progressVolumes: null,
        watchedEpisodes: [1, 2, 3, 4, 5, 6],
        score: 9,
        isFavorite: true,
        preferredPlatform: 'Bilibili',
        notes: '',
        startedAt: '2026-11-01T00:00:00.000Z',
        completedAt: null,
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        deletedAt: null,
        syncStatus: 'local',
        snapshot: {
          key: 'DONGHUA:321',
          anilistId: 321,
          malId: null,
          category: 'DONGHUA',
          format: 'ONA',
          releaseStatus: 'RELEASING',
          titles: {
            romaji: 'Guimi Zhi Zhu',
            english: 'Lord of Mysteries',
            native: '诡秘之主',
          },
          coverImage: {
            large: 'https://cdn.example.com/l.jpg',
            extraLarge: 'https://cdn.example.com/xl.jpg',
            accentColor: '#2dd4a7',
          },
          genres: ['Fantasy', 'Mystery'],
          averageScore: 90,
          totalEpisodes: 13,
          totalChapters: null,
          nextAiring: null,
        },
      },
    ],
  };
}

describe('SettingsPage', () => {
  let repo: LocalLibraryRepository;

  beforeEach(() => {
    localStorage.clear();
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
      autoTranslateSynopsis: false,
    });
  });

  afterEach(() => {
    resetLibraryRepository();
    vi.restoreAllMocks();
  });

  it('mantiene operativas las preferencias de tema, idioma, spoilers y vista', () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole('button', { name: /Claro/i }));
    expect(usePreferencesStore.getState().theme).toBe('light');

    fireEvent.click(screen.getByRole('button', { name: 'Inglés' }));
    expect(usePreferencesStore.getState().titleLanguage).toBe('english');

    fireEvent.click(screen.getByRole('button', { name: 'Activada' }));
    expect(usePreferencesStore.getState().hideEpisodeSpoilers).toBe(false);

    const disabledToggles = screen.getAllByRole('button', { name: 'Desactivada' });
    fireEvent.click(disabledToggles[1]!);
    expect(usePreferencesStore.getState().autoTranslateSynopsis).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    expect(usePreferencesStore.getState().defaultLibraryView).toBe('list');
  });

  it('exporta un respaldo JSON con nombre dume-backup-YYYY-MM-DD.json', async () => {
    const originalCreateObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevokeObjectUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

    const createObjectUrlMock = vi.fn().mockReturnValue('blob:dume-backup-test');
    const revokeObjectUrlMock = vi.fn();

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectUrlMock,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectUrlMock,
    });

    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      render(<SettingsPage />);

      fireEvent.click(screen.getByRole('button', { name: /Exportar respaldo JSON/i }));

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent(/dume-backup-\d{4}-\d{2}-\d{2}\.json/);
      });

      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:dume-backup-test');
    } finally {
      if (originalCreateObjectUrl) {
        Object.defineProperty(URL, 'createObjectURL', originalCreateObjectUrl);
      } else {
        delete (URL as unknown as Record<string, unknown>).createObjectURL;
      }
      if (originalRevokeObjectUrl) {
        Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectUrl);
      } else {
        delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
      }
    }
  });

  it('muestra advertencia al elegir Reemplazar todo, importa un respaldo válido y limpia el input file', async () => {
    render(<SettingsPage />);

    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reemplazar todo' }));
    expect(screen.getByRole('note')).toHaveTextContent(/eliminará tu biblioteca local actual/i);

    const fileInput = screen.getByLabelText(
      /Seleccionar archivo de respaldo JSON/i,
    ) as HTMLInputElement;
    const validFile = new File([JSON.stringify(makeBackupPayload())], 'respaldo.json', {
      type: 'application/json',
    });

    fireEvent.change(fileInput, { target: { files: [validFile] } });

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Respaldo importado: 1 nuevo/i);
    });

    expect(useLibraryStore.getState().entries['DONGHUA:321']?.progress).toBe(6);
    expect(usePreferencesStore.getState().theme).toBe('light');
    expect(usePreferencesStore.getState().titleLanguage).toBe('english');
    expect(usePreferencesStore.getState().hideEpisodeSpoilers).toBe(false);
    expect(usePreferencesStore.getState().defaultLibraryView).toBe('list');
    expect(fileInput.value).toBe('');
  });

  it('muestra error en español si el archivo JSON está corrupto o tiene versión incompatible', async () => {
    render(<SettingsPage />);

    const fileInput = screen.getByLabelText(
      /Seleccionar archivo de respaldo JSON/i,
    ) as HTMLInputElement;
    const corruptFile = new File(['{ no-valido'], 'corrupto.json', {
      type: 'application/json',
    });

    fireEvent.change(fileInput, { target: { files: [corruptFile] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/corrupto/i);
    });
    expect(fileInput.value).toBe('');

    const incompatibleFile = new File(
      [JSON.stringify({ ...makeBackupPayload(), schemaVersion: 99 })],
      'v99.json',
      { type: 'application/json' },
    );

    fireEvent.change(fileInput, { target: { files: [incompatibleFile] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Versión de respaldo incompatible/i);
    });
    expect(Object.keys(useLibraryStore.getState().entries)).toHaveLength(0);
  });
});
