import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const EPISODE_ALERTS_STORAGE_KEY = 'dume-episode-alerts-v1';

export interface EpisodeAlertsState {
  dismissedEpisodes: Record<string, number>;
  dismissAlert: (mediaKey: string, latestReleasedEpisode: number) => void;
  dismissAllAlerts: (
    alerts: ReadonlyArray<{ mediaKey: string; latestReleasedEpisode: number }>,
  ) => void;
}

export const useEpisodeAlertsStore = create<EpisodeAlertsState>()(
  persist(
    (set) => ({
      dismissedEpisodes: {},
      dismissAlert: (mediaKey, latestReleasedEpisode) => {
        if (!mediaKey || !Number.isInteger(latestReleasedEpisode) || latestReleasedEpisode <= 0) {
          return;
        }
        set((state) => {
          const previous = state.dismissedEpisodes[mediaKey] ?? 0;
          if (previous >= latestReleasedEpisode) {
            return state;
          }
          return {
            dismissedEpisodes: {
              ...state.dismissedEpisodes,
              [mediaKey]: latestReleasedEpisode,
            },
          };
        });
      },
      dismissAllAlerts: (alerts) => {
        if (alerts.length === 0) {
          return;
        }
        set((state) => {
          const next = { ...state.dismissedEpisodes };
          for (const item of alerts) {
            if (
              item.mediaKey &&
              Number.isInteger(item.latestReleasedEpisode) &&
              item.latestReleasedEpisode > 0
            ) {
              next[item.mediaKey] = Math.max(next[item.mediaKey] ?? 0, item.latestReleasedEpisode);
            }
          }
          return { dismissedEpisodes: next };
        });
      },
    }),
    {
      name: EPISODE_ALERTS_STORAGE_KEY,
      partialize: (state) => ({
        dismissedEpisodes: state.dismissedEpisodes,
      }),
    },
  ),
);

export function resetEpisodeAlertsStore(): void {
  useEpisodeAlertsStore.setState({ dismissedEpisodes: {} });
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(EPISODE_ALERTS_STORAGE_KEY);
  }
}
