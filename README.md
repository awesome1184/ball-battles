# Ball Battles

Two balls with weapons bounce around a box until one of them is out of HP. One fight a day, the same for everyone in the subreddit. You bet coins on a side before you watch, and the payout lands the next time you come back.

Built for Reddit's Devvit Game of the Day hackathon. It runs as a Devvit Web app (interactive post + server + Redis), and there's also a standalone build that runs entirely in the browser for testing.

## How a day works

- At 00:00 UTC the app posts that day's fight and pins it. The matchup comes from the date.
- The server picks the actual fight: it simulates 500 seeded tries of the matchup, keeps the knockouts that finish inside two minutes, and takes the most exciting one (scored from HP damage in 5-second windows, nothing weapon-specific). The seeds include a secret generated at install time, so nobody can run the search themselves and peek at the winner.
- Players back a side. Odds come from how many people are on each side (0.78 ÷ share, clamped to 1.12–2.65) and lock when you place the bet.
- Watching closes the book for you. If you watch without betting, you sit that day out.
- Bets settle on your next visit after the day ends. There's a little slip that says how it went.
- Coins also go into the armory: one community pot per weapon per stat. Pots level up on a square curve, and the levels are frozen into each day's fight at midnight, so whatever people chip in today shows up tomorrow.
- A comment on the new post recaps yesterday: who won, how the crowd bet, the biggest payout.

The fight engine is deterministic. The server only sends a seed, and every client replays the same fight from it. `sin`, `cos` and `atan2` are ports of fdlibm (`src/shared/engine/dmath.ts`) because the built-in `Math` versions can differ in the last bit between Chrome and the iOS app, and that's enough to change the winner.

## Weapons

Sword, Dagger, Spear, Axe, Hammer, Scythe, Chakram, Trident, Bow, Lance and Duplicator. Each one grows in its own way with every hit (Sword +1 damage, Bow +1 arrow a volley, Trident's whirlpool pulls harder, and so on). Numbers live in `src/shared/engine/weapons.ts`.

`npm run balance -- 50` reruns the round-robin and rewrites the table the Lab shows. The physics, hit freeze and Dagger now follow measurements from Earclacks' videos (`docs/earclacks/MEASUREMENTS.md`). Balance changes on top of the measurements: Dagger uses the current wiki rule (+3.8 attack speed per hit, shrinking 2% each hit, capped at 200); Duplicator clones copy the parent's HP and cap at 8; Bow arrows fly straight and hit harder; every melee weapon's cooldown was tuned by `tools/tune.ts` toward even matchups. Current numbers at base stats, 50 fights per pair on fresh seeds: Trident 58.8%, Spear 53.4%, Bow 51.6%, Chakram 51%, Dagger 49.6%, Lance 48.4%, Axe 48%, Duplicator 48%, Sword 47.8%, Hammer 46.6%, Scythe 45.6%. 6 fights hit the time cap (Axe and Trident against Bow). Older reports from the single-file version are in `docs/balance-history/`.

## Running it

Node 22.12 or newer.

```bash
npm install
npm run test:unit      # engine and service tests
npm run type-check
npm run dev:web        # standalone version on localhost, no Reddit needed
```

The standalone version keeps its state in localStorage and has a few test buttons at the bottom of the page (next day, +1,000 coins, wipe save).

### On Reddit

```bash
npm run login          # devvit login
npm run dev            # devvit playtest: makes r/<app>_dev and a test post
npm run deploy         # type-check, tests, then devvit upload
```

The app name is `ball-battles` in `devvit.json`. If Reddit says it's taken, change it there and in `package.json` before the first upload.

Installing the app on a subreddit creates the first post. After that the `daily-post` job does it every night at 00:01 UTC, and moderators get a **Ball Battles: post today's fight** menu item in case a day gets missed. The `prepare` job runs every 10 minutes and finishes the day's fight search if a request didn't already.

### GitHub Pages

`.github/workflows/deploy-pages.yml` builds the standalone version and publishes it on every push to `main`. In Settings → Pages, set the source to **GitHub Actions** (it used to deploy the root `index.html` from the branch, which no longer exists). The old single-file game is kept at `docs/legacy-index.html` for reference.

`npm run build:offline` makes one self-contained HTML file in `dist/offline/` that runs straight from disk.

## Things you might want to tune

- `ECONOMY` in `src/shared/service.ts`: starting coins (350), daily coins (100 plus 10 per streak day), bet limits (10–500), the odds formula.
- `FIRST_DAY` in `src/shared/engine/date.ts`: the date that counts as fight no. 1.
- `CHIP_IN` and the stat gains in `weapons.ts`. With a busy subreddit the pots will climb fast; the square cost curve slows it down, but keep an eye on it.
- `DAILY` in `src/shared/engine/daily.ts`: how many tries per batch, the two-minute cap and the excitement threshold.

## Layout

```
src/shared/engine/   the fight: weapons, physics, daily search, deterministic trig
src/shared/service.ts coins, bets, payouts, armory, posts (runs on Redis or in memory)
src/server/          Devvit server: API routes, scheduler jobs, triggers, menu item
src/client/          splash (the post in the feed) and the full game
tests/               node:test, run with --experimental-strip-types
tools/balance.ts     round-robin balance run
tools/tune.ts        nudges cooldowns toward 50% win rates
```

## Hackathon checklist

- App listing: `https://developers.reddit.com/apps/ball-battles` (exists after the first `devvit upload`).
- A public test subreddit (under 200 members) with the app installed and today's post up.
- Don't run `devvit publish` during judging; keep the app uploaded and playtestable.

## Credits

Impact sounds by Kenney (CC0), see `src/client/sfx/`. Fonts: Barlow Condensed and Courier Prime (SIL OFL), bundled through Fontsource. Weapon sprites are drawn in code in `src/client/render/sprites.ts`.
