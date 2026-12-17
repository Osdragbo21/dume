import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/api/rateLimiter';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import { resetExternalSourceStore, useExternalSourceStore } from '@/stores/useExternalSourceStore';
import { ExternalSourceSection } from './ExternalSourceSection';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    checkExternalSourceHealth: vi.fn(),
  };
});

describe('ExternalSourceSection', () => {
  beforeEach(() => {
    resetExternalSourceStore();
    vi.clearAllMocks();
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', 'https://local.ts.net');
    vi.stubEnv('VITE_EXTERNAL_CLOUD_URL', 'https://cloud.onrender.com');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetExternalSourceStore();
  });

  it('permite elegir Modo Completo y Modo Nube, verifica salud y permite desactivar', async () => {
    vi.mocked(mediaService.checkExternalSourceHealth)
      .mockResolvedValueOnce({
        ok: true,
        name: 'dume-sources',
        version: '1.1.0',
        providers: [
          { id: 'tioanime', name: 'TioAnime' },
          { id: 'latanime', name: 'LatAnime' },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        name: 'dume-sources',
        version: '1.1.0',
        providers: [{ id: 'tioanime', name: 'TioAnime' }],
      });

    render(<ExternalSourceSection />);

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('Inactivo')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Modo Completo/i }));
    });

    await waitFor(() => {
      expect(screen.getByText(/Conectado a dume-sources v1\.1\.0/)).toBeInTheDocument();
    });
    expect(mediaService.checkExternalSourceHealth).toHaveBeenNthCalledWith(
      1,
      'https://local.ts.net',
      expect.any(AbortSignal),
      10_000,
    );
    expect(useExternalSourceStore.getState().mode).toBe('local');

    fireEvent.click(screen.getByRole('button', { name: 'LatAnime' }));
    expect(useExternalSourceStore.getState().preferredProvider).toBe('latanime');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Modo Nube/i }));
    });

    await waitFor(() => {
      expect(mediaService.checkExternalSourceHealth).toHaveBeenNthCalledWith(
        2,
        'https://cloud.onrender.com',
        expect.any(AbortSignal),
        45_000,
      );
    });
    expect(useExternalSourceStore.getState().mode).toBe('cloud');

    fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }));
    expect(useExternalSourceStore.getState().mode).toBe('off');
    expect(screen.getByText('Inactivo')).toBeInTheDocument();
  });

  it('abre y cierra el popover accesible (i) con clic, Escape y clic fuera', () => {
    render(<ExternalSourceSection />);

    const infoButton = screen.getByRole('button', { name: 'Información sobre los modos' });
    expect(infoButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(infoButton);
    expect(infoButton).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByText(/doblaje Latino y Donghua.*equipo anfitrión esté encendido/i),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(infoButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(infoButton);
    expect(infoButton).toHaveAttribute('aria-expanded', 'true');
    fireEvent.mouseDown(document.body);
    expect(infoButton).toHaveAttribute('aria-expanded', 'false');
  });

  it('deshabilita el modo sin env var y diferencia mensajes de error entre local y nube', async () => {
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', 'https://local.ts.net');
    vi.stubEnv('VITE_EXTERNAL_CLOUD_URL', '');

    vi.mocked(mediaService.checkExternalSourceHealth).mockRejectedValueOnce(
      new ApiError('Offline', { provider: 'EXTERNAL_SOURCE', status: 0, retryable: true }),
    );

    const { rerender } = render(<ExternalSourceSection />);

    const cloudButton = screen.getByRole('button', { name: /Modo Nube/i });
    expect(cloudButton).toBeDisabled();
    expect(screen.getByText('No configurado en este entorno')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Modo Completo/i }));
    });

    await waitFor(() => {
      expect(screen.getByText(/El equipo anfitrión parece apagado/i)).toBeInTheDocument();
    });

    vi.stubEnv('VITE_EXTERNAL_CLOUD_URL', 'https://cloud.onrender.com');
    rerender(<ExternalSourceSection />);
    vi.mocked(mediaService.checkExternalSourceHealth).mockRejectedValueOnce(
      new ApiError('Timeout', { provider: 'EXTERNAL_SOURCE', status: 504, retryable: true }),
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Modo Nube/i }));
    });

    await waitFor(() => {
      expect(screen.getByText(/El servidor en la nube está despertando/i)).toBeInTheDocument();
    });
  });

  it('aborta /api/health pendiente al desmontar el componente', () => {
    let capturedSignal: AbortSignal | undefined;
    vi.mocked(mediaService.checkExternalSourceHealth).mockImplementationOnce(
      (_url, signal) =>
        new Promise(() => {
          capturedSignal = signal;
        }),
    );

    const { unmount } = render(<ExternalSourceSection />);
    fireEvent.click(screen.getByRole('button', { name: /Modo Nube/i }));
    expect(screen.getByText('Conectando / despertando servidor en la nube...')).toBeInTheDocument();
    expect(capturedSignal?.aborted).toBe(false);

    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });
});
