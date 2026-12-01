import { useEffect, useRef } from 'react';
import type { WeaponId } from '../../shared/engine/weapons.ts';
import { drawIcon } from '../render/draw.ts';

export function BallIcon({ id, size = 56, flip = false, label }: { id: WeaponId; size?: number; flip?: boolean; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = Math.round(size * dpr);
    drawIcon(c, id, flip);
  }, [id, size, flip]);
  return <canvas ref={ref} style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
