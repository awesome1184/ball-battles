// The fight itself. Pure and deterministic: the same seed and the same levels
// give the same fight on the server, in Chrome and in the iOS app. Nothing in
// here touches the DOM, sound or Math.random; the renderer reads `events`.

import { dcos, dhypot, dsin, TAU } from './dmath.ts';
import { mulberry32, type Rng } from './rng.ts';
import {
  BALANCE,
  BALL_RADIUS,
  balanceOf,
  baseWeaponReach,
  baseWeaponWidth,
  reachScale,
  RULES,
  STARTING_HP,
  statBonus,
  weapon,
  type StatLevels,
  type Weapon,
  type WeaponId
} from './weapons.ts';

export type Side = 'left' | 'right';

export const ARENA = { x: 202, y: 172, w: 336, h: 336 };

export type Fighter = {
  weapon: Weapon;
  side: Side;
  main: boolean;
  clone: boolean;
  cloneIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  damage: number;
  combatDamage: number;
  critChance: number;
  critDamage: number;
  pullRadius: number;
  pullPower: number;
  lanceCharging: boolean;
  lanceChargeSpeed: number;
  lanceChargeAngle: number;
  lanceChargeCooldown: number;
  baseReach: number;
  reach: number;
  width: number;
  weaponScale: number;
  baseSpin: number;
  spin: number;
  spinGrowth: number;
  spinDirection: number;
  hitDelay: number;
  delayMultiplier: number;
  growthMultiplier: number;
  projectileRateBonus: number;
  projectileSpeed: number;
  projectileShots: number;
  projectileQueue: number;
  projectileQueueTimer: number;
  projectileCd: number;
  projectileVolleyAngle: number;
  angle: number;
  prevAngle: number;
  hitCd: number;
  contactHitCd: number;
  parryCd: number;
  weaponClashCd: number;
  parryFlash: number;
  stagger: number;
  flash: number;
  spearLength: number;
  hammerSpinSpeed: number;
  hammerMaxSpin: number;
  poisonDps: number;
  poisonSource: Side | null;
  poisonPulse: number;
  grounded: boolean;
  hits: number;
};

export type Arrow = { x: number; y: number; vx: number; vy: number; life: number; owner: Fighter; color: string };

export type SimEvent =
  | {
      type: 'hit';
      weaponId: WeaponId;
      color: string;
      amount: number;
      crit: boolean;
      side: Side;
      count: number;
      ax: number;
      ay: number;
      tx: number;
      ty: number;
      tr: number;
    }
  | { type: 'growth'; x: number; y: number; text: string; color: string }
  | { type: 'parry'; x: number; y: number; tx: number; ty: number }
  | { type: 'clash'; x: number; y: number; ax: number; ay: number; bx: number; by: number }
  | { type: 'shot'; x: number; y: number; color: string }
  | { type: 'wall'; speed: number }
  | { type: 'bump'; speed: number }
  | { type: 'clone'; x: number; y: number }
  | { type: 'swarm-down'; x: number; y: number }
  | { type: 'charge'; x: number; y: number }
  | { type: 'charge-end'; x: number; y: number }
  | { type: 'poison'; x: number; y: number; dps: number }
  | { type: 'ko'; x: number; y: number; color: string; side: Side }
;

export type Excitement = {
  windows: { left: number; right: number }[];
  events: Record<string, number>;
  damage: { left: number; right: number };
};

export type Sim = {
  seed: number;
  rng: Rng;
  elapsed: number;
  active: boolean;
  teams: Record<Side, Fighter[]>;
  fighters: Fighter[];
  arrows: Arrow[];
  teamHits: Record<Side, number>;
  swarmCollapsed: Record<Side, boolean>;
  /** Seconds of hit freeze left: nothing moves and no timers run. */
  freeze: number;
  dupTimer: Record<Side, number>;
  winner: Side | null;
  /** Set only when someone wins. */
  winnerWeapon: WeaponId | null;
  events: SimEvent[];
  /** Off for batch runs: nothing reads the events there. */
  emit: boolean;
  excitement: Excitement;
};

export type FightSetup = {
  left: WeaponId;
  right: WeaponId;
  seed: number;
  levels?: { left?: StatLevels | undefined; right?: StatLevels | undefined } | undefined;
  emit?: boolean;
};

const clamp = (n: number, a: number, b: number): number => Math.max(a, Math.min(b, n));
const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');

function createFighter(w: Weapon, side: Side, rng: Rng, levels: StatLevels | undefined): Fighter {
  const bonus = (s: Parameters<typeof statBonus>[0]): number => statBonus(s, levels?.[s] ?? 0);
  const baseDamage = 1 + bonus('baseDamage');
  const bal = balanceOf(w.id);
  // Each ball launches on its own; its side only decides the starting lane.
  const launchX = (rng() < 0.5 ? -1 : 1) * (155 + rng() * 105);
  const launchY = (rng() < 0.5 ? -1 : 1) * (45 + rng() * 155);
  const spawnY = ARENA.y + ARENA.h * (0.42 + rng() * 0.16);
  const spin =
    w.id === 'dagger'
      ? BALANCE.dagger.radPerAttackSpeed * BALANCE.dagger.startAttackSpeed * (1 + bonus('spinSpeed'))
      : w.spin * RULES.spinMultiplier * (1 + bonus('spinSpeed'));
  const reach = baseWeaponReach(w);
  return {
    weapon: w,
    side,
    main: true,
    clone: false,
    cloneIndex: 0,
    x: side === 'left' ? 250 : 490,
    y: spawnY,
    vx: launchX,
    vy: launchY,
    r: BALL_RADIUS,
    hp: STARTING_HP,
    maxHp: STARTING_HP,
    damage: baseDamage * (bal.damage ?? 1),
    combatDamage: baseDamage * (bal.damage ?? 1),
    critChance: w.id === 'axe' ? 3 : 0,
    critDamage: w.id === 'axe' ? 3 : 0,
    pullRadius: BALANCE.trident.radius,
    pullPower: w.id === 'trident' ? BALANCE.trident.startingPullPower : 420,
    lanceCharging: false,
    lanceChargeSpeed: 0,
    lanceChargeAngle: 0,
    baseReach: reach,
    reach,
    width: baseWeaponWidth(w),
    weaponScale: reachScale(w, levels),
    baseSpin: spin,
    spin,
    spinGrowth: 1,
    spinDirection: 1,
    hitDelay: w.hitDelay * (bal.cooldown ?? 1),
    delayMultiplier: Math.max(0.25, 1 - bonus('delay')),
    growthMultiplier: 1 + bonus('scaling'),
    projectileRateBonus: bonus('projectileRate'),
    projectileSpeed: w.id === 'bow' ? BALANCE.bow.arrowSpeed : 455,
    projectileShots: w.id === 'bow' ? BALANCE.bow.startingArrows : 1,
    projectileQueue: 0,
    projectileQueueTimer: 0,
    projectileVolleyAngle: 0,
    angle: rng() * TAU,
    prevAngle: 0,
    hitCd: 0.45 + rng() * 0.35,
    projectileCd: 0.7 + rng() * 0.5,
    contactHitCd: 0.2 + rng() * 0.25,
    lanceChargeCooldown: 2.8 + rng() * 0.8,
    parryCd: 0.2 + rng() * 0.3,
    weaponClashCd: rng() * 0.15,
    parryFlash: 0,
    stagger: 0,
    flash: 0,
    spearLength: 1,
    hammerSpinSpeed: 1,
    hammerMaxSpin: w.id === 'hammer' ? BALANCE.hammer.startMax : 1,
    poisonDps: 0,
    poisonSource: null,
    poisonPulse: 0,
    grounded: false,
    hits: 0
  };
}

export function createSim(setup: FightSetup): Sim {
  const rng = mulberry32(setup.seed);
  const a = createFighter(weapon(setup.left), 'left', rng, setup.levels?.left);
  const b = createFighter(weapon(setup.right), 'right', rng, setup.levels?.right);
  return {
    seed: setup.seed,
    rng,
    elapsed: 0,
    active: true,
    teams: { left: [a], right: [b] },
    fighters: [a, b],
    arrows: [],
    teamHits: { left: 0, right: 0 },
    swarmCollapsed: { left: false, right: false },
    freeze: 0,
    dupTimer: { left: 0, right: 0 },
    winner: null,
    winnerWeapon: null,
    events: [],
    emit: setup.emit ?? true,
    excitement: { windows: [], events: {}, damage: { left: 0, right: 0 } }
  };
}

function emit(sim: Sim, e: SimEvent): void {
  if (sim.emit) sim.events.push(e);
}

function record(sim: Sim, type: string, side: Side | null, damage: number, count = true): void {
  const ex = sim.excitement;
  const i = Math.floor(Math.max(0, sim.elapsed) / 5);
  const bucket = (ex.windows[i] ??= { left: 0, right: 0 });
  if (count) ex.events[type] = (ex.events[type] ?? 0) + 1;
  if (side && damage > 0) {
    ex.damage[side] += damage;
    bucket[side] += damage;
  }
}

function sync(sim: Sim): void {
  sim.fighters = [...sim.teams.left, ...sim.teams.right];
}

function cloneFighter(sim: Sim, parent: Fighter, index: number, maxHp: number): Fighter {
  const rng = sim.rng;
  return {
    ...parent,
    x: clamp(parent.x + (rng() - 0.5) * 70, ARENA.x + 30, ARENA.x + ARENA.w - 30),
    y: clamp(parent.y + (rng() - 0.5) * 90, ARENA.y + 45, ARENA.y + ARENA.h - 50),
    hp: maxHp,
    maxHp,
    damage: BALANCE.duplicator.cloneDamage,
    combatDamage: BALANCE.duplicator.cloneDamage,
    reach: parent.reach * 0.88,
    width: parent.width * 0.9,
    weaponScale: parent.weaponScale * 0.9,
    angle: rng() * TAU,
    hitCd: 0.35 + rng() * 0.5,
    projectileCd: 0.8 + rng() * 0.6,
    parryCd: 0.3 + rng() * 0.3,
    weaponClashCd: rng() * 0.15,
    contactHitCd: 0.25 + rng() * 0.2,
    parryFlash: 0,
    stagger: 0,
    flash: 0,
    grounded: false,
    projectileQueue: 0,
    projectileQueueTimer: 0,
    r: BALL_RADIUS,
    clone: true,
    main: false,
    cloneIndex: index
  };
}

function nearestEnemy(sim: Sim, f: Fighter): Fighter | null {
  const team = sim.teams[other(f.side)];
  const main = team.find((x) => x.hp > 0 && x.main && x.weapon.duplicator);
  const enemies = team.filter((x) => x.hp > 0);
  if (main) {
    const md = dhypot(main.x - f.x, main.y - f.y);
    const range = f.reach * f.weaponScale + 12 + main.r + f.r;
    if (md <= range) {
      // Clones hugging the main ball soak hits meant for it.
      const shield = enemies
        .filter(
          (x) =>
            x !== main &&
            x.clone &&
            dhypot(x.x - main.x, x.y - main.y) <= main.r + x.r + BALANCE.duplicator.screenPadding &&
            dhypot(x.x - f.x, x.y - f.y) < md + 20
        )
        .sort((a, b) => dhypot(a.x - f.x, a.y - f.y) - dhypot(b.x - f.x, b.y - f.y));
      return shield[0] ?? main;
    }
  }
  let best: Fighter | null = null;
  let bd = Infinity;
  for (const e of enemies) {
    const d = dhypot(e.x - f.x, e.y - f.y);
    if (d < bd) {
      best = e;
      bd = d;
    }
  }
  return best ?? main ?? null;
}

function collapseSwarm(sim: Sim, side: Side): void {
  if (sim.swarmCollapsed[side]) return;
  const team = sim.teams[side];
  const main = team.find((f) => f.main);
  if (!main || !main.weapon.duplicator || main.hp > 0) return;
  sim.swarmCollapsed[side] = true;
  for (const f of team) if (f !== main && f.hp > 0) f.hp = 0;
  emit(sim, { type: 'swarm-down', x: main.x, y: main.y });
}

function spawnClone(sim: Sim, parent: Fighter): void {
  const team = sim.teams[parent.side];
  if (parent.hp <= 0 || team.length >= BALANCE.duplicator.cap) return;
  const main = team.find((f) => f.main) ?? parent;
  const clone = cloneFighter(sim, parent, team.length, main.maxHp);
  // A copy is a copy: same HP the parent has right now, but none of its poison.
  clone.hp = parent.hp;
  clone.poisonDps = 0;
  record(sim, 'clone', parent.side, 0);
  team.push(clone);
  emit(sim, { type: 'clone', x: clone.x, y: clone.y });
}

/** Every few seconds every living Duplicator ball copies itself. */
function duplicate(sim: Sim, dt: number): void {
  for (const side of ['left', 'right'] as const) {
    const team = sim.teams[side];
    const main = team.find((f) => f.main);
    if (!main || !main.weapon.duplicator || main.hp <= 0) continue;
    sim.dupTimer[side] += dt;
    if (sim.dupTimer[side] < BALANCE.duplicator.every) continue;
    sim.dupTimer[side] -= BALANCE.duplicator.every;
    for (const f of team.filter((x) => x.hp > 0)) spawnClone(sim, f);
    sync(sim);
  }
}

function seededRebound(sim: Sim, f: Fighter, maxAngle: number): void {
  const speed = dhypot(f.vx, f.vy);
  if (speed < 1) return;
  const turn = (sim.rng() < 0.5 ? -1 : 1) * (0.35 + sim.rng() * 0.65) * maxAngle;
  // Rotate the velocity by `turn` without going through atan2.
  const c = dcos(turn);
  const s = dsin(turn);
  const vx = f.vx * c - f.vy * s;
  const vy = f.vx * s + f.vy * c;
  const k = speed / (dhypot(vx, vy) || 1);
  f.vx = vx * k;
  f.vy = vy * k;
}

export type Segment = { x1: number; y1: number; x2: number; y2: number };

export function weaponSegment(f: Fighter): Segment {
  if (f.weapon.duplicator) return { x1: f.x, y1: f.y, x2: f.x, y2: f.y };
  const ux = dcos(f.angle);
  const uy = dsin(f.angle);
  const inner = f.r;
  const outer = f.r + f.reach * f.weaponScale;
  return { x1: f.x + ux * inner, y1: f.y + uy * inner, x2: f.x + ux * outer, y2: f.y + uy * outer };
}

function distPointSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l = dx * dx + dy * dy;
  const t = clamp(l ? ((px - x1) * dx + (py - y1) * dy) / l : 0, 0, 1);
  return dhypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

const cross = (ax: number, ay: number, bx: number, by: number): number => ax * by - ay * bx;

function segmentsIntersect(a: Segment, b: Segment): boolean {
  const rx = a.x2 - a.x1;
  const ry = a.y2 - a.y1;
  const sx = b.x2 - b.x1;
  const sy = b.y2 - b.y1;
  const den = cross(rx, ry, sx, sy);
  if (Math.abs(den) < 1e-7) return false;
  const qx = b.x1 - a.x1;
  const qy = b.y1 - a.y1;
  const t = cross(qx, qy, sx, sy) / den;
  const u = cross(qx, qy, rx, ry) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function segmentGap(a: Segment, b: Segment): number {
  if (segmentsIntersect(a, b)) return 0;
  return Math.min(
    distPointSegment(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2),
    distPointSegment(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2),
    distPointSegment(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2),
    distPointSegment(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2)
  );
}

function reverseSpin(f: Fighter): void {
  if (!f.weapon.duplicator && f.weapon.id !== 'hammer') f.spinDirection = -f.spinDirection;
}

function tryParry(sim: Sim, attacker: Fighter, defender: Fighter): boolean {
  if (defender.weapon.duplicator || attacker.weapon.duplicator || defender.parryCd > 0 || defender.hp <= 0 || defender.lanceCharging) {
    return false;
  }
  const a = weaponSegment(attacker);
  const d = weaponSegment(defender);
  const separation = dhypot(attacker.x - defender.x, attacker.y - defender.y);
  const aOuter = attacker.r + attacker.reach * attacker.weaponScale;
  const dOuter = defender.r + defender.reach * defender.weaponScale;
  if (separation > aOuter + dOuter * 0.85) return false;
  if (segmentGap(a, d) > (attacker.width + defender.width) * 0.5 + 8) return false;
  defender.parryCd = 0.82;
  defender.parryFlash = 0.3;
  attacker.parryCd = Math.max(attacker.parryCd, 0.3);
  reverseSpin(attacker);
  reverseSpin(defender);
  attacker.stagger = Math.max(attacker.stagger, 0.28);
  attacker.hitCd = Math.max(attacker.hitCd, 0.3);
  record(sim, 'parry', defender.side, 0);
  sim.freeze = Math.max(sim.freeze, RULES.hitFreeze);
  emit(sim, { type: 'parry', x: (a.x2 + d.x2) * 0.5, y: (a.y2 + d.y2) * 0.5, tx: defender.x, ty: defender.y });
  return true;
}

function weaponClash(sim: Sim, a: Fighter, b: Fighter): void {
  if (a.side === b.side || a.hp <= 0 || b.hp <= 0 || a.weapon.duplicator || b.weapon.duplicator || a.lanceCharging || b.lanceCharging) return;
  if (a.weaponClashCd > 0 || b.weaponClashCd > 0) return;
  const reachA = a.r + a.reach * a.weaponScale;
  const reachB = b.r + b.reach * b.weaponScale;
  if (dhypot(a.x - b.x, a.y - b.y) > reachA + reachB + 28) return;
  const sa = weaponSegment(a);
  const sb = weaponSegment(b);
  if (segmentGap(sa, sb) > (a.width + b.width) * 0.5 + 9) return;
  a.weaponClashCd = b.weaponClashCd = 0.28;
  a.parryFlash = b.parryFlash = 0.34;
  reverseSpin(a);
  reverseSpin(b);
  a.parryCd = Math.max(a.parryCd, 0.18);
  b.parryCd = Math.max(b.parryCd, 0.18);
  a.stagger = Math.max(a.stagger, 0.13);
  b.stagger = Math.max(b.stagger, 0.13);
  a.hitCd = Math.max(a.hitCd, 0.18);
  b.hitCd = Math.max(b.hitCd, 0.18);
  record(sim, 'clash', null, 0);
  sim.freeze = Math.max(sim.freeze, RULES.hitFreeze);
  emit(sim, { type: 'clash', x: (sa.x2 + sb.x2) * 0.5, y: (sa.y2 + sb.y2) * 0.5, ax: a.x, ay: a.y, bx: b.x, by: b.y });
}

const trim = (n: number): string => String(Number(n.toFixed(2)));

function hitGrowth(sim: Sim, f: Fighter, target: Fighter): void {
  const m = f.growthMultiplier;
  let text = '';
  switch (f.weapon.id) {
    case 'sword':
      f.combatDamage += BALANCE.sword.damagePerHit * m;
      text = `dmg ${trim(f.combatDamage)}`;
      break;
    case 'dagger':
      // Attack speed 10 → 20 → 30…, measured off the on-screen stat. spinGrowth is attack speed / 10.
      {
        const d = BALANCE.dagger;
        const gain = d.attackSpeedPerHit * Math.pow(d.perHitDecay, f.hits - 1) * m;
        f.spinGrowth = Math.min(d.maxAttackSpeed / d.startAttackSpeed, f.spinGrowth + gain / d.startAttackSpeed);
      }
      text = `speed ${Math.round(f.spinGrowth * BALANCE.dagger.startAttackSpeed)}`;
      break;
    case 'spear':
      f.spearLength += BALANCE.spear.reachPerHit * m;
      f.reach = f.baseReach * f.spearLength;
      f.combatDamage += BALANCE.spear.damagePerHit * m;
      text = `${Math.round(f.reach * f.weaponScale)}px`;
      break;
    case 'axe':
      f.critChance = clamp(f.critChance + BALANCE.axe.critChancePerHit * m, 0, 100);
      f.critDamage += BALANCE.axe.critDamagePerHit * m;
      text = `crit ${trim(f.critChance)}%`;
      break;
    case 'hammer':
      f.hammerMaxSpin = Math.min(RULES.maxSpin, f.hammerMaxSpin + BALANCE.hammer.spinGrowth * m);
      f.hammerSpinSpeed = 1;
      text = `top ${trim(f.hammerMaxSpin)}`;
      break;
    case 'scythe':
      target.poisonDps += BALANCE.scythe.poison;
      target.poisonSource = f.side;
      emit(sim, { type: 'growth', x: target.x, y: target.y - 39, text: `poison ${trim(target.poisonDps)}/s`, color: '#3f8f3a' });
      return;
    case 'chakram':
      f.spinGrowth *= 1 + BALANCE.chakram.spinGrowth * m;
      f.combatDamage += BALANCE.chakram.damagePerHit * m;
      text = `spin ×${trim(f.spinGrowth)}`;
      break;
    case 'trident':
      f.combatDamage += BALANCE.trident.damagePerHit * m;
      f.pullPower += BALANCE.trident.pullPowerPerHit * m;
      text = `pull ${Math.round(f.pullPower)}`;
      break;
    case 'bow':
      f.projectileShots += 1;
      text = `${f.projectileShots} arrows`;
      break;
    case 'lance':
      f.combatDamage += BALANCE.lance.chargeDamagePerHit * m;
      text = `charge ${trim(f.combatDamage)}`;
      break;
    case 'duplicator':
      sim.teamHits[f.side] += 1;
      text = `${sim.teams[f.side].filter((x) => x.hp > 0).length}/${BALANCE.duplicator.cap}`;
      break;
  }
  if (text) emit(sim, { type: 'growth', x: f.x, y: f.y - 38, text, color: f.weapon.color });
}

function strike(sim: Sim, attacker: Fighter, target: Fighter): boolean {
  if (target.lanceCharging) {
    attacker.hitCd = Math.max(attacker.hitCd, 0.18);
    return false;
  }
  if (attacker.weapon.id !== 'hammer' && !attacker.weapon.duplicator && !target.weapon.duplicator && tryParry(sim, attacker, target)) {
    return false;
  }
  const w = attacker.weapon;
  let amount: number;
  let crit = false;
  if (w.id === 'axe') {
    crit = sim.rng() * 100 < clamp(attacker.critChance, 0, 100);
    amount = crit ? attacker.critDamage : 1;
  } else if (w.id === 'hammer') {
    amount = Math.min(RULES.maxSpin, Math.max(1, attacker.hammerSpinSpeed));
  } else if (w.id === 'lance') {
    amount = attacker.lanceCharging ? Math.max(1, attacker.combatDamage) : 1;
  } else {
    amount = Math.max(attacker.clone ? BALANCE.duplicator.cloneDamage : 0.5, attacker.combatDamage || attacker.damage);
  }
  const before = target.hp;
  target.hp = Math.max(0, target.hp - amount);
  record(sim, 'hit', attacker.side, before - target.hp);
  if (crit) record(sim, 'crit', attacker.side, 0);
  if (target.hp <= 0 && target.main) collapseSwarm(sim, target.side);
  target.flash = 0.16;
  attacker.hitCd = attacker.hitDelay * attacker.delayMultiplier;
  attacker.hits += 1;
  emit(sim, {
    type: 'hit',
    weaponId: w.id,
    color: w.color,
    amount,
    crit,
    side: attacker.side,
    count: attacker.hits,
    ax: attacker.x,
    ay: attacker.y,
    tx: target.x,
    ty: target.y,
    tr: target.r
  });
  hitGrowth(sim, attacker, target);
  sim.freeze = Math.max(sim.freeze, RULES.hitFreeze);
  return true;
}

function volleyCooldown(f: Fighter): number {
  return BALANCE.bow.volleyEvery * Math.max(0.2, 1 - f.projectileRateBonus) * f.delayMultiplier;
}

function launchArrow(sim: Sim, f: Fighter, angle: number): void {
  if (f.hp <= 0) return;
  // A volley keeps the angle it started with.
  const offset = (f.r + 8) * f.weaponScale;
  const c = dcos(angle);
  const s = dsin(angle);
  const x = f.x + c * offset;
  const y = f.y + s * offset;
  sim.arrows.push({ x, y, vx: c * f.projectileSpeed, vy: s * f.projectileSpeed, life: 2.5, owner: f, color: f.weapon.color });
  record(sim, 'shot', f.side, 0);
  emit(sim, { type: 'shot', x, y, color: f.weapon.color });
}

function fireVolley(sim: Sim, f: Fighter): void {
  f.projectileVolleyAngle = f.angle;
  f.projectileQueue = Math.max(1, Math.floor(f.projectileShots));
  f.projectileQueueTimer = 0;
  launchArrow(sim, f, f.projectileVolleyAngle);
  f.projectileQueue--;
  if (f.projectileQueue > 0) f.projectileQueueTimer = 0.12;
  else f.projectileCd = volleyCooldown(f);
}

function finish(sim: Sim, winner: Fighter): void {
  if (!sim.active) return;
  sim.active = false;
  sim.winner = winner.side;
  sim.winnerWeapon = winner.weapon.id;
  emit(sim, { type: 'ko', x: winner.x, y: winner.y, color: winner.weapon.color, side: winner.side });
}

function bestSurvivor(team: Fighter[]): Fighter | undefined {
  return team.filter((f) => f.hp > 0).sort((a, b) => b.hp - a.hp)[0];
}

function endCharge(sim: Sim, f: Fighter): void {
  f.lanceCharging = false;
  f.lanceChargeSpeed = 0;
  emit(sim, { type: 'charge-end', x: f.x, y: f.y });
}

/**
 * Does f's weapon touch o anywhere along this step's swing? A fast Dagger
 * turns several radians a step, so check the arc in small slices.
 */
function sweepHits(f: Fighter, o: Fighter): boolean {
  const reach = f.reach * f.weaponScale;
  const limit = o.r + f.width * f.weaponScale * 0.5 + 2;
  let delta = f.angle - f.prevAngle;
  if (delta > Math.PI) delta -= TAU;
  if (delta < -Math.PI) delta += TAU;
  const swing = Math.abs(f.spin / 60);
  const slices = Math.min(64, Math.max(1, Math.ceil(swing / 0.2)));
  // delta alone can't tell a full turn from none, so use the spin for the arc length.
  const arc = swing > Math.PI ? swing * Math.sign(f.spinDirection) : delta;
  for (let i = slices; i >= 1; i--) {
    const a = f.angle - arc * (1 - i / slices);
    const ux = dcos(a);
    const uy = dsin(a);
    const d = distPointSegment(o.x, o.y, f.x + ux * f.r, f.y + uy * f.r, f.x + ux * (f.r + reach), f.y + uy * (f.r + reach));
    if (d < limit) return true;
  }
  return false;
}

export const STEP = 1 / 60;

export function initiativeOrder<T extends { side: Side }>(fighters: T[], frame: number): T[] {
  const ordered = fighters.slice();
  if (frame % 2 === 1) ordered.reverse();
  return ordered;
}

export function step(sim: Sim, dt = STEP): void {
  if (!sim.active) return;
  sim.elapsed += dt;
  if (sim.freeze > 0) {
    sim.freeze = Math.max(0, sim.freeze - dt);
    return;
  }
  const floor = ARENA.y + ARENA.h;
  duplicate(sim, dt);
  sync(sim);
  // Alternate initiative every simulation frame. Both teams receive first
  // resolution equally often, preventing a permanent left-side update advantage.
  const fs = initiativeOrder(sim.fighters, Math.round(sim.elapsed / STEP));

  for (const f of fs) {
    if (f.hp <= 0) continue;
    if (f.poisonDps > 0 && !f.lanceCharging) {
      const before = f.hp;
      f.hp = Math.max(0, f.hp - f.poisonDps * dt);
      if (before - f.hp > 0) record(sim, 'poison', f.poisonSource, before - f.hp, false);
      if (f.hp <= 0 && f.main) collapseSwarm(sim, f.side);
      f.poisonPulse += dt;
      if (f.poisonPulse >= 1) {
        emit(sim, { type: 'poison', x: f.x, y: f.y - 40, dps: f.poisonDps });
        f.poisonPulse %= 1;
      }
    }
    if (f.hp <= 0) {
      if (!sim.teams[f.side].some((x) => x.hp > 0)) {
        const survivor = bestSurvivor(sim.teams[other(f.side)]);
        if (survivor) {
          finish(sim, survivor);
          return;
        }
      }
      continue;
    }

    const o = nearestEnemy(sim, f);
    if (!o) continue;
    const lance = f.weapon.id === 'lance';
    if (lance && !f.lanceCharging) {
      f.lanceChargeCooldown -= dt;
      if (f.lanceChargeCooldown <= 0) {
        f.lanceCharging = true;
        record(sim, 'charge', f.side, 0);
        f.lanceChargeAngle = f.angle;
        f.lanceChargeCooldown = BALANCE.lance.chargeInterval;
        f.lanceChargeSpeed = BALANCE.lance.chargeStartSpeed;
        f.vx = dcos(f.lanceChargeAngle) * f.lanceChargeSpeed;
        f.vy = dsin(f.lanceChargeAngle) * f.lanceChargeSpeed;
        emit(sim, { type: 'charge', x: f.x, y: f.y });
      }
    }
    if (lance && f.lanceCharging) {
      f.lanceChargeSpeed = Math.min(BALANCE.lance.chargeMaxSpeed, f.lanceChargeSpeed + BALANCE.lance.chargeAcceleration * dt);
      f.vx = dcos(f.lanceChargeAngle) * f.lanceChargeSpeed;
      f.vy = dsin(f.lanceChargeAngle) * f.lanceChargeSpeed;
    } else {
      f.vy += RULES.gravity * dt;
    }

    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.grounded = false;
    if (f.x < ARENA.x + f.r) {
      emit(sim, { type: 'wall', speed: Math.abs(f.vx) });
      f.x = ARENA.x + f.r;
      f.vx = Math.abs(f.vx);
      if (lance && f.lanceCharging) endCharge(sim, f);
      else seededRebound(sim, f, 0.12);
    }
    if (f.x > ARENA.x + ARENA.w - f.r) {
      emit(sim, { type: 'wall', speed: Math.abs(f.vx) });
      f.x = ARENA.x + ARENA.w - f.r;
      f.vx = -Math.abs(f.vx);
      if (lance && f.lanceCharging) endCharge(sim, f);
      else seededRebound(sim, f, 0.12);
    }
    if (f.y < ARENA.y + f.r) {
      emit(sim, { type: 'wall', speed: Math.abs(f.vy) });
      f.y = ARENA.y + f.r;
      f.vy = Math.abs(f.vy);
      if (lance && f.lanceCharging) endCharge(sim, f);
      else seededRebound(sim, f, 0.12);
    }
    if (f.y + f.r > floor) {
      emit(sim, { type: 'wall', speed: Math.abs(f.vy) });
      f.y = floor - f.r;
      f.grounded = true;
      f.vy = -Math.abs(f.vy);
      if (lance && f.lanceCharging) endCharge(sim, f);
      else seededRebound(sim, f, 0.12);
    }

    if (f.weapon.id === 'hammer') {
      f.hammerSpinSpeed = Math.min(f.hammerMaxSpin, f.hammerSpinSpeed + dt * BALANCE.hammer.windupRate);
      f.spin = f.hammerSpinSpeed;
    } else {
      f.spin = f.baseSpin * f.spinGrowth * (f.weapon.id === 'bow' ? 4 : 1);
    }
    f.spin = Math.min(f.weapon.id === 'dagger' ? RULES.daggerMaxSpin : RULES.maxSpin, f.spin);
    f.prevAngle = f.angle;
    if (f.stagger <= 0 && !(lance && f.lanceCharging)) {
      f.angle = (((f.angle + f.spin * dt * f.spinDirection) % TAU) + TAU) % TAU;
    }

    f.hitCd = Math.max(0, f.hitCd - dt);
    f.contactHitCd = Math.max(0, f.contactHitCd - dt);
    if (f.weapon.projectile && f.projectileQueue <= 0) f.projectileCd -= dt;
    if (f.weapon.projectile && f.projectileQueue > 0) {
      f.projectileQueueTimer -= dt;
      if (f.projectileQueueTimer <= 0) {
        if (nearestEnemy(sim, f)) launchArrow(sim, f, f.projectileVolleyAngle);
        f.projectileQueue--;
        f.projectileQueueTimer = 0.12;
        if (f.projectileQueue <= 0) f.projectileCd = volleyCooldown(f);
      }
    }
    f.parryCd = Math.max(0, f.parryCd - dt);
    f.weaponClashCd = Math.max(0, f.weaponClashCd - dt);
    f.parryFlash = Math.max(0, f.parryFlash - dt);
    f.stagger = Math.max(0, f.stagger - dt);
    f.flash = Math.max(0, f.flash - dt);

    if (f.stagger <= 0) {
      if (f.weapon.projectile) {
        if (f.projectileQueue <= 0 && f.projectileCd <= 0 && o.hp > 0) fireVolley(sim, f);
      } else if (!f.weapon.duplicator && f.hitCd <= 0 && o.hp > 0) {
        if (sweepHits(f, o)) strike(sim, f, o);
      }
    }
  }

  // The trident's whirlpool sits on its tip and pulls every living ball.
  for (const v of fs) {
    if (v.hp <= 0 || v.weapon.id !== 'trident') continue;
    const tip = v.r + v.reach * v.weaponScale;
    const tx = v.x + dcos(v.angle) * tip;
    const ty = v.y + dsin(v.angle) * tip;
    for (const ball of fs) {
      if (ball === v || ball.hp <= 0) continue;
      const dx = tx - ball.x;
      const dy = ty - ball.y;
      const d = dhypot(dx, dy) || 1;
      if (d < v.pullRadius) {
        const pull = (1 - d / v.pullRadius) * v.pullPower;
        ball.vx += (dx / d) * pull * dt;
        ball.vy += (dy / d) * pull * dt;
      }
    }
  }

  const all = sim.fighters;
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]!;
      const b = all[j]!;
      if (a.hp <= 0 || b.hp <= 0) continue;
      weaponClash(sim, a, b);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = dhypot(dx, dy) || 1;
      const min = a.r + b.r + 1;
      if (d >= min) continue;
      const nx = dx / d;
      const ny = dy / d;
      const ma = Math.max(1, a.r);
      const mb = Math.max(1, b.r);
      const total = ma + mb;
      const over = min - d;
      a.x -= nx * over * (mb / total);
      a.y -= ny * over * (mb / total);
      b.x += nx * over * (ma / total);
      b.y += ny * over * (ma / total);
      if (a.side !== b.side) {
        if (a.weapon.duplicator && a.contactHitCd <= 0) {
          strike(sim, a, b);
          a.contactHitCd = a.hitDelay;
        }
        if (b.hp > 0 && b.weapon.duplicator && b.contactHitCd <= 0) {
          strike(sim, b, a);
          b.contactHitCd = b.hitDelay;
        }
      }
      const normal = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (normal > 0) {
        emit(sim, { type: 'bump', speed: normal });
        const impulse = (2 * normal) / (1 / ma + 1 / mb);
        a.vx -= (impulse / ma) * nx;
        a.vy -= (impulse / ma) * ny;
        b.vx += (impulse / mb) * nx;
        b.vy += (impulse / mb) * ny;
      }
    }
  }

  for (let i = sim.arrows.length - 1; i >= 0; i--) {
    const p = sim.arrows[i]!;
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0 || p.x < ARENA.x || p.x > ARENA.x + ARENA.w || p.y > floor + 18) {
      sim.arrows.splice(i, 1);
      continue;
    }
    let hit: Fighter | null = null;
    let kind: 'parry' | 'hit' | '' = '';
    let best = Infinity;
    for (const t of sim.teams[other(p.owner.side)]) {
      if (t.hp <= 0 || t.lanceCharging) continue;
      if (!t.weapon.duplicator && t.parryCd <= 0) {
        const g = weaponSegment(t);
        const gd = distPointSegment(p.x, p.y, g.x1, g.y1, g.x2, g.y2);
        if (gd < t.width * 0.5 + BALANCE.bow.guardSlack && gd < best) {
          hit = t;
          kind = 'parry';
          best = gd;
        }
      }
      const bd = dhypot(p.x - t.x, p.y - t.y);
      if (bd < t.r + 7 && bd < best) {
        hit = t;
        kind = 'hit';
        best = bd;
      }
    }
    if (hit && kind === 'parry') {
      hit.parryCd = 0.82;
      hit.parryFlash = 0.3;
      record(sim, 'parry', hit.side, 0);
      reverseSpin(hit);
      p.owner.stagger = Math.max(p.owner.stagger, 0.2);
      sim.freeze = Math.max(sim.freeze, RULES.hitFreeze);
      emit(sim, { type: 'parry', x: p.x, y: p.y, tx: hit.x, ty: hit.y });
      sim.arrows.splice(i, 1);
      continue;
    }
    if (hit && kind === 'hit') {
      strike(sim, p.owner, hit);
      sim.arrows.splice(i, 1);
    }
  }

  const leftAlive = sim.teams.left.some((f) => f.hp > 0);
  const rightAlive = sim.teams.right.some((f) => f.hp > 0);
  if (!leftAlive || !rightAlive) {
    const survivor = bestSurvivor(leftAlive ? sim.teams.left : sim.teams.right);
    if (survivor) finish(sim, survivor);
  }
}

export type FightOutcome = { winner: Side | null; winnerWeapon: WeaponId | null; seconds: number; timedOut: boolean };

/** Runs a fight to the end (or the time cap) with no events. */
export function runFight(setup: FightSetup, maxSeconds: number): FightOutcome & { sim: Sim } {
  const sim = createSim({ ...setup, emit: false });
  const limit = Math.round(maxSeconds * 60);
  let steps = 0;
  while (sim.active && steps < limit) {
    step(sim);
    steps++;
  }
  const timedOut = sim.active;
  sim.active = false;
  return { winner: sim.winner, winnerWeapon: sim.winnerWeapon, seconds: sim.elapsed, timedOut, sim };
}
