// Tune Bow's per-arrow damage against every other weapon, using paired seeds.
// This runs inside the Pages workflow so the selected value and the published
// 500-fight matrix are produced by the same single deployment run.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hashString } from '../src/shared/engine/rng.ts';
import { runFight } from '../src/shared/engine/sim.ts';
import { BALANCE, WEAPONS } from '../src/shared/engine/weapons.ts';

const args = process.argv.slice(2);
const perOpponent = Math.max(50, Math.floor(Number(args[0] ?? 300)));
const maxRounds = Math.max(1, Math.floor(Number(args[1] ?? 8)));
const mutable = BALANCE as unknown as { bow: { damage: number } };
const opponents = WEAPONS.map((weapon) => weapon.id).filter((id) => id !== 'bow');
const lowerBound = 1;
const upperBound = mutable.bow.damage;
if (!(upperBound > lowerBound)) throw new Error(`Bow tuning needs a starting damage above ${lowerBound}; got ${upperBound}`);

type Measurement = { damage: number; wins: number; total: number; timeouts: number; rate: number };
function measure(damage: number): Measurement {
  mutable.bow.damage = damage;
  let wins = 0;
  let timeouts = 0;
  const total = opponents.length * perOpponent;
  for (const opponent of opponents) {
    for (let k = 0; k < perOpponent; k++) {
      const swap = k % 2 === 1;
      const seed = hashString(`bow-tune:${opponent}:${k}`);
      const out = runFight({
        left: swap ? opponent : 'bow',
        right: swap ? 'bow' : opponent,
        seed
      }, 360);
      if (out.winnerWeapon === 'bow') wins++;
      else if (!out.winnerWeapon) timeouts++;
    }
  }
  return { damage, wins, total, timeouts, rate: wins / total };
}

let low = lowerBound;
let high = upperBound;
let best: Measurement | null = null;
for (let round = 1; round <= maxRounds; round++) {
  const candidate = (low + high) / 2;
  const result = measure(candidate);
  if (!best || Math.abs(result.rate - 0.5) < Math.abs(best.rate - 0.5)) best = result;
  console.log(
    `round ${round}: damage=${candidate.toFixed(4)}  Bow=${(result.rate * 100).toFixed(1)}%  ` +
    `wins=${result.wins}/${result.total}  timeouts=${result.timeouts}`
  );
  if (result.rate >= 0.48 && result.rate <= 0.52) break;
  if (result.rate < 0.5) low = candidate;
  else high = candidate;
}
if (!best) throw new Error('Bow tuning produced no measurement.');

const finalDamage = Number(best.damage.toFixed(3));
const sourcePath = fileURLToPath(new URL('../src/shared/engine/weapons.ts', import.meta.url));
const source = readFileSync(sourcePath, 'utf8');
const marker = 'bow: { damage: ';
const markerIndex = source.indexOf(marker);
if (markerIndex < 0) throw new Error('Could not locate BALANCE.bow.damage in weapons.ts.');
const valueStart = markerIndex + marker.length;
const valueEnd = source.indexOf(',', valueStart);
const currentValue = source.slice(valueStart, valueEnd).trim();
if (valueEnd < 0 || !currentValue || !Number.isFinite(Number(currentValue))) {
  throw new Error('BALANCE.bow.damage is not in the expected numeric format.');
}
writeFileSync(sourcePath, source.slice(0, valueStart) + finalDamage.toFixed(3) + source.slice(valueEnd));
console.log(
  `selected Bow damage=${finalDamage.toFixed(3)}  ` +
  `sampled win rate=${(best.rate * 100).toFixed(1)}% (target 48-52%)`
);
