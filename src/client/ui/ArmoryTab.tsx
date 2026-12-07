import { useEffect, useState } from 'react';
import type { ArmoryDetail, StateResponse } from '../../shared/api.ts';
import { CHIP_IN, reachMaxed, STATS, statBonus, WEAPONS, weapon, type StatId, type WeaponId } from '../../shared/engine/weapons.ts';
import type { Api } from '../lib/api.ts';
import { sfx } from '../lib/sound.ts';
import { BallIcon } from './BallIcon.tsx';
import { money } from './format.ts';

type Props = {
  api: Api;
  state: StateResponse;
  setState: (s: StateResponse) => void;
  toast: (msg: string) => void;
  initial?: WeaponId;
};

const pct = (n: number): string => `${Math.round(n * 1000) / 10}%`;

export function ArmoryTab({ api, state, setState, toast, initial }: Props) {
  const [id, setId] = useState<WeaponId>(initial ?? state.me?.champion ?? 'sword');
  const [detail, setDetail] = useState<ArmoryDetail | null>(null);
  const [busy, setBusy] = useState<StatId | null>(null);
  const me = state.me;
  const w = weapon(id);

  useEffect(() => {
    let live = true;
    setDetail(null);
    api.armory(id).then(
      (d) => live && setDetail(d),
      () => live && setDetail(null)
    );
    return () => {
      live = false;
    };
  }, [api, id]);

  const total = (wid: WeaponId): number => Object.values(state.armory[wid] ?? {}).reduce((s, n) => s + (n ?? 0), 0);

  const chip = async (stat: StatId): Promise<void> => {
    setBusy(stat);
    try {
      const res = await api.chip({ weapon: id, stat });
      sfx.coin();
      setDetail((d) => (d ? { ...d, pools: { ...d.pools, [stat]: res.slot } } : d));
      const armory = { ...state.armory, [id]: { ...(state.armory[id] ?? {}), [stat]: res.slot.level } };
      setState({ ...state, armory, me: me ? { ...me, coins: res.coins } : me });
      if (res.leveled) toast(`${w.name} ${STATS.find((s) => s.id === stat)?.name.toLowerCase()} is level ${res.slot.level}. It counts from tomorrow’s fight.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'That didn’t go through.');
    } finally {
      setBusy(null);
    }
  };

  const makeMain = async (): Promise<void> => {
    try {
      const result = await api.champion(id);
      if (me) setState({ ...state, me: { ...me, champion: id } });
      toast(result.flairText ? `Your Reddit flair is now ${result.flairText}.` : `${w.name} is now your main.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'That didn’t go through.');
    }
  };

  return (
    <div>
      <p className="note" style={{ marginTop: 0 }}>
        Everyone’s coins go into the same pots. Levels lock in at midnight UTC, so what you add today shows up from tomorrow’s fight.
      </p>
      <div className="rack" role="group" aria-label="Weapons">
        {WEAPONS.map((x) => (
          <button key={x.id} type="button" aria-pressed={x.id === id} onClick={() => setId(x.id)}>
            <BallIcon id={x.id} size={56} />
            <b>{x.name}</b>
            <small>{total(x.id)} upgrades</small>
          </button>
        ))}
      </div>

      <div className="spec">
        <BallIcon id={id} size={92} label={w.name} />
        <div>
          <h2>{w.name}</h2>
          <p>{w.blurb}</p>
          {me && (
            <>
              <button type="button" className="linkish" disabled={me.champion === id} onClick={() => void makeMain()}>
                {me.champion === id ? 'Your main' : 'Make it my main'}
              </button>
              <p className="note champion-note">Your main is shown as your Reddit user flair. Daily matchups are still shared by the whole community.</p>
            </>
          )}
        </div>
      </div>

      <h2 className="kicker">
        The pots
        <small>{me ? `${money(CHIP_IN)} coins a go · you have ${money(me.coins)}` : 'log in to chip in'}</small>
      </h2>
      <div className="pots">
        {STATS.map((s) => {
          const usable = s.available(w);
          const slot = detail?.pools[s.id];
          const lv = slot?.level ?? state.armory[id]?.[s.id] ?? 0;
          const maxed = s.id === 'weaponSize' && reachMaxed(w, state.armory[id]);
          const fill = slot ? Math.min(100, (slot.progress / slot.cost) * 100) : 0;
          return (
            <div key={s.id} className={`pot ${usable ? '' : 'off'}`}>
              <div className="pot-head">
                {s.name}
                <small>
                  {usable ? `lv ${lv}${lv ? `, +${pct(statBonus(s.id, lv))}` : ''}` : `${w.name} doesn’t use it`}
                </small>
              </div>
              <div className="pot-desc">
                {s.desc}
                {usable && slot && !maxed && ` ${money(slot.progress)} of ${money(slot.cost)} to the next level.`}
                {usable && !maxed && ` Next level adds ${pct(s.baseGain * (lv + 1))} to this stat.`}
                {maxed && ' Maxed out.'}
              </div>
              <div className="ruler" aria-hidden="true">
                <span style={{ width: `${usable ? fill : 0}%` }} />
              </div>
              <button
                type="button"
                className="btn small"
                disabled={!usable || maxed || !me || me.coins < CHIP_IN || busy !== null}
                onClick={() => void chip(s.id)}
              >
                +{CHIP_IN}
              </button>
            </div>
          );
        })}
      </div>
      {detail && detail.backers.length > 0 && (
        <>
          <h2 className="kicker">
            Biggest backers <small>{w.name}</small>
          </h2>
          <ol className="backers">
            {detail.backers.map((b) => (
              <li key={b.name}>
                u/{b.name}, {money(b.coins)}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
