// The eleven fighters and every number that tunes them.

export type WeaponId =
  | 'sword'
  | 'dagger'
  | 'spear'
  | 'axe'
  | 'hammer'
  | 'scythe'
  | 'chakram'
  | 'trident'
  | 'bow'
  | 'lance'
  | 'duplicator';

export type Weapon = {
  id: WeaponId;
  name: string;
  short: string;
  /** Weapon art / effect colour. */
  color: string;
  /** Ball fill. */
  ball: string;
  blurb: string;
  /** One line about how it grows, shown under the arena and in the armory. */
  grows: string;
  width: number;
  spin: number;
  hitDelay: number;
  projectile?: boolean;
  duplicator?: boolean;
};

export const STARTING_HP = 100;
/** 1/7.6 of the arena width, as measured in Earclacks' videos (docs/earclacks). */
export const BALL_RADIUS = 22;

export const WEAPONS: readonly Weapon[] = [
  {
    id: 'sword',
    name: 'Sword',
    short: 'SWD',
    color: '#e99b62',
    ball: '#e65368',
    blurb: 'Shortest blade in the arena. Every hit that lands makes the next one hurt 1 more.',
    grows: '+1 damage a hit',
    width: 14,
    spin: 2.2,
    hitDelay: 0.68
  },
  {
    id: 'dagger',
    name: 'Dagger',
    short: 'DAG',
    color: '#71b9e9',
    ball: '#26d83f',
    blurb: 'Spins 8% faster after every hit, and it compounds. Give it a minute and it’s a blur.',
    grows: 'spin +8% a hit',
    width: 10,
    spin: 5.15,
    hitDelay: 0.52
  },
  {
    id: 'spear',
    name: 'Spear',
    short: 'SPR',
    color: '#83c49c',
    ball: '#4269e8',
    blurb: 'Starts stubby. Each hit adds 1.4px of reach and half a point of damage, with no limit.',
    grows: '+1.4px reach, +0.5 damage a hit',
    width: 14,
    spin: 2.35,
    hitDelay: 0.74
  },
  {
    id: 'axe',
    name: 'Axe',
    short: 'AXE',
    color: '#d78e72',
    ball: '#a95535',
    blurb: 'Mostly 1-damage chops. Crits start at 3% for 3 damage and get likelier and nastier every hit.',
    grows: '+1% crit chance, +0.5 crit damage a hit',
    width: 22,
    spin: 2.65,
    hitDelay: 0.76
  },
  {
    id: 'hammer',
    name: 'Hammer',
    short: 'HAM',
    color: '#bea0e8',
    ball: '#d92c9c',
    blurb: 'Winds up from a crawl. Its spin speed is its damage, it resets after every hit, and nothing parries it.',
    grows: '+0.5 top speed a hit',
    width: 25,
    spin: 1,
    hitDelay: 0.94
  },
  {
    id: 'scythe',
    name: 'Scythe',
    short: 'SCY',
    color: '#a1d17a',
    ball: '#77bd55',
    blurb: 'Every hit leaves another layer of poison that never wears off.',
    grows: '+0.09 poison a second, per hit',
    width: 18,
    spin: 3.05,
    hitDelay: 0.68
  },
  {
    id: 'chakram',
    name: 'Chakram',
    short: 'CHK',
    color: '#e4c36c',
    ball: '#e4bd42',
    blurb: 'A spinning ring. Each hit makes it 4.75% faster and a little sharper.',
    grows: 'spin +4.75%, +0.05 damage a hit',
    width: 18,
    spin: 4.45,
    hitDelay: 0.46
  },
  {
    id: 'trident',
    name: 'Trident',
    short: 'TRI',
    color: '#73c9c5',
    ball: '#37b9bf',
    blurb: 'Drags anything nearby into a whirlpool at its tip. The pull gets stronger every hit.',
    grows: '+0.5 damage, +20 pull a hit',
    width: 20,
    spin: 2.85,
    hitDelay: 0.64
  },
  {
    id: 'bow',
    name: 'Bow',
    short: 'BOW',
    color: '#d6a6ed',
    ball: '#b8b8c9',
    blurb: 'Shoots three-arrow volleys. Every arrow that lands adds one to the next volley, forever.',
    grows: '+1 arrow a hit',
    width: 7,
    spin: 0.7,
    hitDelay: 1.65,
    projectile: true
  },
  {
    id: 'lance',
    name: 'Lance',
    short: 'LNC',
    color: '#edd04d',
    ball: '#f1d761',
    blurb: 'Charges wherever it happens to be pointing and can’t be hurt until the charge hits a wall.',
    grows: '+2 charge damage a hit',
    width: 13,
    spin: 2.4,
    hitDelay: 0.78
  },
  {
    id: 'duplicator',
    name: 'Duplicator',
    short: 'DUP',
    color: '#d92bbd',
    ball: '#e900d1',
    blurb: 'No weapon at all. Every sixth hit its team lands spawns a full-health clone. Pop the original and they all go.',
    grows: 'a clone every 6 team hits',
    width: 0,
    spin: 0,
    hitDelay: 0.68,
    duplicator: true
  }
];

export const WEAPON_IDS = WEAPONS.map((w) => w.id);

export function weapon(id: string): Weapon {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0]!;
}

export function isWeaponId(id: unknown): id is WeaponId {
  return typeof id === 'string' && WEAPONS.some((w) => w.id === id);
}

// Measured from Earclacks' videos and scaled to this 336px arena; see
// docs/earclacks/MEASUREMENTS.md.
export const RULES = {
  /** Sword spins 1.27 rev/s (8 rad/s) in the videos; every weapon keeps its ratio to Sword. */
  spinMultiplier: 8 / 2.2,
  overtimeStart: 40,
  /** ≈ 2.1 arena widths/s². */
  gravity: 720,
  /** Spin cap for everything except Dagger, and Hammer's damage cap. */
  maxSpin: 32,
  /** Dagger has no cap in the videos; this one only keeps the maths sane. */
  daggerMaxSpin: 640,
  /** Every hit and parry freezes the whole fight for 6 frames at 30 fps. */
  hitFreeze: 0.2
};

/** Earclacks' sword tip sits ~2.2 ball radii from the centre; most weapons here reach a little further. */
export const WEAPON_BASE_LENGTH = 34;
export const WEAPON_MAX_LENGTH = 60;

// Each weapon's `cooldown` (Bow: arrow damage, Duplicator: `every`) was set by
// tools/tune.ts so every weapon wins 40-60% at base stats.
export const BALANCE = {
  sword: { damage: 1, damagePerHit: 1, cooldown: 2.149 },
  // Earclacks' current Dagger: +3.8 attack speed a hit, each gain 2% smaller than the last, capped at 200.
  dagger: { damage: 1.12, cooldown: 0.219, startAttackSpeed: 10, attackSpeedPerHit: 3.8, perHitDecay: 0.98, maxAttackSpeed: 200, radPerAttackSpeed: 0.8 },
  spear: { cooldown: 0.445, reachPerHit: 0.1, damagePerHit: 0.5 },
  axe: { critChancePerHit: 1, critDamagePerHit: 0.5, cooldown: 0.133 },
  hammer: { cooldown: 0.68, spinGrowth: 0.5, width: 0.82, windupRate: 2, startMax: 2 },
  scythe: { cooldown: 1.168, poison: 0.09 },
  chakram: { cooldown: 0.586, spinGrowth: 0.0475, damagePerHit: 0.05 },
  trident: { cooldown: 2.093, damagePerHit: 0.5, pullPowerPerHit: 10, startingPullPower: 200, radius: 165 },
  bow: { damage: 3.194, cooldown: 0.9, arrowSpeed: 500, startingArrows: 3, volleyEvery: 1, guardSlack: 1 },
  lance: { cooldown: 0.646, chargeDamagePerHit: 2, chargeStartSpeed: 16, chargeAcceleration: 420, chargeMaxSpeed: 440, chargeInterval: 2.5 },
  // Every `every` seconds each living ball copies itself, up to `cap` balls (Earclacks: every 5-10 s).
  duplicator: { cloneDamage: 1, screenPadding: 15, cap: 8, every: 14.157 }
} as const;

type BalanceEntry = { damage?: number; cooldown?: number; width?: number };

export function balanceOf(id: WeaponId): BalanceEntry {
  return BALANCE[id] as BalanceEntry;
}

export function baseWeaponReach(w: Weapon): number {
  if (w.duplicator) return 25;
  if (w.id === 'spear') return 14;
  if (w.id === 'sword') return 26;
  return WEAPON_BASE_LENGTH;
}

export function baseWeaponWidth(w: Weapon): number {
  if (w.duplicator) return 0;
  return Math.max(8, Math.min(13, w.width * 0.6)) * (balanceOf(w.id).width ?? 1);
}

// ---------------------------------------------------------------------------
// Community upgrades. Each weapon has one coin pool per stat, shared by every
// player in the subreddit. Pools level up on a square curve.
// ---------------------------------------------------------------------------

export type StatId = 'baseDamage' | 'scaling' | 'weaponSize' | 'projectileRate' | 'delay' | 'spinSpeed';

export type StatDef = {
  id: StatId;
  name: string;
  desc: string;
  /** Bonus added by level 1. Level n adds n times this. */
  baseGain: number;
  available: (w: Weapon) => boolean;
};

export const STATS: readonly StatDef[] = [
  { id: 'baseDamage', name: 'Damage', desc: 'Every hit lands harder.', baseGain: 0.02, available: () => true },
  { id: 'scaling', name: 'Growth', desc: 'Its per-hit bonus grows faster.', baseGain: 0.01, available: () => true },
  {
    id: 'weaponSize',
    name: 'Reach',
    desc: `Longer weapon, up to ${WEAPON_MAX_LENGTH}px.`,
    baseGain: 0.02,
    available: (w) => !w.duplicator
  },
  { id: 'projectileRate', name: 'Reload', desc: 'Less time between volleys.', baseGain: 0.01, available: (w) => !!w.projectile },
  { id: 'delay', name: 'Recovery', desc: 'Less time between hits.', baseGain: 0.01, available: () => true },
  { id: 'spinSpeed', name: 'Spin', desc: 'Rotates faster.', baseGain: 0.02, available: () => true }
];

export const STAT_IDS = STATS.map((s) => s.id);
export const CHIP_IN = 50;

export type StatLevels = Partial<Record<StatId, number>>;
export type ArmoryLevels = Partial<Record<WeaponId, StatLevels>>;

export function isStatId(id: unknown): id is StatId {
  return typeof id === 'string' && (STAT_IDS as string[]).includes(id);
}

/** Coins needed to go from `level` to `level + 1`. */
export function levelCost(level: number): number {
  return CHIP_IN * (level + 1) * (level + 1);
}

/** Total bonus from a pool at `level`: baseGain * (1 + 2 + ... + level). */
export function statBonus(stat: StatId, level: number): number {
  const def = STATS.find((s) => s.id === stat);
  return def ? (def.baseGain * level * (level + 1)) / 2 : 0;
}

export function reachScale(w: Weapon, levels: StatLevels | undefined): number {
  const base = baseWeaponReach(w);
  return Math.max(1, Math.min(WEAPON_MAX_LENGTH / base, 1 + statBonus('weaponSize', levels?.weaponSize ?? 0)));
}

export function reachMaxed(w: Weapon, levels: StatLevels | undefined): boolean {
  return baseWeaponReach(w) * reachScale(w, levels) >= WEAPON_MAX_LENGTH - 0.001;
}
