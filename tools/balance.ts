// Round-robin at base stats with the real engine. Writes the table the Lab
// shows: npm run balance -- 500
import { writeFileSync } from 'node:fs';
import { hashString } from '../src/shared/engine/rng.ts';
import { runFight } from '../src/shared/engine/sim.ts';
import { WEAPONS } from '../src/shared/engine/weapons.ts';

const perPair = Number(process.argv[2] ?? 500);
const ids = WEAPONS.map((w) => w.id);
const wins: number[][] = ids.map(() => ids.map(() => 0));
let fights = 0;
let timeouts = 0;
const started = Date.now();
for (let i = 0; i < ids.length; i++) {
  for (let j = i + 1; j < ids.length; j++) {
    for (let k = 0; k < perPair; k++) {
      const swap = k % 2 === 1;
      const a = ids[i]!;
      const b = ids[j]!;
      const out = runFight({ left: swap ? b : a, right: swap ? a : b, seed: hashString(`house:${a}:${b}:${k}`) }, 360);
      fights++;
      if (out.timedOut || !out.winnerWeapon) timeouts++;
      else if (out.winnerWeapon === a) wins[i]![j]!++;
      else wins[j]![i]!++;
    }
  }
}
const rates = ids.map((_, i) => ids.map((__, j) => (i === j ? null : Math.round((wins[i]![j]! / perPair) * 100))));
const overall = ids.map((_, i) => Math.round((wins[i]!.reduce((s, n) => s + n, 0) / (perPair * (ids.length - 1))) * 1000) / 10);
writeFileSync(
  new URL('../src/client/ui/house.json', import.meta.url),
  JSON.stringify({ fights, perPair, timeouts, order: ids, rates, overall }, null, 1) + '\n'
);
console.log(`${fights} fights, ${timeouts} timeouts, ${Math.round((Date.now() - started) / 1000)}s`);
ids.forEach((id, i) => console.log(id.padEnd(11), String(overall[i]).padStart(5) + '%'));
