import { CardRow } from '@tutor/ui';

export function LearnView() {
  return (
    <div className="learn-view">
      <nav className="toc panel">
        <h3>Contents</h3>
        <ol>
          <li><a href="#score">How points are scored</a></li>
          <li><a href="#count">Counting a hand quickly</a></li>
          <li><a href="#discard">Discarding to the crib</a></li>
          <li><a href="#peg">Pegging</a></li>
          <li><a href="#board">Board strategy</a></li>
          <li><a href="#multi">3 and 4 players</a></li>
          <li><a href="#coach">How the coach decides</a></li>
        </ol>
      </nav>
      <article className="guide">
        <section id="score">
          <h2>1. How points are scored</h2>
          <p>In the show (your 4 cards plus the starter):</p>
          <ul>
            <li><strong>Fifteens:</strong> 2 for every different combination of cards adding to 15 (10, J, Q, K count 10; A is 1).</li>
            <li><strong>Pairs:</strong> 2 per pair. Three of a kind (a pair royal) is 6, and four of a kind is 12.</li>
            <li><strong>Runs:</strong> 1 per card in a run of 3 or more. Duplicates multiply: 3-3-4-5 is a "double run" (two runs of 3, plus the pair: 8).</li>
            <li><strong>Flush:</strong> 4 if all four hand cards share a suit, or 5 with the starter. A crib only scores a flush if all five match.</li>
            <li><strong>His nobs:</strong> 1 for the jack of the starter's suit. If the starter itself is a jack, the dealer pegs 2 straight away (his heels).</li>
          </ul>
          <p>During the play (pegging), you score for making the count exactly 15 (2) or 31 (2), for pairing the last card (2, then 6, then 12), and for completing a run of 3 or more with the most recent cards, in any order. If nobody else can play, the last player to play gets 1 for the go, and the last card of the hand also scores 1.</p>
        </section>

        <section id="count">
          <h2>2. Counting a hand quickly</h2>
          <p>Count in the same order every time: <strong>fifteens, pairs, runs, flush, nobs</strong>, calling out a running total: "fifteen two, fifteen four, a pair is six, and a run of three is nine."</p>
          <CardRow cards={['4H', '5D', '5S', '6C', 'JH']} />
          <p className="muted">This 4-5-5-6 hand with a jack starter scores 16: fifteens 8 (two 5+J, two 4+5+6), pair 2, double run of three 6.</p>
          <p>
            Hands to recognise on sight: 5-5-5-J with the 5 of the jack's suit as starter is the maximum, <strong>29</strong>. 3-3-4-4-5
            (a double double run) is 20. 7-7-8-8 with a 9 is 24. 4-4-5-5-6 is 24. Nobody can score 19, 25, 26 or 27, so
            "nineteen" is slang for a hand worth nothing.
          </p>
        </section>

        <section id="discard">
          <h2>3. Discarding to the crib</h2>
          <p>Ask two questions: what keeps the most points in my hand, and whose crib is it?</p>
          <ul>
            <li><strong>Your crib:</strong> throw cards that work together: 5s, pairs, two cards making fifteen (7-8, 6-9, 5-10), or touching cards that help runs.</li>
            <li><strong>The opponent's crib:</strong> "balk" it. Throw cards far apart in rank with no 5, such as K-9 or K-8 with an ace. Kings are the best balking cards, because they can only make a run one way (J-Q-K).</li>
            <li><strong>5s are gold.</strong> Sixteen cards are worth 10, so a 5 makes fifteen with many starters. Keep them, or throw them to your own crib, but avoid giving them away.</li>
            <li>A typical crib is worth about 4 to 5 points to the dealer. So the dealer can afford a slightly weaker hand to load the crib, while the non-dealer ("pone") should keep points and protect against the crib.</li>
            <li>Think about pegging too. Low cards (A to 4) are valuable late in a count, and a hand of four 10-cards pegs badly.</li>
          </ul>
        </section>

        <section id="peg">
          <h2>4. Pegging</h2>
          <ul>
            <li><strong>Lead a 4 or lower</strong> if you can: no single card can make fifteen. A 10-card lead is also fine, especially holding a 5 to answer with.</li>
            <li><strong>Don't lead a 5.</strong> Any of the sixteen 10-cards makes fifteen for your opponent.</li>
            <li><strong>Avoid counts of 5 and 21.</strong> A 10-card makes 15 or 31.</li>
            <li><strong>Pairing is a gamble.</strong> If you pair their card (2), they may pair again for a pair royal (6). It's safer when you've seen two of that rank already.</li>
            <li><strong>Runs:</strong> playing a card one or two ranks from the last card invites a run. If you can extend a run yourself, the exchange can swing your way.</li>
            <li><strong>Save low cards</strong> for the end of a count, when they let you squeeze in under 31 for the go, or make 31 exactly.</li>
            <li><strong>Count what's been played.</strong> Knowing that three 7s are gone tells you a pair royal is impossible.</li>
          </ul>
        </section>

        <section id="board">
          <h2>5. Board strategy</h2>
          <p>
            A pair of hands (one deal each) averages about <strong>26 points per player</strong>. Strong players compare
            their score to that pace, allowing for who holds the crib, and change style:
          </p>
          <ul>
            <li><strong>Ahead: play defence.</strong> Peg safely (no risky pairs, no counts of 5 or 21), and as pone throw cards that do the dealer's crib no good, even if that costs your hand a little.</li>
            <li><strong>Behind: play offence.</strong> Keep the cards with the biggest upside, take pegging chances, and throw generously into your own crib.</li>
            <li><strong>Endgame:</strong> the pone counts first. If your pegging plus your hand can reach 121, that beats a bigger average that leaves you short. Keep a hand that's likely to get there. When the opponent is close, every pegging point you give away matters.</li>
            <li>A <strong>skunk</strong> is winning by 31 or more (the loser is below 91), and a double skunk is winning by 61 or more (below 61). They often count as extra games.</li>
          </ul>
          <p className="muted">The "Board position" panel in the Play tab applies these ideas to your actual score.</p>
        </section>

        <section id="multi">
          <h2>6. 3 and 4 players</h2>
          <p>
            <strong>3 players:</strong> five cards each, one dealt to the crib, and each player throws one. A point given to the
            dealer's crib only helps one of your two opponents, so the coach counts it at half.
          </p>
          <p>
            <strong>4 players (partners):</strong> five cards each, throw one. Your partner's points are yours, so pegging
            becomes a team effort. Set up counts your partner can use, and remember that the player after you is always an
            opponent.
          </p>
        </section>

        <section id="coach">
          <h2>7. How the coach decides</h2>
          <p>
            <strong>Discards:</strong> for every way to split your hand, the coach counts your kept cards against every
            possible starter exactly. It estimates the crib by dealing out the other crib cards a few hundred times,
            using only your cards.
          </p>
          <p>
            <strong>Pegging:</strong> the coach deals out the cards you haven't seen many times, matching what you know
            (including who has said go). In each deal it plays out the rest of the count with careful rule-of-thumb players.
            Nobody in those deals sees another player's cards, so the advice never depends on information you couldn't have.
          </p>
        </section>
      </article>
    </div>
  );
}
