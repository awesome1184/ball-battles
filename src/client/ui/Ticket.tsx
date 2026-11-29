import type { Bet } from '../../shared/api.ts';
import { prettyDate } from '../../shared/engine/date.ts';
import { hashString } from '../../shared/engine/rng.ts';
import { weapon, type WeaponId } from '../../shared/engine/weapons.ts';
import { money } from './format.ts';

function Barcode({ seed }: { seed: string }) {
  let h = hashString(seed);
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  while (x < 200) {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
    const w = 1 + (h % 3);
    if ((h >>> 3) % 3 !== 0) bars.push({ x, w });
    x += w + 1 + ((h >>> 5) % 2);
  }
  return (
    <svg className="barcode" viewBox="0 0 200 26" preserveAspectRatio="none" aria-hidden="true">
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y="0" width={b.w} height="26" fill="#2a2722" />
      ))}
    </svg>
  );
}

type Props = {
  number: number;
  date: string;
  bet: Bet;
  left: WeaponId;
  right: WeaponId;
  /** Known once the player has watched. */
  winner?: WeaponId | null;
  pop?: boolean;
  owner?: string | null;
};

export function Ticket({ number, date, bet, left, right, winner, pop, owner }: Props) {
  const pick = weapon(bet.side === 'left' ? left : right);
  const returns = Math.floor(bet.amount * bet.odds);
  const won = winner ? winner === pick.id : null;
  return (
    <div className="ticket" role="group" aria-label="Your bet slip">
      <h3>Ball Battles Book</h3>
      <div className="fine">fight no. {number} · {prettyDate(date)}</div>
      <hr />
      <div>{pick.name} to win</div>
      <div className="row">
        <span>stake {money(bet.amount)}</span>
        <span>@ {bet.odds.toFixed(2)}</span>
      </div>
      <div className="row">
        <span>returns</span>
        <span>{money(returns)}</span>
      </div>
      <hr />
      <div className="fine">{won === null ? 'paid out on your next visit' : won ? 'paid out on your next visit' : 'better luck tomorrow'}</div>
      <Barcode seed={`${date}:${owner ?? ''}:${bet.at}`} />
      {won !== null && <div className={`stamp ${won ? 'won' : 'lost'} ${pop ? 'pop' : ''}`}>{won ? 'Winner' : 'Lost'}</div>}
    </div>
  );
}
