import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('merges conditional classes and resolves Tailwind conflicts', () => {
    const isHidden = false as boolean;
    const result = cn('px-4 py-2 text-sm', isHidden && 'hidden', { block: true }, 'px-6');
    expect(result).toBe('py-2 text-sm block px-6');
  });
});
