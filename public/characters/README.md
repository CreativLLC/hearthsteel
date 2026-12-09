# Characters: KayKit Character Pack: Adventurers 1.0 (Kay Lousberg, CC0)

Source: https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 (raw copy in `assets-src/characters/`). License: `LICENSE.txt` here (CC0 1.0).

## Files
| File | Body parts (skinned meshes) | Rigid extras (all hidden/shown per client) |
|---|---|---|
| `Knight.glb` | Knight_ArmLeft/ArmRight/Body/Head/LegLeft/LegRight | Knight_Helmet (on `head`), Knight_Cape (on `chest`); hand.l: 1H_Sword_Offhand, Badge_Shield, Rectangle_Shield, Round_Shield, Spike_Shield; hand.r: 1H_Sword, 2H_Sword |
| `Barbarian.glb` | Barbarian_* (same 6 parts) | Barbarian_Hat, Barbarian_Cape; l: 1H_Axe_Offhand, Barbarian_Round_Shield; r: 1H_Axe, 2H_Axe, Mug |
| `Mage.glb` | Mage_* (same 6 parts) | Mage_Hat, Mage_Cape; l: Spellbook, Spellbook_open; r: 1H_Wand, 2H_Staff |
| `Rogue.glb` | Rogue_* (same 6 parts) | Rogue_Cape; l: Knife_Offhand; r: Knife, 1H_Crossbow, 2H_Crossbow, Throwable |
| `Rogue_Hooded.glb` | as Rogue, head = Rogue_Head_Hooded | as Rogue |

All weapons/shields/hats are loaded visible at once: hide the ones you do not want (`obj.getObjectByName('2H_Sword').visible = false`). Weapons sit under the bones `handslot.l` / `handslot.r`, so a game-made weapon can be parented there too.

Suggested casting: villager = Rogue / Rogue_Hooded / Mage without hat, all props hidden, earthy tints; adventurer = Rogue, Barbarian; knight = Knight; noble = Mage or Knight (no helmet) with rich tints + code-made fur collar / cloak / circlet.

## Rig
One shared skeleton in every file (identical bone names), root node `Rig`, 41 joints: `root, hips, spine, chest, head, upperarm/lowerarm/wrist/hand/handslot .l/.r, upperleg/lowerleg/foot/toes .l/.r` plus IK/control helper bones. Clips can be shared between files. Use `SkeletonUtils.clone` when spawning more than one copy.

## Animations (76 clips, the same set embedded in every GLB)
Useful here: `Idle`, `Unarmed_Idle`, `2H_Melee_Idle`, `Interact` (talk / hand over), `Use_Item`, `PickUp`, `Cheer` (delighted), `Hit_A`, `Hit_B` (disappointed flinch), `Block`, `Throw`, `Spellcast_Raise` (impressed), test cut: `1H_Melee_Attack_Chop`, `1H_Melee_Attack_Slice_Diagonal`, `1H_Melee_Attack_Slice_Horizontal`, `1H_Melee_Attack_Stab`, `2H_Melee_Attack_Chop`, `2H_Melee_Attack_Slice`, `2H_Melee_Attack_Spin`, `2H_Melee_Attack_Stab`, `Dualwield_Melee_Attack_Chop/Slice/Stab`, walking: `Walking_A/B/C`, `Walking_Backwards`.

Full list: 1H_Melee_Attack_Chop, 1H_Melee_Attack_Slice_Diagonal, 1H_Melee_Attack_Slice_Horizontal, 1H_Melee_Attack_Stab, 1H_Ranged_Aiming, 1H_Ranged_Reload, 1H_Ranged_Shoot, 1H_Ranged_Shooting, 2H_Melee_Attack_Chop, 2H_Melee_Attack_Slice, 2H_Melee_Attack_Spin, 2H_Melee_Attack_Spinning, 2H_Melee_Attack_Stab, 2H_Melee_Idle, 2H_Ranged_Aiming, 2H_Ranged_Reload, 2H_Ranged_Shoot, 2H_Ranged_Shooting, Block, Block_Attack, Block_Hit, Blocking, Cheer, Death_A, Death_A_Pose, Death_B, Death_B_Pose, Dodge_Backward, Dodge_Forward, Dodge_Left, Dodge_Right, Dualwield_Melee_Attack_Chop, Dualwield_Melee_Attack_Slice, Dualwield_Melee_Attack_Stab, Hit_A, Hit_B, Idle, Interact, Jump_Full_Long, Jump_Full_Short, Jump_Idle, Jump_Land, Jump_Start, Lie_Down, Lie_Idle, Lie_Pose, Lie_StandUp, PickUp, Running_A, Running_B, Running_Strafe_Left, Running_Strafe_Right, Sit_Chair_Down, Sit_Chair_Idle, Sit_Chair_Pose, Sit_Chair_StandUp, Sit_Floor_Down, Sit_Floor_Idle, Sit_Floor_Pose, Sit_Floor_StandUp, Spellcast_Long, Spellcast_Raise, Spellcast_Shoot, Spellcasting, T-Pose, Throw, Unarmed_Idle, Unarmed_Melee_Attack_Kick, Unarmed_Melee_Attack_Punch_A, Unarmed_Melee_Attack_Punch_B, Unarmed_Pose, Use_Item, Walking_A, Walking_B, Walking_Backwards, Walking_C.

Lengths 0.4 to 4 s (Idle 1.07 s, Interact 1.30 s, Cheer 1.67 s). No dedicated "talk" or head-look clip: do talking as `Interact`/`Idle` plus code head/chest bone offsets; turn the `head` bone toward the player in code after the mixer update.

## Textures and tinting
- One texture per character, embedded in the GLB (also here as `*_texture.png`, 1024x1024 RGBA, `rogue_texture.png` is shared by both Rogue files). One material per file: `<name>_texture`, metalness 0, roughness 0.5, doubleSided.
- Layout: a palette atlas, not painted detail. A grid of 8 columns x 4 rows of 128x256 px cells; each cell is one flat color as a soft vertical gradient (light at top, dark at bottom), some with a thin darker strip on the right edge. A few cells merge into wide gradient bands (bottom row). Every mesh face samples one cell, so **recolor = repaint a cell**: draw the atlas to a canvas, replace a cell's hue/value while keeping its gradient (multiply a grey version by the new color), make a `CanvasTexture` per client. Or in a shader, pick the cell with `floor(uv.x*8), floor((1-uv.y)*4)` and remap its color.
- Find which cell is cloth/hair/skin by sampling the atlas at a mesh's UVs (skin = peach cells top-left of each atlas).
- The colors are bright toy colors; in the dark forge, lower saturation a little and add roughness variation for a richer look.

## Scale and orientation
- As authored, about 2.3 units tall to the top of the head (knight with helmet about 2.5), feet at y=0, facing +Z. Chibi proportions (head about 45% of height).
- For a believable adult at the counter, scale by about 0.75 (1.7 m). Bones and clips scale with the root.

## Odd things
- Mesh names inside are Blender leftovers (`Cube.125`, `PrototypePete_body.020`); use the node names above.
- Some clips with `_Pose` and `T-Pose` are single-frame poses (length 0).
- Walking/Running/Jump/Idle are in place (no root motion). The Dodge clips move `root` about 0.25 along their direction (Dodge_Forward goes +Z, which confirms +Z is forward).
- Atlas cell edges: x = 0,128,...,1024; y = 0,256,512,768. The darker right strip of a cell is about 24 px wide.
