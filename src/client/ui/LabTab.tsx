import { useRef, useState } from 'react';
import type { StateResponse } from '../../shared/api.ts';
import { hashString } from '../../shared/engine/rng.ts';
import { runFight } from '../../shared/engine/sim.ts';
import { WEAPONS, weapon, type WeaponId } from '../../shared/engine/weapons.ts';
import { unlock } from '../lib/sound.ts';
import type { FightPlayer } from '../render/player.ts';
import { Arena } from './Arena.tsx';
import { colors } from './format.ts';
import house from './house.json';

type Tally = { a: WeaponId; b: WeaponId; runs: number; done: number; aWins: number; bWins: number; times: number[]; timeouts: number };

function Marks({ n }: { n: number }) {
  const groups = Math.floor(n / 5);
  const rest = n % 5;
  const out = [];
  for (let g = 0; g < groups; g++) {
    out.push(
      <svg key={g} viewBox="0 0 22 18" aria-hidden="true">
        {[2, 6, 10, 14].map((x) => (
          <line key={x} x1={x} y1="1" x2={x + 0.6} y2="17" stroke="currentColor" strokeWidth="1.6" />
        ))}
        <line x1="0" y1="14" x2="18" y2="4" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  if (rest) {
    out.push(
      <svg key="r" viewBox="0 0 22 18" aria-hidden="true">
        {[2, 6, 10, 14].slice(0, rest).map((x) => (
          <line key={x} x1={x} y1="1" x2={x + 0.6} y2="17" stroke="currentColor" strokeWidth="1.6" />
        ))}
      </svg>
    );
  }
  return <div className="marks">{out}</div>;
}

const avg = (xs: number[]): number => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

export function LabTab({ state }: { state: StateResponse }) {
  const main = state.me?.champion ?? 'sword';
  const [practice, setPractice] = useState<{ left: WeaponId; right: WeaponId } | null>(null);
  const [practiceDone, setPracticeDone] = useState<string | null>(null);
  const player = useRef<FightPlayer | null>(null);

  const [a, setA] = useState<WeaponId>(state.left);
  const [b, setB] = useState<WeaponId>(state.right);
  const [runs, setRuns] = useState(25);
  const [tally, setTally] = useState<Tally | null>(null);
  const job = useRef(0);

  const startPractice = (): void => {
    unlock();
    const rivals = WEAPONS.filter((w) => w.id !== main);
    const rival = rivals[Math.floor(Math.random() * rivals.length)]!.id;
    setPractice({ left: main, right: rival });
    setPracticeDone(null);
    // Let the arena pick up the new names before starting.
    requestAnimationFrame(() =>
      player.current?.start({
        left: main,
        right: rival,
        seed: (Math.random() * 2 ** 32) >>> 0,
        levels: { left: state.armory[main], right: state.armory[rival] }
      })
    );
  };

  const runTally = (): void => {
    if (a === b) return;
    const id = ++job.current;
    const t: Tally = { a, b, runs, done: 0, aWins: 0, bWins: 0, times: [], timeouts: 0 };
    setTally({ ...t });
    const tick = (): void => {
      if (job.current !== id) return;
      const until = performance.now() + 14;
      while (t.done < t.runs && performance.now() < until) {
        const swap = t.done % 2 === 1;
        const out = runFight({ left: swap ? b : a, right: swap ? a : b, seed: hashString(`lab:${a}:${b}:${t.done}`) }, 360);
        if (out.timedOut || !out.winnerWeapon) t.timeouts++;
        else {
          if (out.winnerWeapon === a) t.aWins++;
          else t.bWins++;
          t.times.push(out.seconds);
        }
        t.done++;
      }
      setTally({ ...t, times: [...t.times] });
      if (t.done < t.runs) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  const order = house.order as WeaponId[];
  return (
    <div>
      <h2 className="kicker" style={{ marginTop: 0 }}>
        Practice
        <small>your main against a random weapon, nothing at stake</small>
      </h2>
      {practice && (
        <Arena
          left={practice.left}
          right={practice.right}
          onPlayer={(p) => (player.current = p)}
          onEnd={(sim) => setPracticeDone(sim.winnerWeapon ? `${weapon(sim.winnerWeapon).name} wins in ${Math.round(sim.elapsed)}s.` : 'No winner.')}
        />
      )}
      <div className="controls">
        <button type="button" className="btn" onClick={startPractice}>
          {practice ? 'Another one' : `Practice with ${weapon(main).name}`}
        </button>
      </div>
      {practiceDone && <p className="verdict">{practiceDone}</p>}

      <h2 className="kicker">
        Matchup tester
        <small>base stats, sides swap every fight</small>
      </h2>
      <div className="picker">
        <select value={a} onChange={(e) => setA(e.target.value as WeaponId)} aria-label="First weapon">
          {WEAPONS.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <span className="v">v</span>
        <select value={b} onChange={(e) => setB(e.target.value as WeaponId)} aria-label="Second weapon">
          {WEAPONS.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>
      <div className="lab-row">
        <label className="count">
          <select value={runs} onChange={(e) => setRuns(Number(e.target.value))} aria-label="Number of fights">
            {[10, 25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} fights
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn" disabled={a === b || (tally !== null && tally.done < tally.runs)} onClick={runTally}>
          {a === b ? 'Pick two different ones' : 'Run'}
        </button>
      </div>
      {tally && (
        <div className="tally" aria-live="polite">
          <div className="tally-row" style={colors(tally.a)}>
            <span>{weapon(tally.a).name}</span>
            <Marks n={tally.aWins} />
            <span className="num">{tally.aWins}</span>
          </div>
          <div className="tally-row" style={colors(tally.b)}>
            <span>{weapon(tally.b).name}</span>
            <Marks n={tally.bWins} />
            <span className="num">{tally.bWins}</span>
          </div>
          <p className="note">
            {tally.done < tally.runs
              ? `${tally.done} of ${tally.runs} done…`
              : `${tally.runs} fights, average ${Math.round(avg(tally.times))}s, quickest ${Math.round(Math.min(...tally.times, Infinity) || 0)}s.${tally.timeouts ? ` ${tally.timeouts} went past six minutes and were called off.` : ''}`}
          </p>
        </div>
      )}

      <details style={{ marginTop: 18 }}>
        <summary>House numbers</summary>
        <p className="note">
          {house.fights.toLocaleString('en-US')} test fights at base stats, {house.perPair} for every pairing. Row’s win rate against the column.
        </p>
        <div className="grid-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th />
                {order.map((id) => (
                  <th key={id} title={weapon(id).name}>
                    {weapon(id).short}
                  </th>
                ))}
                <th>all</th>
              </tr>
            </thead>
            <tbody>
              {order.map((row, i) => (
                <tr key={row}>
                  <th>{weapon(row).name}</th>
                  {order.map((col, j) => {
                    const v = house.rates[i]![j];
                    if (v === null || v === undefined) return <td key={col}>·</td>;
                    return (
                      <td key={col} className={v >= 70 ? 'hi' : v <= 30 ? 'lo' : ''}>
                        {v}
                      </td>
                    );
                  })}
                  <td>
                    <b>{house.overall[i]}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
