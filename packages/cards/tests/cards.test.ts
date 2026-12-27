import { describe, expect, it } from 'vitest';
import { cardLabel, combinations, makeRng, shuffle } from '../src';

describe('@tutor/cards', () => {
  it('labels cards', () => {
    expect(cardLabel('TH')).toBe('10♥');
    expect(cardLabel('AS')).toBe('A♠');
  });
  it('combinations', () => {
    expect(combinations([1, 2, 3, 4], 2)).toHaveLength(6);
    expect(combinations([1, 2, 3, 4, 5, 6], 2)).toHaveLength(15);
  });
  it('seeded shuffle is repeatable', () => {
    expect(shuffle([1, 2, 3, 4, 5], makeRng(1))).toEqual(shuffle([1, 2, 3, 4, 5], makeRng(1)));
  });
});
