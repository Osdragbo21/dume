import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebounce } from './useDebounce';

describe('useDebounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('retorna el valor inicial de inmediato y actualiza tras 400 ms por defecto', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value), {
      initialProps: { value: 'inicial' },
    });

    expect(result.current).toBe('inicial');

    rerender({ value: 'frieren' });
    expect(result.current).toBe('inicial');

    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(result.current).toBe('inicial');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('frieren');
  });

  it('cancela timers anteriores cuando hay cambios rápidos consecutivos', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 400), {
      initialProps: { value: '' },
    });

    rerender({ value: 'l' });
    act(() => {
      vi.advanceTimersByTime(200);
    });

    rerender({ value: 'li' });
    act(() => {
      vi.advanceTimersByTime(200);
    });

    rerender({ value: 'link' });
    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(result.current).toBe('');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('link');
  });
});
