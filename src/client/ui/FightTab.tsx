import { useEffect, useRef, useState } from 'react';
import { showLoginPrompt } from '@devvit/web/client';
import type { FightInfo, Payout, StateResponse } from '../../shared/api.ts';
import { prettyDate } from '../../shared/engine/date.ts';
import type { Side, Sim } from '../../shared/engine/sim.ts';
import { weapon } from '../../shared/engine/weapons.ts';
import type { Api } from '../lib/api.ts';
import { sfx, unlock } from '../lib/sound.ts';
import type { FightPlayer } from '../render/player.ts';
import { Arena } from './Arena.tsx';
import { clock, money, untilNext } from './format.ts';
import { Ticket } from './Ticket.tsx';

type Props = {
  api: Api;
  state: StateResponse;
  setState: (s: StateResponse) => void;
  toast: (msg: string) => void;
};

const STAKES = [25, 50, 100, 250];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function PayoutSlip({ p, onDone }: { p: Payout; onDone: () => void }) {
  const pick = weapon(p.pick).name;
  const winner = weapon(p.winner).name;
  return (
    <section className="payout" aria-live="polite">
      <p className="lead">{p.won ? `${pick} came through. +${money(p.payout)}` : `${winner} won. Your ${pick} ticket is dust.`}</p>
      <p className="note">
        {prettyDate(p.date)}: {money(p.wager)} on {pick} at {p.odds.toFixed(2)}.
        {p.others > 0 && ` ${p.others} older ticket${p.others > 1 ? 's' : ''} settled too${p.othersPaid ? `, paying ${money(p.othersPaid)}` : ''}.`}
      </p>
      <button type="button" className="linkish" onClick={onDone}>
        Put it away
      </button>
    </section>
  );
}

export function FightTab({ api, state, setState, toast }: Props) {
  const player = useRef<FightPlayer | null>(null);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'playing' | 'done'>(state.fight ? 'done' : 'idle');
  const [fight, setFight] = useState<FightInfo | null>(state.fight);
  const [tried, setTried] = useState(0);
  const [pick, setPick] = useState<Side | null>(null);
  const [stake, setStake] = useState(50);
  const [busy, setBusy] = useState(false);
  const [fast, setFast] = useState(false);
  const [justEnded, setJustEnded] = useState(false);

  const past = state.date < state.today;
  const me = state.me;
  const lw = weapon(state.left);
  const rw = weapon(state.right);
  const coins = me?.coins ?? 0;

  useEffect(() => {
    if (state.fight) setFight(state.fight);
  }, [state.fight]);

  useEffect(() => {
    if (player.current) player.current.speed = fast ? 2 : 1;
  }, [fast]);

  const play = (f: FightInfo): void => {
    const p = player.current;
    if (!p) return;
    p.speed = fast ? 2 : 1;
    p.start({ left: f.left, right: f.right, seed: f.seed, levels: f.levels });
    setPhase('playing');
    setJustEnded(false);
  };

  const watchNow = async (): Promise<void> => {
    unlock();
    if (fight) {
      play(fight);
      return;
    }
    setPhase('loading');
    try {
      let res = await api.watch(state.date);
      while (res.status === 'preparing') {
        setTried(res.tried);
        await sleep(600);
        res = await api.watch(state.date);
      }
      setFight(res.fight);
      play(res.fight);
    } catch (err) {
      setPhase('idle');
      toast(err instanceof Error ? err.message : 'Couldn’t load the fight.');
    }
  };

  const onEnd = (sim: Sim): void => {
    setPhase('done');
    setJustEnded(true);
    // Refresh once it's over: settles today's ticket and opens tomorrow's book.
    void api.state(state.date).then(setState, () => undefined);
    if (fight && sim.winner && sim.winner !== fight.winner) {
      console.warn('ball-battles: replay disagreed with the server', sim.winner, fight.winner);
    }
  };

  const placeBet = async (): Promise<void> => {
    if (!pick) return;
    unlock();
    setBusy(true);
    try {
      const next = await api.bet({ side: pick, amount: stake });
      sfx.coin();
      setState(next);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'That bet didn’t go through.');
    } finally {
      setBusy(false);
    }
  };

  const dismissPayout = async (): Promise<void> => {
    try {
      await api.payoutSeen();
      if (me) setState({ ...state, me: { ...me, payout: null } });
    } catch {
      // harmless
    }
  };

  const primary = (): { text: string; onClick: () => void; disabled?: boolean } => {
    if (phase === 'loading') return { text: tried ? `Picking the fight… ${tried} tried` : 'Getting the fight…', onClick: () => undefined, disabled: true };
    if (phase === 'playing') return { text: 'Skip to the end', onClick: () => player.current?.skip() };
    if (fight || state.watched || past) return { text: fight ? 'Replay' : 'Watch', onClick: () => void watchNow() };
    return { text: 'Watch today’s fight', onClick: () => void watchNow() };
  };

  const btn = primary();
  const winner = fight && (phase === 'done' || (state.watched && phase !== 'playing')) ? weapon(fight.winnerWeapon) : null;
  const myPick = state.bet ? weapon(state.bet.side === 'left' ? state.left : state.right) : null;

  const next = state.next;
  const showNext = !!next && state.watched && phase !== 'playing' && phase !== 'loading';
  const nl = next ? weapon(next.left) : lw;
  const nr = next ? weapon(next.right) : rw;
  const shareL = next ? Math.round(next.pool.share.left * 100) : 50;
  const betCount = next ? next.pool.backers.left + next.pool.backers.right : 0;
  const hidePayout = phase === 'playing' || phase === 'loading';

  return (
    <div>
      {me?.payout && !hidePayout && <PayoutSlip p={me.payout} onDone={() => void dismissPayout()} />}

      {state.bet && !winner && (
        <p className="note">
          Your ticket on this one: {money(state.bet.amount)} on {myPick?.name} at {state.bet.odds.toFixed(2)}.
        </p>
      )}

      <Arena left={state.left} right={state.right} onPlayer={(p) => (player.current = p)} onEnd={onEnd} />

      <div className="controls">
        <button type="button" className="btn" onClick={btn.onClick} disabled={btn.disabled}>
          {btn.text}
        </button>
        <button type="button" className="btn ghost toggle" aria-pressed={fast} onClick={() => setFast((f) => !f)} title="Double speed">
          2×
        </button>
      </div>

      {winner && fight && (
        <p className="verdict">
          {winner.name} wins in {clock(fight.seconds)}
          <small>
            {past
              ? `Fight no. ${state.number}, ${prettyDate(state.date)}. Today’s fight is in today’s post.`
              : myPick
                ? myPick.id === winner.id
                  ? `Your ticket paid ${money(Math.floor(state.bet!.amount * state.bet!.odds))}.`
                  : `Your ${money(state.bet!.amount)} on ${myPick.name} is gone.`
                : `No money on this one.`}
          </small>
        </p>
      )}

      {state.bet && winner && (
        <Ticket
          number={state.number}
          date={state.date}
          bet={state.bet}
          left={state.left}
          right={state.right}
          winner={winner.id}
          pop={justEnded}
          owner={me?.name ?? null}
        />
      )}

      {!past && !state.watched && phase === 'idle' && next && (
        <p className="note" style={{ marginTop: 14 }}>
          The book on tomorrow’s fight, {nl.name} vs {nr.name}, opens once you’ve watched this one.
        </p>
      )}

      {showNext && next && (
        <section>
          <h2 className="kicker">
            Tomorrow’s book
            <small>
              No. {next.number} · {betCount === 1 ? '1 bet' : `${betCount} bets`} in · closes in {untilNext(state.msToNext)}
            </small>
          </h2>
          <div className="tote">
            {(['left', 'right'] as const).map((side) => {
              const w = side === 'left' ? nl : nr;
              const chosen = next.bet ? next.bet.side === side : pick === side;
              return (
                <button
                  key={side}
                  type="button"
                  aria-pressed={chosen}
                  disabled={!next.open}
                  onClick={() => {
                    setPick(side);
                    sfx.tick();
                  }}
                >
                  <span className={`tote-name ${chosen ? '' : side === 'left' ? 'red' : 'blue'}`}>{w.name}</span>
                  <span className="tote-odds num">{(next.bet?.side === side ? next.bet.odds : next.pool.odds[side]).toFixed(2)}</span>
                  <span className="tote-sub">
                    {next.pool.backers[side]} backing · {money(next.pool.coins[side])} staked
                  </span>
                </button>
              );
            })}
          </div>
          <div className="split" aria-hidden="true">
            <span style={{ width: `${shareL}%` }} />
            <span style={{ width: `${100 - shareL}%` }} />
          </div>

          {next.bet ? (
            <Ticket
              number={next.number}
              date={next.date}
              bet={next.bet}
              left={next.left}
              right={next.right}
              winner={null}
              pop={false}
              owner={me?.name ?? null}
            />
          ) : !me ? (
            <div className="confirm">
              Log in to bet coins on tomorrow’s fight.
              <div className="confirm-row">
                <button type="button" className="btn small" onClick={() => showLoginPrompt()}>
                  Log in
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="stakes" role="group" aria-label="Stake">
                {STAKES.map((s) => (
                  <button key={s} type="button" aria-pressed={stake === s} disabled={s > coins} onClick={() => setStake(s)}>
                    {s}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={!STAKES.includes(stake)}
                  disabled={coins < 10}
                  onClick={() => setStake(Math.min(500, coins))}
                >
                  all in
                </button>
              </div>
              <button type="button" className="btn place" disabled={!pick || busy || stake > coins || stake < 10} onClick={() => void placeBet()}>
                {pick
                  ? `${money(stake)} on ${(pick === 'left' ? nl : nr).name}, pays ${money(Math.floor(stake * next.pool.odds[pick]))}`
                  : 'Pick a side'}
              </button>
              <p className="note">
                Odds move as people bet and lock when you place yours. Upgrades chipped in before midnight UTC count for tomorrow. {nl.name}: {nl.grows}. {nr.name}: {nr.grows}.
              </p>
            </>
          )}
        </section>
      )}
    </div>
  );
}
