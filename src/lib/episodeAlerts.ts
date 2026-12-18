import type { LibraryEntry } from '@/types/library';
import type { MediaReleaseStatus, NextAiringInfo } from '@/types/media';
import type { TrackedAiringStatus } from '@/types/schedule';

export interface EpisodeReleaseSnapshot {
  releaseStatus: MediaReleaseStatus;
  totalEpisodes: number | null;
  nextAiring: NextAiringInfo | null;
}

export interface PendingEpisodeAlert {
  entry: LibraryEntry;
  latestReleasedEpisode: number;
  pendingCount: number;
}

/**
 * Resolves the highest episode number already released for a tracked anime/donghua.
 * - If `nextAiring` exists and `episode <= 1`, 0 episodes have aired yet (`null`).
 * - If `nextAiring` exists and `episode > 1`, returns `nextAiring.episode - 1`.
 * - Uses `totalEpisodes` ONLY when `releaseStatus === 'FINISHED'`.
 */
export function computeLatestReleasedEpisode({
  releaseStatus,
  totalEpisodes,
  nextAiring,
}: EpisodeReleaseSnapshot): number | null {
  if (nextAiring) {
    return nextAiring.episode <= 1 ? null : nextAiring.episode - 1;
  }

  if (releaseStatus === 'FINISHED' && totalEpisodes !== null && totalEpisodes > 0) {
    return totalEpisodes;
  }

  return null;
}

export function computePendingEpisodeAlerts(
  entriesMap: Record<string, LibraryEntry>,
  statusById: Record<number, TrackedAiringStatus>,
  dismissedEpisodes: Record<string, number>,
): PendingEpisodeAlert[] {
  const alerts: PendingEpisodeAlert[] = [];

  for (const entry of Object.values(entriesMap)) {
    if (entry.deletedAt !== null || entry.category === 'MANGA' || entry.status !== 'ACTIVE') {
      continue;
    }

    const liveStatus = statusById[entry.anilistId];
    const latestReleasedEpisode = computeLatestReleasedEpisode({
      releaseStatus: liveStatus?.status ?? entry.snapshot.releaseStatus,
      totalEpisodes: liveStatus?.totalEpisodes ?? entry.snapshot.totalEpisodes,
      nextAiring: liveStatus ? liveStatus.nextAiring : entry.snapshot.nextAiring,
    });

    if (latestReleasedEpisode === null || latestReleasedEpisode <= entry.progress) {
      continue;
    }

    const dismissedUpTo = dismissedEpisodes[entry.id] ?? 0;
    if (dismissedUpTo >= latestReleasedEpisode) {
      continue;
    }

    alerts.push({
      entry,
      latestReleasedEpisode,
      pendingCount: latestReleasedEpisode - entry.progress,
    });
  }

  alerts.sort((a, b) => {
    if (b.pendingCount !== a.pendingCount) {
      return b.pendingCount - a.pendingCount;
    }
    return Date.parse(b.entry.updatedAt) - Date.parse(a.entry.updatedAt);
  });

  return alerts;
}

export function formatPendingAlertSummary(alert: PendingEpisodeAlert): string {
  if (alert.pendingCount === 1) {
    return `+1 nuevo · E${alert.latestReleasedEpisode}`;
  }
  return `+${alert.pendingCount} nuevos · hasta E${alert.latestReleasedEpisode}`;
}
