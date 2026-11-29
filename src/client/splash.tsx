import './styles.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';

import { StrictMode, useEffect, useState, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { context, requestExpandedMode } from '@devvit/web/client';
import type { SplashResponse } from '../shared/api.ts';
import { dailyMatchup } from '../shared/engine/daily.ts';
import { prettyDate, todayKey } from '../shared/engine/date.ts';
import { weapon } from '../shared/engine/weapons.ts';
import { clientNow, getApi } from './lib/api.ts';
import { BallIcon } from './ui/BallIcon.tsx';
import { money } from './ui/format.ts';

function postDate(): string {
  const d = context?.postData?.date;
  if (typeof d === 'string') return d;
  return new URLSearchParams(window.location.search).get('date') ?? todayKey(clientNow());
}

function Splash() {
  const date = postDate();
  // The matchup comes from the date, so the bill can draw before the server answers.
  const m = dailyMatchup(date);
  const [data, setData] = useState<SplashResponse | null>(null);

  useEffect(() => {
    void getApi()
      .then((api) => api.splash(date))
      .then(setData, () => undefined);
  }, [date]);

  const open = (e: MouseEvent<HTMLButtonElement>): void => {
    requestExpandedMode(e.nativeEvent, 'game', { title: 'Ball Battles' });
  };

  const left = weapon(m.left);
  const right = weapon(m.right);
  const past = data ? data.date < data.today : false;
  const bets = data ? data.pool.backers.left + data.pool.backers.right : 0;

  let label = 'Bet, then watch';
  if (past) label = 'Watch it';
  else if (data?.watched) label = 'Replay';
  else if (data?.bet) label = 'Watch the fight';

  let line = 'Pick a side before you watch. Winners get paid tomorrow.';
  if (data?.payoutWaiting) line = 'Yesterday’s ticket has been settled. Come and see.';
  else if (past) line = `Fight no. ${data?.number} from ${prettyDate(date)}. Betting’s closed.`;
  else if (data?.bet) line = `You have ${money(data.bet.amount)} on ${weapon(data.bet.side === 'left' ? m.left : m.right).name}.`;
  else if (data?.watched) line = 'You’ve seen this one. New fight at 00:00 UTC.';
  else if (bets > 0) line = `${bets} bet${bets === 1 ? '' : 's'} in so far.`;

  return (
    <main className="splash">
      <header className="mast">
        <div>
          <h1 className="wordmark">
            Ball<i />
            <i />
            Battles
          </h1>
          <p className="issue">
            {data ? `No. ${data.number} · ` : ''}
            {prettyDate(date)}
          </p>
        </div>
        {data?.coins !== null && data?.coins !== undefined && (
          <span className="coins num">
            <span className="coin" aria-hidden="true" />
            {money(data.coins)}
          </span>
        )}
      </header>
      <div className="bill">
        <div className="bill-side">
          <BallIcon id={m.left} size={150} label={left.name} />
          <span className="bill-name red">{left.name}</span>
          <span className="bill-odds num">{data ? `${data.pool.odds.left.toFixed(2)}×` : ' '}</span>
        </div>
        <span className="bill-v">v</span>
        <div className="bill-side">
          <BallIcon id={m.right} size={150} flip label={right.name} />
          <span className="bill-name blue">{right.name}</span>
          <span className="bill-odds num">{data ? `${data.pool.odds.right.toFixed(2)}×` : ' '}</span>
        </div>
      </div>
      <footer className="splash-foot">
        <p className="splash-line">{line}</p>
        <button type="button" className="btn" onClick={open}>
          {label}
        </button>
      </footer>
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
