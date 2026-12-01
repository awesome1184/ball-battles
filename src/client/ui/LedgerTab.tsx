import { useEffect, useState } from 'react';
import type { HistoryEntry, StateResponse } from '../../shared/api.ts';
import { prettyDate } from '../../shared/engine/date.ts';
import { weapon } from '../../shared/engine/weapons.ts';
import type { Api } from '../lib/api.ts';
import { money } from './format.ts';

function summary(state: StateResponse): string {
  const me = state.me;
  if (!me) return 'Log in and your bets get written down here.';
  const parts: string[] = [];
  if (me.picks === 0) parts.push('No settled bets yet.');
  else parts.push(`${me.picks} bet${me.picks === 1 ? '' : 's'} settled, ${me.wins} called right (${Math.round((me.wins / me.picks) * 100)}%).`);
  if (me.bestPayout > 0) parts.push(`Best payout ${money(me.bestPayout)}.`);
  if (me.streak > 1) parts.push(`${me.streak} days of collecting in a row.`);
  return parts.join(' ');
}

export function LedgerTab({ api, state }: { api: Api; state: StateResponse }) {
  const [rows, setRows] = useState<HistoryEntry[] | null>(null);
  const me = state.me;

  useEffect(() => {
    if (!me) return;
    let live = true;
    api.history().then(
      (h) => live && setRows(h.entries),
      () => live && setRows([])
    );
    return () => {
      live = false;
    };
  }, [api, me?.name]);

  return (
    <div>
      <p style={{ margin: 0 }}>{summary(state)}</p>

      {me && (
        <>
          <h2 className="kicker">
            Your bets <small>newest first</small>
          </h2>
          {rows === null ? (
            <p className="note">Fetching…</p>
          ) : rows.length === 0 ? (
            <p className="note">Nothing yet. Back a side on the fight tab.</p>
          ) : (
            <ul className="ledger">
              {rows.map((r) => {
                const pick = r.pick ? weapon(r.pick === 'left' ? r.left : r.right).name : '-';
                const settled = r.paid !== null;
                return (
                  <li key={r.date}>
                    <span>{prettyDate(r.date)}</span>
                    <span>
                      {pick} {money(r.amount)} @{r.odds.toFixed(2)}
                    </span>
                    <span className={`amt ${settled ? (r.paid! > 0 ? 'plus' : 'minus') : ''}`}>
                      {settled ? (r.paid! > 0 ? `+${money(r.paid!)}` : `-${money(r.amount)}`) : 'open'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <h2 className="kicker">
        Fattest purses <small>coins on hand</small>
      </h2>
      {state.board.length === 0 ? (
        <p className="note">Empty so far.</p>
      ) : (
        <ol className="purses">
          {state.board.map((b) => (
            <li key={b.name} className={b.name === me?.name ? 'me' : ''}>
              <span className="num">{b.rank}</span>
              <span>u/{b.name}</span>
              <span className="num">{money(b.coins)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
