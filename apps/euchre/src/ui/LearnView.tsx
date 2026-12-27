import { CardView } from './CardView';
import type { Card } from '../engine/cards';

const Row = ({ cards, trump }: { cards: Card[]; trump?: 'H' | 'S' | 'D' | 'C' }) => (
  <div className="card-row">
    {cards.map((c) => (
      <CardView key={c} card={c} small trump={trump} />
    ))}
  </div>
);

export function LearnView() {
  return (
    <div className="learn-view">
      <nav className="toc panel">
        <h3>Contents</h3>
        <ol>
          <li><a href="#ranks">Card ranks and the bowers</a></li>
          <li><a href="#value">Valuing your hand</a></li>
          <li><a href="#seat">Your seat changes everything</a></li>
          <li><a href="#round2">Round two: next and reverse-next</a></li>
          <li><a href="#alone">Going alone</a></li>
          <li><a href="#discard">The dealer's discard</a></li>
          <li><a href="#lead">Leading</a></li>
          <li><a href="#follow">Following and trumping</a></li>
          <li><a href="#count">Counting cards</a></li>
          <li><a href="#score">Playing to the score</a></li>
          <li><a href="#variants">Cutthroat and 2-player</a></li>
          <li><a href="#coach">How the coach decides</a></li>
        </ol>
      </nav>
      <article className="guide">
        <section id="ranks">
          <h2>1. Card ranks and the bowers</h2>
          <p>
            The deck has 24 cards: 9 through Ace in each suit. Once trump is named, the trump suit has <strong>seven</strong> cards.
            The jack of trump is the <em>right bower</em> (highest). The other jack of the same colour is the <em>left bower</em>
            (second highest), and it now <strong>belongs to the trump suit</strong>. You must play it when trump is led, and it does
            not count as its printed suit.
          </p>
          <p>With hearts as trump, from highest to lowest:</p>
          <Row cards={['JH', 'JD', 'AH', 'KH', 'QH', 'TH', '9H']} trump="H" />
          <p>
            The same-colour suit (here diamonds) has only <strong>five</strong> cards, because its jack has moved to trump. So
            the ace of the same-colour suit gets trumped a little more often, and a <em>void</em> appears in that suit more
            often too.
          </p>
        </section>

        <section id="value">
          <h2>2. Valuing your hand</h2>
          <p>
            Your side needs <strong>3 of the 5 tricks</strong>. Being euchred costs 2 points, so a bid has to win quite often to
            be worth it. A handy checklist for whether to name trump with a partner:
          </p>
          <ul>
            <li><strong>Three trump including a bower</strong>, or two strong trump (bowers or ace) plus an off-suit ace: usually bid.</li>
            <li><strong>Off-suit aces</strong> are worth about one trick. An ace in a <em>short</em> suit is better, because it's less likely to be trumped.</li>
            <li><strong>Voids</strong> (no cards in a suit) let you trump that suit, but only if you hold enough trump to use them.</li>
            <li><strong>Small trump</strong> (9, 10, Q) win tricks mainly by trumping. They're weak without bowers to pull the opponents' trump.</li>
            <li>Count on your partner for <strong>about one trick</strong>, not more.</li>
          </ul>
          <p>
            The coach shows a <em>hand score</em> built this way (right 3, left 2.5, A 2, K 1.6 and so on, plus side aces and voids).
            The score is only a starting point. The real decision depends on your seat and on the up card.
          </p>
        </section>

        <section id="seat">
          <h2>3. Your seat changes everything</h2>
          <ul>
            <li>
              <strong>Dealer:</strong> you <em>gain</em> the up card and bury your worst card, so you can pick up with a bit less.
              Picking up a bower is a big gain.
            </li>
            <li>
              <strong>Dealer's partner (across from the dealer):</strong> ordering up puts the card in your partner's hand. With
              a jack turned up you can order lighter. The usual advice, though, is to pass with medium hands and let your partner
              decide, unless your hand is strong in trump.
            </li>
            <li>
              <strong>Left or right of the dealer (opponents):</strong> ordering up <em>gives the dealer an extra trump</em>.
              You need a noticeably stronger hand, especially when the up card is a bower or the ace. A common defensive
              idea: if you'd be the first to name next in round two (see below), passing in round one keeps that option open.
            </li>
          </ul>
        </section>

        <section id="round2">
          <h2>4. Round two: "next" and "reverse-next"</h2>
          <p>
            When the dealer turns the card down, that suit is out. The suit of the <strong>same colour</strong> is called
            <em> next</em>. The player <strong>left of the dealer</strong> (who bids first in round two) often calls next on a
            medium hand. The reasoning: the dealer didn't want that colour, so the bowers are less likely to be in the dealer's
            hand, and you get the first lead.
          </p>
          <p>
            The dealer's partner is more likely to call one of the <em>other colour's</em> suits ("reverse-next" or "cross"),
            because their partner (the dealer) passed the up card and probably isn't strong in that colour.
          </p>
          <p>
            <strong>Stick the dealer:</strong> if everyone passes twice, the dealer must name a suit. Players ahead of the dealer
            can pass a little more freely, knowing the dealer is forced to call, often with a weak hand.
          </p>
        </section>

        <section id="alone">
          <h2>5. Going alone</h2>
          <p>
            A loner that takes all 5 tricks scores <strong>4</strong> instead of 2. Taking 3 or 4 still scores 1, and only being
            euchred costs you. So the real question is whether you'll take <em>all five</em> often enough. Typical loner hands:
          </p>
          <ul>
            <li>Both bowers plus the ace of trump, with an off-suit ace or another trump.</li>
            <li>Four or five trump including the right, with a side ace or a void.</li>
            <li>Having the lead helps a lot. You can draw trump straight away, before anyone discards to make a void.</li>
          </ul>
          <Row cards={['JS', 'JC', 'AS', 'KS', 'AH']} trump="S" />
          <p className="muted">A typical "go alone" hand with spades as trump.</p>
          <p>
            <strong>Defending a loner:</strong> the player to the loner's left leads first. Lead an ace if you have one, or
            a card from a suit where your partner might hold the boss. Keep your highest card in each suit, because one trick
            is all it takes to stop the march.
          </p>
        </section>

        <section id="discard">
          <h2>6. The dealer's discard</h2>
          <p>
            After picking up, the dealer buries one card. The rule of thumb is to <strong>short-suit yourself</strong>: bury a
            singleton (a lone card in a suit, other than an ace) so you're void in that suit and can trump it. Don't bury
            trump unless every card is trump. Keep off-suit aces, and keep a king if you also hold that suit's ace.
          </p>
        </section>

        <section id="lead">
          <h2>7. Leading</h2>
          <ul>
            <li>
              <strong>When you named trump, lead trump</strong>, especially the right bower. Each round of trump takes out the
              opponents' trump, so your aces won't get trumped later.
            </li>
            <li>
              <strong>When your partner named trump, a trump lead helps them</strong>, provided you have trump to spare.
            </li>
            <li>
              <strong>On defence, usually don't lead trump.</strong> You'd be drawing your partner's trump to help the makers.
              Lead off-suit aces, or a low card in a suit you'd like your partner to trump.
            </li>
            <li>
              <strong>Cash winners before they get trumped.</strong> An off-suit ace is worth most early, before players run
              out of that suit.
            </li>
            <li>
              Lead a <strong>suit someone is void in</strong> only if that player is your partner (who can trump it) or the
              trump is already gone.
            </li>
          </ul>
        </section>

        <section id="follow">
          <h2>8. Following and trumping</h2>
          <ul>
            <li><strong>You must follow suit</strong> (remember the left bower counts as trump).</li>
            <li><strong>Don't trump your partner's winning card.</strong> If your partner's ace is winning, throw off your lowest card.</li>
            <li><strong>Second hand low:</strong> second to play and you can't be sure of winning? Play low and let your partner (who plays last) deal with it.</li>
            <li><strong>Third hand high:</strong> in 4-player, the third player tries to win or force out the opponents' strong cards.</li>
            <li><strong>Last to play: win as cheaply as possible</strong>, or throw your least useful card.</li>
            <li><strong>Trump in cheaply</strong> when you're void and an opponent is winning, but think twice about trumping a trick your partner already has.</li>
            <li><strong>Discard to make voids:</strong> when you can't follow and don't want to trump, throw from your shortest side suit.</li>
          </ul>
        </section>

        <section id="count">
          <h2>9. Counting cards</h2>
          <p>
            Strong players keep track of <strong>trump</strong> (7 cards), the <strong>up card</strong> (the dealer has it
            unless it was turned down), and <strong>voids</strong> (a player who didn't follow suit has none of that suit).
            The card tracker in the sidebar does this for you while you learn. Try playing a few hands with it hidden.
          </p>
          <p>
            Bidding gives information too. A player who passed in round one probably doesn't hold strong trump in the up-card
            suit. The maker probably holds at least two trump. The coach's simulations use these inferences.
          </p>
        </section>

        <section id="score">
          <h2>10. Playing to the score</h2>
          <ul>
            <li>When the opponents need only 2 points, a risky call that could be euchred might hand them the game. Bid more cautiously.</li>
            <li>When you need just 1 point, a march gains you nothing over 3 tricks, so play safe and don't go alone.</li>
            <li>When the opponents are about to win, a <em>defensive call</em> can be right: naming trump even with a medium hand, to stop the other side from calling.</li>
          </ul>
          <p className="muted">
            The coach maximises <em>average points per hand</em>. It doesn't adjust for the score, so near the end of a
            game, apply these ideas on top of its advice.
          </p>
        </section>

        <section id="variants">
          <h2>11. Cutthroat (3-player) and 2-player</h2>
          <p>
            <strong>Cutthroat:</strong> the maker plays alone against the other two, who team up for that hand. You need a
            strong hand to bid (roughly a loner-lite hand: three good trump plus a winner). If you're euchred, <em>both</em>
            opponents score 2.
          </p>
          <p>
            <strong>2-player:</strong> only 11 of the 24 cards are in play (two hands of 5 plus the up card), so the cards you
            can't see are mostly in the undealt pile. Bids can be lighter, because the opponent has only 5 cards to stop you.
            Track which trump have <em>not</em> appeared, but expect many to be out of play.
          </p>
        </section>

        <section id="coach">
          <h2>12. How the coach decides</h2>
          <p>
            For each decision, the coach deals out the cards you can't see many times. Every deal it generates has to fit what
            you know: your cards, the cards played, who couldn't follow suit, who picked up the up card, and what the bidding
            suggests. Then it solves each deal exactly, as if everyone could see every card, and averages the points each option
            scores.
          </p>
          <p>
            This method is strong but not perfect. Solving each deal as if all the cards were known assumes everyone defends
            perfectly. It can make close choices look like ties, and it slightly favours bold plays. When two options are within
            a few hundredths of a point, either is fine. Look at the explanation of the principle instead.
          </p>
        </section>
      </article>
    </div>
  );
}
