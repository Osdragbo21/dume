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
    getExternalSourceDiagnostics: vi.fn(),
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

  it('muestra latencia de /api/health, badges de capacidades y ejecuta /api/diagnostics solo al pulsar Probar canales con fallback 404', async () => {
    vi.mocked(mediaService.checkExternalSourceHealth).mockResolvedValueOnce({
      ok: true,
      name: 'dume-sources',
      version: '1.3.0',
      providers: [
        {
          id: 'tioanime',
          name: 'TioAnime',
          status: 'ok',
          languages: ['SUB'],
          supportsDonghua: true,
        },
        {
          id: 'latanime',
          name: 'LatAnime',
          status: 'maintenance',
          languages: ['SUB', 'DUB'],
          supportsDonghua: false,
        },
      ],
    });

    vi.mocked(mediaService.getExternalSourceDiagnostics)
      .mockResolvedValueOnce({
        ok: true,
        providers: [
          { id: 'tioanime', name: 'TioAnime', status: 'ok', httpStatus: 200, latencyMs: 142 },
          { id: 'animeflv', name: 'AnimeFLV', status: 'blocked', httpStatus: 403, latencyMs: 65 },
          {
            id: 'latanime',
            name: 'LatAnime',
            status: 'maintenance',
            httpStatus: 503,
            latencyMs: 30,
          },
        ],
      })
      .mockResolvedValueOnce(null);

    render(<ExternalSourceSection />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Modo Completo/i }));
    });

    await waitFor(() => {
      expect(screen.getByText(/Conectado a dume-sources v1\.3\.0 · \d+ ms/)).toBeInTheDocument();
    });

    // Badges de capacidades visibles
    expect(screen.getByText('Donghua')).toBeInTheDocument();
    expect(screen.getByText('DUB')).toBeInTheDocument();
    expect(screen.getByText('Mantenimiento')).toBeInTheDocument();

    // Nunca consulta /api/diagnostics al montar o tras /api/health
    expect(mediaService.getExternalSourceDiagnostics).not.toHaveBeenCalled();

    // Pulsa manualmente Probar canales -> muestra tabla de diagnóstico
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Probar canales' }));
    });

    await waitFor(() => {
      expect(mediaService.getExternalSourceDiagnostics).toHaveBeenCalledTimes(1);
      expect(screen.getByText('OK')).toBeInTheDocument();
      expect(screen.getByText('Bloqueado')).toBeInTheDocument();
      expect(screen.getByText('142 ms')).toBeInTheDocument();
      expect(screen.getByText('403')).toBeInTheDocument();
    });

    // Segundo clic devuelve 404 (null) -> muestra aviso de fallback limpio
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Probar canales' }));
    });

    await waitFor(() => {
      expect(screen.getByText(/aún no expone/i)).toBeInTheDocument();
      expect(screen.getByText(/HTTP 404/i)).toBeInTheDocument();
    });
  });

  it('muestra proveedores de manga detectados con sus idiomas y permite elegir proveedor y modo de lectura por defecto', async () => {
    vi.mocked(mediaService.checkExternalSourceHealth).mockResolvedValueOnce({
      ok: true,
      name: 'dume-sources',
      version: '2.0.0',
      providers: [{ id: 'tioanime', name: 'TioAnime' }],
      mangaProviders: [
        { id: 'mangadex', name: 'MangaDex', languages: ['es-la', 'es', 'en'] },
        { id: 'novelcool', name: 'NovelCool', languages: ['es-la', 'es'] },
      ],
    });

    render(<ExternalSourceSection />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Modo Completo/i }));
    });

    await waitFor(() => {
      expect(screen.getByText('Proveedor de Manga preferido')).toBeInTheDocument();
    });
    expect(screen.getByText('MangaDex')).toBeInTheDocument();
    expect(screen.getByText('NovelCool')).toBeInTheDocument();
    expect(screen.getAllByText('ES-LA').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: 'NovelCool' }));
    expect(useExternalSourceStore.getState().preferredMangaProvider).toBe('novelcool');

    fireEvent.click(screen.getByRole('button', { name: 'Página única' }));
    expect(useExternalSourceStore.getState().mangaReadingMode).toBe('single');
  });
});
