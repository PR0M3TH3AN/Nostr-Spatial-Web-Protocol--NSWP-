# Portals with a water surface, and a ripple where someone walks through

**Asked:** the owner, 2026-11-30, in BitPortal's session (relayed by
BitPortal on his "Yes, send it"):

> "can the portals have a water like shader over the 360 photo? Almost
> like the water shader from TF2 or Oblivion. Almost like a stargate or
> something? And have it do like a ripple from where a person walks
> through it? … Also, can we add a 360 photo for even the non-bitportal
> worlds we link to? If not then this water effect would help them to
> look better as well."

**State:** **live in kit 0.100.0** (2026-11-30): every portal window is water by default, with a ripple where the visitor crosses and where someone else left within 1.5 m of a door (`ripplePortal`, `presence.onGone`); BitPortal's doors too, over a 360, a flat preview or generated art. Not built: Godot. Not measured on a headset; the ripple not yet seen on a real graphics card (the owner's Quest check 15).

## What it is

1. **Kit: water on `createPortalWindow`** (`nswp-sdk/three`), so every
   world's portal gets it, not only BitPortal's doors. The 360 behind is
   bent by slow moving ripples, with a faint shimmer and a soft glow at the
   edge of the mask (the arch).
2. **Kit: a ripple from a point.** Rings spread from where someone crossed
   and fade.
3. **The same over a flat picture and over generated door art**, so a
   world with no 360 looks better too.
4. **BitPortal:** a ripple at the crossing point when the visitor walks
   through a door; after "Join the room", for other people's crossings
   too, from where they crossed.

## Names (given by the orchestrator, rule 11)

- `PortalWindowOptions.surface?: "water" | "glass"`: `"water"` is the
  default; `"glass"` is the window as it was (no motion).
- `PortalWindowOptions.picture?: "pano" | "flat"`: `"pano"` (default) is
  a 360; `"flat"` is a flat preview or generated art under the same
  surface.
- `ripplePortal(window, at, strength = 1)`: exported from
  `nswp-sdk/three`; `at` is a point in the world, taken to the nearest
  point on the window.
- `PORTAL_WATER = { ripples: 8, rippleS: 2.5 }`: how many rings at once
  (the oldest gives way) and how long one lasts.

## Must

- One material, no second render pass: it has to cost next to nothing on
  a Quest. Say the measured cost in the pull request.
- Under the kit's reduced-motion setting the surface is still and a
  ripple is a brief brightening, not movement.
- A window made before this (no options) keeps working; only its look
  changes.

## 360s for worlds that aren't BitPortal's

A door shows a 360 only from the world's own signed preview, mirrored by
BitPortal, its hash matching the world's announcement (spec 5.8), and
BitPortal contacts no world's site before its door is opened (5.7). So
BitPortal can't take its own 360 of someone else's world and show it as
that world's. What can be done:

- (a) mirror every listed world's published preview that isn't mirrored
  yet (a curator's data pass);
- (b) richer generated door art, under the water (item 3 above);
- (c) a curator's own picture for a door, shown as BitPortal's art and
  labelled so, never as the world's preview. The owner's decision; open.
