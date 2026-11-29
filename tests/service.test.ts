import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryKv } from '../src/shared/memoryKv.ts';
import { chipIn, claim, ECONOMY, getHistory, getState, oddsFor, placeBet, recapText, slotFor, watch, type Env } from '../src/shared/service.ts';
import { runFight } from '../src/shared/engine/sim.ts';

const DAY = 86_400_000;
const t0 = Date.parse('2026-12-01T09:00:00Z');

function world() {
  const kv = createMemoryKv();
  let now = t0;
  const as = (name: string | null): Env => ({ kv, now: () => now, user: { name }, secret: () => 'test-secret' });
  return { kv, as, advance: (days: number) => (now += days * DAY) };
}

test('new players start with coins and can collect once a day', async () => {
  const w = world();
  const s = await getState(w.as('ana'));
  assert.equal(s.me?.coins, ECONOMY.startingCoins);
  const after = await claim(w.as('ana'));
  assert.equal(after.me?.coins, ECONOMY.startingCoins + ECONOMY.dailyCoins);
  await assert.rejects(claim(w.as('ana')), /Already/);
  w.advance(1);
  const next = await claim(w.as('ana'));
  assert.equal(next.me?.streak, 2);
  assert.equal(next.me?.coins, ECONOMY.startingCoins + 2 * ECONOMY.dailyCoins + ECONOMY.streakBonus);
});

test('a bet locks odds, watching closes the book, and it pays the next day', async () => {
  const w = world();
  const ana = w.as('ana');
  const before = await getState(ana);
  assert.equal(before.fight, null, 'no spoilers before watching');
  const bet = await placeBet(ana, { side: 'left', amount: 100 });
  assert.equal(bet.me?.coins, ECONOMY.startingCoins - 100);
  assert.equal(bet.pool.backers.left, 1);
  await assert.rejects(placeBet(ana, { side: 'right', amount: 10 }), /already bet/);

  const seen = await watch(ana);
  assert.equal(seen.status, 'ready');
  if (seen.status !== 'ready') return;
  // The client replays the fight from the seed and must agree with the server.
  const replay = runFight({ left: seen.fight.left, right: seen.fight.right, seed: seen.fight.seed, levels: seen.fight.levels }, 600);
  assert.equal(replay.winner, seen.fight.winner);

  const bob = w.as('bob');
  await watch(bob);
  await assert.rejects(placeBet(bob, { side: 'left', amount: 50 }), /closed/);

  w.advance(1);
  const next = await getState(ana);
  const won = seen.fight.winner === 'left';
  const expected = ECONOMY.startingCoins - 100 + (won ? Math.floor(100 * bet.bet!.odds) : 0);
  assert.equal(next.me?.coins, expected);
  assert.equal(next.me?.payout?.won, won);
  // A second load doesn't pay twice.
  const again = await getState(ana);
  assert.equal(again.me?.coins, expected);
  const history = await getHistory(ana);
  assert.equal(history.entries[0]?.paid, won ? Math.floor(100 * bet.bet!.odds) : 0);
});

test('bets need coins and stay inside the limits', async () => {
  const w = world();
  const ana = w.as('ana');
  await assert.rejects(placeBet(ana, { side: 'left', amount: 5 }), /smallest/);
  await assert.rejects(placeBet(ana, { side: 'left', amount: 501 }), /biggest/);
  await assert.rejects(placeBet(w.as(null), { side: 'left', amount: 50 }), /Log in/);
});

test('odds follow the crowd and stay clamped', () => {
  assert.equal(oddsFor(0.5), 1.56);
  assert.equal(oddsFor(0.99), ECONOMY.minOdds);
  assert.equal(oddsFor(0.01), ECONOMY.maxOdds);
});

test('community pots level up on a square curve and freeze for the day', async () => {
  assert.deepEqual(slotFor(0), { total: 0, level: 0, progress: 0, cost: 50 });
  assert.equal(slotFor(50).level, 1);
  assert.equal(slotFor(249).level, 1);
  assert.equal(slotFor(250).level, 2);
  const w = world();
  const s = await getState(w.as('ana'));
  const res = await chipIn(w.as('ana'), { weapon: s.left, stat: 'baseDamage' });
  assert.equal(res.slot.level, 1);
  assert.ok(res.leveled);
  const same = await getState(w.as('ana'));
  assert.deepEqual(same.levels.left, {}, 'today keeps the levels it started with');
  w.advance(1);
  const tomorrow = await getState(w.as('ana'));
  assert.equal(tomorrow.armory[s.left]?.baseDamage, 1);
  await assert.rejects(chipIn(w.as('ana'), { weapon: 'duplicator', stat: 'weaponSize' }), /doesn’t use/);
});

test('the recap names yesterday’s winner', async () => {
  const w = world();
  await placeBet(w.as('ana'), { side: 'left', amount: 50 });
  await placeBet(w.as('bob'), { side: 'right', amount: 80 });
  const seen = await watch(w.as('ana'));
  assert.equal(seen.status, 'ready');
  const text = await recapText(w.as(null), new Date(t0).toISOString().slice(0, 10));
  assert.ok(text && /beat/.test(text) && /2 people bet/.test(text), text ?? '');
});
