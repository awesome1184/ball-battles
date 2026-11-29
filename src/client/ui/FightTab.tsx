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
import { BallIcon } from './BallIcon.tsx';
import { clock, colors, money, untilNext } from './format.ts';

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
    <section className="box payout" aria-live="polite">
      <p className="lead">{p.won ? `${pick} came through. +${money(p.payout)} coins` : `${winner} won. Your bet on ${pick} didn’t.`}</p>
      <p className="note">
        {prettyDate(p.date)}: {money(p.wager)} on {pick} at {p.odds.toFixed(2)}.
        {p.others > 0 && ` ${p.others} older bet${p.others > 1 ? 's' : ''} settled too${p.othersPaid ? `, paying ${money(p.othersPaid)}` : ''}.`}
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
  const [confirm, setConfirm] = useState(false);
  const [pick, setPick] = useState<Side | null>(null);
  const [stake, setStake] = useState(50);
  const [busy, setBusy] = useState(false);
  const [fast, setFast] = useState(false);
  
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
  };

  const watchNow = async (): Promise<void> => {
    unlock();
    setConfirm(false);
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
      void api.state(state.date).then(setState, () => undefined);
    } catch (err) {
      setPhase('idle');
      toast(err instanceof Error ? err.message : 'Couldn’t load the fight.');
    }
  };

  const onEnd = (sim: Sim): void => {
    setPhase('done');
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
    if (state.open && !state.bet && me) return { text: 'Watch', onClick: () => setConfirm(true) };
    return { text: 'Watch the fight', onClick: () => void watchNow() };
  };

  const btn = primary();
  const winner = fight && (phase === 'done' || (state.watched && phase !== 'playing')) ? weapon(fight.winnerWeapon) : null;
  const myPick = state.bet ? weapon(state.bet.side === 'left' ? state.left : state.right) : null;

  const shareL = Math.round(state.pool.share.left * 100);
  const betCount = state.pool.backers.left + state.pool.backers.right;
  const showBook = !past && (state.open || state.bet);

  return (
    <div>
      {me?.payout && <PayoutSlip p={me.payout} onDone={() => void dismissPayout()} />}

      <Arena left={state.left} right={state.right} onPlayer={(p) => (player.current = p)} onEnd={onEnd} />

      <div className="controls">
        <button type="button" className="btn" onClick={btn.onClick} disabled={btn.disabled}>
          {btn.text}
        </button>
        <button type="button" className="btn ghost toggle" aria-pressed={fast} onClick={() => setFast((f) => !f)} title="Double speed">
          2×
        </button>
      </div>

      {confirm && (
        <div className="confirm box" role="alert">
          You haven’t bet. Once you’ve seen the fight, the book closes for you until tomorrow.
          <div className="confirm-row">
            <button type="button" className="btn small" onClick={() => void watchNow()}>
              Watch anyway
            </button>
            <button type="button" className="btn small ghost" onClick={() => setConfirm(false)}>
              Bet first
            </button>
          </div>
        </div>
      )}

      {winner && fight && (
        <p className="verdict" style={colors(winner.id)}>
          <span className="fc">{winner.name}</span> wins in {clock(fight.seconds)}
          <small>
            {past
              ? `Fight #${state.number}, ${prettyDate(state.date)}. Today’s fight is in today’s post.`
              : myPick
                ? `Next fight in ${untilNext(state.msToNext)}.`
                : `No coins on this one. Next fight in ${untilNext(state.msToNext)}.`}
          </small>
        </p>
      )}

      {showBook && (
        <section>
          <h2 className="kicker">
            Who wins?
            <small>
              {betCount === 1 ? '1 bet' : `${betCount} bets`} so far · {state.bet || !state.open ? 'closed for you' : 'closes when you watch'}
            </small>
          </h2>
          <div className="tote">
            {(['left', 'right'] as const).map((side) => {
              const w = side === 'left' ? lw : rw;
              const chosen = state.bet ? state.bet.side === side : pick === side;
              return (
                <button
                  key={side}
                  type="button"
                  style={colors(w.id)}
                  aria-pressed={chosen}
                  disabled={!state.open || !!state.bet || !me}
                  onClick={() => {
                    setPick(side);
                    sfx.tick();
                  }}
                >
                  <BallIcon id={w.id} size={44} flip={side === 'right'} />
                  <span className="tote-name">{w.name}</span>
                  <span className="tote-odds num">{(state.bet?.side === side ? state.bet.odds : state.pool.odds[side]).toFixed(2)}×</span>
                  <span className="tote-sub">
                    {state.pool.backers[side]} backing, {money(state.pool.coins[side])} coins
                  </span>
                </button>
              );
            })}
          </div>
          <div className="split" aria-hidden="true">
            <span style={{ width: `${shareL}%`, background: lw.ball }} />
            <span style={{ width: `${100 - shareL}%`, background: rw.ball }} />
          </div>

          {state.bet ? (
            <div className="box slip" style={colors(myPick!.id)}>
              <div className="slip-top">
                <span>Your bet</span>
                <span>locked at {state.bet.odds.toFixed(2)}×</span>
              </div>
              <div className="slip-main">
                {money(state.bet.amount)} on <span className="fc">{myPick!.name}</span>
              </div>
              {winner ? (
                <div className="slip-result" style={{ color: winner.id === myPick!.id ? '#18833a' : '#c0392b' }}>
                  {winner.id === myPick!.id ? `Won. ${money(Math.floor(state.bet.amount * state.bet.odds))} coins, paid on your next visit.` : 'Lost.'}
                </div>
              ) : (
                <div className="note" style={{ marginTop: 0 }}>
                  Pays {money(Math.floor(state.bet.amount * state.bet.odds))} if {myPick!.name} wins. Paid on your next visit.
                </div>
              )}
            </div>
          ) : !me ? (
            <div className="confirm box">
              Log in to bet coins on it. You can still watch.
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
                  ? `${money(stake)} on ${(pick === 'left' ? lw : rw).name}, pays ${money(Math.floor(stake * state.pool.odds[pick]))}`
                  : 'Pick a side'}
              </button>
              <p className="note">
                Odds move as people bet and lock when you place yours. {lw.name}: {lw.grows}. {rw.name}: {rw.grows}.
              </p>
            </>
          )}
        </section>
      )}

      {!showBook && !past && !state.bet && (
        <p className="note" style={{ marginTop: 14 }}>
          You watched before betting, so the book’s closed for you today. Next fight in {untilNext(state.msToNext)}.
        </p>
      )}
    </div>
  );
}
