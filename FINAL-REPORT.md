# Hearthsteel: final report

Hearthsteel is a first-person blacksmithing game for the browser. You run a small forge in a snowy village at night. Clients order weapons, you make them in 12 steps, each a short minigame, and the client tests the weapon on a straw dummy and pays by quality. It was built by Claude (Anthropic) from a brief by Drew. Drew gave the direction and played it four times; the AI wrote the code, made or ordered the art, and ran the tests.

The build ran from 2026-12-07 21:06 to 2026-12-09 about 04:30 (Pacific). That is 31.4 hours of wall-clock time. About 14.5 of those hours were idle because the usage limit stopped the work six times. The AI worked about 17.0 hours.

## 1. What was built, by brief section

| Brief section | What exists now |
|---|---|
| 1 The game | The full loop works: client arrives, order card, material choice, 10 crafting minigames, reveal, test cut, pay, night end, shop, next night. |
| 2 Hard rules | Original name and content. Art is code, ChatGPT images, and one CC0 character pack. No git. Credits file matches the credits screen (audit in section 8). |
| 3 Platform | Vite + three.js WebGL2. Ultra / High / Medium / Low presets, Ultra default, dynamic resolution as a safety net. Loads in about 6 s. Saves in localStorage: autosave plus 3 named slots. Runs in Chromium. Firefox: see section 7. |
| 4 The look | Stone room built from real geometry (about 680 floor cobbles, 990 wall stones), fire and lanterns as the warm light, moon through the window and door as the cold light, ACES tone mapping, bloom, half-res AO, light shafts, grain, vignette. Black-body hot steel, sparks, embers, smoke, steam, snow. Parchment and brass UI. |
| 5 Stations and minigames | 12 stations. 10 crafting minigames, each its own style (choose, pump and hold, rhythm, steady hand, timing, angle balance, heat spreading, heat painting, memory drawing, stroke follow, balance puzzle and winding). Guided first-time lessons for every step. Practised steps run shorter. |
| 6 Weapons, elements, quality | Dagger, longsword, axe, spear. Frost, fire, lightning. 4 stats, 6 grades. Bad work shows on the model. Reveal moment and test-cut effects per element. |
| 7 Clients, progression | 12 clients in 4 tiers, each with a story and wishes. 10 upgrades (2 to 3 levels each), apprentice Tam, nights with 2 to 5 clients, 2 to 3 orders at once later, patience, no game over. |
| 8 Characters | KayKit Adventurers pack, re-proportioned to adults, per-client colours, code-made mantles, hoods, hats, gloves, belts. Look-at, talk, blinks, walk in and out, swing and reactions in the yard. 12 painted portraits. |
| 9 Sound and music | All in code: lute, harp, hurdy-gurdy drone, recorder, bodhran and frame drum, hand bells. 3 tracks plus 4 stingers, all on one 84 bpm beat clock. Generated stone-room reverb. 105 sound effects plus fire, wind and village ambience. Volume sliders, mute key. |
| 10 Showcase tools | F2 dev menu, Showcase save slot, H hide UI, P photo mode with slow motion, F frame counter, URL shots, title, pause and loading screens, Smith's Notes book, credits screen. |

## 2. Time line

Phases overlapped: helpers worked on two phases at once most of the time. So the table gives both the span of each phase (its start to its end) and the slice of wall-clock time between one phase end and the next. The slices add up to the total.

| Phase | Started | Ended | Span | Slice since previous phase end | Usage pauses inside the slice |
|---|---|---|---|---|---|
| 0 Setup | 12-07 21:06 | 12-07 21:22 | 0.3 h | 0:16 | none |
| 1 The room | 12-07 21:22 | 12-08 08:52 | 11.5 h | 11:30 | pauses 1 and 2 (5:12) |
| 2 Vertical slice | 12-07 23:19 | 12-08 09:43 | 10.4 h | 0:51 | none |
| 4 Music and sound | 12-08 09:20 | 12-08 14:14 | 4.9 h | 4:31 | pause 3 (3:35) |
| 3 Feel, 5 Weapons, 6 Clients | 14:16 / about 09:45 / 14:14 | 12-08 19:29 (all three) | 5.2 / 9.7 / 5.3 h | 5:15 | pause 4 (2:15) |
| 7 Progression | 12-08 19:56 | 12-09 00:00 | 4.1 h | 4:31 | pause 5 (1:50) |
| 8 Showcase | 12-09 00:00 | 12-09 01:30 | 1.5 h | 1:30 | none |
| 9 Polish | 12-09 01:30 | 12-09 about 04:30 | about 3.0 h | about 3:00 | pause 6 (1:35) |
| Total | | | | 31:24 | 14:27 |

Usage pauses (the 5-hour usage limit stopped all helpers; idle, not work time):

| Pause | Stopped (last file change, or LOG.md) | Resumed | Idle |
|---|---|---|---|
| 1 | 12-08 01:02 | 03:20 | 2:18 |
| 2 | 12-08 05:26 | 08:20 | 2:54 |
| 3 | 12-08 09:45 | 13:20 | 3:35 |
| 4 | 12-08 about 16:05 (LOG.md) | 18:20 | 2:15 |
| 5 | 12-08 about 21:30 (LOG.md) | 23:20 | 1:50 |
| 6 | 12-09 about 02:45 (LOG.md) | 04:20 | 1:35 |
| Total | | | 14:27 |

For pauses 1 to 3, LOG.md has no stop time, so the stop is the newest file change before the reset. Files changed again later hide later activity, so these three idle numbers are upper bounds. Phase 9 end time is this helper's last check; the orchestrator writes the exact PHASE 9 END in LOG.md. The final critic round (01:33) and the last material tune ran inside Phase 9, beside this helper.

## 3. Critic scores

A fresh art critic (a separate AI helper that saw only the screenshot and the reference picture) gave a 1 to 10 score. Helpers' own scores are not counted here.

| Shot (reference) | Target | Round 1 | Round 2 | Round 3 | Round 4 | Round 5 | Round 6 | Close of phases 3/5/6 | Reached? |
|---|---|---|---|---|---|---|---|---|---|
| workshop (13-workshop) | 7 (Phase 1) | 4 | 5 | 6 | 6 | 6 | 6 | | NO (6) |
| anvil (1-anvil) | 7 (Phase 1) | 5 | 6 | 6 | 7 | 6 | 6 | | NO (passed once in round 4, closed at 6) |
| counter (2-order) | 7 (Phase 6) | | | | | | | 5 | NO |
| reveal (4-reveal) | 8 (Phase 5) | | | | | | | 6 | NO |
| ten crafting views (sheet) | none set | | | | | | | 5 | (per view: heat 6, forge 6, fuller 6, normalize 5, grind 5, harden 5, temper 4, enchant 4, polish 5, hilt 5) |
| UI, in every judgement | | 6 to 8 | | | | | | 7 to 8 | |

Rounds 1 to 6 ran 12-07 23:37 to 12-08 08:52. The phase 3/5/6 round ran 12-08 19:29. Two look passes (A and B) came after that, without a critic.

FINAL CRITIC ROUND (12-09 01:33, one fresh critic, `shots/critic/final-*.png`): workshop 6/10 (target 7), anvil 6/10 (target 7), counter 5/10 (target 7), reveal 5/10 (target 8), UI 7 to 8. Critic's main faults: floor cobbles big with a plastic sheen and pastel wall stones; hot blade a flat orange plank, anvil reads as clay, lumpy gloves; client built from plain primitives (cone nose, slab cape, blob hands); reveal blade a smooth wedge with a smeared blue stripe and a plain guard, muddy grade.

After that round one last lean material tune ran (wall stone colour, floor sheen, anvil iron, hot steel scale, lantern glow, reveal contrast and guard). It was NOT re-scored (no more critic rounds, by the usage rule).

Full score history: workshop 4, 5, 6, 6, 6, 6, 6. Anvil 5, 6, 6, 7, 6, 6, 6. Counter 5, 5. Reveal 6, 5.

Not reached, at the end: workshop 6/10 and anvil 6/10 (target 7), counter 5/10 (target 7), reveal 5/10 (target 8). The anvil passed once (7/10 in round 4) and fell back. The 3D look sits at about 5 to 6 out of 10; the UI at 7 to 8. Phase 1 was closed after 6 rounds with no gain in the last three, by Drew's usage rule. Phases 3, 5 and 6 were closed the same way.

## 4. Drew's play notes and what was done

| When | Note | What was done |
|---|---|---|
| 12-08 08:29 | Room a little too dark and too small | Exposure matched to the reference zone by zone, on the bright side. Room 1 m deeper (9 x 8 m), tighter station colliders, props moved to the walls. Width not changed (it needed new roof trusses). |
| 12-08 08:35 | Not all minigames should be timing games | Redesigned: only forge is rhythm and only normalize is pure timing; the rest are steering, balance, heat painting, drawing, a puzzle and winding. |
| 12-08 13:22 | Mouse too fast, feels accelerated | Raw mouse input (no OS acceleration, with a Firefox fallback) and a Mouse speed slider. |
| 12-08 13:22 | Forge cue should be a big ring shrinking onto the blade | Done; the filling dial is gone from forge. |
| 12-08 18:22 | Characters a little derpy, do not match the portraits | Adult proportions, hoods and hats, eyes open, 3 portraits repainted; later slimmer arms, gloves, mantles, hands on the counter. Still the weakest look item (critic 5/10). |
| 12-08 18:22 | Minigames hard to understand the first time: show me | Guided lessons: the game plays the step, stops where you act, waits for your input. Hammer landing line at the anvil. |
| 12-08 18:22 | Highlight where to go next | Glow, floor ring, marker and screen-edge arrow on the next station. |
| 12-08 18:22 | UI overlaps (hint over dialogue, tracker over minigame text) | Layout rules with priorities; the bot fails on any overlap. 0 overlaps in every run since. |
| 12-08 18:22 | Floor flicker; rare black flickering box | Flicker: the snow ground lay at the floor grout height (z-fighting); sunk. Black box: NaN pixels spread by bloom; 51 risky shader lines guarded plus a safety net before bloom. |
| 12-08 18:22 | Wall mortar gaps, worst at the door arch | All inside walls rebuilt as tight coursed stones fitted to the arch, window and forge. |
| Open | Are the corners too dark after look pass A? | Not asked yet. |

## 5. What was hard and what went wrong

- The look score swung in Phase 1. One critic said "too orange", the next "too murky", the next "too orange" again. Chasing each note moved the look back and forth for three rounds with no gain (6, 6, 6) and cost a lot of usage. Lesson: measure the frame with numbers (tools/lookstats.mjs) and only change things that repeat across rounds.
- The orange cast had a hidden cause. The colour grade multiplied blue by 0.62 to 0.72 on every pixel, and the ambient fills were saturated orange. Once found (look pass A), the room got cool shadows without getting darker.
- 100 ms hitches in play. The cause each time was the number of lights changing at runtime, which recompiles every material in three.js. Fix: every light exists from load and only changes brightness; minigame materials are compiled during loading.
- Floor z-fighting. The outdoor snow plane lay under the room at the same height as the floor grout, so every joint flickered when the camera moved.
- NaN pixels through bloom. pow() on negative values in about 50 shader lines made black boxes that bloom spread across the frame.
- Toy-like characters. The CC0 pack is chibi (head a third of the body). Bone scaling, headgear and code-made clothes made them adults, but faces stay plain and torsos boxy.
- Phase 9: the dev server inherited the browser lock once (my restart held it), which blocked all screenshots for about 15 minutes until the server was restarted cleanly. One bot run failed on that restart and was rerun.

## 6. Numbers

Bot runs, Phase 9 (headless Chromium on the real GPU, 2560x1440 unless noted, frame cap on):

| Run | Result | Grade, pay | Min fps | Longest frame after loading | Errors | Overlaps | Time |
|---|---|---|---|---|---|---|---|
| `--skill 0.9` (final, after all fixes) | pass | Superior, 103 g, 5 stars | 60 | 17 ms | 0 | 0 | 272 s |
| `--skill 0.4` | pass | Common, 40 g, 1 star, wish missed | 57 | 67 ms (first key: audio start, fixed later) | 0 | 0 | 284 s |
| `--lessons` | pass, 29 lesson stops | Superior, 103 g | 57 | 67 ms (same, fixed) | 0 | 0 | 425 s |
| `--nights 3` (skill 0.6) | pass: 3 nights, 8 purchases, tier up, 2 orders open, 1-3 switch, save + load | gold 364 / 371 / 828, stars 8 / 16 / 28 | 59 | 33 ms | 0 | 0 | 30 min |
| `--showcase` | pass, all 24 checks (slow motion check: beat clock 1.01x / 0.25x / 0x) | an order paid | 55 | 100 ms (dev menu "start order" click) | 0 | 0 | 34 s |
| `--weapon dagger --skill 0.8` | pass | Superior, 103 g | 57 | 50 ms (audio start) | 0 | 0 | 273 s |
| `--weapon longsword --skill 0.8` | pass | Superior, 103 g | 58 | 50 ms (audio start) | 0 | 0 | 356 s |
| `--weapon axe --skill 0.8` | pass | Superior, 103 g | 57 | 67 ms (audio start) | 0 | 0 | 290 s |
| `--weapon spear --skill 0.8` | pass | Superior, 103 g | 57 | 67 ms (audio start) | 0 | 0 | 287 s |
| `--w 1190 --h 880` (skill 0.9) | pass | Superior, 103 g | 57 | 67 ms (audio start) | 0 | 0 | 272 s |

Dynamic resolution never triggered (scale stayed 1.0 in every run). The first 0.9 run failed only because I restarted the dev server under it; reruns passed. Runs other than the final 0.9, the 3 nights and the second showcase ran before the audio fix below.

Performance, each view alone, 2560x1440 Ultra, no frame cap (URL shots freeze game time, so this is the render cost):

| View | fps | GPU ms | Longest frame in 3 s | Load to ready |
|---|---|---|---|---|
| workshop | 179 | 5.58 | 10.7 ms | 5.9 s |
| anvil | 181 | 5.53 | 7.3 ms | 6.0 s |
| counter | 201 | 5.03 | 5.8 ms | 6.0 s |
| yard | 188 | 5.31 | 7.8 ms | 6.3 s |
| reveal | 182 | 5.65 | 6.9 ms | 5.9 s |
| rush, three clients | 202 | 4.90 | 7.0 ms | 6.4 s |
| showcase | 220 | 4.61 | 5.7 ms | 6.2 s |

Targets: steady 60 fps (met: min 55 to 60 in every bot run with the 60 cap; 4.6 to 5.7 ms GPU, so about 3x headroom), load to ready under 10 s (met: 5.8 to 6.4 s; the 7 s wish met), no frame over 33 ms after loading (met in normal play after the fix; see below). Low 0.99 ms, Medium 2.43 ms, High 5.76 ms GPU on the workshop shot, all render with 0 errors (`shots/p9-q-sheet.jpg`).

Long frames found and what was done (the bot now records every frame over 33 ms with Chromium's long-animation-frame data):
- Fixed: the first click or key built the AudioContext and three generated room reverbs inside the input event: one 50 to 76 ms frame. Now built during the loading screen; the first gesture only resumes it. After the fix the 0.9 run's longest frame is 17 ms and the 3-night run's 33 ms.
- Left: one 41 ms shader compile when a new client arrives at a night start (3-night run, night 2; seen as a 33 ms frame). Cause: a client material variant not compiled during loading. Fix would be to prewarm every client variant at load. Not done.
- Left (menus and dev tools only): loading the Showcase slot about 67 ms; the dev menu "start order" click about 170 ms.
- Load: one 67 ms frame during the loading screen (first frames, room reflection capture). Hidden by the loading screen.

Balance (tools/balance.mjs, 6 seeds each, 22 nights, the player improves a little each night):

| Skill | Night to adventurers | Knights | Nobles | Everything owned by night | Minutes to own everything | Grades over the run |
|---|---|---|---|---|---|---|
| 0.4 | 5 | 10 | 14 | 22 | 422 | Crude 2 %, Common 32 %, Fine 58 %, Superior 7 % |
| 0.55 | 4 | 7 | 11 | 16 | 292 | Common 4 %, Fine 24 %, Superior 72 % |
| 0.7 | 2 | 6 | 9 | 14 | 274 | Fine 3 %, Superior 73 %, Masterwork 24 % |
| 0.85 | 2 | 5 | 9 | 12 | 234 | Superior 15 %, Masterwork 74 %, Legendary 12 % |

Pay: grade multipliers Crude 0.5, Common 1, Fine 1.4, Superior 1.9, Masterwork 2.6, Legendary 3.5; tiers x1 / 1.5 / 2.1 / 2.8; +35 % tip when the wish is met. A full run is 4 to 7 hours (the brief asks for 2 or more).

Counts:

| Item | Count |
|---|---|
| Source files in `src/` (JS + CSS) | 273 |
| Lines of code in `src/` | about 31,200 |
| Tool scripts in `tools/` | 15 files, about 1,780 lines |
| Texture sets (colour + normal + roughness) | 18 |
| UI images (frames, plates, buttons, icons) | 35 PNG + title art; 25 icons among them |
| Backdrops | 3 |
| Client portraits | 12 (15 paintings, 3 redone) |
| Sound effects | 105 named effects (423 rendered variants) + ambience |
| Music | 3 tracks (workshop 5:37 before it loops, rush layer, shop) + 4 stingers |
| Clients | 12 in 4 tiers |
| Weapons / elements | 4 / 3 |
| Upgrades | 10 (2 to 3 levels each) + 3 materials to unlock |
| Minigames / lessons | 10 / 12 steps with lessons (29 lesson stops) |

## 7. Firefox

Tested: the stock Firefox 158 (headless, its own throwaway profile in `shots/.ffprofile`, never the owner's) loads the game from the dev server. All modules parse (a syntax or import fault would stop the page before any code runs). A new dev flag `&report=1` draws errors, load time and fps on the frame. Result for `?shot=workshop`, `anvil`, `counter` and `title`: headless Firefox on this PC cannot create a WebGL context at all ("Exhausted GL driver options", also with WebGL forced on in the profile). So no Firefox frame of the game exists, and none can be compared with Chromium.

Fixed from this: a browser without WebGL2 used to show a blank white page. It now shows a plain HEARTHSTEEL message saying WebGL2 is needed and how to turn on hardware acceleration (`src/core/gl-check.js`).

Code review for Chromium-only features: raw mouse (`unadjustedMovement`) has a plain pointer-lock fallback; the GPU timer extension is optional (the frame counter shows n/a, dynamic resolution uses frame time); the hand meshing workers are module workers with a main-thread fallback; no OffscreenCanvas, createImageBitmap options or audio worklets are used; the photo mode wheel now also handles Firefox's line-based wheel steps.

UNTESTED: real play in Firefox (rendering, look, fps, audio, pointer lock). It must be tried by hand once in a normal Firefox window.

## 8. Outside assets (exact list)

- npm libraries: three 0.187.0 (MIT), postprocessing 6.39.6 (Zlib), n8ao 2.1.1 (ISC); dev only: vite 8.4.1 (MIT), playwright 1.65.2 (Apache-2.0), sharp 0.35.6 (Apache-2.0).
- 3D characters: KayKit Character Pack: Adventurers 1.0 by Kay Lousberg, CC0 1.0 (license file `public/characters/LICENSE.txt`), https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0. Used: Knight, Barbarian, Mage, Rogue, Rogue_Hooded and their textures.
- Made with ChatGPT image generation (raw image and prompt for each in `assets-src/`):

| Group | Images |
|---|---|
| Surface textures | 19 (18 used: stone_wall, flagstone, cobble_floor, block_wall, planks, beam, forge_brick, leather, iron, parchment, snow, workbench, sandstone, straw, burlap, red_cloth, endgrain, rope; beam_v1 not used) |
| Backdrops | 3 (village through the door, village through the windows, night sky) |
| Title and loading art | 1 |
| UI kit | 10 (parchment and brass panels, medallion, banner, bar frame, strike ring, button, wax seal, grade stamp, divider) |
| Icon sheets | 8 sheets, cut into 25 icons |
| Client portraits | 12 (+3 repainted) |
| Total | 56 images |

Audit (Phase 9): no `.git` folder; every npm package is in CREDITS.md with its license; no font, audio, model, HDRI or remote URL in `public/`, `src/` or `index.html`; every ChatGPT image has its prompt file; the credits screen is built from CREDITS.md and shows "Built by Claude (Anthropic) from a brief by Drew". Gap fixed: the two textures in use for the floor and walls (cobble_floor, block_wall) were missing from CREDITS.md; added.

## 9. Untested or weak

- Sound was judged only by Drew's ears and by numbers. No critic can hear. Drew says the music and effects are "pretty great"; the helper's own guesses for the weakest sounds were the recorder, the drums, the dog bark and the grindstone.
- Firefox play is untested (section 7).
- The lessons were checked by the bot, not by a person yet.
- Look leftovers: left glove reads as bare skin and the tongs as a thin rod; bellows shape; client faces plain and torsos boxy; axe runes do not show on the cheek; a blue band in the flat of the reveal longsword; peach anvil body in some views.
- Long frames left: one shader compile (about 41 ms) when a new client arrives at night 2; loading the Showcase slot about 67 ms; the dev menu's "start order" about 170 ms.
- Medium and High presets look brighter and flatter than Ultra and Low (no light shafts); they work, but their look was never tuned.
- Deeper look work the critic asks for (new character heads and hands, a smith figure in the workshop frame) would cost a lot of usage: a decision for Drew.
- The second and third client queue spots were only checked by eye.

## 10. How to record the video

1. `npm run dev`, open http://127.0.0.1:5173/ full screen at 2560x1440 (Ultra is the default).
2. Title > Load > Showcase: night 9, nobles, every upgrade, the full weapon rack. Or New Game for the first night with Ylva's dagger.
3. Keys: H hides the UI, P photo mode (WASD fly, mouse look, wheel zoom, [ ] slow motion down to a pause; the whole game slows, a running minigame included, and the music ducks out), F frame counter, M mute, F2 dev menu (any order, jump to any step, reveal any weapon and grade, time of night and snow, "Autoplay every step" for hands-free footage).
4. A slow hammer hit: start the forge step, press P, press [ two or three times, fly the camera close, press ] to speed back up.
5. Fixed frames for comparison: `?shot=workshop`, `anvil`, `counter`, `yard`, `reveal`, `rush`, `showcase`, `title` (full list in README.md). Timelapse frames are in `timelapse/`.
