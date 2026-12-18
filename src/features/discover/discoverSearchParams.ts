import type { MediaCategory, MediaReleaseStatus, MediaSort } from '@/types/media';

export type DiscoverCategoryFilter = 'ALL' | MediaCategory;
export type DiscoverViewMode = 'posters' | 'split' | 'ranking';

export interface DiscoverUrlState {
  q: string;
  category: DiscoverCategoryFilter;
  genre: string;
  status: MediaReleaseStatus | '';
  sort: MediaSort;
  view: DiscoverViewMode;
  studioId: number | null;
  studioName: string;
}

export const DEFAULT_DISCOVER_URL_STATE: DiscoverUrlState = {
  q: '',
  category: 'ALL',
  genre: '',
  status: '',
  sort: 'TRENDING_DESC',
  view: 'posters',
  studioId: null,
  studioName: '',
};

const VALID_CATEGORIES = new Set<DiscoverCategoryFilter>(['ALL', 'ANIME', 'DONGHUA', 'MANGA']);
const VALID_STATUSES = new Set<MediaReleaseStatus>([
  'RELEASING',
  'FINISHED',
  'NOT_YET_RELEASED',
  'CANCELLED',
  'HIATUS',
]);
const VALID_SORTS = new Set<MediaSort>([
  'TRENDING_DESC',
  'POPULARITY_DESC',
  'SCORE_DESC',
  'UPDATED_AT_DESC',
  'START_DATE_DESC',
]);
const VALID_VIEWS = new Set<DiscoverViewMode>(['posters', 'split', 'ranking']);

export function parseDiscoverSearchParams(searchParams: URLSearchParams): DiscoverUrlState {
  const rawCategory = searchParams.get('category')?.toUpperCase() as
    DiscoverCategoryFilter | undefined;
  const rawStatus = searchParams.get('status')?.toUpperCase() as MediaReleaseStatus | undefined;
  const rawSort = searchParams.get('sort')?.toUpperCase() as MediaSort | undefined;
  const rawView = searchParams.get('view')?.toLowerCase() as DiscoverViewMode | undefined;
  const rawStudioId = searchParams.get('studioId');
  const parsedStudioId = rawStudioId ? Number.parseInt(rawStudioId, 10) : Number.NaN;
  const studioId = Number.isInteger(parsedStudioId) && parsedStudioId > 0 ? parsedStudioId : null;
  const studioName = studioId !== null ? (searchParams.get('studioName')?.trim() ?? '') : '';

  return {
    q: searchParams.get('q') ?? '',
    category: rawCategory && VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'ALL',
    genre: searchParams.get('genre') ?? '',
    status: rawStatus && VALID_STATUSES.has(rawStatus) ? rawStatus : '',
    sort: rawSort && VALID_SORTS.has(rawSort) ? rawSort : 'TRENDING_DESC',
    view: rawView && VALID_VIEWS.has(rawView) ? rawView : 'posters',
    studioId,
    studioName,
  };
}

export function buildDiscoverSearchParams(state: DiscoverUrlState): URLSearchParams {
  const next = new URLSearchParams();
  const trimmedQ = state.q.trim();

  if (trimmedQ) {
    next.set('q', trimmedQ);
  }
  if (state.category !== 'ALL') {
    next.set('category', state.category);
  }
  if (state.genre) {
    next.set('genre', state.genre);
  }
  if (state.status) {
    next.set('status', state.status);
  }
  if (state.sort !== 'TRENDING_DESC') {
    next.set('sort', state.sort);
  }
  if (state.view !== 'posters') {
    next.set('view', state.view);
  }
  if (state.studioId !== null && Number.isInteger(state.studioId) && state.studioId > 0) {
    next.set('studioId', String(state.studioId));
    const trimmedStudioName = state.studioName.trim();
    if (trimmedStudioName) {
      next.set('studioName', trimmedStudioName);
    }
  }

  return next;
}

export function hasActiveDiscoverFilters(state: DiscoverUrlState): boolean {
  return (
    state.q.trim().length > 0 ||
    state.category !== 'ALL' ||
    state.genre.length > 0 ||
    state.status.length > 0 ||
    state.sort !== 'TRENDING_DESC' ||
    state.studioId !== null
  );
}
