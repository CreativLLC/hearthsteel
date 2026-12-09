# Hearthsteel

A first-person blacksmithing game for the browser (three.js, WebGL2, Vite). Built by Claude (Anthropic) from a brief by Drew. Brief: `BRIEF.md`. Code map: `docs/ARCHITECTURE.md`. Outside assets: `CREDITS.md`. Final report: `FINAL-REPORT.md`.

## Run

- `npm install` once, then `npm run dev` and open http://127.0.0.1:5173/ (loads in about 6 s).
- `npm run build` makes `dist/`; `npm run preview` serves it on port 4173.
- Chromium or Firefox on Linux. Saves live in the browser's localStorage.

## Keys

| Where | Keys |
|---|---|
| Walking | WASD walk, Shift run, mouse look (click to capture), E use, Q apprentice, 1 2 3 switch orders, Esc pause menu |
| Station | LMB / Space main action, RMB / R second action, A D / arrows steer and choose, mouse aim, hold Tab skip the lesson, Esc leave |
| Anywhere | H hide UI, P photo mode, F frame counter, M mute, F2 dev menu, Enter begin the night (shop) |
| Photo mode | WASD fly, Q / E down / up, mouse look, wheel field of view, Shift fast, [ ] slow motion (1, 0.5, 0.25, 0.1, paused), P / Esc leave |

Slow motion and pause in photo mode act on the whole game, a running minigame included (the music ducks out while slowed).

## Recording tools

- Dev menu (F2): tier, night, gold, unlock all, start any order, jump to a step, reveal any weapon and grade, test cut, time of night and snow, bot skill and "Autoplay every step", quality. Dev sessions never write to your saves.
- Showcase slot: title screen > Load > Showcase. Night 9, noble clients, every upgrade, 25,000 gold, a full weapon rack and showcase table, three rich orders at once. Rebuilt fresh every time.
- Quality: Settings > Quality (Low, Medium, High, Ultra; Ultra is the default), or `?q=low|medium|high|ultra` in the URL.

## URL shots (fixed camera and scene, for comparable frames)

`?shot=<name>` with name one of: `workshop`, `anvil`, `anvil-idle`, `counter`, `yard`, `reveal`, `rush`, `showcase`, `title`, `pause`, `credits`, `notes`, `shop`, `nightend`, `saves`, `order`, `pay`, `door`, `weapons`, `weapon-flaws`, `blade-finish`, `mg-heat`, `mg-forge`, `mg-fuller`, `mg-normalize`, `mg-grind`, `mg-harden`, `mg-temper`, `mg-enchant`, `mg-polish`, `mg-hilt`, `cam`. Options per shot are in `docs/ARCHITECTURE.md`. Other dev flags: `?bot`, `?title`, `?nomusic`, `?noao`, `?nohaze`, `&report=1` (error, load and fps box drawn on the frame).

## Tools (`tools/`)

- `tools/dev.sh start|stop|status`: the shared dev server (no hot reload).
- `tools/shot.sh <shot|url> <out.png> [--q high] [--w 1920 --h 1080] [--uncapped] [--eval js]`: one screenshot in headless Chromium on the real GPU; prints fps, GPU ms, load time, console errors. Holds the browser lock and checks free video memory.
- `node tools/playtest.mjs [--skill 0.9] [--weapon axe] [--lessons] [--nights 3] [--showcase] [--w 1190 --h 880]`: the playtest bot plays through the real game and fails on console errors, UI overlaps, stuck states or fps under 50.
- `node tools/balance.mjs grid|grades|run|runs`: the economy and scoring model without a browser.
- `node tools/audio-check.mjs`: renders the music offline to WAV and checks it with numbers.
- `tools/gen-image.sh`, `tools/portrait.sh`, `tools/tex-process.mjs`, `tools/ui-process.mjs`: image making and processing (ChatGPT image generation, then code).
- `tools/lookstats.mjs`, `tools/compare.mjs`, `tools/closeups.sh`: look checks against the reference pictures in `docs/ref/`.

## License

MIT (see `LICENSE`). Outside assets and how every image was made: `CREDITS.md`.
