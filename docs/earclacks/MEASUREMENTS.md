# Earclacks weapon balls: measurements

Numbers measured frame by frame from three Earclacks shorts, for matching Ball Battles' fight rules to the videos.

**In the game now** (`RULES`, `BALANCE.dagger` and `BALL_RADIUS` in `src/shared/engine/weapons.ts`): ball size (22 px radius), gravity (720 px/s²), a 0.2 s freeze of the whole fight on every hit and parry, Sword's spin (8 rad/s, with every other weapon keeping its old ratio to Sword), Sword's length (tip about 2.2 ball radii out), and arrows that fly straight. Crossbow (not in the roster) and everything marked unknown are unchanged.

Clips (480×854, 30 fps, downloaded from YouTube Shorts; not stored in the repo):

| Clip | YouTube ID | Frames |
|---|---|---|
| Sword vs Dagger | RMjY1CnGPt4 | 1485 (49.6 s) |
| Lance vs Duplicator | FJRy3w1schQ | 1459 (48.7 s) |
| Crossbow vs Bow | rG1XT-q3VHA | 863 (28.8 s) |

Labels: **measured** = taken from the frames (frame numbers given); **estimated** = read from 1-per-second frame sheets or inferred; **unknown** = not measurable from these clips. Pixel values are in the 480×854 video. The arena's inner width is about 409 px, so "widths/s" means arena widths per second.

## Arena and physics

| Value | Number | Label | Where |
|---|---|---|---|
| Arena | square, inner ≈ 409 × 409 px (±4) | measured | Sword vs Dagger |
| Ball diameter | ≈ 52–53.5 px, so about 7.6 balls per arena width | measured | all clips |
| Duplicator copies | ≈ 44 px across (smaller than normal balls) | measured | Lance vs Duplicator |
| Starting HP | 100 | measured | all clips |
| Gravity | 0.965–0.98 px/frame² ≈ 870–880 px/s² ≈ 2.1 widths/s² | measured (parabola fits, 140–240 windows per ball) | Sword vs Dagger, Crossbow vs Bow |
| Gravity on Duplicator copies | 0.71 px/frame² | measured, unexplained, may be a tracking artefact | Lance vs Duplicator |
| Floor bounce | no speed lost (after/before ratio 1.00 ± 0.04 over 11 bounces) | measured | Sword vs Dagger |
| Wall bounce | no speed lost (1.03 ± 0.05, only 3 bounces) | measured | Sword vs Dagger |
| Friction | none visible (horizontal speed constant within ~2% between bounces) | estimated | Sword vs Dagger |
| Typical horizontal speed | ≈ 250 px/s ≈ 0.6 widths/s (±20%) | measured | Sword vs Dagger |

## Hits and freezes

| Value | Number | Label | Where |
|---|---|---|---|
| Freeze on a hit | 6 frames (0.20 s), both balls and weapons stop, the struck ball flashes white | measured | Sword vs Dagger f25–31, f244–250, f639–645, f673–678, f1019–1024; Crossbow vs Bow f270–275, f320–325, f372–377, f723–728, f761–766, f791–796 |
| Freeze with no HP change | 6 frames, probably a parry or a projectile hitting a weapon | measured (cause unknown) | Crossbow vs Bow f209–214, f664–669 |
| Knockback on hit | not isolated | unknown | |
| Parry push and spin reversal | not isolated | unknown | |

## Weapons

**Sword**

| Value | Number | Label | Where |
|---|---|---|---|
| Starting damage | 1 | measured (on-screen stat) | f0–24 |
| Growth | +1 damage per hit; each hit deals the current number | measured | hits at f25 (1), f244 (3), f639 (7), f673 (8), f997 (10), f1019 (11) |
| Spin | 1.25–1.29 rev/s | measured | f67–90, f101–130, f400–429, f1208–1220 |
| Blade length | tip ≈ 2.2 ball radii from the centre | measured, low confidence | |

**Dagger**

| Value | Number | Label | Where |
|---|---|---|---|
| Starting attack speed | 10 | measured | f0–24 |
| Attack speed over time | 10 (2 s), 90 (10 s), 280 (20 s), 390 (30 s), 600 (40 s) | measured (on-screen stat) | |
| Growth | +10 attack speed per hit, no cap at 200. Worked out from HP: about 59 Dagger hits at 1 damage by 40 s, and 10 + 59×10 ≈ 600 | estimated | |
| Damage | 1 per hit | measured | |

The fan wikis say Dagger's per-hit gain started at 10 and was later cut to 5, then 3.5, then 3.8, so this clip is probably an older version.

**Lance and Duplicator**

| Value | Number | Label | Where |
|---|---|---|---|
| Lance joust damage | 3 at the start, climbing to about 55 by the end | estimated (1 fps reads) | |
| Joust timing and speed | not reliable (balls overlap too much to track) | unknown | |
| Duplicator ball count | 1 → 2 (~6 s) → 4 (~15 s) → 8 (~28 s): doubles about every 7–10 s | estimated (1 fps reads, ±2 s) | |
| Copy HP, contact damage | not measured | unknown | |

**Crossbow**

| Value | Number | Label | Where |
|---|---|---|---|
| Starting damage | 1 | measured | f0–150 |
| Growth | +2 damage per hit (1, 3, 5, 7, 9, 11) | estimated (1 fps reads) | |
| Damage per hit | equals the current number | measured once | f472–479, Bow 90 → 83 at Damage 7 |
| Bolt speed | median 22.9 px/frame ≈ 690 px/s ≈ 1.7 widths/s (range 1.5–2.0); no clear change as damage grows | measured, 16 tracks | e.g. f54–59, f117–122, f234–243, f609–616 |
| Bolt path | straight, no gravity (fitted acceleration 0 ± 0.6 px/frame²) | estimated | |
| Bolt end | vanishes at the wall | measured (2 cases) | f60, f122 |

**Bow**

| Value | Number | Label | Where |
|---|---|---|---|
| Starting arrows | 3 | measured | f0–30 |
| Arrow count over time | 3, 6, 9, 14, 20, 26, 31, 38, 44, 54, 70, 85, 93, 103 (28 s) | estimated (1 fps reads) | |
| Growth | jumps fit +1 per arrow that lands (one volley can land several) | estimated | |
| Arrow speed | median 20 px/frame ≈ 600 px/s ≈ 1.5 widths/s (range 1.1–1.7); later arrows may be faster | measured, 12 tracks | e.g. f221–229, f342–354, f584–598, f599–615 |
| Arrow path | straight, no gravity | estimated | |
| Volleys | a volley's arrows start on the same frame and spread as the bow turns; volleys ≈ 1.2–1.7 s apart | estimated | starts at f221, f256, f342, f390, f582, f599, … |

## Converted to Ball Battles' arena (336 px)

| Value | Video | In-game equivalent |
|---|---|---|
| Gravity | ≈ 2.1 widths/s² | ≈ 720 px/s² (game uses 520) |
| Hit freeze | 0.20 s | 0.20 s (game uses a hidden 0.05 s) |
| Sword spin | 1.27 rev/s | ≈ 8.0 rad/s (game: 2.2 × 1.5 = 3.3 rad/s) |
| Bolt speed | 1.7 widths/s | ≈ 570 px/s |
| Arrow speed | 1.5 widths/s | ≈ 500 px/s (game: 500, but with slight gravity) |
| Ball diameter | 1/7.6 of the arena | ≈ 44 px (game: 60 px) |

## What the game changed for balance

The measured values set the physics (gravity, hit freeze, projectile speed, Sword spin). Raw, they left Trident at 91% and Bow at 2%, so the game departs from them here:

- Weapon length: Sword 26px from the ball's edge (tip ≈ 2.2 radii, as measured), Spear starts at 14px and grows, everything else 34px; the reach upgrade caps at 60px.
- Dagger: +3.8 attack speed per hit, multiplied by 0.98 for each earlier hit, capped at 200 (current wiki rule, not the old +10 seen in the video).
- Duplicator: a new clone every 14.2 s, copies the parent's current HP, at most 8 alive.
- Bow: arrows travel straight at 500 px/s, 3.2 damage each, a new arrow every volley.
- Cooldowns tuned per weapon with `tools/tune.ts` (values in `src/shared/engine/weapons.ts`).

Result: every weapon between 43.2% and 57.6% across the round-robin.

## Still unknown

- Knockback on hits, and what a parry does (push, spin reversal)
- Spin direction and any reversals
- Whether projectiles pierce, get reflected by weapons, or kick the shooter back
- Gap between arrows within a volley
- Lance joust timing and speed; Duplicator copy HP and contact damage
- Why the Duplicator clip's gravity reads lower

## Files

- `scripts/`: the Python used (ffmpeg to extract frames, then PIL and numpy colour thresholds). `track.py` tracks balls by colour, `physics.py` fits gravity, `bounce.py` measures bounce ratios, `freeze.py` finds hit freezes, `spin.py` measures weapon spin, `hud.py` and `montage.py` read on-screen stats, `blobs.py` / `linkproj.py` / `projfit.py` track projectiles.
- `data/`: per-frame ball tracks (`sd_`, `ld_`, `cb_tracks.csv` for the three clips) and projectile detections (`proj_all.csv`).

The scripts expect the clips and extracted frames at the paths they were run with; they're kept as a record of the method, not as a ready-to-run tool.
