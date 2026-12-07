// What the server and the client say to each other.

import type { Side } from './engine/sim.ts';
import type { ArmoryLevels, StatId, StatLevels, WeaponId } from './engine/weapons.ts';

export type PoolInfo = {
  /** Number of players backing each side. */
  backers: { left: number; right: number };
  coins: { left: number; right: number };
  /** Share of wagered coins, 0..1, smoothed with a small starting pool. */
  share: { left: number; right: number };
  /** What a winning bet placed now would pay, per coin staked. */
  odds: { left: number; right: number };
};

export type Bet = { side: Side; amount: number; odds: number; at: number };

export type FightReport = {
  damage: { left: number; right: number };
  hottestWindow: { left: number; right: number };
  hits: number;
  parries: number;
  clashes: number;
  winnerHp: number;
};

export type FightInfo = {
  date: string;
  seed: number;
  left: WeaponId;
  right: WeaponId;
  levels: { left: StatLevels; right: StatLevels };
  winner: Side;
  winnerWeapon: WeaponId;
  seconds: number;
  excitement: number;
  report?: FightReport;
};

export type Payout = {
  date: string;
  pick: WeaponId;
  winner: WeaponId;
  won: boolean;
  wager: number;
  odds: number;
  payout: number;
  /** More than one bet settled at once: total coins paid across them. */
  others: number;
  othersPaid: number;
};

export type Me = {
  name: string;
  coins: number;
  streak: number;
  claimedToday: boolean;
  nextClaim: number;
  champion: WeaponId;
  picks: number;
  wins: number;
  bestPayout: number;
  watched: number;
  payout: Payout | null;
};

export type HistoryEntry = {
  date: string;
  left: WeaponId;
  right: WeaponId;
  pick: Side | null;
  amount: number;
  odds: number;
  winner: WeaponId | null;
  paid: number | null;
};

export type BoardEntry = { name: string; coins: number; rank: number };

export type StateResponse = {
  type: 'state';
  date: string;
  today: string;
  number: number;
  left: WeaponId;
  right: WeaponId;
  /** Today's frozen upgrade levels for the two fighters. */
  levels: { left: StatLevels; right: StatLevels };
  pool: PoolInfo;
  ready: boolean;
  /** This player's ticket on this fight, bought the day before. */
  bet: Bet | null;
  watched: boolean;
  /** Only once the player has watched (or for past days). */
  fight: FightInfo | null;
  me: Me | null;
  armory: ArmoryLevels;
  board: BoardEntry[];
  msToNext: number;
  /** Tomorrow's book. Only on today's page; it opens once you've watched today's fight. */
  next: NextBook | null;
};

export type NextBook = {
  date: string;
  number: number;
  left: WeaponId;
  right: WeaponId;
  pool: PoolInfo;
  bet: Bet | null;
  /** Watched today's fight, logged in, no bet yet, before midnight UTC. */
  open: boolean;
};

export type SplashResponse = {
  type: 'splash';
  date: string;
  today: string;
  number: number;
  left: WeaponId;
  right: WeaponId;
  pool: PoolInfo;
  bet: Bet | null;
  watched: boolean;
  coins: number | null;
  payoutWaiting: boolean;
  next: NextBook | null;
};

export type BetRequest = { side: Side; amount: number };
export type ChipRequest = { weapon: WeaponId; stat: StatId };

export type PoolSlot = { total: number; level: number; progress: number; cost: number };
export type ArmoryDetail = {
  type: 'armory';
  weapon: WeaponId;
  pools: Partial<Record<StatId, PoolSlot>>;
  backers: { name: string; coins: number }[];
};

export type ChipResponse = {
  type: 'chip';
  coins: number;
  slot: PoolSlot;
  leveled: boolean;
};

export type WatchResponse = { type: 'watch'; status: 'ready'; fight: FightInfo } | { type: 'watch'; status: 'preparing'; tried: number };

export type HistoryResponse = { type: 'history'; entries: HistoryEntry[] };

export type ErrorResponse = { status: 'error'; message: string };
