import type { Suit } from '@tutor/cards';

export type Rank = '9' | 'T' | 'J' | 'Q' | 'K' | 'A';
export type Card = `${Rank}${Suit}`;
export const RANKS_EUCHRE: Rank[] = ['9', 'T', 'J', 'Q', 'K', 'A'];
