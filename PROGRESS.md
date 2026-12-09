STATUS: DONE

Needs Drew (nothing blocks; these are your calls):
- Play once in a normal Firefox window and say if it runs well (the build could not test Firefox: headless Firefox has no WebGL on this PC). If you already played in Firefox, that is the test.
- Try the first-time lessons (settings: "Show lessons again"). Only the bot has done them.
- Decide if you want deeper look work. The strict critic ended at workshop 6, anvil 6, counter 5, reveal 5 (targets 7, 7, 7, 8). The next steps would be new client heads and hands and a smith figure in the workshop frame. They cost a lot of usage.

# Progress

Phase: ALL PHASES ENDED. Build 2026-12-07 21:06 to 2026-12-09 (about 31.5 h wall-clock, about 17 h worked, about 14.5 h idle in six usage pauses). Read `FINAL-REPORT.md` first, then `README.md` (how to run, keys, dev menu, Showcase slot).

## How this run works (read after a compaction)
- Fable 5.2 orchestrates only. Opus 5.5 helpers (Agent tool, model "opus") do code, images, screenshots, tests, critic scores.
- At most 2 helpers at once. Only one browser at a time (`tools/shot.sh` holds a lock).
- Helpers read `BRIEF.md` + `docs/ARCHITECTURE.md` first and give short reports.
- Art critic = a fresh Opus helper that sees only the screenshot and the reference.

## Usage rules (Drew, 2026-12-08: top quality, but no big spend for minor gains)
- Look round 6 is the last look round before Phase 9. Then one critic per shot and Phase 1 closes with the score it has.
- One critic per shot, only at phase ends. No 3-critic panels.
- Helper tasks: at most 5 or 6 screenshot loops, loop frames at 1280x720, small scopes.
- A fix round only when a score is 2 or more under target or something is visibly broken.

## Notes from Drew (they win over the brief)
- 2026-12-08 review (played 7 of 12 steps): feels very good; unclear-on-first-try is fine, no change. Mouse too fast / feels accelerated: wants a mouse speed setting (given to the sound helper: raw input + slider). Forge strike cue: wants a big circle on the blade shrinking to a small one, not the filling dial (feel pass).
- 2026-12-08: minigames must not all be timing; a few timing ones are fine, the rest need other styles (plan below is changed for this).
- 2026-12-08: room a little too dark; a little too small, wants more space to move. (Sent to look round 6: brighter, tighter colliders, clear floor middle, room about +1 m deep, +0.5 to 1 m wide.)
- Drew wants to be told when the game is at a good point to review again. Good moment: when all 10 minigames are real and sound is in (end of Phase 4), or earlier at the end of Phase 2/3.

- 2026-12-08 evening (round 3, after playing with clients and sound): "the game is in a GREAT spot"; music and sound effects are great. To fix: (1) characters a little derpy and they do not match the portraits; (2) minigames need a first-time tutorial that plays the game for you, stops where you must act and has you do the input (this replaces "unclarity is fine"); at the anvil show a line to where the hammer will land; (3) highlight the station to go to next; (4) UI overlaps: next-step hint over the dialogue box, order tracker over minigame text; (5) flicker between floor stones when the camera moves, rare black flickering box in one or two minigames; (6) walls have big mortar gaps, worst around the door arch: make all inside stone walls solid and natural like the fireplace stones (wood is good).

## Done
- Phase 8 showcase tools: F2 dev menu, Showcase slot, H / P / F keys, title + pause + loading screens, Smith's Notes (12 pages + grades), credits screen from `CREDITS.md`, 8 new shop icons, small fixes.
- LOOK pass part B: client bodies (slim arms, gloves, mantles, hands on the counter), counter dressing (`world/props/client-corner.js`), yard side camera, temper/enchant/hilt cameras, blade taper + bigger guard. Helper's scores: counter 6.5, reveal 6.5. Not done: axe cheek runes, blue band on the frost longsword, left glove, tongs, bellows shape.
- Phase 7 progression: nights, shop ("The Smith's Ledger"), 10 upgrades, tiers by stars, rush (2 to 3 orders, patience), practised steps, apprentice Tam, 3 save slots + autosave, `tools/balance.mjs`, `tools/playtest.mjs --nights 3`. Full run 4 to 7 hours by the balance tool.
- LOOK pass part A: global orange cast removed (cause: the grade cut blue on every pixel), cool shadows, hot steel gradient, sparks show in shots, flat beveled blades, crisp runes, lean reveal particles. GPU alone 5.5 ms. Helper's scores: workshop 6, anvil 7, reveal 7. To ask Drew: are the corners too dark now?
- Drew's notes 2, 3, 4 (guidance helper): first-time lessons for all steps (`src/minigames/kit/lesson.js`; skip with Tab/Esc; settings switch), hammer landing line, next-target highlight, UI layout rules + overlap check in the playtest (0 overlaps at 1190x880 and 2560x1440). Open: lesson prompt lies over the blade in forge; harden "oil or water" prompt is centred; no human has played the lessons yet.
- Drew's notes 5 and 6 (room helper): solid fitted walls (`shots/room2-door.png`), floor flicker fixed (cause: snow ground z-fighting with the floor grout), NaN guards + safety net before bloom, darker room in the reveal. GPU 9.2 ms workshop/anvil (re-measure in Phase 9).
- Phase 6 clients: 12 clients in 4 tiers, adult proportions, headgear, look-at, talk, walk in/out, yard swing + reactions, dialogue panel, 12 portraits (3 redone to match). Helper's own score 6.5/10 (target 7). Critic still to run.
- Phase 5 part B: reveal moment (`src/weapons/reveal.js`), test-cut effects per element, steel look, grind/temper mouse axis, 30 NaN-prone shader lines fixed. Helper's own scores: reveal 7/10 (target 8), yard 6.5/10. Critic still to run.
- Phase 3 feel pass: forge shrinking-ring cue on the blade (Drew's note), swing lands on the beat, fuller/hilt/enchant/polish fixes. Critic on `shots/p3-sheet.jpg` still to run.
- Phase 5 part A: 4 weapon types, one blade material, `buildFinishedWeapon` (`src/weapons/finished.js`), element look at rest, `?shot=weapons`, `?shot=weapon-flaws`, playtest `--weapon`. Helper's own score 6/10 (steel a little copper, frost mist faint, axe weakest).
- Phase 4: music + 105 sound effects + ambience + settings panel (Esc or gear) + raw mouse input and Mouse speed slider.
- Phase 2 part A (early): game core, minigame contract + kit + autoplay (`docs/ARCHITECTURE.md` "Game core and minigame contract"), beat clock v1, order/pay UI, save, `npm run playtest` passes the dagger order with stub minigames (steps 2 to 11 are stubs in `src/minigames/<id>.js`).
- Phase 0 (setup): scaffold, tools (`tools/dev.sh`, `tools/shot.sh`), `docs/ARCHITECTURE.md`, KayKit Adventurers pack in `public/characters/`, 10 textures in `public/textures/` (manifest.json), credits filled.

## In flight
- Nothing. All helpers have ended.

## Minigames: all 10 are real (Phase 2 passed)
- Styles: choose (material), pump + hold (heat), rhythm (forge), steady hand (fuller), timing (normalize), angle balance (grind), heat spreading + choice + plumb balance (harden), heat painting (temper), memory + drawing (enchant), stroke follow (polish), balance puzzle + winding + peen (hilt).
- Dev shots: `?shot=mg-<id>` for heat, normalize, forge, fuller, grind, harden, temper, enchant, polish, hilt.

## Critic scores so far (need 7/10 for Phase 1)
- Round 1: workshop 4/10, anvil 5/10. Frames in `shots/critic/`. Prompt in `docs/critic-prompt.md`.
- Round 2: workshop 5/10, anvil 6/10. Full critic text in LOG.md.
- Round 3: workshop 6/10, anvil 6/10.
- Round 4: workshop 6/10, anvil 7/10.
- Round 6 (final for Phase 1): workshop 6/10, anvil 6/10. Room is now 9 x 8 m, real stone geometry.
- Round 5: workshop 6/10, anvil 6/10. Single critic is noisy (6 plus or minus 1). From round 6 on: 3 critics per shot, take the median, plus an A/B check against the last accepted frame (`shots/critic/p1-r5-*.png`).

## Critic at the close of Phases 3, 5, 6 (2026-12-08)
- Counter 5/10 (target 7), reveal 6/10 (target 8), ten crafting views 5/10. UI 7 to 8 everywhere. Repeated faults: one copper-orange cast, blade reads as a chrome tube and hot steel as a flat slab, thin staging. Full text in LOG.md.

## Next (only if Drew asks)
1. Look leftovers: client faces and torsos, left glove and tongs, bellows shape, anvil surface, counter lantern, runes on the axe cheek, Medium/High preset look.
2. Small hitches: 41 ms shader compile when a new client arrives at night 2 (prewarm client looks at load); Showcase slot load 67 ms; dev menu "start order" 170 ms.
3. Drew's review notes after he plays the finished game go to "Notes from Drew" above.
