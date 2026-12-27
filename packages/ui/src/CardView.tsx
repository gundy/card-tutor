import { type Suit, SUIT_SYMBOL, cardRank, cardSuit, isRed, rankLabel, SUIT_NAME } from '@tutor/cards';

export type CardHighlight = 'hint' | 'chosen' | 'best' | 'bad' | 'selected';

export interface CardViewProps {
  /** Two-character card code (rank + suit), e.g. "JS". Omit for a face-down card. */
  card?: string;
  faceDown?: boolean;
  small?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  highlight?: CardHighlight | null;
  dim?: boolean;
  /** Draw a gold inner border (e.g. euchre bowers). */
  special?: boolean;
  title?: string;
}

export function CardView({ card, faceDown, small, onClick, disabled, highlight, dim, special, title }: CardViewProps) {
  const cls = ['card'];
  if (small) cls.push('small');
  if (faceDown || !card) cls.push('back');
  if (onClick && !disabled) cls.push('clickable');
  if (disabled) cls.push('disabled');
  if (dim) cls.push('dim');
  if (highlight) cls.push(`hl-${highlight}`);
  if (faceDown || !card) return <div className={cls.join(' ')} title={title} />;
  const s = cardSuit(card);
  if (isRed(s)) cls.push('red');
  if (special) cls.push('special');
  const rank = rankLabel(cardRank(card));
  return (
    <button
      type="button"
      className={cls.join(' ')}
      onClick={disabled ? undefined : onClick}
      disabled={!onClick || disabled}
      title={title}
      aria-label={`${rank} of ${SUIT_NAME[s]}`}
    >
      <span className="corner">
        {rank}
        <br />
        {SUIT_SYMBOL[s]}
      </span>
      <span className="pip">{SUIT_SYMBOL[s]}</span>
    </button>
  );
}

export function SuitBadge({ suit }: { suit: Suit }) {
  return <span className={`suit-badge ${isRed(suit) ? 'red' : ''}`}>{SUIT_SYMBOL[suit]}</span>;
}

/** A row of small face-up cards. */
export function CardRow({ cards, small = true, special }: { cards: string[]; small?: boolean; special?: (c: string) => boolean }) {
  return (
    <div className="card-row">
      {cards.map((c) => (
        <CardView key={c} card={c} small={small} special={special?.(c)} />
      ))}
    </div>
  );
}
