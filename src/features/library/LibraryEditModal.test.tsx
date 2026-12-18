import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { LibraryEntry } from '@/types/library';
import { LibraryEditModal } from './LibraryEditModal';

function makeEntry(): LibraryEntry {
  const now = '2026-04-01T12:00:00.000Z';
  return {
    id: 'ANIME:154587',
    anilistId: 154587,
    malId: 52991,
    category: 'ANIME',
    status: 'ACTIVE',
    progress: 5,
    progressVolumes: null,
    watchedEpisodes: [1, 2, 3, 4, 5],
    score: 9,
    isFavorite: true,
    preferredPlatform: 'Crunchyroll',
    notes: '',
    startedAt: now,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local',
    snapshot: {
      key: 'ANIME:154587',
      anilistId: 154587,
      malId: 52991,
      category: 'ANIME',
      format: 'TV',
      releaseStatus: 'FINISHED',
      titles: {
        romaji: 'Sousou no Frieren',
        english: 'Frieren: Beyond Journey’s End',
        native: null,
      },
      coverImage: {
        large: 'https://s4.anilist.co/cover.jpg',
        extraLarge: 'https://s4.anilist.co/cover-xl.jpg',
        accentColor: null,
      },
      genres: ['Adventure', 'Fantasy'],
      averageScore: 91,
      totalEpisodes: 28,
      totalChapters: null,
      nextAiring: null,
    },
  };
}

function ModalHarness({ removeTriggerAfterOpen = false }: { removeTriggerAfterOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const [showTrigger, setShowTrigger] = useState(true);
  const entry = makeEntry();

  return (
    <LazyMotion features={domMax} strict>
      <div>
        {showTrigger ? (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              if (removeTriggerAfterOpen) {
                setShowTrigger(false);
              }
            }}
          >
            Abrir editor
          </button>
        ) : null}

        <LibraryEditModal
          entry={open ? entry : null}
          title="Sousou no Frieren"
          onClose={() => setOpen(false)}
          onSave={vi.fn().mockResolvedValue(undefined)}
          onRemove={vi.fn().mockResolvedValue(undefined)}
        />
      </div>
    </LazyMotion>
  );
}

describe('LibraryEditModal focus management', () => {
  it('mueve el foco al diálogo, atrapa Tab/Shift+Tab y restaura el foco al disparador al cerrar', async () => {
    render(<ModalHarness />);

    const trigger = screen.getByRole('button', { name: 'Abrir editor' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    const closeBtn = screen.getByRole('button', { name: 'Cerrar editor' });
    const submitBtn = screen.getByRole('button', { name: 'Guardar cambios' });

    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab desde el primer elemento enfocable envuelve al último
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(submitBtn);

    // Tab desde el último elemento enfocable envuelve al primero
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(closeBtn);

    // Escape cierra el modal y restaura el foco al botón que lo abrió
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.body.style.overflow).toBe('');
      expect(document.activeElement).toBe(trigger);
    });
  });

  it('no falla si el botón disparador ya fue desmontado al cerrar el modal', async () => {
    render(<ModalHarness removeTriggerAfterOpen />);

    const trigger = screen.getByRole('button', { name: 'Abrir editor' });
    trigger.focus();
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.body.style.overflow).toBe('');
    });
  });
});
