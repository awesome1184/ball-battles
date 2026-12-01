import { useEffect, useRef } from 'react';
import type { Sim } from '../../shared/engine/sim.ts';
import { STARTING_HP, weapon, type WeaponId } from '../../shared/engine/weapons.ts';
import { FightPlayer } from '../render/player.ts';
import { clock, statLine, teamHp } from './format.ts';

const NOTCHES = 10;

type Props = {
  left: WeaponId;
  right: WeaponId;
  onPlayer: (p: FightPlayer) => void;
  onEnd?: (sim: Sim) => void;
  label?: string;
};

/** Scoreboard, canvas and stat line. Updated straight from the render loop, not through React. */
export function Arena({ left, right, onPlayer, onEnd, label }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<FightPlayer | null>(null);
  const els = useRef<Record<string, HTMLElement | null>>({});
  const endRef = useRef(onEnd);
  endRef.current = onEnd;

  const set = (key: string) => (el: HTMLElement | null) => {
    els.current[key] = el;
  };

  const paint = (sim: Sim | null, l: WeaponId, r: WeaponId): void => {
    const e = els.current;
    for (const side of ['left', 'right'] as const) {
      const id = side === 'left' ? l : r;
      const { hp, max } = sim ? teamHp(sim, side) : { hp: STARTING_HP, max: STARTING_HP };
      const hpEl = e[`${side}-hp`];
      if (hpEl) hpEl.textContent = String(Math.ceil(hp));
      const notch = e[`${side}-notches`];
      if (notch) {
        const on = Math.ceil((hp / Math.max(1, max)) * NOTCHES);
        Array.from(notch.children).forEach((n, i) => n.classList.toggle('on', i < on));
      }
      const stat = e[`${side}-stat`];
      if (stat) stat.textContent = sim ? statLine(sim.teams[side], sim.teams[side === 'left' ? 'right' : 'left'], id) : statLine([], [], id);
    }
    if (e.clock) e.clock.textContent = clock(sim?.elapsed ?? 0);
  };

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const p = new FightPlayer(c);
    player.current = p;
    p.setHooks({
      onFrame: (sim) => paint(sim, sim.teams.left[0]!.weapon.id, sim.teams.right[0]!.weapon.id),
      onEnd: (sim) => endRef.current?.(sim)
    });
    const ro = new ResizeObserver(() => p.resize());
    ro.observe(c);
    onPlayer(p);
    void document.fonts?.ready.then(() => p.draw());
    return () => {
      ro.disconnect();
      p.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const p = player.current;
    if (p && !p.sim) {
      p.showPreview(left, right);
      paint(null, left, right);
    }
  }, [left, right]);

  const lw = weapon(left);
  const rw = weapon(right);
  return (
    <div className="arena">
      <div className="board">
        <div className="corner left">
          <div className="corner-name">
            <span className="red">{lw.name}</span>
            <span className="hp num" ref={set('left-hp')}>
              {STARTING_HP}
            </span>
          </div>
          <div className="notches" ref={set('left-notches')} aria-hidden="true">
            {Array.from({ length: NOTCHES }, (_, i) => (
              <span key={i} className="on" />
            ))}
          </div>
        </div>
        <div className="clock num" ref={set('clock')}>
          0:00
        </div>
        <div className="corner right">
          <div className="corner-name">
            <span className="hp num" ref={set('right-hp')}>
              {STARTING_HP}
            </span>
            <span className="blue">{rw.name}</span>
          </div>
          <div className="notches" ref={set('right-notches')} aria-hidden="true">
            {Array.from({ length: NOTCHES }, (_, i) => (
              <span key={i} className="on" />
            ))}
          </div>
        </div>
      </div>
      <div className="arena-box">
        <canvas ref={canvas} aria-label={label ?? `${lw.name} against ${rw.name}`} />
      </div>
      <div className="statline">
        <span className="red" ref={set('left-stat')} />
        <span className="blue" ref={set('right-stat')} />
      </div>
    </div>
  );
}
