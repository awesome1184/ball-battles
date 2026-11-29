import { useEffect, useRef } from 'react';
import type { Sim } from '../../shared/engine/sim.ts';
import { weapon, type WeaponId } from '../../shared/engine/weapons.ts';
import { FRAME } from '../render/draw.ts';
import { FightPlayer } from '../render/player.ts';

type Props = {
  left: WeaponId;
  right: WeaponId;
  onPlayer: (p: FightPlayer) => void;
  onEnd?: (sim: Sim) => void;
};

/** The fight canvas. Matchup, arena and stats are all drawn inside it. */
export function Arena({ left, right, onPlayer, onEnd }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<FightPlayer | null>(null);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const p = new FightPlayer(c);
    player.current = p;
    p.setHooks({ onEnd: (sim) => endRef.current?.(sim) });
    const ro = new ResizeObserver(() => p.resize());
    ro.observe(c);
    onPlayer(p);
    return () => {
      ro.disconnect();
      p.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const p = player.current;
    if (p && !p.sim) p.showPreview(left, right);
  }, [left, right]);

  return (
    <div className="arena-box" style={{ aspectRatio: `${FRAME.w} / ${FRAME.h}` }}>
      <canvas ref={canvas} aria-label={`${weapon(left).name} against ${weapon(right).name}`} />
    </div>
  );
}
