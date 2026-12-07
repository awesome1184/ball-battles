import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryKv } from '../src/shared/memoryKv.ts';
import { chipIn, claim, ECONOMY, getHistory, getState, oddsFor, placeBet, poolInfo, recapText, slotFor, watch, type Env } from '../src/shared/service.ts';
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

test('the book on tomorrow opens after today’s fight and pays when that fight is watched', async () => {
  const w = world();
  const ana = w.as('ana');
  const before = await getState(ana);
  assert.equal(before.fight, null, 'no spoilers before watching');
  assert.equal(before.next?.open, false, 'closed until today’s fight is watched');
  await assert.rejects(placeBet(ana, { side: 'left', amount: 100 }), /Watch today/);

  await watch(ana);
  const open = await getState(ana);
  assert.equal(open.next?.open, true);
  const bet = await placeBet(ana, { side: 'left', amount: 100 });
  assert.equal(bet.me?.coins, ECONOMY.startingCoins - 100);
  assert.equal(bet.next?.pool.backers.left, 1);
  assert.equal(bet.next?.bet?.amount, 100);
  await assert.rejects(placeBet(ana, { side: 'right', amount: 10 }), /already bet/);

  // Next day: the ticket rides on today's fight, unsettled until it's watched.
  w.advance(1);
  const morning = await getState(ana);
  assert.equal(morning.bet?.amount, 100);
  assert.equal(morning.me?.coins, ECONOMY.startingCoins - 100);
  const seen = await watch(ana);
  assert.equal(seen.status, 'ready');
  if (seen.status !== 'ready') return;
  // The client replays the fight from the seed and must agree with the server.
  const replay = runFight({ left: seen.fight.left, right: seen.fight.right, seed: seen.fight.seed, levels: seen.fight.levels }, 600);
  assert.equal(replay.winner, seen.fight.winner);

  const after = await getState(ana);
  const won = seen.fight.winner === 'left';
  const expected = ECONOMY.startingCoins - 100 + (won ? Math.floor(100 * bet.next!.bet!.odds) : 0);
  assert.equal(after.me?.coins, expected);
  assert.equal(after.me?.payout?.won, won);
  // A second load doesn't pay twice.
  const again = await getState(ana);
  assert.equal(again.me?.coins, expected);
  const history = await getHistory(ana);
  assert.equal(history.entries.find((e) => e.date === seen.fight.date)?.paid, won ? Math.floor(100 * bet.next!.bet!.odds) : 0);
});

test('an unwatched ticket still pays once its day is over', async () => {
  const w = world();
  const ana = w.as('ana');
  await watch(ana);
  await placeBet(ana, { side: 'right', amount: 50 });
  w.advance(2);
  const s = await getState(ana);
  assert.ok(s.me?.payout, 'settled without watching');
});

test('bets need coins and respect the minimum stake', async () => {
  const w = world();
  const ana = w.as('ana');
  await watch(ana);
  await assert.rejects(placeBet(ana, { side: 'left', amount: 5 }), /whole-number stake/);
  await assert.rejects(placeBet(ana, { side: 'left', amount: 501 }), /Not enough coins/);
  await assert.rejects(placeBet(w.as(null), { side: 'left', amount: 50 }), /Log in/);
});

test('bets have no artificial maximum beyond the player’s balance', async () => {
  const w = world();
  const ana = w.as('ana');
  await watch(ana);
  await w.kv.hIncrBy('user:ana', 'coins', 2_000);
  const placed = await placeBet(ana, { side: 'right', amount: 2_000 });
  assert.equal(placed.me?.coins, ECONOMY.startingCoins);
  assert.equal(placed.next?.bet?.amount, 2_000);
});

test('odds use coins wagered rather than the number of backers', async () => {
  const w = world();
  const date = '2026-12-02';
  const key = `pool:${date}`;

  await w.kv.hIncrBy(key, 'lb', 2);
  await w.kv.hIncrBy(key, 'rb', 1);
  await w.kv.hIncrBy(key, 'lc', 50);
  await w.kv.hIncrBy(key, 'rc', 150);

  const pool = await poolInfo(w.kv, date);
  assert.deepEqual(pool.backers, { left: 2, right: 1 });
  assert.deepEqual(pool.coins, { left: 50, right: 150 });
  assert.equal(pool.share.left, 0.4);
  assert.equal(pool.share.right, 0.6);
  assert.equal(pool.odds.left, oddsFor(0.4));
  assert.equal(pool.odds.right, oddsFor(0.6));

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
  await watch(w.as('ana'));
  await watch(w.as('bob'));
  await placeBet(w.as('ana'), { side: 'left', amount: 50 });
  await placeBet(w.as('bob'), { side: 'right', amount: 80 });
  w.advance(1);
  const seen = await watch(w.as('ana'));
  assert.equal(seen.status, 'ready');
  const text = await recapText(w.as(null), new Date(t0 + DAY).toISOString().slice(0, 10));
  assert.ok(text && /beat/.test(text) && /2 people bet/.test(text), text ?? '');
});

test('payout ledger recovers after a crash without crediting twice', async () => {
  const w = world();
  const ana = w.as('ana');
  await watch(ana);
  await placeBet(ana, { side: 'left', amount: 50 });
  w.advance(1);
  await watch(ana);

  const originalHSet = w.kv.hSet.bind(w.kv);
  let failOnce = true;
  w.kv.hSet = async (key, values) => {
    if (failOnce && key === 'mybets:ana') {
      failOnce = false;
      throw new Error('simulated interruption after payout ledger write');
    }
    return originalHSet(key, values);
  };
  await assert.rejects(getState(ana), /simulated interruption/);
  const recovered = await getState(ana);
  const bet = recovered.bet;
  const fight = recovered.fight;
  assert.ok(bet);
  assert.ok(fight);
  const won = bet.side === fight.winner;
  const expected = ECONOMY.startingCoins - 50 + (won ? Math.floor(50 * bet.odds) : 0);
  assert.equal(recovered.me?.coins, expected);
  await getState(ana);
  assert.equal((await getState(ana)).me?.coins, expected);
});
