# HEARTHSTEEL: the build brief

You are building HEARTHSTEEL, an original first-person blacksmithing game that runs in the browser. You build it mostly on your own, in this one long chat, over many hours. A person (Drew) gave the direction in this brief; after that, the work is yours. Drew may type a short note in the chat now and then; his notes win over this brief.

Why it matters: this build is the centerpiece of a YouTube video about how good AI has become. Drew will play the finished game on camera at 2560x1440 and tell viewers, honestly, how much of it the AI did by itself. So the bar is "people stop and say: an AI made that?!" Aim for the look of a premium indie game on Steam, not a tech demo.

The project folder is `~/projects/hearthsteel` (already set up: this brief, the reference pictures in `docs/ref/`, tools in `tools/`, and the files `PROGRESS.md`, `LOG.md`, `CREDITS.md`).

How to run this job:
- Run it on your own from start to finish. Drew already answered every question; the answers are in this brief. Do not ask him questions, do not offer "on its own vs step by step", do not stop to report between phases. Make each call yourself, write the reason in `LOG.md`, and keep going until phase 9 is done.
- Your chat may be compacted many times. Keep `PROGRESS.md` current (phase, done, exact next steps) so you can always pick up from it. After a compaction, read this brief and `PROGRESS.md` again before you go on.
- If you do stop (for example a usage limit), Drew will type "continue": then read `PROGRESS.md` and go on.
- Models (Drew's call, to save usage): you run on Fable 5.2 as the orchestrator only. Give the hands-on work (code, tests, images, screenshots, playtests, art critic scores) to subagents on Opus 5.5 (Agent tool, `model: "opus"`). You plan, split the work into clear tasks, check the results, make the hard calls, and keep `PROGRESS.md` and `LOG.md` current. Ask subagents for short reports, not file dumps, so your own context stays small. If you run on Opus 5.5 yourself (for example after Drew switches the model), keep going the same way.

---

## 1. The game in one paragraph

You are the smith of a small forge at the edge of a snowy northern village, at night. Clients walk in with orders ("a frost longsword, I ride north at dawn"). You make the weapon yourself, station by station, through the real steps of blacksmithing. Each step is a short, satisfying mini-game about timing, rhythm and balance. How well you do at each step becomes the finished weapon's quality and stats. The client tests it on the straw dummy in the yard, reacts, and pays you by quality. Gold buys better tools, better tools make better weapons, better weapons bring richer clients: villagers, then adventurers, then knights, then nobles. The mood is chill and cozy (fire, music, snow outside), with bursts of fun pressure when several orders overlap, like a gentle Overcooked.

## 2. Hard rules

1. Original game. Do not copy any existing game's name, characters, art, music or levels.
2. Everything is made by AI: by you in code, or with ChatGPT's image tool. Only one thing comes from outside:
   - 3D characters: one free CC0 character pack (see section 8). Nothing else is downloaded as art: no downloaded textures, 3D models, HDRIs, font files, sounds or music.
   - ChatGPT image generation (`tools/gen-image.sh`, see section 11) is yours to use wherever it gives a better result than code: textures (stone, timber, leather, iron, parchment), decals and signs, UI frames and icons, weapon and material icons, the loading screen and title art, client portraits (`tools/portrait.sh`), painted backdrops seen through windows and the door. Use it as much as it helps; the goal is the best result you can reach on your own.
   - Meshes, materials, shaders, effects, sound effects and music are made by you in code.
   - npm code libraries are fine (they are code, not art): `three`, `postprocessing`, `vite`, `playwright` (dev only), and small helpers if truly needed. List every one in `CREDITS.md`.
3. Work only inside `~/projects/hearthsteel`. No git. No `sudo`. No changes to anything outside this folder (no system config, no other projects). Network only for npm installs, the character pack download, and the ChatGPT image tools.
4. Never stop to ask a question. Drew is usually away while you work. Make the call, write why in `LOG.md`, and keep going. If something truly needs Drew (a download that needs a browser login, for example), add it to a "Needs Drew" list at the top of `PROGRESS.md` and work on something else.
5. Honesty: keep `CREDITS.md` exact (what came from outside, its license, its URL). The in-game credits screen shows the same list plus "Built by Claude (Anthropic) from a brief by Drew".
6. GPU safety (Drew's PC also runs a local AI model; if free video memory drops under 3 GB the desktop crashes): only one browser at a time, always close it, and before each screenshot run check free VRAM with `tools/vram.sh`. If it reports LOW, use the software renderer mode of `tools/shot.mjs` (`--soft`) or wait.

## 3. Target platform and tech

- Vite + three.js (WebGL2). It must run in Chromium and Firefox on Linux.
- Drew's PC: AMD Radeon RX 7900 XT, 2560x1440 recording area (16:9). Target a steady 60 fps at 2560x1440 at the highest quality setting. Provide quality presets (Low, Medium, High, Ultra) and default to Ultra; add dynamic resolution only as a safety net.
- `npm run dev` starts the game; it must load in under about 10 seconds. Show a styled loading screen while textures are generated.
- Saves in `localStorage` (auto-save after each order, plus a manual save slot menu with 3 slots).
- Any window size and aspect works; the UI is designed for 16:9.

## 4. The look (match the reference pictures)

Reference pictures are in `docs/ref/`. They are the target look, made with an image AI. Match their mood, color, lighting and UI style. They are not exact layouts.

| File | Use it for |
|---|---|
| `1-anvil.png` | The key shot. First-person at the anvil, sparks, the STRIKE timing ring, the heat bar. The overall look to match first |
| `2-order.png` | A client at the counter, the parchment order card, snowy street through the door (cold blue outside vs warm forge inside) |
| `13-workshop.png` | The whole room: where every station sits, the GOLD and NIGHT counters, station labels |
| `5-bellows.png` | Bellows mini-game and the forging heat bar with color bands |
| `6-ore.png` | Choosing materials: steel billets by quality, the glowing frost ore, the pinned order |
| `7-fuller.png` | Fuller groove mini-game at the anvil |
| `8-grind.png` | Grindstone, the HOLD THE ANGLE gauge, sparks (in the real step order the handle is not on yet) |
| `9-temper.png` | Temper colors strip (straw, gold, bronze, purple, blue) |
| `10-hilt.png` | Hilt assembly and the WRAP rhythm prompt |
| `11-testcut.png` | The test cut in the yard, ice burst, damage number, FROST STRIKE label. The yard is small: just the snowy patch right in front of the forge doors, fenced, with the dummy. No walking into the village |
| `4-reveal.png` | The finished-weapon reveal: light shaft, frost mist, MASTERWORK stamp |

Ignore small mistakes in the pictures (one shows a man at the test cut while the client is a woman; one shows the hand on the wrong side).

What makes the look:
- Two-color lighting: deep orange-gold forge fire inside, cold moon blue through windows and the open door. Strong contrast, deep warm shadows.
- Fire, embers floating, spark bursts on every strike, smoke, light shafts through haze, steam on the quench, snow falling outside.
- Hot steel glows by temperature (physically based black-body colors: dull red, cherry, orange, yellow, white) and cools over time.
- Rich, readable materials: rough stone walls, dark timber beams, worn leather, scorched wood, iron tools. Detailed but not noisy.
- Gloved first-person hands holding tongs and hammer, with weight and follow-through in the animations.
- UI: parchment and brass, gold trim, small and tasteful, short labels in a medieval-style font you build from canvas text (system serif fonts styled well are fine; no font files).
- Post-processing: filmic tone mapping (AgX or ACES), bloom on hot metal and fire, ambient occlusion, gentle vignette, very light film grain.

## 5. The stations and mini-games

The workshop has these stations. You walk between them in first person (WASD + mouse look, E to use, Esc to leave a station). Using a station moves the camera smoothly to a fixed close view, and the mini-game takes over. A heated blade can be carried with tongs between stations.

Real blacksmithing steps, in order, each as a mini-game. Keep each mini-game 10 to 40 seconds, readable, juicy (sound, sparks, camera kick, clear PERFECT / GOOD / MISS feedback).

| # | Step (real craft) | Station | Mini-game (timing, rhythm or balance) |
|---|---|---|---|
| 1 | Read the order, pick the steel and the magic ore (better steel = higher quality ceiling) | Material bench | Choose; the order card shows needs and budget |
| 2 | Heat to forging heat (orange to yellow). Too cold cracks the steel, too hot burns it | Forge + bellows | Balance: pump the bellows in rhythm to hold the color inside the target band on the heat bar |
| 3 | Draw out the blade and form the point and edges | Anvil | Rhythm: hammer strikes on the beat of the music (note track along the blade); each good strike moves the glowing shape toward the outline. Flip the blade on cue. Steel cools while you work: reheat when needed |
| 4 | Cut the fuller (the groove) | Anvil | Balance and timing: keep the fullering tool on the guide line while striking |
| 5 | Normalize 3 times (heat to non-magnetic, cool in air) to remove stress | Forge | Timing: pull it out when the magnet stops sticking |
| 6 | Rough grind the shape and bevels | Grindstone | Balance: hold the angle in the sweet spot while the wheel spins |
| 7 | Harden: heat evenly, then quench in oil or water. Risk: warps or cracks | Forge + quench trough | Timing + balance: dip at the right heat, keep it straight (steam burst) |
| 8 | Temper: reheat gently until straw-gold so it is tough, not brittle | Forge (low coals) | Timing: stop at the right color on the temper strip |
| 9 | Enchant (the fantasy step): set the magic ore's runes into the steel | Rune bench | Rhythm/sequence: trace the rune pattern in time; runes light up frost blue, fire red or lightning white |
| 10 | Polish and sharpen | Whetstone | Rhythm: smooth strokes on the beat; the edge starts to gleam |
| 11 | Assemble the hilt: crossguard, grip (wood + leather wrap), pommel | Workbench | Rhythm: WRAP prompts; pick hilt materials (better ones unlock with upgrades) |
| 12 | Hand over and test | Yard dummy | The client swings at the straw dummy; the element bursts (ice shards, fire, lightning arcs), damage numbers, the client reacts |

Not every weapon needs every step with equal weight (a dagger is shorter work than a longsword), and later in the game the player can skip or speed through steps they have mastered so it never feels like a chore.

Real-craft facts: research and use them so the game "knows" blacksmithing (heat colors, magnet test, normalizing, quench oil vs water, temper colors and what they mean, fullers, tangs, peening the pommel). Put short, true tips on loading screens and in a small in-game "Smith's Notes" book.

## 6. Weapons, elements, quality

- Weapon types at start: dagger, longsword, axe, spear. Shapes are built procedurally from the forging results (straightness, symmetry, bevel quality show on the model).
- Elements: frost, fire, lightning (from the ore). Each has its own rune colors, glow, particles and test-cut effect.
- Each step's score feeds stats: Sharpness, Balance, Toughness, Element Power. Combined into a grade: Crude, Common, Fine, Superior, Masterwork, Legendary.
- The finished weapon gets a reveal moment like `4-reveal.png`: light shaft, slow turn, mist or flames or sparks, grade stamp.
- Price = order base x grade multiplier x client tier, plus a tip if the client's special wish was met.

## 7. Clients, progression, pressure

- Client tiers: villagers (simple daggers and tools-like blades), adventurers, knights, nobles. Richer tiers pay much more, ask for harder weapons and nicer materials, and show up as reputation grows.
- Each client has a short story line and a special wish ("must not shatter in the cold", "light enough for a young squire"). Meeting the wish matters more than raw stats.
- Upgrades bought with gold: forge (heats faster, hotter), bellows, anvil (bigger timing window), hammers, quench oils (less warp), whetstones, rune chisels (stronger enchant), hilt materials (silver, gold, gems), workshop decor, and an apprentice who can work the bellows for you.
- Nights: each night is a work session with a few clients. Between nights: shop and upgrades screen.
- Pressure, the chill way: later nights bring 2 to 3 orders at once. A blade left in the forge keeps heating (and can overheat), a quench can wait but cools, clients have patience meters that slow down when you greet them. No game over, no harsh failure: bad work pays less and earns fewer reputation stars.
- Length: a full run is at least 2 hours to see everything, longer for completionists.

## 8. Characters and portraits

People must look great. They do not have to match the reference pictures.

- 3D bodies: find one stylized, rigged, animated CC0 character pack with medieval or fantasy people that you can download from the command line (candidates: the KayKit character packs by Kay Lousberg, Quaternius character packs; check GitHub mirrors, the creators' sites, or poly.pizza for direct GLB downloads). Confirm the CC0 license in the pack's own files and record the URL and license in `CREDITS.md`. If no pack can be downloaded without a browser, write the exact page to `NEEDS-DREW.md`, use simple stand-ins, and carry on.
- Make them look their best with tricks: color variations per client (tint maps, hair and cloth colors), small accessories you model in code (cloaks, fur collars, helmets, satchels, banners), a warm rim light from the forge and cold rim from the door, soft contact shadows, idle breathing, head turning to look at the player, a talk animation while their line shows, reactions (delighted, impressed, disappointed) after the test cut. Keep them at the counter and in the yard; they never need to walk far.
- Portraits: for each client type, take a clean screenshot of the 3D character and run `tools/portrait.sh <reference.png> <out.png> "<description>"`. It asks ChatGPT's image tool for a painted portrait in the style of `docs/ref/2-order.png`, based on your screenshot so face and clothes match. Use the portraits on the order card and in dialogue. List each portrait as "made with ChatGPT image generation" in `CREDITS.md`. If the tool fails, retry once, then use a stylized in-engine portrait render.

## 9. Sound and music (all in code, Web Audio)

- Music: good, warm medieval music, made in code. Instruments built by synthesis: a lute and a harp from plucked-string synthesis (Karplus-Strong with body resonance), a hurdy-gurdy style drone with buzz, a wooden flute with breath noise, a frame drum and low bodhran, hand bells. Modes like Dorian and Mixolydian. Real melodies with phrases and variation, not loops of random notes. Tracks: calm workshop night (the main one, long and varied), the busier rush layer, the shop/upgrade screen, short stingers for MASTERWORK and level-ups. One beat clock drives the music and the rhythm mini-games so hammer strikes land on the beat.
- Generate a room reverb impulse in code so everything sounds like it is inside a stone forge.
- Effects: fire roar and crackle, bellows whoosh, hammer rings (pitch by heat and weapon), sizzle, quench hiss and steam, grindstone screech, whetstone strokes, leather creak, coins, door and wind and snow ambience outside, element bursts.
- Volume sliders for music and effects; a mute key.

## 10. Showcase tools (needed for recording the video)

- Dev menu (F2): jump to any client tier or night, add gold, unlock all upgrades and materials, start any order (weapon + element), set time of night and snow amount.
- A "Showcase" save slot that starts late in the game: rich clients, best tools, visually spectacular weapons.
- H hides all UI. P toggles photo mode (free camera, slow motion). F toggles an on-screen fps counter.
- URL shots for screenshots and timelapse: `?shot=workshop`, `?shot=anvil`, `?shot=counter`, `?shot=yard`, `?shot=reveal` load a fixed camera and scene state, so frames are comparable over time.

## 11. Making images with ChatGPT

`tools/gen-image.sh <out.png> "<what to make>" [square|landscape|portrait] [reference.png ...]` asks ChatGPT's image tool (through the Codex CLI on this PC) for one picture. It takes 1 to 5 minutes; run up to 3 at once in the background while you keep coding. Tested and working on 2026-12-07.

Tips:
- Pass a reference picture from `docs/ref/` (or a screenshot of your scene) so the style and colors match the game.
- Textures: ask for a flat, evenly lit, top-down surface with no shadows, no objects and no perspective ("seamless tileable texture of ..."). Then make it truly seamless in code (offset and blend the edges, or use a stochastic tiling shader), and derive normal and roughness maps from it in code. Check the tiling in a screenshot.
- UI art and icons: ask for a plain dark or flat background so you can cut it out; make transparency in code (chroma key or a mask).
- Keep sizes sensible for the GPU (most textures 1024 or 2048; compress or resize in code).
- Save every prompt you used next to the image (`<name>.prompt.txt`) and list the images in `CREDITS.md` as "made with ChatGPT image generation".
- If the tool fails 3 times in a row (for example a usage quota), stop using it for a while and make that thing in code.

## 12. How to work (the process)

Phases. Do them in order; within a phase, choose your own tasks. A phase is done when its checks pass.

| Phase | Goal | Done when |
|---|---|---|
| 0 Setup | Project, tools, character pack, credits file, a first batch of ChatGPT textures | `npm run dev` shows a scene; `tools/shot.mjs` works; pack downloaded (or listed under Needs Drew) |
| 1 The room | The workshop interior and lighting that match `13-workshop.png` and `1-anvil.png` | Art critic (below) scores the `?shot=workshop` and `?shot=anvil` frames at least 7/10 against the refs |
| 2 Vertical slice | One full order: villager wants a dagger; every step as a basic mini-game; test cut; pay; save | The playtest bot completes the order with no console errors |
| 3 Feel | Every mini-game juicy and fun: timing windows, feedback, sound, sparks, camera | Critic and your own play notes say each one is satisfying; 60 fps at 2560x1440 |
| 4 Music and sound | Section 9 | You cannot hear, so check by rules: render 60 s of each track offline (OfflineAudioContext) to WAV in `shots/audio/`, then check with numbers: no clipping, steady loudness, clear phrase structure (melody repeats with variation every 4 to 8 bars), notes stay in the mode, instruments sit in separate frequency ranges. Beat clock locks to the rhythm mini-games. Drew will judge the sound by ear later (NOTES-FROM-DREW) |
| 5 Weapons and magic | 4 weapon types, 3 elements, reveal shot, test-cut effects | `?shot=reveal` critic score at least 8/10 vs `4-reveal.png` |
| 6 Clients | Characters, portraits, dialogue, reactions, tiers | `?shot=counter` critic score at least 7/10 vs `2-order.png` |
| 7 Progression | Economy, upgrades, nights, rush, save slots | Bot plays 3 nights; numbers feel fair (log them) |
| 8 Showcase | Section 10, credits, Smith's Notes, menus | All keys and shots work |
| 9 Polish | Raise every critic score toward 9/10; performance; bugs | Full bot run, no errors, 60 fps; FINAL-REPORT.md written |

The screenshot loop (the most important habit):
1. `node tools/shot.mjs <url> <out.png>` renders a frame with the real GPU (headless Chromium, tested on this PC at 60 fps). Look at every screenshot you take.
2. Compare it side by side with the matching reference. Be harsh. Name the 3 biggest differences (light, color, composition, detail, materials, UI), fix them, shoot again.
3. Art critic: for scores, start a subagent with fresh eyes, give it the screenshot and the reference only, and ask for a 1 to 10 score and the top 3 fixes. Never grade your own work.
4. Playtest bot: write `tools/playtest.mjs` (Playwright) that plays through an order with scripted inputs and fails on console errors, stuck states or fps under 50.

Timelapse (for the video, keep it small): only at the end of each phase, save one `?shot=workshop` and one `?shot=anvil` frame to `timelapse/YYYYMMDD-HHMM-phaseN-<shot>.png`. About 20 pictures in total, not more. (Your working screenshots for the loop above go to `shots/` and can be deleted any time.)

Logs:
- `PROGRESS.md`: "Needs Drew" list (if any), phase, what is done, exact next steps. Keep it short and current.
- `LOG.md`: date and time of each entry, decisions, problems, critic scores (append only). Log the start time of the build and the time each phase ends: the video reports how long the AI worked.
- `CREDITS.md`: every outside thing.
- When phase 9 is done: `FINAL-REPORT.md` (what you built, hours per phase from `LOG.md`, critic scores over time, what was hard, the exact list of outside assets), then set `STATUS: DONE` at the top of `PROGRESS.md`.

Make it great. When in doubt, choose the option that looks and feels better on camera.
