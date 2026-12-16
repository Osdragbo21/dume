import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  const originalLocation = window.location;

  beforeEach(() => {
    resetExternalSourceStore();
    vi.clearAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('prueba la conexión contra /api/health, actualiza proveedores y permite desconectar', async () => {
    vi.mocked(mediaService.checkExternalSourceHealth).mockResolvedValueOnce({
      ok: true,
      name: 'dume-sources',
      version: '1.0.0',
      providers: [
        { id: 'tioanime', name: 'TioAnime' },
        { id: 'animeflv', name: 'AnimeFLV' },
      ],
    });

    render(<ExternalSourceSection />);

    const input = screen.getByLabelText('URL del servicio externo');
    fireEvent.change(input, { target: { value: 'http://localhost:4000/' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Probar conexión' }));
    });

    await waitFor(() => {
      expect(screen.getByText(/Conectado a dume-sources v1\.0\.0/)).toBeInTheDocument();
    });
    expect(useExternalSourceStore.getState().baseUrl).toBe('http://localhost:4000');

    fireEvent.click(screen.getByRole('button', { name: 'AnimeFLV' }));
    expect(useExternalSourceStore.getState().preferredProvider).toBe('animeflv');

    fireEvent.click(screen.getByRole('button', { name: 'Desconectar' }));
    expect(useExternalSourceStore.getState().baseUrl).toBe('');
  });

  it('muestra aviso de Mixed Content cuando la app corre en HTTPS con URL http externa', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, protocol: 'https:' },
    });

    render(<ExternalSourceSection />);

    const input = screen.getByLabelText('URL del servicio externo');
    fireEvent.change(input, { target: { value: 'http://192.168.1.40:4000' } });

    expect(screen.getByText(/Esta app se está ejecutando bajo HTTPS/i)).toBeInTheDocument();
  });
});
