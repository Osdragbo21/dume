import { describe, expect, it } from 'vitest';
import { formatAiringCountdown } from './date';
import { formatGenre, formatTrackStatus, getMediaDetailPath, getPreferredTitle } from './media';

describe('media helpers', () => {
  it('resuelve getPreferredTitle según la preferencia del usuario y aplica fallback automático', () => {
    const titles = {
      romaji: 'Sousou no Frieren',
      english: 'Frieren: Beyond Journey’s End',
      native: '葬送のフリーレン',
    };

    expect(getPreferredTitle(titles, 'romaji')).toBe('Sousou no Frieren');
    expect(getPreferredTitle(titles, 'english')).toBe('Frieren: Beyond Journey’s End');
    expect(getPreferredTitle(titles, 'native')).toBe('葬送のフリーレン');

    expect(
      getPreferredTitle({ romaji: 'Guimi Zhi Zhu', english: null, native: '诡秘之主' }, 'english'),
    ).toBe('Guimi Zhi Zhu');

    expect(getPreferredTitle({ romaji: '   ', english: null, native: '作品' }, 'english')).toBe(
      '作品',
    );
    expect(getPreferredTitle({ romaji: '', english: null, native: null }, 'romaji')).toBe(
      'Sin título',
    );
  });

  it('construye rutas limpias hacia /detalle/:category/:anilistId', () => {
    expect(getMediaDetailPath('ANIME', 154587)).toBe('/detalle/anime/154587');
    expect(getMediaDetailPath('DONGHUA', 126403)).toBe('/detalle/donghua/126403');
    expect(getMediaDetailPath('MANGA', 105398)).toBe('/detalle/manga/105398');
  });

  it('distingue Viendo vs Leyendo en formatTrackStatus', () => {
    expect(formatTrackStatus('ACTIVE', 'ANIME')).toBe('Viendo');
    expect(formatTrackStatus('ACTIVE', 'DONGHUA')).toBe('Viendo');
    expect(formatTrackStatus('ACTIVE', 'MANGA')).toBe('Leyendo');
    expect(formatTrackStatus('PLANNED', 'MANGA')).toBe('Planificado');
  });

  it('formatea cuentas regresivas en español', () => {
    const nowMs = 1_700_000_000_000;
    const nowSec = nowMs / 1000;

    expect(formatAiringCountdown(nowSec - 10, nowMs)).toBe('En emisión ahora');
    expect(formatAiringCountdown(nowSec + 45 * 60, nowMs)).toBe('En 45m');
    expect(formatAiringCountdown(nowSec + (3 * 3600 + 20 * 60), nowMs)).toBe('En 3h 20m');
    expect(formatAiringCountdown(nowSec + (2 * 86400 + 5 * 3600), nowMs)).toBe('En 2d 5h');
  });

  it('traduce géneros oficiales de AniList al español y conserva desconocidos', () => {
    expect(formatGenre('Action')).toBe('Acción');
    expect(formatGenre('Adventure')).toBe('Aventura');
    expect(formatGenre('Fantasy')).toBe('Fantasía');
    expect(formatGenre('Sci-Fi')).toBe('Ciencia ficción');
    expect(formatGenre('Slice of Life')).toBe('Recuentos de la vida');
    expect(formatGenre('Mahou Shoujo')).toBe('Chicas mágicas');
    expect(formatGenre('Thriller')).toBe('Suspenso');
    expect(formatGenre('Seinen')).toBe('Seinen');
  });
});
