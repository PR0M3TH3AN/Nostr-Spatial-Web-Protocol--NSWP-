# Doors show their 360 picture clearly again, without the water

- **Asked:** 2026-12-16, by the owner: "Can we go back to our original doors 360 images? I decided that i no longer like
  that shader over the door images. This applies to all bitportal doors (accept the cyberspace door. That one is
  perfect.)"
- **Undoes:** the look from [doors-as-water-with-a-soft-picture](doors-as-water-with-a-soft-picture.md) (kit 0.135.0,
  0.136.0) and BitPortal's `DOOR_LOOK = "water"` (door-look.ts), for every door but the Cyberspace door.
- **Who:** the NSWP builder (the kit's door windows and halls: `createPortalWindow`'s `surface`, `createDoorHall`, the
  engine script, Godot's doors); BitPortal (the Room's walls and Cyberspace's halls, `DOOR_LOOK`).
- **State:** kit half built, 2026-12-16 (branch `doors-clear-again`): glass and `sharpen: "near"` are the kit's defaults. BitPortal's half is its PR 568. Owner Quest check 109.

## Decided (orchestrator, for UX, 2026-12-16)

- **Every door window is clear glass** (`surface: "glass"`): the 360 picture, still and sharp, seen as through a doorway,
  as before 0.135.0. No ripple, no shimmer, no blur, no deeper water over soft pictures. This becomes the kit's default
  for every door it draws (halls, worlds' own doors, the room, Godot), so every world matches without opting in.
- **The small soft picture stays as a stand-in only:** it shows, clear, while the full picture loads, then the full
  one takes its place. It is never left blurred under water. A door with no picture at all shows its colour field, still.
- **The Cyberspace door is untouched:** its hyperspace tunnel, warm neon and height (`createPortalGate`, main-door.ts)
  stay exactly as they are.
- **Loading:** the reason for the soft pictures (many doors, large pictures, 2026-12-04) still holds. Keep the hall's
  rule of full pictures on the nearest doors, and say in the PR how many full pictures a Cyberspace hall loads at once
  and what that costs on Quest.
- **BitPortal:** `DOOR_LOOK` to `"plain"`, and its halls and walls ask the kit for glass. `door-look.ts` stays as the
  one line that could bring the look back.

## Done when

The owner sees, live, in the Room, Cyberspace's halls and a world's door hall, each door's 360 picture sharp and still,
and the Cyberspace door unchanged. A Quest check for him: walk up to three doors in Cyberspace in the headset.

## What the kit does (2026-12-16)

- `createPortalWindow`'s `surface` defaults to `"glass"`: no ripple, shimmer, edge glow or `PORTAL_SOFT_WATER`. Water
  stays for a world that asks for it (`surface: "water"`). Nobody in NSWP passed `surface`, so every door the kit
  draws turns glass: worlds' own doors (`showThrough`), halls (`createDoorHall`) and the template's.
- `createDoorHall`'s `sharpen` defaults to `"near"`: the soft picture shows, clear, while the full one loads; then the
  full one takes its place on the nearest few (`HALL_PICTURES_MOST`: 8 at a desk, 4 on a phone or in a headset).
- Godot's doors never had water (nswp_portal.gd, no water shader), and the engine script draws nothing: no change.
- The Cyberspace door (`createPortalGate`, main-door.ts): unchanged. trials/main-door.mjs passes as before.
- Glass windows batch as water ones did: the batch carries each window's surface (window-batch.ts).
- Forge's portal volume (sites/forge/src/volumes.ts) uses the default and turns glass too; Astra can pass
  `surface: "water"` there to keep it.
- trials/doors-clear.mjs: before and after pictures of a room door and a hall door, full pictures loaded at a desk and
  in a made-up Quest 3, and the hall's draw calls at the Grove.

