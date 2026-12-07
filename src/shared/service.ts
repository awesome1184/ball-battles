// The game rules that need a referee: coins, bets, payouts, the community
// armory and the daily fight. Storage-agnostic, so the Devvit server runs it
// on Redis and the standalone build runs the same code on localStorage.

import type {
  ArmoryDetail,
  Bet,
  BetRequest,
  BoardEntry,
  ChipRequest,
  ChipResponse,
  FightInfo,
  HistoryEntry,
  HistoryResponse,
  NextBook,
  Me,
  Payout,
  PoolInfo,
  PoolSlot,
  SplashResponse,
  StateResponse,
  WatchResponse
} from './api.ts';
import { advanceSearch, dailyMatchup, newSearch, type Search } from './engine/daily.ts';
import { addDays, fightNumber, isDateKey, msUntilNextDay, todayKey } from './engine/date.ts';
import type { Side } from './engine/sim.ts';
import {
  CHIP_IN,
  isStatId,
  isWeaponId,
  levelCost,
  reachMaxed,
  STATS,
  weapon,
  WEAPONS,
  type ArmoryLevels,
  type StatId,
  type StatLevels,
  type WeaponId
} from './engine/weapons.ts';
import type { Kv } from './kv.ts';

export type { Kv } from './kv.ts';

export type Env = {
  kv: Kv;
  now: () => number;
  user: { name: string | null };
  /** Random secret for the fight seeds; crypto on the server. */
  secret?: () => string;
};

export const ECONOMY = {
  startingCoins: 350,
  dailyCoins: 100,
  streakBonus: 10,
  streakCap: 30,
  minBet: 10,
  maxBet: 500,
  /** Odds = margin / share of wagered coins, clamped. */
  margin: 0.78,
  minOdds: 1.12,
  maxOdds: 2.65,
  /** Three typical 50-coin opening stakes are simulated on each side. */
  priorCoins: 150
};

const K = {
  salt: 'salt',
  search: (d: string) => `search:v2:${d}`,
  fight: (d: string) => `fight:v2:${d}`,
  pool: (d: string) => `pool:${d}`,
  bets: (d: string) => `bets:${d}`,
  watched: (d: string) => `watched:${d}`,
  claims: (d: string) => `claims:${d}`,
  settled: (d: string) => `settled:${d}`,
  payouts: (n: string) => `payouts:${n}`,
  user: (n: string) => `user:${n}`,
  myBets: (n: string) => `mybets:${n}`,
  armory: 'armory',
  backers: (w: WeaponId) => `backers:${w}`,
  purse: 'purse',
  posts: 'posts'
};

export class GameError extends Error {}

const fail = (message: string): never => {
  throw new GameError(message);
};

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

export function resolveDate(env: Env, date?: string | null): string {
  const today = todayKey(env.now());
  if (!date || !isDateKey(date) || date > today) return today;
  return date;
}

// ---------------------------------------------------------------------------
// Armory: one coin pool per weapon per stat, shared by everyone.
// ---------------------------------------------------------------------------

export function slotFor(total: number): PoolSlot {
  let level = 0;
  let left = Math.max(0, Math.floor(total));
  while (left >= levelCost(level) && level < 10_000) {
    left -= levelCost(level);
    level++;
  }
  return { total: Math.max(0, Math.floor(total)), level, progress: left, cost: levelCost(level) };
}

async function armoryTotals(kv: Kv): Promise<Record<string, number>> {
  const raw = await kv.hGetAll(K.armory);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) out[k] = Number(v) || 0;
  return out;
}

export async function armoryLevels(kv: Kv): Promise<ArmoryLevels> {
  const totals = await armoryTotals(kv);
  const out: ArmoryLevels = {};
  for (const w of WEAPONS) {
    const levels: StatLevels = {};
    for (const s of STATS) {
      const lv = slotFor(totals[`${w.id}:${s.id}`] ?? 0).level;
      if (lv > 0) levels[s.id] = lv;
    }
    out[w.id] = levels;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The daily fight
// ---------------------------------------------------------------------------

async function salt(env: Env): Promise<string> {
  const existing = await env.kv.get(K.salt);
  if (existing) return existing;
  const fresh = env.secret?.() ?? `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  await env.kv.set(K.salt, fresh, { nx: true });
  return (await env.kv.get(K.salt)) ?? fresh;
}

async function loadSearch(env: Env, date: string): Promise<Search> {
  const raw = await env.kv.get(K.search(date));
  if (raw) return JSON.parse(raw) as Search;
  // First touch of the day freezes the community levels for this fight.
  const fresh = newSearch(date, await armoryLevels(env.kv));
  await env.kv.set(K.search(date), JSON.stringify(fresh), { nx: true });
  const won = await env.kv.get(K.search(date));
  return won ? (JSON.parse(won) as Search) : fresh;
}

export async function getFight(env: Env, date: string): Promise<FightInfo | null> {
  const raw = await env.kv.get(K.fight(date));
  return raw ? (JSON.parse(raw) as FightInfo) : null;
}

/**
 * Finds (or keeps looking for) the day's fight. Every call does at most
 * `budgetMs` of work, so requests stay quick and the job can be resumed.
 */
export async function prepareFight(env: Env, date: string, budgetMs: number): Promise<FightInfo | { tried: number }> {
  const known = await getFight(env, date);
  if (known) return known;
  const search = await loadSearch(env, date);
  const stop = Date.now() + budgetMs;
  advanceSearch(search, await salt(env), () => Date.now() >= stop);
  if (!search.done) {
    await env.kv.set(K.search(date), JSON.stringify(search));
    return { tried: search.next };
  }
  const c = search.done;
  const fight: FightInfo = {
    date,
    seed: c.seed,
    left: search.matchup.left,
    right: search.matchup.right,
    levels: { left: search.levels.left ?? {}, right: search.levels.right ?? {} },
    winner: c.winner,
    winnerWeapon: c.winnerWeapon,
    seconds: c.seconds,
    excitement: c.excitement.score,
    report: c.report
  };
  await env.kv.set(K.fight(date), JSON.stringify(fight), { nx: true });
  await env.kv.set(K.search(date), JSON.stringify(search));
  return (await getFight(env, date)) ?? fight;
}

// ---------------------------------------------------------------------------
// Pools and odds
// ---------------------------------------------------------------------------

export function oddsFor(share: number): number {
  const raw = ECONOMY.margin / Math.max(0.0001, share);
  return Math.round(Math.max(ECONOMY.minOdds, Math.min(ECONOMY.maxOdds, raw)) * 100) / 100;
}

export async function poolInfo(kv: Kv, date: string): Promise<PoolInfo> {
  const h = await kv.hGetAll(K.pool(date));
  const backers = { left: Number(h.lb ?? 0), right: Number(h.rb ?? 0) };
  const coins = { left: Number(h.lc ?? 0), right: Number(h.rc ?? 0) };
  const prior = ECONOMY.priorCoins;
  const total = coins.left + coins.right + 2 * prior;
  const share = { left: (coins.left + prior) / total, right: (coins.right + prior) / total };
  return { backers, coins, share, odds: { left: oddsFor(share.left), right: oddsFor(share.right) } };
}

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------

type UserRow = {
  coins: number;
  streak: number;
  lastClaim: string;
  champion: WeaponId;
  picks: number;
  wins: number;
  best: number;
  watched: number;
  payout: Payout | null;
};

function needName(env: Env): string {
  return env.user.name ?? fail('Log in to play for coins.');
}

async function touchUser(env: Env, name: string): Promise<void> {
  await env.kv.hSetNX(K.user(name), 'coins', String(ECONOMY.startingCoins));
}

async function readUser(env: Env, name: string): Promise<UserRow> {
  await touchUser(env, name);
  const [h, ledger] = await Promise.all([env.kv.hGetAll(K.user(name)), env.kv.hGetAll(K.payouts(name))]);
  const records = Object.values(ledger).map((raw) => JSON.parse(raw) as Payout);
  return {
    coins: Number(h.coins ?? ECONOMY.startingCoins) + records.reduce((sum, record) => sum + record.payout, 0),
    streak: Number(h.streak ?? 0),
    lastClaim: h.lastClaim ?? '',
    champion: isWeaponId(h.champion) ? h.champion : 'sword',
    picks: Number(h.picks ?? 0) + records.length,
    wins: Number(h.wins ?? 0) + records.filter((record) => record.won).length,
    best: Math.max(Number(h.best ?? 0), ...records.map((record) => record.payout), 0),
    watched: Number(h.watched ?? 0),
    payout: h.payout ? (JSON.parse(h.payout) as Payout) : null
  };
}

async function coinBalance(env: Env, name: string): Promise<number> {
  const [user, payouts] = await Promise.all([env.kv.hGetAll(K.user(name)), env.kv.hGetAll(K.payouts(name))]);
  const credits = Object.values(payouts).reduce((sum, raw) => sum + (JSON.parse(raw) as Payout).payout, 0);
  return Number(user.coins ?? ECONOMY.startingCoins) + credits;
}

async function addCoins(env: Env, name: string, by: number): Promise<number> {
  await env.kv.hIncrBy(K.user(name), 'coins', by);
  const coins = await coinBalance(env, name);
  await env.kv.zAdd(K.purse, name, coins);
  return coins;
}

/** Takes coins only if the player has them. */
async function spend(env: Env, name: string, amount: number): Promise<number> {
  const balance = await coinBalance(env, name);
  if (balance < amount) fail('Not enough coins.');
  await env.kv.hIncrBy(K.user(name), 'coins', -amount);
  const left = balance - amount;
  await env.kv.zAdd(K.purse, name, left);
  return left;
}

function claimReward(streak: number): number {
  return ECONOMY.dailyCoins + Math.max(0, Math.min(ECONOMY.streakCap, streak) - 1) * ECONOMY.streakBonus;
}

function nextStreak(u: UserRow, today: string): number {
  return u.lastClaim === addDays(today, -1) ? Math.min(ECONOMY.streakCap, u.streak + 1) : 1;
}

type StoredBet = Bet & { left: WeaponId; right: WeaponId; paid?: number; winner?: WeaponId };

/**
 * Pays out every bet whose fight is over for this player: past days, and
 * today's once they've watched it.
 */
async function settle(env: Env, name: string, today: string): Promise<void> {
  const mine = await env.kv.hGetAll(K.myBets(name));
  const seenToday = await hasWatched(env, name, today);
  const due = Object.entries(mine)
    .filter(([date, raw]) => (date < today || (date === today && seenToday)) && (JSON.parse(raw) as StoredBet).paid === undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  if (!due.length) return;
  const paid: Payout[] = [];
  for (const [date, raw] of due) {
    const fight = await prepareFight(env, date, 8000);
    if (!('seed' in fight)) continue;
    const bet = JSON.parse(raw) as StoredBet;
    const won = bet.side === fight.winner;
    const payout = won ? Math.floor(bet.amount * bet.odds) : 0;
    const record: Payout = {
      date,
      pick: bet.side === 'left' ? bet.left : bet.right,
      winner: fight.winnerWeapon,
      won,
      wager: bet.amount,
      odds: bet.odds,
      payout,
      others: 0,
      othersPaid: 0
    };
    // The payout ledger is the source of truth. hSetNX makes each dated
    // credit unique; balances are derived from the ledger, so a crash before
    // the ticket is marked paid can safely resume without paying twice.
    await env.kv.hSetNX(K.payouts(name), date, JSON.stringify(record));
    const stored = await env.kv.hGet(K.payouts(name), date);
    const settled = stored ? (JSON.parse(stored) as Payout) : record;
    await env.kv.hSet(K.myBets(name), { [date]: JSON.stringify({ ...bet, paid: settled.payout, winner: settled.winner }) });
    await env.kv.hSet(K.user(name), { payout: JSON.stringify(settled) });
    const coins = await coinBalance(env, name);
    await env.kv.zAdd(K.purse, name, coins);
    paid.push(settled);
  }
  const last = paid.at(-1);
  if (last) {
    const earlier = paid.slice(0, -1);
    last.others = earlier.length;
    last.othersPaid = earlier.reduce((sum, p) => sum + p.payout, 0);
    await env.kv.hSet(K.user(name), { payout: JSON.stringify(last) });
  }
}

async function board(env: Env): Promise<BoardEntry[]> {
  const top = await env.kv.zRange(K.purse, 0, 9, true);
  return top.map((e, i) => ({ name: e.member, coins: e.score, rank: i + 1 }));
}

async function meFor(env: Env, name: string, today: string): Promise<Me> {
  const u = await readUser(env, name);
  const claimed = u.lastClaim === today;
  return {
    name,
    coins: u.coins,
    streak: u.streak,
    claimedToday: claimed,
    nextClaim: claimReward(claimed ? Math.min(ECONOMY.streakCap, u.streak + 1) : nextStreak(u, today)),
    champion: u.champion,
    picks: u.picks,
    wins: u.wins,
    bestPayout: u.best,
    watched: u.watched,
    payout: u.payout
  };
}

async function myBet(env: Env, name: string | null, date: string): Promise<Bet | null> {
  if (!name) return null;
  const raw = await env.kv.hGet(K.bets(date), name);
  return raw ? (JSON.parse(raw) as Bet) : null;
}

async function hasWatched(env: Env, name: string | null, date: string): Promise<boolean> {
  if (!name) return false;
  return !!(await env.kv.hGet(K.watched(date), name));
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

export async function getState(env: Env, requested?: string | null): Promise<StateResponse> {
  const today = todayKey(env.now());
  const date = resolveDate(env, requested);
  const name = env.user.name;
  if (name) await settle(env, name, today);
  const matchup = dailyMatchup(date);
  // Kick the search along; most days it finishes inside this call.
  const prepared = await prepareFight(env, date, 2500);
  const ready = 'seed' in prepared;
  const search = ready ? null : await loadSearch(env, date);
  const watched = await hasWatched(env, name, date);
  const past = date < today;
  const [pool, bet, me, armory, top] = await Promise.all([
    poolInfo(env.kv, date),
    myBet(env, name, date),
    name ? meFor(env, name, today) : Promise.resolve(null),
    armoryLevels(env.kv),
    board(env)
  ]);
  return {
    type: 'state',
    date,
    today,
    number: fightNumber(date),
    left: matchup.left,
    right: matchup.right,
    levels: ready
      ? (prepared as FightInfo).levels
      : { left: search?.levels.left ?? {}, right: search?.levels.right ?? {} },
    pool,
    ready,
    bet,
    watched,
    fight: ready && (watched || past) ? (prepared as FightInfo) : null,
    me,
    armory,
    board: top,
    msToNext: msUntilNextDay(env.now()),
    next: date === today ? await nextBook(env, name, today, watched) : null
  };
}

/** The book on tomorrow's fight, which opens once today's has been watched. */
async function nextBook(env: Env, name: string | null, today: string, watched: boolean): Promise<NextBook> {
  const date = addDays(today, 1);
  const m = dailyMatchup(date);
  const [pool, bet] = await Promise.all([poolInfo(env.kv, date), myBet(env, name, date)]);
  return { date, number: fightNumber(date), left: m.left, right: m.right, pool, bet, open: !!name && watched && !bet };
}

export async function getSplash(env: Env, requested?: string | null): Promise<SplashResponse> {
  const today = todayKey(env.now());
  const date = resolveDate(env, requested);
  const name = env.user.name;
  const matchup = dailyMatchup(date);
  const [pool, bet, watched] = await Promise.all([poolInfo(env.kv, date), myBet(env, name, date), hasWatched(env, name, date)]);
  let coins: number | null = null;
  let payoutWaiting = false;
  if (name) {
    coins = await coinBalance(env, name);
    const mine = await env.kv.hGetAll(K.myBets(name));
    payoutWaiting = Object.entries(mine).some(([d, raw]) => d < today && (JSON.parse(raw) as StoredBet).paid === undefined);
  }
  const next = date === today ? await nextBook(env, name, today, watched) : null;
  return { type: 'splash', date, today, number: fightNumber(date), left: matchup.left, right: matchup.right, pool, bet, watched, coins, payoutWaiting, next };
}
export async function placeBet(env: Env, req: BetRequest): Promise<StateResponse> {
  const name = needName(env);
  const today = todayKey(env.now());
  // Bets are always on tomorrow's fight, and open once you've seen today's.
  const date = addDays(today, 1);
  if (req.side !== 'left' && req.side !== 'right') fail('Pick a side.');
  const amount = Math.floor(Number(req.amount));
  if (!Number.isFinite(amount) || amount < ECONOMY.minBet) fail(`The smallest bet is ${ECONOMY.minBet}.`);
  if (amount > ECONOMY.maxBet) fail(`The biggest bet is ${ECONOMY.maxBet}.`);
  if (!(await hasWatched(env, name, today))) fail('Watch today’s fight first. The book on tomorrow’s opens after.');
  if (await myBet(env, name, date)) fail('You’ve already bet on tomorrow’s fight.');
  await touchUser(env, name);
  await spend(env, name, amount);
  const pool = await poolInfo(env.kv, date);
  const bet: Bet = { side: req.side, amount, odds: pool.odds[req.side], at: env.now() };
  if ((await env.kv.hSetNX(K.bets(date), name, JSON.stringify(bet))) === 0) {
    await addCoins(env, name, amount);
    fail('You’ve already bet on tomorrow’s fight.');
  }
  const m = dailyMatchup(date);
  await env.kv.hSet(K.myBets(name), { [date]: JSON.stringify({ ...bet, left: m.left, right: m.right }) });
  const s = req.side === 'left' ? 'l' : 'r';
  await env.kv.hIncrBy(K.pool(date), `${s}b`, 1);
  await env.kv.hIncrBy(K.pool(date), `${s}c`, amount);
  return getState(env, today);
}

export async function watch(env: Env, requested?: string | null): Promise<WatchResponse> {
  const date = resolveDate(env, requested);
  const prepared = await prepareFight(env, date, 6000);
  if (!('seed' in prepared)) return { type: 'watch', status: 'preparing', tried: prepared.tried };
  const name = env.user.name;
  if (name && (await env.kv.hSetNX(K.watched(date), name, '1')) === 1) {
    await touchUser(env, name);
    await env.kv.hIncrBy(K.user(name), 'watched', 1);
  }
  return { type: 'watch', status: 'ready', fight: prepared };
}

export async function claim(env: Env): Promise<StateResponse> {
  const name = needName(env);
  const today = todayKey(env.now());
  const u = await readUser(env, name);
  if (u.lastClaim === today || (await env.kv.hSetNX(K.claims(today), name, '1')) === 0) fail('Already collected today.');
  const streak = nextStreak(u, today);
  await env.kv.hSet(K.user(name), { streak: String(streak), lastClaim: today });
  await addCoins(env, name, claimReward(streak));
  return getState(env, today);
}

export async function chipIn(env: Env, req: ChipRequest): Promise<ChipResponse> {
  const name = needName(env);
  if (!isWeaponId(req.weapon) || !isStatId(req.stat)) fail('Unknown upgrade.');
  const w = weapon(req.weapon);
  const def = STATS.find((s) => s.id === req.stat)!;
  if (!def.available(w)) fail(`${w.name} doesn’t use ${def.name.toLowerCase()}.`);
  const levels = (await armoryLevels(env.kv))[w.id];
  if (req.stat === 'weaponSize' && reachMaxed(w, levels)) fail(`${w.name} is already as long as it gets.`);
  await touchUser(env, name);
  const coins = await spend(env, name, CHIP_IN);
  const field = `${w.id}:${req.stat}`;
  const before = slotFor(Number((await env.kv.hGet(K.armory, field)) ?? 0)).level;
  const total = await env.kv.hIncrBy(K.armory, field, CHIP_IN);
  await env.kv.zIncrBy(K.backers(w.id), name, CHIP_IN);
  const slot = slotFor(total);
  return { type: 'chip', coins, slot, leveled: slot.level > before };
}

export async function armoryDetail(env: Env, id: string): Promise<ArmoryDetail> {
  if (!isWeaponId(id)) fail('Unknown weapon.');
  const w = id as WeaponId;
  const totals = await armoryTotals(env.kv);
  const pools: ArmoryDetail['pools'] = {};
  for (const s of STATS) pools[s.id as StatId] = slotFor(totals[`${w}:${s.id}`] ?? 0);
  const top = await env.kv.zRange(K.backers(w), 0, 4, true);
  return { type: 'armory', weapon: w, pools, backers: top.map((e) => ({ name: e.member, coins: e.score })) };
}

export async function setChampion(env: Env, id: string): Promise<{ ok: true }> {
  const name = needName(env);
  if (!isWeaponId(id)) fail('Unknown weapon.');
  await touchUser(env, name);
  await env.kv.hSet(K.user(name), { champion: id });
  return { ok: true };
}

export async function dismissPayout(env: Env): Promise<{ ok: true }> {
  const name = needName(env);
  await env.kv.hSet(K.user(name), { payout: '' });
  return { ok: true };
}

export async function getHistory(env: Env): Promise<HistoryResponse> {
  const name = needName(env);
  const today = todayKey(env.now());
  const mine = await env.kv.hGetAll(K.myBets(name));
  const entries: HistoryEntry[] = [];
  for (const [date, raw] of Object.entries(mine)) {
    const b = JSON.parse(raw) as StoredBet;
    entries.push({
      date,
      left: b.left,
      right: b.right,
      pick: b.side,
      amount: b.amount,
      odds: b.odds,
      winner: b.winner ?? null,
      paid: b.paid ?? null
    });
  }
  entries.sort((a, b) => (a.date < b.date ? 1 : -1));
  return { type: 'history', entries: entries.filter((e) => e.date <= addDays(today, 1)).slice(0, 30) };
}

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------

export async function postFor(kv: Kv, date: string): Promise<string | null> {
  return (await kv.hGet(K.posts, date)) ?? null;
}

export async function recordPost(kv: Kv, date: string, postId: string): Promise<void> {
  await kv.hSet(K.posts, { [date]: postId });
}

export function postTitle(date: string): string {
  const m = dailyMatchup(date);
  return `Ball Battles #${fightNumber(date)}: ${weapon(m.left).name} vs ${weapon(m.right).name}`;
}

const pct = (n: number): string => `${Math.round(n * 100)}%`;

/** A short comment for the new post about how yesterday went. */
export async function recapText(env: Env, date: string): Promise<string | null> {
  const fight = await getFight(env, date);
  if (!fight) return null;
  const pool = await poolInfo(env.kv, date);
  const winner = weapon(fight.winnerWeapon).name;
  const loser = weapon(fight.winner === 'left' ? fight.right : fight.left).name;
  const total = pool.backers.left + pool.backers.right;
  const lines = [`Yesterday ${winner} beat ${loser} in ${Math.round(fight.seconds)} seconds.`];
  if (total > 0) {
    const side: Side = fight.winner;
    const share = pool.backers[side] / total;
    lines.push(
      total === 1
        ? `One person bet, on ${pool.backers[side] ? winner : loser}.`
        : `${total} people bet and ${pct(share)} of them had ${winner}.`
    );
    const bets = await env.kv.hGetAll(K.bets(date));
    let top: { name: string; paid: number } | null = null;
    for (const [n, raw] of Object.entries(bets)) {
      const b = JSON.parse(raw) as Bet;
      const paid = b.side === side ? Math.floor(b.amount * b.odds) : 0;
      if (paid > (top?.paid ?? 0)) top = { name: n, paid };
    }
    if (top) lines.push(`Biggest payout: u/${top.name}, ${top.paid} coins.`);
  }
  return lines.join(' ');
}
