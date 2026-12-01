import type { Excitement } from './sim.ts';

export type ExcitementScore = {
  score: number;
  damage: { left: number; right: number };
  activeRatio: number;
  hits: number;
  parries: number;
};

/**
 * How watchable a fight is, from HP damage only. Each 5-second window scores
 * ln(1 + left damage) + ln(1 + right damage); the fight scores 65% of the
 * average window plus 35% of its three best windows, then loses up to a
 * quarter for dead windows. Nothing here favours a weapon or a side.
 */
export function scoreExcitement(ex: Excitement, seconds: number): ExcitementScore {
  const count = Math.max(1, Math.ceil(seconds / 5));
  const values: number[] = [];
  for (let i = 0; i < count; i++) {
    const w = ex.windows[i];
    values.push(w ? Math.log1p(w.left) + Math.log1p(w.right) : 0);
  }
  const average = values.reduce((s, v) => s + v, 0) / count;
  const top = values
    .slice()
    .sort((a, b) => b - a)
    .slice(0, Math.min(3, count));
  const peak = top.reduce((s, v) => s + v, 0) / Math.max(1, top.length);
  const active = values.filter((v) => v > 0).length / count;
  const score = (0.65 * average + 0.35 * peak) * (0.75 + 0.25 * active);
  return {
    score: Math.round(score * 100) / 100,
    damage: { left: Math.round(ex.damage.left * 10) / 10, right: Math.round(ex.damage.right * 10) / 10 },
    activeRatio: Math.round(active * 1000) / 1000,
    hits: ex.events.hit ?? 0,
    parries: (ex.events.parry ?? 0) + (ex.events.clash ?? 0)
  };
}
