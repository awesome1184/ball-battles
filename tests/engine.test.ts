import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceSearch, dailyMatchup, DAILY, newSearch } from '../src/shared/engine/daily.ts';
import { datan2, dcos, dsin } from '../src/shared/engine/dmath.ts';
import { createSim, initiativeOrder, runFight, STEP, step, weaponSegment } from '../src/shared/engine/sim.ts';
import { BALANCE, STARTING_HP, WEAPONS } from '../src/shared/engine/weapons.ts';

test('deterministic trig stays within an ulp or two of Math', () => {
  let worst = 0;
  for (let i = 0; i < 200_000; i++) {
    const x = (i / 200_000 - 0.5) * 400;
    worst = Math.max(worst, Math.abs(dsin(x) - Math.sin(x)), Math.abs(dcos(x) - Math.cos(x)));
    const y = Math.sin(i * 0.37) * 50;
    worst = Math.max(worst, Math.abs(datan2(y, x) - Math.atan2(y, x)));
  }
  assert.ok(worst < 1e-15, `worst error ${worst}`);
});

test('the same seed gives the same fight', () => {
  for (const w of WEAPONS) {
    const setup = { left: w.id, right: w.id === 'bow' ? 'trident' : 'bow', seed: 1234 } as const;
    const a = runFight(setup, 360);
    const b = runFight(setup, 360);
    assert.equal(a.winner, b.winner);
    assert.equal(a.seconds, b.seconds);
  }
});

test('base fights use the calibrated 60 HP pool for the 50-second daily format', () => {
  assert.equal(STARTING_HP, 60);
  for (const w of WEAPONS) {
    const other = w.id === 'bow' ? 'trident' : 'bow';
    const sim = createSim({ left: w.id, right: other, seed: 1 });
    assert.equal(sim.teams.left[0]!.maxHp, 60, w.id);
    assert.equal(sim.teams.right[0]!.maxHp, 60, other);
  }
});

test('drawing events never changes the outcome', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const setup = { left: WEAPONS[seed % 11]!.id, right: WEAPONS[(seed * 7 + 3) % 11]!.id, seed };
    if (setup.left === setup.right) continue;
    const quiet = runFight(setup, 360);
    const loud = createSim({ ...setup, emit: true });
    let n = 0;
    while (loud.active && n < 360 * 60) {
      step(loud);
      loud.events.length = 0;
      n++;
    }
    assert.equal(loud.winner, quiet.winner, `seed ${seed}`);
    assert.equal(loud.elapsed, quiet.seconds, `seed ${seed}`);
  }
});

test('every pairing can end in a knockout', () => {
  for (const a of WEAPONS) {
    for (const b of WEAPONS) {
      if (a.id === b.id) continue;
      let finished = false;
      for (let seed = 0; seed < 6 && !finished; seed++) finished = !runFight({ left: a.id, right: b.id, seed }, 360).timedOut;
      assert.ok(finished, `${a.id} v ${b.id}`);
    }
  }
});

test('daily matchups are screened for a reliable knockout inside the hard cap', () => {
  const date = '2026-12-25';
  const matchup = dailyMatchup(date);
  const seeds = [
    0x13579bdf, 0x2468ace0, 0x1f123bb5, 0x5eed1234,
    0x6d2b79f5, 0x9e3779b9, 0xc001d00d, 0x7f4a7c15
  ];
  const knockouts = seeds.filter((seed) => {
    const result = runFight({ ...matchup, seed }, DAILY.maxSeconds);
    return !result.timedOut && Boolean(result.winner && result.winnerWeapon);
  }).length;
  assert.ok(knockouts >= 5, `${matchup.left} vs ${matchup.right}: only ${knockouts}/${seeds.length} seeds finish within ${DAILY.maxSeconds}s`);
  assert.equal(JSON.stringify(matchup), JSON.stringify(dailyMatchup(date)));
});

test('the daily matchup never repeats a weapon and the search is resumable', () => {
  const m = dailyMatchup('2026-12-25');
  assert.notEqual(m.left, m.right);
  const whole = advanceSearch(newSearch('2026-12-25', {}), 'pepper', () => false);
  let calls = 0;
  let parts = newSearch('2026-12-25', {});
  while (!parts.done) {
    let budget = 37;
    parts = advanceSearch(JSON.parse(JSON.stringify(parts)), 'pepper', () => budget-- <= 0);
    calls++;
  }
  assert.ok(calls > 5);
  assert.deepEqual(parts.done, whole.done);
  assert.ok(whole.done!.seconds <= DAILY.maxSeconds);
});

test('a different secret gives a different fight', () => {
  const a = advanceSearch(newSearch('2026-12-26', {}), 'one', () => false).done!;
  const b = advanceSearch(newSearch('2026-12-26', {}), 'two', () => false).done!;
  assert.notEqual(a.seed, b.seed);
});

test('Duplicator clones on its timer rather than on hit count', () => {
  const sim = createSim({ left: 'duplicator', right: 'duplicator', seed: 99 });
  for (const side of ['left', 'right'] as const) {
    const main = sim.teams[side][0]!;
    main.hp = main.maxHp = 1_000_000;
    // Keep this timer test independent of contact-hit hit-freeze.
    main.contactHitCd = 1_000;
  }
  // 14.157 seconds is just over 849 frames at 60 Hz.
  for (let i = 0; i < 849; i++) step(sim);
  assert.equal(sim.teams.left.length, 1, 'no clone before the 14-second interval');
  assert.equal(sim.teams.right.length, 1, 'no clone before the 14-second interval');
  step(sim);
  assert.ok(sim.teams.left.length > 1, 'left team clones when its timer expires');
  assert.ok(sim.teams.right.length > 1, 'right team clones when its timer expires');
});

test('combat initiative alternates the first side every frame', () => {
  const left = { side: 'left' as const };
  const right = { side: 'right' as const };
  assert.equal(initiativeOrder([left, right], 0)[0]?.side, 'left');
  assert.equal(initiativeOrder([left, right], 1)[0]?.side, 'right');
  assert.equal(initiativeOrder([left, right], 2)[0]?.side, 'left');
  assert.equal(initiativeOrder([left, right], 3)[0]?.side, 'right');
});

test('Bow arrows spawn from the current weapon tip and follow its current angle', () => {
  const sim = createSim({ left: 'bow', right: 'duplicator', seed: 321 });
  const bow = sim.teams.left[0]!;
  const enemy = sim.teams.right[0]!;
  bow.x = 350;
  bow.y = 330;
  bow.vx = 0;
  bow.vy = 0;
  bow.baseSpin = 6;
  bow.spinGrowth = 1;
  bow.angle = 0;
  bow.projectileQueue = 2;
  bow.projectileQueueTimer = 0.001;
  enemy.x = 490;
  enemy.y = 450;
  enemy.vx = 0;
  enemy.vy = 0;
  enemy.hp = enemy.maxHp = 1_000_000;
  sim.freeze = 0;

  const assertLastArrowCameFromCurrentTip = () => {
    const arrow = sim.arrows.at(-1)!;
    const tip = weaponSegment(bow);
    assert.ok(Math.abs(arrow.x - arrow.vx * STEP - tip.x2) < 1e-8, 'arrow starts at the current weapon tip');
    assert.ok(Math.abs(arrow.y - arrow.vy * STEP - tip.y2) < 1e-8, 'arrow starts at the current weapon tip');
    assert.ok(Math.abs(arrow.vx - Math.cos(bow.angle) * bow.projectileSpeed) < 1e-8, 'arrow follows the current weapon angle');
    assert.ok(Math.abs(arrow.vy - Math.sin(bow.angle) * bow.projectileSpeed) < 1e-8, 'arrow follows the current weapon angle');
  };

  step(sim);
  assert.equal(sim.arrows.length, 1);
  assertLastArrowCameFromCurrentTip();
  const firstVx = sim.arrows[0]!.vx;
  const firstVy = sim.arrows[0]!.vy;

  for (let i = 0; i < 8; i++) step(sim);
  assert.equal(sim.arrows.length, 2);
  assertLastArrowCameFromCurrentTip();
  assert.ok(Math.abs(sim.arrows[1]!.vx - firstVx) > 1, 'queued arrow uses the bow’s later angle');
  assert.ok(Math.abs(sim.arrows[1]!.vy - firstVy) > 1, 'queued arrow uses the bow’s later angle');
});

test('Bow arrows deal the tuned base damage per hit', () => {
  const sim = createSim({ left: 'bow', right: 'duplicator', seed: 654 });
  const bow = sim.teams.left[0]!;
  const target = sim.teams.right[0]!;
  bow.x = 250;
  bow.y = 330;
  bow.vx = 0;
  bow.vy = 0;
  bow.baseSpin = 0;
  bow.angle = 0;
  bow.projectileShots = 1;
  bow.projectileCd = 0;
  target.x = bow.x + 80;
  target.y = bow.y;
  target.vx = 0;
  target.vy = 0;
  target.hp = target.maxHp = 100;
  sim.freeze = 0;

  step(sim);

  assert.ok(Math.abs(target.hp - (100 - BALANCE.bow.damage)) < 1e-10);
});
