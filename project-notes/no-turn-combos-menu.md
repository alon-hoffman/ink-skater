# No turning, trick combos, animated menu skater

- **Phase:** Final check
- **Kind:** Change to existing system
- **Last updated:** 2026-11-14
- **Folder:** C:\Users\Alon\Desktop\Claude projects\Skater Game

## The idea, in Alon's words

"Turning the direction of the skater is useless. Remove that ability, remove it from the tutorial, remove levels that require it. The image of the skater in the main menu is different from the one in game, make it the same, and maybe animate motion lines. Let's have combos for higher score, a countdown so that as long as you perform a trick (flip or manual) you can keep chaining."

## Existing system

- Ink Skater: React + TS + Vite, Matter.js, canvas. `Simulation` (headless) + `TrickTracker` (pure scoring) + `Game` (HUD). 4 worlds of built-in levels. Checks: `npm run check`.
- Reuse: `drawSkater` + `computePose` for the menu skater; `TrickTracker` for combo state; `Effects.label` for pop-ups.

## Answers so far

| # | Question | Answer | Date |
|---|----------|--------|------|
| 1 | Levels that need turning (builtin-7/8/13 and all of Legal Pad) | Convert world 3: delete builtin-7/8/13, keep Legal Pad levels but replace hairpin/dead-end turns with forward drops + open finish | 2026-11-14 |
| 2 | Combo rules | Countdown timer + multiplier | 2026-11-14 |

## Waiting on Alon

(none)

## Agreed scope

- **Will do:** remove turn input (Z, swipe), sim turning, tutorial/menu/hint/README text; delete builtin-7/8/13; convert Legal Pad levels; menu skater drawn with the in-game renderer plus animated speed lines; combo chain with ~3 s countdown and x1..x8 multiplier, HUD combo + bar.
- **Won't do:** change editor spawn "Facing" (it is the start direction, not turning); change physics.
- **Defaults chosen:** window 3.0 s, first trick x1 (unchanged scoring), n-th chained trick xn capped x8; the countdown is held while a qualifying manual is being ridden; crash resets the run (and combo) as before; score is added as each trick lands. Legal Pad time limits/score targets re-tuned from the bot. Spawn-direction field kept in level data.
- **Change boundary:** input, Simulation turning, TrickTracker, Game HUD, MainMenu, Tutorial, levels. Not physics.

## Acceptance examples

| # | Given | When | Expect | Kind | Result |
|---|-------|------|--------|------|--------|
| E1 | In a level | Press Z / swipe | Nothing happens; skater keeps going | main | not run |
| E2 | Tutorial | Read all pages | No mention of turning | main | not run |
| E3 | Level select | Browse worlds | No Switchback/Zigzag/Gauntlet; Legal Pad has 6 playable levels | main | not run |
| E4 | Bot | Plays every built-in level | All finish | main | not run |
| E5 | Main menu | Open | Same skater art as in game, wheels spinning, motion lines streaming | main | not run |
| E6 | Land a flip | Then land another within 3 s | Second scores 2x, HUD shows Combo x2 with bar draining | main | not run |
| E7 | Combo running | Wait over 3 s without a trick | Combo ends, multiplier resets to x1 | main | not run |
| E8 | Riding a manual longer than 3 s | Keep holding | Combo does not expire during the manual | main | not run |
| E9 | Combo running | Crash | Run restarts, score and combo 0 | failure | not run |
| E10 | Multiplier at cap | Chain 10 tricks | Multiplier stays x8 | edge | not run |

## Baseline

- **Work in progress found before we started:** none (git clean)
- **Checks before any change:** see table

| Check | Command | Result before | Result after |
|-------|---------|---------------|--------------|
| Typecheck | `npx tsc -b --noEmit` | passed | passed |
| Lint | `npx eslint .` | passed | passed |
| Tests | `npx vitest run` | 21 failed / 145 passed of 166 (pre-existing: Nose Dive, Double Dive, Graph/Blueprint world bots, scoreTargets, etc.; 4 stale tricks tests) | 17 failed / 152 passed of 169; no new failures; 4 stale tricks tests fixed |

## Decisions and scope changes

- 2026-11-14 Level handling and combo style - Alon's call.
- 2026-11-14 Window 3 s, cap x8, manual holds timer - routine.

## Running it

- **Started with:** `npm run dev` (port 5173, or next free)
- **Access:** http://localhost:5174 during this session

## Review results

- **Cleanup (1 critic round, sonnet subagent; judge inline):** no critical/major. Minor, left as is: M1 no "Combo of N" pop-up when the level finishes mid-chain; M2 countdown is only held once a manual passes 0.5 s; M3 combo readout not announced to screen readers; M4 benign canvas resize flicker.
- **Independent user test:** not run. Verified by hand in the browser: tutorial text, menu skater, combo HUD after a (faked) flip. Not verified in a real play session: chain x2, expiry, crash reset.

## Decisions for Alon after delivery
