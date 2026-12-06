// Picking the day's fight. The matchup comes from the date alone. The fight
// is the most exciting knockout out of up to two thousand seeded tries, and the
// seeds mix in a per-install secret so nobody can run the search at home and
// learn the winner before betting.

import { scoreExcitement, type ExcitementScore } from './excitement.ts';
import type { FightReport } from '../api.ts';
import { hashString, mulberry32 } from './rng.ts';
import { runFight, type Side } from './sim.ts';
import { WEAPONS, type ArmoryLevels, type WeaponId } from './weapons.ts';

export const DAILY = {
  /** A try only counts if someone is knocked out inside this. */
  maxSeconds: 50,
  threshold: 2,
  batch: 500,
  maxAttempts: 2000,
  lastResortAttempts: 24
};

export type Matchup = { left: WeaponId; right: WeaponId };

// A daily fight must be watchable without overtime. Qualification uses a
// fixed seed panel and base stats, so every server chooses the same eligible
// pool. The actual daily winner still comes from the per-install secret below.
const MATCHUP_QUALIFICATION_SEEDS = [
  0x13579bdf, 0x2468ace0, 0x1f123bb5, 0x5eed1234,
  0x6d2b79f5, 0x9e3779b9, 0xc001d00d, 0x7f4a7c15
] as const;
const qualifiedMatchups = new Map<string, boolean>();

function matchupKey(left: WeaponId, right: WeaponId): string {
  return [left, right].sort().join(':');
}

function isQuickMatchup(left: WeaponId, right: WeaponId): boolean {
  const key = matchupKey(left, right);
  const cached = qualifiedMatchups.get(key);
  if (cached !== undefined) return cached;
  const required = 1;
  let knockouts = 0;
  for (let index = 0; index < MATCHUP_QUALIFICATION_SEEDS.length; index++) {
    const result = runFight({
      left,
      right,
      seed: MATCHUP_QUALIFICATION_SEEDS[index]!
    }, DAILY.maxSeconds);
    if (!result.timedOut && result.winner && result.winnerWeapon) knockouts++;
    if (knockouts >= required) break;
    if (knockouts + MATCHUP_QUALIFICATION_SEEDS.length - index - 1 < required) break;
  }
  const eligible = knockouts >= required;
  qualifiedMatchups.set(key, eligible);
  return eligible;
}

export function dailyMatchup(date: string): Matchup {
  const rng = mulberry32(hashString(`ball-battles-${date}`));
  const pairs: Matchup[] = [];
  for (let i = 0; i < WEAPONS.length; i++) {
    for (let j = i + 1; j < WEAPONS.length; j++) {
      pairs.push({ left: WEAPONS[i]!.id, right: WEAPONS[j]!.id });
    }
  }
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j]!, pairs[i]!];
  }
  const eligible = pairs.filter((pair) => isQuickMatchup(pair.left, pair.right));
  if (!eligible.length) {
    throw new Error(`No weapon matchup passed the ${DAILY.maxSeconds}-second knockout qualification.`);
  }
  return eligible[Math.floor(rng() * eligible.length)]!;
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
  report: FightReport;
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
  const excitement = scoreExcitement(out.sim.excitement, out.seconds);
  const hottest = out.sim.excitement.windows.reduce(
    (best, window) => (window.left + window.right > best.left + best.right ? window : best),
    { left: 0, right: 0 }
  );
  const winnerHp = out.sim.teams[out.winner].reduce((sum, fighter) => sum + Math.max(0, fighter.hp), 0);
  return {
    attempt,
    seed,
    winner: out.winner,
    winnerWeapon: out.winnerWeapon,
    seconds: Math.round(out.seconds * 100) / 100,
    excitement,
    report: {
      damage: excitement.damage,
      hottestWindow: { left: Math.round(hottest.left * 10) / 10, right: Math.round(hottest.right * 10) / 10 },
      hits: out.sim.excitement.events.hit ?? 0,
      parries: out.sim.excitement.events.parry ?? 0,
      clashes: out.sim.excitement.events.clash ?? 0,
      winnerHp: Math.round(winnerHp * 10) / 10
    }
  };
}

/**
 * Runs tries until the search finishes or `deadline()` says stop. Safe to
 * call again with the returned state: it picks up where it left off.
 */
export function advanceSearch(s: Search, salt: string, deadline: () => boolean): Search {
  while (!s.done && !deadline()) {
    if (s.next >= DAILY.maxAttempts * 2) {
      const c = tryRescueCandidate(s, salt, s.next);
      s.next += 1;
      if (c) s.done = c;
      else if (s.next >= DAILY.maxAttempts * 2 + DAILY.lastResortAttempts) {
        throw new Error(`Daily fight fallback exhausted ${DAILY.lastResortAttempts} bounded attempts for ${s.matchup.left} vs ${s.matchup.right}`);
      }
      continue;
    }
    const c = tryCandidate(s, salt, s.next);
    s.next += 1;
    if (c) {
      if (c.excitement.score >= DAILY.threshold && better(c, s.best)) s.best = c;
      if (better(c, s.fallback)) s.fallback = c;
    }
    if (s.next % DAILY.batch === 0) {
      if (s.best) s.done = s.best;
      else if (s.next >= DAILY.maxAttempts && s.fallback) s.done = s.fallback;
    }
  }
  return s;
}

/**
 * One bounded rescue attempt. Called inside advanceSearch's deadline-aware
 * loop, so attempts are persisted and resumed instead of running in one
 * uninterruptible fallback loop.
 */
function tryRescueCandidate(s: Search, salt: string, attempt: number): Candidate | null {
  const seed = candidateSeed(s.date, salt, attempt);
  const out = runFight({ left: s.matchup.left, right: s.matchup.right, seed, levels: s.levels }, DAILY.maxSeconds);
  if (!out.winner || !out.winnerWeapon) return null;
  const excitement = scoreExcitement(out.sim.excitement, out.seconds);
  const hottest = out.sim.excitement.windows.reduce(
    (best, window) => (window.left + window.right > best.left + best.right ? window : best),
    { left: 0, right: 0 }
  );
  const winnerHp = out.sim.teams[out.winner].reduce((sum, fighter) => sum + Math.max(0, fighter.hp), 0);
  return {
    attempt,
    seed,
    winner: out.winner,
    winnerWeapon: out.winnerWeapon,
    seconds: Math.round(out.seconds * 100) / 100,
    excitement,
    report: {
      damage: excitement.damage,
      hottestWindow: { left: Math.round(hottest.left * 10) / 10, right: Math.round(hottest.right * 10) / 10 },
      hits: out.sim.excitement.events.hit ?? 0,
      parries: out.sim.excitement.events.parry ?? 0,
      clashes: out.sim.excitement.events.clash ?? 0,
      winnerHp: Math.round(winnerHp * 10) / 10
    }
  };
}
