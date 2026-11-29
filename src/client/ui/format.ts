import type { CSSProperties } from 'react';
import { weapon, type WeaponId } from '../../shared/engine/weapons.ts';
import { textColor } from '../render/draw.ts';

export const money = (n: number): string => Math.floor(n).toLocaleString('en-US');

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function untilNext(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** CSS variables for a fighter's colours: --c for text, --ball for fills. */
export function colors(id: WeaponId): CSSProperties {
  const ball = weapon(id).ball;
  return { '--c': textColor(ball), '--ball': ball } as CSSProperties;
}
