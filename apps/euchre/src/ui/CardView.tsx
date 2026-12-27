// Euchre wrapper around the shared card component: marks the bowers once trump is known.
import { CardView as BaseCardView, type CardViewProps } from '@tutor/ui';
import { type Card, type Suit, isBower } from '../engine/cards';

export { SuitBadge } from '@tutor/ui';

export function CardView({ trump, card, ...rest }: Omit<CardViewProps, 'card' | 'special'> & { card?: Card; trump?: Suit | null }) {
  return <BaseCardView card={card} special={!!(card && trump && isBower(card, trump))} {...rest} />;
}
