# Baked lamp shadows in the guard room: a test

27 December 2026. Branch `claude/project-thread-cfyxal`, on top of `codex/forge-quest-join` at `9eaec9d5e`. Nothing here is
merged or released, and the join branch is untouched. The question: in a lit room, do lamp shadows read from a texture cost
less than the live ones, and look the same?

## What it does

- **Where:** only `?tour=guard` of a `--quest-tour` build (`roomMask` in `room-light.ts`). Every other page has the same shader as before.
- **Bake** (`room-mask-bake.ts`, in a light worker of its own): for the room one arrives in, those that touch it and those that touch
  these, as far as 12 m, every 4 cm of air gets the share of light that each lamp sends there. One RGBA texel holds four lamps. A second
  bank follows where more than four reach a room. Lamps that are off are baked too.
- **Read** (`room-mask.ts`): one texture read for all lamps, a second only for a lamp in the second bank, instead of up to four
  compared depths for each lamp. Colour, brightness and switching stay with the lamps.
- **Cells of air, not wall textures:** walls, trim, furniture and people share the one read, and no model needs texture coordinates.
  The price is memory: about 5 MB for the guard room's own bank, 35 MB for the three rooms with their banks and the padding between them.
- **Still live:** doors, lifts, crates, people and furniture on a track or with a body. Each is tested as a box in the shader, at most four
  to a room; with more, all shadows go back to live. So does a lamp that is moved, and a room that is changed, until it is baked again.
- **Furniture** at rest shades as the box around it, as in the live maps. Its true shape could be baked later without any cost in the picture.
- **Not done:** a bake for rooms further on as one walks, saving a bake with a world, turned rooms, and the sun, which stays live in all three.

## Checked without a graphics chip

- 3188 Forge tests pass, nine of them new, and the types check.
- The real shaders, with fine surfaces, sun shadows and reflections compiled in, link in ANGLE and draw without errors. The heaviest uses 16
  texture units with both stages counted, which is the limit the material trial holds. **There is no room for one more.**
- Pictures drawn in software of the bunk, the desk, a crate and the corridor: live and baked differ by 0.4 to 4.3 of 255 on average, mostly
  in lines at shadow edges. On the blankets, which lie just inside their bed's box, faint light patches show.
- Against exact shadows at 56,000 points of the guard room, live is 2.0 of 255 off on average and baked 2.6. Off by more than 25: live 2.6% of
  them, baked 2.6%.
- A crate put into the room casts its shadow in the baked picture too.

Not checked: `npm run gate`, any time on a graphics chip, the trial scripts in Chrome (only against a stand-in for its pages), and a headset.
The bake took 17 to 20 s on one cloud processor core. It runs beside the page, and shadows are live until it is there.

## On the laptop

    sh trials/forge-room-shadow-cost.sh

It installs this folder's packages, builds the tour, times live, baked and none (`forge-room-shadow-cost.mjs`: there and back,
twice, still and turning, at the laptop's window and at as many pixels as both eyes of a Quest 3S), walks to the corridor and back with
each (`SHADOWS=baked` in `forge-lit-walk.mjs`) and writes `.shots/lamp-shadows/summary.txt`, `live.png` and `baked.png`.

Decided beforehand: baked is worth building out if it comes within 2 ms of none, and the pictures and the walk look the same or better.
If baked saves less than a quarter of what live costs over none, keep the live ones.

## On the Quest

    node scripts/serve-local.mjs --lan --https --site sites/forge/dist

Open the address it prints, with `?tour=guard` after it, on the same Wi-Fi, and accept the certificate warning after comparing the fingerprint.
In VR: Travel, "Time lamp shadows". It bakes, then runs live, baked, none, none, baked, live, ten seconds each. From a local address it can
say frames a second and the longest wait. Graphics time comes only from BitBrowser and only on our own sites' addresses (`nswp.load`), so that
figure needs a release, which is the owner's decision.

## Where a frame goes

`sh trials/forge-room-parts.sh` builds the same tour and times the guard room with each part switched off by itself: bounced light, the lamps, corner darkening, wall detail, paint, edge smoothing, pixel count, and the parts of the baked read. It also adds one real 1024 shadow map of the strongest lamp, drawn from the shapes themselves with every frame and read by nothing, to see what that pass alone costs. The switches are in `trials/forge-room-switches.mjs`. They change uniforms or the material, never the world.

`lampSuppressedMs` in the lit walk now leaves out lamps whose shadows are baked. Before that it counted the live map's own waiting state in both, though the baked picture doesn't use it.
