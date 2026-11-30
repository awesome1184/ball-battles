// Picking the day's fight. The matchup comes from the date alone. The fight
// is the most exciting knockout out of a few hundred seeded tries, and the
// seeds mix in a per-install secret so nobody can run the search at home and
// learn the winner before betting.

import { scoreExcitement, type ExcitementScore } from './excitement.ts';
import { hashString, mulberry32 } from './rng.ts';
import { runFight, type Side } from './sim.ts';
import { WEAPONS, type ArmoryLevels, type WeaponId } from './weapons.ts';

export const DAILY = {
  /** A try only counts if someone is knocked out inside this. */
  maxSeconds: 120,
  threshold: 2,
  batch: 500,
  maxAttempts: 2000,
  lastResortAttempts: 24
};

export type Matchup = { left: WeaponId; right: WeaponId };

export function dailyMatchup(date: string): Matchup {
  const rng = mulberry32(hashString(`ball-battles-${date}`));
  const left = WEAPONS[Math.floor(rng() * WEAPONS.length)]!;
  let right = WEAPONS[Math.floor(rng() * WEAPONS.length)]!;
  while (right.id === left.id) right = WEAPONS[Math.floor(rng() * WEAPONS.length)]!;
  return { left: left.id, right: right.id };
}

export function candidateSeed(date: string, salt: string, attempt: number): number {
  return hashString(`ball-battles-daily-v2:${date}:${salt}:${attempt}`);
}

export type Candidate = {
  attempt: number;
  seed: number;
  winner: Side;
  winnerWeapon: WeaponId;
  seconds: number;
  excitement: ExcitementScore;
};

export type Search = {
  date: string;
  matchup: Matchup;
  /** Community upgrade levels frozen for the day. */
  levels: { left: ArmoryLevels[WeaponId]; right: ArmoryLevels[WeaponId] };
  next: number;
  /** Best qualifying try in the current batch of 500. */
  best: Candidate | null;
  /** Best knockout of any score, used if no candidate meets the excitement threshold. */
  fallback: Candidate | null;
  done: Candidate | null;
};

export function newSearch(date: string, armory: ArmoryLevels): Search {
  const matchup = dailyMatchup(date);
  return {
    date,
    matchup,
    levels: { left: armory[matchup.left] ?? {}, right: armory[matchup.right] ?? {} },
    next: 0,
    best: null,
    fallback: null,
    done: null
  };
}

const better = (a: Candidate, b: Candidate | null): boolean =>
  !b || a.excitement.score > b.excitement.score || (a.excitement.score === b.excitement.score && a.seconds < b.seconds);

export function tryCandidate(s: Search, salt: string, attempt: number): Candidate | null {
  const seed = candidateSeed(s.date, salt, attempt);
  const out = runFight({ left: s.matchup.left, right: s.matchup.right, seed, levels: s.levels }, DAILY.maxSeconds);
  if (out.timedOut || !out.winner || !out.winnerWeapon) return null;
  return {
    attempt,
    seed,
    winner: out.winner,
    winnerWeapon: out.winnerWeapon,
    seconds: Math.round(out.seconds * 100) / 100,
    excitement: scoreExcitement(out.sim.excitement, out.seconds)
  };
}

/**
 * Runs tries until the search finishes or `deadline()` says stop. Safe to
 * call again with the returned state: it picks up where it left off.
 */
export function advanceSearch(s: Search, salt: string, deadline: () => boolean): Search {
  while (!s.done && !deadline()) {
    const c = tryCandidate(s, salt, s.next);
    s.next += 1;
    if (c) {
      if (c.excitement.score >= DAILY.threshold && better(c, s.best)) s.best = c;
      if (better(c, s.fallback)) s.fallback = c;
    }
    if (s.next % DAILY.batch === 0) {
      if (s.best) s.done = s.best;
      else if (s.next >= DAILY.maxAttempts && s.fallback) s.done = s.fallback;
      else if (s.next >= DAILY.maxAttempts * 2) s.done = lastResort(s, salt);
    }
  }
  return s;
}

/**
 * Bounded final fallback. Tries at most 24 deterministic 15-minute fights.
 * Every accepted result is a real knockout, so the client replay agrees with
 * the server. If all attempts fail, generation reports an explicit error
 * rather than consuming an unbounded amount of CPU.
 */
function lastResort(s: Search, salt: string): Candidate {
  for (let offset = 0; offset < DAILY.lastResortAttempts; offset++) {
    const attempt = s.next + offset;
    const seed = candidateSeed(s.date, salt, attempt);
    const out = runFight({ left: s.matchup.left, right: s.matchup.right, seed, levels: s.levels }, 900);
    if (!out.winner || !out.winnerWeapon) continue;
    return {
      attempt,
      seed,
      winner: out.winner,
      winnerWeapon: out.winnerWeapon,
      seconds: Math.round(out.seconds * 100) / 100,
      excitement: scoreExcitement(out.sim.excitement, out.seconds)
    };
  }
  throw new Error(`Daily fight fallback exhausted ${DAILY.lastResortAttempts} bounded attempts for ${s.matchup.left} vs ${s.matchup.right}`);
}
