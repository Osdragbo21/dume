import { describe, expect, it } from 'vitest';
import {
  FAMILY_FRIENDLY_EXCLUDED_GENRES,
  filterFamilyFriendlyItems,
  getFamilyFriendlyGenreNotIn,
  isFamilyFriendlyMedia,
} from './contentFilter';

describe('contentFilter (Family Friendly)', () => {
  it('detecta obras adultas o con géneros Ecchi/Hentai sin importar mayúsculas o espacios', () => {
    expect(isFamilyFriendlyMedia({ genres: ['Action', 'Fantasy'], isAdult: false })).toBe(true);
    expect(isFamilyFriendlyMedia({ genres: ['Action', 'Ecchi'] })).toBe(false);
    expect(isFamilyFriendlyMedia({ genres: ['  hentai '] })).toBe(false);
    expect(isFamilyFriendlyMedia({ genres: ['Comedy'], isAdult: true })).toBe(false);
  });

  it('filtra listas defensivamente solo cuando está activo', () => {
    const items = [
      { key: 'ANIME:1', genres: ['Adventure'], isAdult: false },
      { key: 'ANIME:2', genres: ['Comedy', 'Ecchi'], isAdult: false },
      { key: 'ANIME:3', genres: ['Drama'], isAdult: true },
    ];

    expect(filterFamilyFriendlyItems(items, false)).toHaveLength(3);
    expect(filterFamilyFriendlyItems(items, true).map((i) => i.key)).toEqual(['ANIME:1']);
  });

  it('devuelve undefined cuando está desactivado y géneros excluidos cuando está activo', () => {
    expect(getFamilyFriendlyGenreNotIn(false)).toBeUndefined();
    expect(getFamilyFriendlyGenreNotIn(true)).toEqual([...FAMILY_FRIENDLY_EXCLUDED_GENRES]);
  });
});
