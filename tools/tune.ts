// Nudges one number per weapon until every weapon wins 40-60% at base stats.
// Melee weapons: time between hits. Bow: time between volleys. Duplicator:
// time between duplications. Prints the tuned values; copy them into
// BALANCE in src/shared/engine/weapons.ts.
import { hashString } from '../src/shared/engine/rng.ts';
import { runFight } from '../src/shared/engine/sim.ts';
import { BALANCE, WEAPONS, type WeaponId } from '../src/shared/engine/weapons.ts';

type Knob = { get(): number; set(v: number): void };
const B = BALANCE as unknown as Record<string, Record<string, number>>;
const knob = (id: WeaponId): Knob => {
  // Bow's knob is arrow damage (bigger = stronger), so it runs the other way.
  if (id === 'bow') return { get: () => 1 / B.bow!.damage!, set: (v) => (B.bow!.damage = 1 / v) };
  const key = id === 'duplicator' ? 'every' : 'cooldown';
  return { get: () => B[id]![key]!, set: (v) => (B[id]![key] = v) };
};

const ids = WEAPONS.map((w) => w.id);
function roundRobin(perPair: number, salt: string): Record<string, number> {
  const wins: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++)
      for (let k = 0; k < perPair; k++) {
        const a = ids[i]!;
        const b = ids[j]!;
        const swap = k % 2 === 1;
        const out = runFight({ left: swap ? b : a, right: swap ? a : b, seed: hashString(`${salt}:${a}:${b}:${k}`) }, 360);
        if (out.winnerWeapon) wins[out.winnerWeapon]! += 1;
      }
  return Object.fromEntries(ids.map((id) => [id, wins[id]! / (perPair * (ids.length - 1))]));
}

// Start from the last run's values so it settles faster.
const start: Partial<Record<WeaponId, number>> = JSON.parse(process.env.TUNE_START ?? '{}');
for (const [id, v] of Object.entries(start)) {
  if (id === 'bow') B.bow!.damage = v!;
  else knob(id as WeaponId).set(v!);
}
const rounds = Number(process.argv[2] ?? 14);
const perPair = Number(process.argv[3] ?? 20);
for (let r = 0; r < rounds; r++) {
  const rates = roundRobin(perPair, `tune${r}`);
  const line = ids.map((id) => `${id} ${Math.round(rates[id]! * 100)}`).join('  ');
  console.log(`round ${r}: ${line}`);
  if (ids.every((id) => rates[id]! >= 0.42 && rates[id]! <= 0.58)) break;
  for (const id of ids) {
    const k = knob(id);
    // Winning too much -> longer waits; losing -> shorter.
    k.set(Math.min(12, Math.max(0.1, k.get() * Math.exp(1.6 * (rates[id]! - 0.5)))));
  }
}
console.log(Object.fromEntries(ids.map((id) => [id, Number((id === 'bow' ? 1 / knob(id).get() : knob(id).get()).toFixed(3))])));
