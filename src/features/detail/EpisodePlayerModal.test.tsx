import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/api/rateLimiter';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import { resetExternalSourceStore, useExternalSourceStore } from '@/stores/useExternalSourceStore';
import type { MediaItem } from '@/types/media';
import { EpisodePlayerModal } from './EpisodePlayerModal';
import { EMBED_SANDBOX_POLICY } from './ExternalVideoSurface';

const hlsLoadSourceMock = vi.fn();
const hlsAttachMediaMock = vi.fn();
const hlsDestroyMock = vi.fn();
const hlsOnMock = vi.fn();

vi.mock('hls.js', () => {
  class MockHls {
    static isSupported = vi.fn(() => true);
    static Events = { ERROR: 'hlsError' };
    loadSource = hlsLoadSourceMock;
    attachMedia = hlsAttachMediaMock;
    destroy = hlsDestroyMock;
    on = hlsOnMock;
  }
  return { default: MockHls };
});

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    searchExternalSource: vi.fn(),
    getExternalEpisodes: vi.fn(),
    getExternalEpisodeSources: vi.fn(),
  };
});

function makeAnime(): MediaItem {
  return {
    key: 'ANIME:154587',
    anilistId: 154587,
    malId: 52991,
    category: 'ANIME',
    countryOfOrigin: 'JP',
    format: 'TV',
    releaseStatus: 'FINISHED',
    titles: {
      romaji: 'Sousou no Frieren',
      english: 'Frieren',
      native: null,
    },
    synopsis: null,
    coverImage: {
      large: 'https://cdn.example.com/large.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      accentColor: null,
    },
    bannerImage: null,
    genres: ['Fantasy'],
    averageScore: 91,
    season: 'FALL',
    seasonYear: 2023,
    totalEpisodes: 28,
    totalChapters: null,
    totalVolumes: null,
    nextAiring: null,
    streamingLinks: [],
  };
}

function renderPlayer(onMarkEpisodeWatched = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const media = makeAnime();

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domMax}>
        <EpisodePlayerModal
          isOpen={true}
          media={media}
          seriesTitle="Sousou no Frieren"
          initialEpisode={1}
          fallbackEpisodes={[
            {
              number: 1,
              title: 'Ep 1',
              airedAt: null,
              isFiller: false,
              isRecap: false,
              thumbnail: null,
              streamUrl: null,
              hasDetailedSynopsis: false,
            },
            {
              number: 2,
              title: 'Ep 2',
              airedAt: null,
              isFiller: false,
              isRecap: false,
              thumbnail: null,
              streamUrl: null,
              hasDetailedSynopsis: false,
            },
          ]}
          entry={undefined}
          onClose={vi.fn()}
          onMarkEpisodeWatched={onMarkEpisodeWatched}
        />
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('EpisodePlayerModal', () => {
  beforeEach(() => {
    resetExternalSourceStore();
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', 'http://localhost:4000');
    vi.stubEnv('VITE_EXTERNAL_CLOUD_URL', 'https://cloud.onrender.com');
    useExternalSourceStore.getState().setMode('local');
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetExternalSourceStore();
  });

  it('reproduce embed y hls diferido, cambia idioma/servidor, navega episodios y marca como visto', async () => {
    vi.mocked(mediaService.searchExternalSource).mockResolvedValue({
      query: 'Sousou no Frieren',
      provider: 'tioanime',
      results: [
        {
          slug: 'sousou-no-frieren',
          title: 'Sousou no Frieren',
          type: 'TV',
          coverUrl: null,
          provider: 'tioanime',
        },
        {
          slug: 'frieren-alt',
          title: 'Frieren Alt',
          type: 'TV',
          coverUrl: null,
          provider: 'tioanime',
        },
      ],
    });

    vi.mocked(mediaService.getExternalEpisodes).mockResolvedValue({
      slug: 'sousou-no-frieren',
      provider: 'tioanime',
      episodes: [
        { number: 1, url: 'https://tioanime.test/ver/1' },
        { number: 2, url: 'https://tioanime.test/ver/2' },
      ],
    });

    vi.mocked(mediaService.getExternalEpisodeSources).mockImplementation(
      async (_base, _slug, ep) => {
        if (ep === 1) {
          return {
            slug: 'sousou-no-frieren',
            episode: 1,
            provider: 'tioanime',
            sources: [
              {
                server: 'EmbedOne',
                kind: 'embed',
                url: 'https://embed.test/ep1',
                language: 'SUB',
                priority: 1,
              },
              {
                server: 'HlsDub',
                kind: 'hls',
                url: 'https://cdn.test/ep1-dub.m3u8',
                language: 'DUB',
                priority: 2,
              },
            ],
          };
        }
        return {
          slug: 'sousou-no-frieren',
          episode: 2,
          provider: 'tioanime',
          sources: [
            {
              server: 'Mp4Primary',
              kind: 'mp4',
              url: 'https://cdn.test/ep2.mp4',
              language: 'SUB',
              priority: 1,
            },
          ],
        };
      },
    );

    const markSpy = vi.fn();
    const { unmount } = renderPlayer(markSpy);

    const iframe = await screen.findByTitle('Sousou no Frieren — Episodio 1');
    expect(iframe.tagName).toBe('IFRAME');
    expect(iframe).toHaveAttribute('referrerPolicy', 'no-referrer');
    expect(iframe).toHaveAttribute('sandbox', EMBED_SANDBOX_POLICY);
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-popups');
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-top-navigation');
    expect(screen.getByRole('link', { name: /Abrir en nueva pestaña/i })).toHaveAttribute(
      'href',
      'https://embed.test/ep1',
    );

    // Toggle Anti-popups por servidor: inicia activo, al desactivarlo remonta sin sandbox y guarda excepción solo para EmbedOne
    const sandboxToggle = screen.getByRole('button', { name: 'Anti-popups · EmbedOne' });
    expect(sandboxToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Si el servidor no carga, desactiva Anti-popups')).toBeInTheDocument();
    fireEvent.click(sandboxToggle);
    expect(sandboxToggle).toHaveAttribute('aria-pressed', 'false');
    expect(useExternalSourceStore.getState().embedSandboxByServer.embedone).toBe(false);

    const remountedIframe = screen.getByTitle('Sousou no Frieren — Episodio 1');
    expect(remountedIframe).not.toBe(iframe);
    expect(remountedIframe).not.toHaveAttribute('sandbox');

    // Cambiar a DUB carga hls.js de forma diferida y oculta Anti-popups (solo embeds)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'DUB' }));
    });
    await waitFor(() => {
      expect(hlsLoadSourceMock).toHaveBeenCalledWith('https://cdn.test/ep1-dub.m3u8');
    });
    expect(screen.queryByRole('button', { name: /Anti-popups/i })).not.toBeInTheDocument();

    // Salto compacto "Ir al ep. #" dentro del reproductor sin cerrar el modal
    const jumpInput = screen.getByLabelText('Ir al ep. #');
    fireEvent.change(jumpInput, { target: { value: '2' } });
    await act(async () => {
      fireEvent.submit(jumpInput.closest('form')!);
    });
    await waitFor(() => {
      expect(screen.getByText('Episodio 2')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Mp4Primary/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    expect(hlsDestroyMock).toHaveBeenCalled();

    // Retroceder con Anterior y avanzar con Siguiente
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    });
    await waitFor(() => {
      expect(screen.getByText('Episodio 1')).toBeInTheDocument();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    });
    await waitFor(() => {
      expect(screen.getByText('Episodio 2')).toBeInTheDocument();
    });

    // Marcar episodio 2 visto
    fireEvent.click(screen.getByRole('button', { name: 'Marcar E2 como visto' }));
    expect(markSpy).toHaveBeenCalledWith(2);

    // Cambiar serie vinculada guarda override en localStorage store
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar serie vinculada' }));
    });
    const altOption = await screen.findByRole('button', { name: /Frieren Alt/i });
    await act(async () => {
      fireEvent.click(altOption);
    });
    expect(useExternalSourceStore.getState().slugOverrides['ANIME:154587:tioanime']).toBe(
      'frieren-alt',
    );

    unmount();
  });

  it('muestra error claro ante fallo 502 y permite cambiar rápido al otro proveedor', async () => {
    vi.mocked(mediaService.searchExternalSource).mockImplementation(
      async (_base, query, provider) => {
        if (provider === 'tioanime') {
          throw new ApiError('Error 502', {
            provider: 'EXTERNAL_SOURCE',
            status: 502,
            retryable: true,
          });
        }
        return {
          query,
          provider,
          results: [
            {
              slug: 'frieren-flv',
              title: 'Sousou no Frieren',
              type: 'Anime',
              coverUrl: null,
              provider,
            },
          ],
        };
      },
    );

    vi.mocked(mediaService.getExternalEpisodes).mockResolvedValue({
      slug: 'frieren-flv',
      provider: 'animeflv',
      episodes: [{ number: 1, url: null }],
    });

    vi.mocked(mediaService.getExternalEpisodeSources).mockResolvedValue({
      slug: 'frieren-flv',
      episode: 1,
      provider: 'animeflv',
      sources: [
        {
          server: 'FLVServer',
          kind: 'mp4',
          url: 'https://flv.test/ep1.mp4',
          language: 'SUB',
          priority: 1,
        },
      ],
    });

    renderPlayer();

    await waitFor(() => {
      expect(screen.getByText('El proveedor devolvió error 502')).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Probar en AnimeFLV' }));
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /FLVServer/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    // El salto rápido no sobrescribe la preferencia guardada
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:154587']).toBeUndefined();
  });

  it('en modo nube ofrece Probar en MonosChinos (evitando latanime/jkanime) y omite el botón si no hay otro canal estable', async () => {
    useExternalSourceStore.getState().setMode('cloud');
    useExternalSourceStore.getState().setAvailableProviders([
      { id: 'tioanime', name: 'TioAnime' },
      { id: 'latanime', name: 'LatAnime' },
      { id: 'jkanime', name: 'JKAnime' },
      { id: 'monoschinos', name: 'MonosChinos' },
    ]);

    vi.mocked(mediaService.searchExternalSource).mockImplementation(
      async (_base, query, provider) => ({
        query,
        provider,
        results: [
          {
            slug: `slug-${provider}`,
            title: 'Sousou no Frieren',
            type: 'TV',
            coverUrl: null,
            provider,
          },
        ],
      }),
    );

    vi.mocked(mediaService.getExternalEpisodes).mockResolvedValue({
      slug: 'slug-tioanime',
      provider: 'tioanime',
      episodes: [{ number: 1, url: null }],
    });

    vi.mocked(mediaService.getExternalEpisodeSources).mockImplementation(
      async (_base, _slug, _ep, provider) => {
        if (provider === 'tioanime') {
          return {
            slug: 'slug-tioanime',
            episode: 1,
            provider: 'tioanime',
            sources: [],
          };
        }
        return {
          slug: 'slug-monoschinos',
          episode: 1,
          provider: 'monoschinos',
          sources: [
            {
              server: 'MonosServer',
              kind: 'mp4',
              url: 'https://monos.test/ep1.mp4',
              language: 'SUB',
              priority: 1,
            },
          ],
        };
      },
    );

    const { unmount } = renderPlayer();

    await waitFor(() => {
      expect(screen.getByText('Sin fuentes disponibles para este episodio')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /LatAnime/i })).not.toHaveTextContent(/Probar en/i);
    const cloudAltBtn = screen.getByRole('button', { name: 'Probar en MonosChinos' });
    await act(async () => {
      fireEvent.click(cloudAltBtn);
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /MonosServer/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:154587']).toBeUndefined();
    unmount();

    // Si en modo nube solo quedan tioanime + proveedores restringidos, omite el botón alternativo
    useExternalSourceStore.getState().setAvailableProviders([
      { id: 'tioanime', name: 'TioAnime' },
      { id: 'latanime', name: 'LatAnime' },
      { id: 'jkanime', name: 'JKAnime' },
    ]);

    renderPlayer();
    await waitFor(() => {
      expect(screen.getByText('Sin fuentes disponibles para este episodio')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Probar en/i })).not.toBeInTheDocument();
  });

  it('ofrece Cambiar a Modo Nube ante fallo de red en Modo Completo y cambia latanime a tioanime', async () => {
    useExternalSourceStore.getState().setPreferredProvider('latanime');

    vi.mocked(mediaService.searchExternalSource).mockImplementation(
      async (baseUrl, query, provider) => {
        if (baseUrl === 'http://localhost:4000') {
          throw new ApiError('Offline', {
            provider: 'EXTERNAL_SOURCE',
            status: 0,
            retryable: true,
          });
        }
        return {
          query,
          provider,
          results: [
            {
              slug: 'sousou-no-frieren',
              title: 'Sousou no Frieren',
              type: 'TV',
              coverUrl: null,
              provider,
            },
          ],
        };
      },
    );

    vi.mocked(mediaService.getExternalEpisodes).mockResolvedValue({
      slug: 'sousou-no-frieren',
      provider: 'tioanime',
      episodes: [{ number: 1, url: null }],
    });

    vi.mocked(mediaService.getExternalEpisodeSources).mockResolvedValue({
      slug: 'sousou-no-frieren',
      episode: 1,
      provider: 'tioanime',
      sources: [
        {
          server: 'CloudServer',
          kind: 'mp4',
          url: 'https://cloud.test/ep1.mp4',
          language: 'SUB',
          priority: 1,
        },
      ],
    });

    renderPlayer();

    await waitFor(() => {
      expect(screen.getByText('El equipo anfitrión parece apagado')).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar a Modo Nube' }));
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /CloudServer/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    expect(useExternalSourceStore.getState().mode).toBe('cloud');
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:154587']).toBeUndefined();
    expect(mediaService.searchExternalSource).toHaveBeenLastCalledWith(
      'https://cloud.onrender.com',
      'Sousou no Frieren',
      'tioanime',
      expect.any(AbortSignal),
      45_000,
    );
  });

  it('recuerda proveedor e idioma manuales por obra sin sobrescribir preferencias durante fallbacks automáticos', async () => {
    useExternalSourceStore.getState().setMediaPlaybackPref('ANIME:154587', {
      provider: 'animeflv',
      language: 'DUB',
    });

    vi.mocked(mediaService.searchExternalSource).mockResolvedValue({
      query: 'Sousou no Frieren',
      provider: 'animeflv',
      results: [
        {
          slug: 'frieren-flv',
          title: 'Sousou no Frieren',
          type: 'TV',
          coverUrl: null,
          provider: 'animeflv',
        },
      ],
    });
    vi.mocked(mediaService.getExternalEpisodes).mockResolvedValue({
      slug: 'frieren-flv',
      provider: 'animeflv',
      episodes: [{ number: 1, url: null }],
    });
    vi.mocked(mediaService.getExternalEpisodeSources).mockResolvedValue({
      slug: 'frieren-flv',
      episode: 1,
      provider: 'animeflv',
      // Solo tiene SUB -> el fallback automático pasa a SUB sin sobrescribir language='DUB' guardado
      sources: [
        {
          server: 'OnlySubServer',
          kind: 'mp4',
          url: 'https://flv.test/sub1.mp4',
          language: 'SUB',
          priority: 1,
        },
      ],
    });

    renderPlayer();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /OnlySubServer/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    // Usó animeflv guardado al abrir y mantuvo intacta la preferencia 'DUB' tras fallback automático
    expect(mediaService.searchExternalSource).toHaveBeenCalledWith(
      'http://localhost:4000',
      'Sousou no Frieren',
      'animeflv',
      expect.any(AbortSignal),
      10_000,
    );
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:154587']).toEqual({
      provider: 'animeflv',
      language: 'DUB',
    });

    // Cambiar manualmente a TioAnime actualiza mediaPlaybackPrefs.provider
    fireEvent.click(screen.getByRole('button', { name: 'TioAnime' }));
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:154587']?.provider).toBe(
      'tioanime',
    );
  });

  it('prioriza hls/mp4 sobre embed, aísla sandbox por servidor y hace failover sin ciclos permitiendo reintento manual', async () => {
    vi.mocked(mediaService.searchExternalSource).mockResolvedValue({
      query: 'Sousou no Frieren',
      provider: 'tioanime',
      results: [
        {
          slug: 'sousou-no-frieren',
          title: 'Sousou no Frieren',
          type: 'TV',
          coverUrl: null,
          provider: 'tioanime',
        },
      ],
    });

    vi.mocked(mediaService.getExternalEpisodes).mockResolvedValue({
      slug: 'sousou-no-frieren',
      provider: 'tioanime',
      episodes: [{ number: 1, url: null }],
    });

    vi.mocked(mediaService.getExternalEpisodeSources).mockResolvedValue({
      slug: 'sousou-no-frieren',
      episode: 1,
      provider: 'tioanime',
      sources: [
        {
          server: 'EmbedOne',
          kind: 'embed',
          url: 'https://embed.test/one',
          language: 'SUB',
          priority: 1,
        },
        {
          server: 'EmbedTwo',
          kind: 'embed',
          url: 'https://embed.test/two',
          language: 'SUB',
          priority: 2,
        },
        {
          server: 'Mp4Direct',
          kind: 'mp4',
          url: 'https://cdn.test/ep1.mp4',
          language: 'SUB',
          priority: 9,
        },
      ],
    });

    renderPlayer();

    // Aunque EmbedOne tiene priority 1, Mp4Direct (mp4) se selecciona primero y muestra etiqueta Directo
    const videoEl = await screen.findByLabelText('Sousou no Frieren — Episodio 1');
    expect(videoEl.tagName).toBe('VIDEO');
    expect(screen.getAllByText('Directo').length).toBeGreaterThanOrEqual(1);

    // Dispara error fatal en Mp4Direct -> ofrece "Probar siguiente servidor (EmbedOne)"
    fireEvent.error(videoEl);
    const nextServerBtn = await screen.findByRole('button', {
      name: 'Probar siguiente servidor (EmbedOne)',
    });
    fireEvent.click(nextServerBtn);

    // En EmbedOne desactivamos Anti-popups
    const iframeOne = await screen.findByTitle('Sousou no Frieren — Episodio 1');
    expect(iframeOne).toHaveAttribute('sandbox', EMBED_SANDBOX_POLICY);
    fireEvent.click(screen.getByRole('button', { name: 'Anti-popups · EmbedOne' }));
    expect(screen.getByTitle('Sousou no Frieren — Episodio 1')).not.toHaveAttribute('sandbox');

    // Cambiar al siguiente servidor desde el acceso discreto de embed -> EmbedTwo sigue protegido
    fireEvent.click(screen.getByRole('button', { name: 'Probar siguiente servidor (EmbedTwo)' }));
    const iframeTwo = await screen.findByTitle('Sousou no Frieren — Episodio 1');
    expect(iframeTwo).toHaveAttribute('sandbox', EMBED_SANDBOX_POLICY);

    // Al estar todos los demás en failedSourceKeys, ya no cicla a Mp4Direct ni EmbedOne y enlaza con AnimeFLV
    expect(screen.queryByRole('button', { name: /Probar siguiente servidor/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Probar en AnimeFLV' })).toBeInTheDocument();

    // Selección manual de Mp4Direct desde la barra lo saca de failedSourceKeys y permite reintentarlo
    fireEvent.click(screen.getByRole('button', { name: /Mp4Direct/i }));
    const retriedVideo = await screen.findByLabelText('Sousou no Frieren — Episodio 1');
    fireEvent.error(retriedVideo);
    expect(
      await screen.findByRole('button', { name: 'Probar siguiente servidor (EmbedTwo)' }),
    ).toBeInTheDocument();
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:154587']).toBeUndefined();
  });

  it('evita proveedores en maintenance y prioriza supportsDonghua para obras DONGHUA', async () => {
    useExternalSourceStore.getState().setAvailableProviders([
      { id: 'tioanime', name: 'TioAnime', status: 'maintenance' },
      { id: 'animeflv', name: 'AnimeFLV', status: 'ok', supportsDonghua: false },
      { id: 'monoschinos', name: 'MonosChinos', status: 'ok', supportsDonghua: true },
    ]);

    vi.mocked(mediaService.searchExternalSource).mockResolvedValue({
      query: 'Link Click',
      provider: 'monoschinos',
      results: [
        {
          slug: 'link-click',
          title: 'Link Click',
          type: 'ONA',
          coverUrl: null,
          provider: 'monoschinos',
        },
      ],
    });
    vi.mocked(mediaService.getExternalEpisodes).mockResolvedValue({
      slug: 'link-click',
      provider: 'monoschinos',
      episodes: [{ number: 1, url: null }],
    });
    vi.mocked(mediaService.getExternalEpisodeSources).mockResolvedValue({
      slug: 'link-click',
      episode: 1,
      provider: 'monoschinos',
      sources: [
        {
          server: 'DonghuaMP4',
          kind: 'mp4',
          url: 'https://cdn.test/donghua.mp4',
          language: 'SUB',
          priority: 1,
        },
      ],
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const donghuaMedia: MediaItem = {
      ...makeAnime(),
      key: 'DONGHUA:126403',
      anilistId: 126403,
      category: 'DONGHUA',
      countryOfOrigin: 'CN',
      titles: { romaji: 'Shiguang Dailiren', english: 'Link Click', native: null },
    };

    render(
      <QueryClientProvider client={queryClient}>
        <LazyMotion features={domMax}>
          <EpisodePlayerModal
            isOpen={true}
            media={donghuaMedia}
            seriesTitle="Link Click"
            initialEpisode={1}
            fallbackEpisodes={[]}
            entry={undefined}
            onClose={vi.fn()}
            onMarkEpisodeWatched={vi.fn()}
          />
        </LazyMotion>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(mediaService.searchExternalSource).toHaveBeenCalledWith(
        'http://localhost:4000',
        'Shiguang Dailiren',
        'monoschinos',
        expect.any(AbortSignal),
        10_000,
      );
    });
  });
});
