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
  const [data, setData] = useState<SplashResponse | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError(false);
    void getApi()
      .then((api) => api.splash(date))
      .then((result) => { if (live) setData(result); })
      .catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [date, attempt]);

  const open = (e: MouseEvent<HTMLButtonElement>): void => {
    requestExpandedMode(e.nativeEvent, 'game', { title: 'Ball Battles' });
  };

  const past = data ? data.date < data.today : false;
  const nextBook = !past && data?.watched ? data.next : null;
  const matchup = nextBook ?? dailyMatchup(date);
  const left = weapon(matchup.left);
  const right = weapon(matchup.right);
  const pool = nextBook?.pool ?? data?.pool;
  const bets = pool ? pool.backers.left + pool.backers.right : 0;
  const ticket = nextBook?.bet ?? null;
  const lockedTicket = nextBook ? nextBook.bet : data?.bet;
  let label = 'Watch today’s fight';
  if (past) label = 'Watch it';
  else if (ticket) label = 'View your ticket';
  else if (data?.watched) label = 'Bet on tomorrow';

  let line = 'Watch the fight, then bet on tomorrow’s.';
  if (data?.payoutWaiting) line = 'An earlier ticket is waiting to settle. Open the game to view the result.';
  else if (past) line = `Fight no. ${data?.number} from ${prettyDate(date)}.`;
  else if (ticket) {
    const picked = weapon(ticket.side === 'left' ? matchup.left : matchup.right);
    line = `You backed ${picked.name} with ${money(ticket.amount)} coins at ${ticket.odds.toFixed(2)}×.`;
  } else if (nextBook?.open) line = 'Tomorrow’s book is open. Pick a side after watching today’s fight.';
  else if (data?.bet && !data.watched) line = `You have ${money(data.bet.amount)} on ${weapon(data.bet.side === 'left' ? data.left : data.right).name}. It pays when you watch.`;
  else if (data?.watched) line = 'You’ve seen this one. Tomorrow’s book is ready.';
  else if (bets > 0) line = `${bets} ticket${bets === 1 ? '' : 's'} riding on this one.`;

  return (
    <main className="splash">
      <header className="mast">
        <div>
          <h1 className="wordmark">Ball<i /><i /> Battles</h1>
          <p className="issue">{nextBook ? `No. ${nextBook.number} · Tomorrow’s book` : data ? `No. ${data.number} · ${prettyDate(date)}` : prettyDate(date)}</p>
        </div>
        {data?.coins !== null && data?.coins !== undefined && (
          <span className="coins num"><span className="coin" aria-hidden="true" />{money(data.coins)}</span>
        )}
      </header>
      <div className="bill">
        <div className="bill-side">
          <BallIcon id={matchup.left} size={150} label={left.name} />
          <span className="bill-name red">{left.name}</span>
          <span className="bill-odds num">{pool ? `${(lockedTicket?.side === 'left' ? lockedTicket.odds : pool.odds.left).toFixed(2)}×` : ' '}</span>
        </div>
        <span className="bill-v">v</span>
        <div className="bill-side">
          <BallIcon id={matchup.right} size={150} flip label={right.name} />
          <span className="bill-name blue">{right.name}</span>
          <span className="bill-odds num">{pool ? `${(lockedTicket?.side === 'right' ? lockedTicket.odds : pool.odds.right).toFixed(2)}×` : ' '}</span>
        </div>
      </div>
      <footer className="splash-foot">
        <p className="splash-line">{line}</p>
        {error && <p className="note" role="status">Post details could not be loaded. The fight can still be opened.</p>}
        <button type="button" className="btn" onClick={open}>{label}</button>
        {error && <button type="button" className="linkish retry-splash" onClick={() => setAttempt((n) => n + 1)}>Retry loading details</button>}
      </footer>
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode><Splash /></StrictMode>
);
