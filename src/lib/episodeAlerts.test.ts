import { describe, expect, it } from 'vitest';
import { formatPersonalAiringWhen } from '@/features/schedule/personalScheduleHelpers';
import type { LibraryEntry } from '@/types/library';
import type { MediaCategory, MediaReleaseStatus } from '@/types/media';
import type { TrackedAiringStatus } from '@/types/schedule';
import {
  computeLatestReleasedEpisode,
  computePendingEpisodeAlerts,
  formatPendingAlertSummary,
} from './episodeAlerts';

function makeEntry(overrides: {
  id?: string;
  anilistId?: number;
  category?: MediaCategory;
  status?: LibraryEntry['status'];
  progress?: number;
  releaseStatus?: MediaReleaseStatus;
  totalEpisodes?: number | null;
  nextAiring?: { episode: number; airingAt: number } | null;
  deletedAt?: string | null;
}): LibraryEntry {
  const category = overrides.category ?? 'ANIME';
  const anilistId = overrides.anilistId ?? 100;
  const id = overrides.id ?? `${category}:${anilistId}`;

  return {
    id,
    anilistId,
    malId: category === 'DONGHUA' ? null : anilistId,
    category,
    status: overrides.status ?? 'ACTIVE',
    progress: overrides.progress ?? 0,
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
    deletedAt: overrides.deletedAt ?? null,
    syncStatus: 'local',
    snapshot: {
      key: id,
      anilistId,
      malId: category === 'DONGHUA' ? null : anilistId,
      category,
      format: category === 'MANGA' ? 'MANGA' : 'TV',
      releaseStatus: overrides.releaseStatus ?? 'RELEASING',
      titles: { romaji: `Obra ${anilistId}`, english: null, native: null },
      coverImage: {
        large: 'https://cdn.example.com/l.jpg',
        extraLarge: 'https://cdn.example.com/xl.jpg',
        accentColor: null,
      },
      genres: ['Action'],
      averageScore: 85,
      totalEpisodes: overrides.totalEpisodes ?? null,
      totalChapters: null,
      nextAiring: overrides.nextAiring ?? null,
    },
  };
}

describe('episodeAlerts & personalScheduleHelpers', () => {
  it('calcula latestReleasedEpisode respetando nextAiring.episode <= 1 y FINISHED vs RELEASING', () => {
    expect(
      computeLatestReleasedEpisode({
        releaseStatus: 'NOT_YET_RELEASED',
        totalEpisodes: 12,
        nextAiring: { episode: 1, airingAt: 1_800_000_000 },
      }),
    ).toBeNull();

    expect(
      computeLatestReleasedEpisode({
        releaseStatus: 'RELEASING',
        totalEpisodes: 24,
        nextAiring: { episode: 9, airingAt: 1_800_000_000 },
      }),
    ).toBe(8);

    expect(
      computeLatestReleasedEpisode({
        releaseStatus: 'RELEASING',
        totalEpisodes: 12,
        nextAiring: null,
      }),
    ).toBeNull();

    expect(
      computeLatestReleasedEpisode({
        releaseStatus: 'FINISHED',
        totalEpisodes: 12,
        nextAiring: null,
      }),
    ).toBe(12);
  });

  it('filtra obras ACTIVE de Anime/Donghua, respeta avisos leídos y se reactiva al salir un episodio nuevo', () => {
    const watchingAnime = makeEntry({ anilistId: 1, progress: 6 });
    const watchingDonghua = makeEntry({
      anilistId: 2,
      category: 'DONGHUA',
      progress: 11,
      releaseStatus: 'FINISHED',
      totalEpisodes: 12,
    });
    const plannedAnime = makeEntry({ anilistId: 3, status: 'PLANNED', progress: 0 });
    const watchingManga = makeEntry({ anilistId: 4, category: 'MANGA', progress: 2 });

    const entries: Record<string, LibraryEntry> = {
      [watchingAnime.id]: watchingAnime,
      [watchingDonghua.id]: watchingDonghua,
      [plannedAnime.id]: plannedAnime,
      [watchingManga.id]: watchingManga,
    };

    const statusById: Record<number, TrackedAiringStatus> = {
      1: {
        anilistId: 1,
        status: 'RELEASING',
        totalEpisodes: 24,
        nextAiring: { episode: 9, airingAt: 1_800_000_000 },
      },
      2: {
        anilistId: 2,
        status: 'FINISHED',
        totalEpisodes: 12,
        nextAiring: null,
      },
      3: {
        anilistId: 3,
        status: 'RELEASING',
        totalEpisodes: 12,
        nextAiring: { episode: 5, airingAt: 1_800_000_000 },
      },
    };

    const alerts = computePendingEpisodeAlerts(entries, statusById, {});
    expect(alerts).toHaveLength(2);
    expect(alerts[0]?.entry.id).toBe('ANIME:1');
    expect(formatPendingAlertSummary(alerts[0]!)).toBe('+2 nuevos · hasta E8');
    expect(formatPendingAlertSummary(alerts[1]!)).toBe('+1 nuevo · E12');

    // Al marcar leído hasta E8 se oculta ANIME:1
    const afterDismiss = computePendingEpisodeAlerts(entries, statusById, { 'ANIME:1': 8 });
    expect(afterDismiss.map((a) => a.entry.id)).toEqual(['DONGHUA:2']);

    // Al emitirse el E9 (nextAiring.episode = 10) se reactiva ANIME:1 automáticamente
    const nextWeekStatus: Record<number, TrackedAiringStatus> = {
      ...statusById,
      1: {
        anilistId: 1,
        status: 'RELEASING',
        totalEpisodes: 24,
        nextAiring: { episode: 10, airingAt: 1_800_600_000 },
      },
    };
    const reactivated = computePendingEpisodeAlerts(entries, nextWeekStatus, { 'ANIME:1': 8 });
    expect(reactivated.map((a) => a.entry.id)).toContain('ANIME:1');
  });

  it('evita cuentas regresivas negativas cuando airingAt ya pasó y muestra Emitido recientemente', () => {
    const nowMs = new Date(2026, 11, 17, 18, 0, 0).getTime();
    const pastSeconds = Math.floor(new Date(2026, 11, 17, 17, 30, 0).getTime() / 1000);
    const futureSeconds = Math.floor(new Date(2026, 11, 17, 20, 0, 0).getTime() / 1000);

    const past = formatPersonalAiringWhen(pastSeconds, nowMs);
    expect(past.isRecentlyAired).toBe(true);
    expect(past.countdownLabel).toBe('Emitido recientemente');
    expect(past.dayTimeLabel).toMatch(/^Hoy /);

    const future = formatPersonalAiringWhen(futureSeconds, nowMs);
    expect(future.isRecentlyAired).toBe(false);
    expect(future.countdownLabel).toBe('En 2h 0m');
  });
});
