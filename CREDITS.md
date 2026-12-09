# Credits

Everything not listed here was made by Claude (Anthropic) in code for this project.

## Outside art
- 3D characters: KayKit Character Pack: Adventurers 1.0, by Kay Lousberg (www.kaylousberg.com). License: CC0 1.0 (Creative Commons Zero, public domain; license file kept at `public/characters/LICENSE.txt`). URL: https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 (downloaded 2026-12-07). Used: Knight.glb, Barbarian.glb, Mage.glb, Rogue.glb, Rogue_Hooded.glb and their textures.
- Made with ChatGPT image generation (OpenAI): client portraits (from screenshots of the 3D characters), and these textures and art (raw image and its exact prompt in `assets-src/gen/`; made seamless, color-graded and turned into normal/roughness maps in code by `tools/tex-process.mjs`):
  - stone_wall.png (stone block wall)
  - flagstone.png (flagstone floor)
  - planks.png (timber planks)
  - beam.png (hewn timber beam; second try, first try kept as beam_v1.png, not used)
  - forge_brick.png (forge brick)
  - leather.png (worn leather)
  - iron.png (hammered forged iron)
  - parchment.png (aged parchment)
  - snow.png (packed snow)
  - workbench.png (scorched workbench top)
  - cobble_floor.png (small worn flagstones: the floor texture since Phase 1 round 2), block_wall.png (chunky stone blocks: walls, hearth and trim)
  - sandstone.png (grindstone wheel face), straw.png (bundled straw: dummy, broom), burlap.png (sackcloth: sacks, dummy head, rags), red_cloth.png (wool counter runner and cloths), endgrain.png (oak end grain: anvil stump top, log ends), rope.png (hemp rope: bindings, bellows rope coil)
  - Client portraits (Phase 6): ylva, bram, marta, kestrel, dorn, pip, aldric, corva, hamish, seraphine, osric, elsbeth (`public/portraits/<id>.jpg`, 512 square), each painted by ChatGPT image generation from a studio screenshot of the 3D character (`?shot=portrait`) in the style of docs/ref/2-order.png via `tools/portrait.sh`; raw images, reference screenshots and exact prompts in `assets-src/portraits/` (`<id>.png`, `<id>-ref.png`, `<id>.prompt.txt`); bram, marta and osric repainted 2026-12-08 after their 3D headgear changed (wool cap, hood, fur hat under the crown)
  - Backdrops and title art (graded and resized in code by `tools/ui-process.mjs` into `public/backdrops/` and `public/ui/title_art.jpg`): door_village.png (village street through the door), window_village.png (village view through the side windows), sky_night.png (night sky), title_art.png (title / loading key art)
  - UI art kit (cut out of a flat magenta, green or black background in code by `tools/ui-process.mjs` into transparent PNGs in `public/ui/`): panel_parchment.png, panel_brass.png, medallion.png, banner_label.png, bar_frame.png, ring_strike.png, button.png, seal_wax.png, stamp_grade.png, divider.png
  - Icon sheets (2x2 grids, split into single icons in code): icons_weapons.png (dagger, longsword, axe, spear), icons_elements_b.png (frost, fire, lightning, spark), icons_elements.png (star only; its other three icons not used), icons_stats.png (balance, toughness, power; its sharpness icon not used), icon_sharpness2.png (sharpness), icons_misc.png (coin, moon, hammer, book); shop upgrade icons (Phase 8): icons_shop_a.png (bellows, rune chisel, quench oil, apprentice's apron), icons_shop_b.png (hilt, decor banner, anvil, whetstone)

## Code libraries (npm)
- three 0.187.0 (MIT): 3D rendering (WebGL2)
- postprocessing 6.39.6 (Zlib): post-processing stack (bloom, tone mapping, vignette, grain)
- n8ao 2.1.1 (ISC): screen-space ambient occlusion
- vite 8.4.1 (MIT, dev only): dev server and build
- playwright 1.65.2 (Apache-2.0, dev only): screenshots and playtest bot (uses the system Chromium)
- sharp 0.35.6 (Apache-2.0, dev only): image processing for the texture tool
