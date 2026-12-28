# Forge: Smooth works on the surface under the brush, wherever that is

Asked by the owner on 26 December 2026, of the session that builds the Forge's plants, which does the work on `codex/forge-skin-smooth`.

> smoothing is still kinda broken. Why is it concerned with whats ontop or under it? Its really wonky around overhangs and in caves and stuff. Cant it just smooth the outer skin and not try to equalize the entire voxel sphere within the brush? It should smooth in a predictable way regardless of if its in the side of an overhand, at the underside of a cave or on the floor of a cave or on the surface with nothing below or above it. All terrain tools should work as expected regardless of where they are editing.

## Done looks like

- Smooth evens out the surface the brush touches: open ground, a cave's floor, wall and ceiling, and an overhang from the side and from below. What lies behind that surface stays as it is.
- Raise, Lower, Level and Erode do the expected thing in the same places.
- Strokes saved before give the same ground to the last bit.
- A stroke isn't slower than before: see [sculpting at a real pace](forge-sculpting-at-a-real-pace.md).
- Tried on a desk and in a headset at all of those places.

It joins the terrain steps already waiting, which change the same files.

## Review branch

On layered ground, the signed field at the pointer determines which face is exposed. A 9 by 9 grid starts at that hit and follows the first matching rock-to-air crossing from the previous sample. Smooth averages opposing pairs on the patch. A missing sample drops its counterpart too. A steep edge, thin rock or nearby opposite surface reduces movement locally. A pass moves a sample by at most 420 mm. Dragging around a corner blends overlapping patches. To jump straight across the gap, release and begin a new stroke.

Raise pushes into air, Lower moves into the rock, and Level holds the first projected plane. The erosion patterns use local surface coordinates. Transport runs on the sampled face, so watershed has no off-patch catchment in a cave. Explicit volume tools still cut or fill a ball. Landscape elevation shifts the whole column, including tunnels. The single-surface path away from volume edits retains the existing height calculation.

### Save and replay

Only strokes with `skin` require format 31. Coordinate the pending 26–30 readers before enabling a combined build. An older editor must refuse an unsupported world. Original profile, volume and format 24 directional strokes keep their previous replay rules.

Each `skin.patches` entry corresponds to one point in `pointsMm`. Its first integer is signed X, Y or Z (1, 2 or 3, positive toward increasing coordinates). The remaining axes in XYZ order form the columns and rows. The next 81 integers are row-major samples spaced by the larger of 125 mm and one quarter of the radius rounded up. Zero marks missing rock. Bits 16–29 encode the crossing in signed millimeters along the chosen axis, biased by 8192. Bits 13–15 and 10–12 give inward and outward influence depths in 125 mm steps. Bits 0–9 store movement in field units biased by 512. Replay interpolates these values in a narrow band and skips disjoint stamps. It never recursively reruns the brush. Patch coordinates are relative to the hit for district translation.

### Remaining acceptance

Test the same route on desktop and Quest 3S. Start inside a tunnel, brush a bump on each face, then a dent on the overhang. Check the other side, cross a chunk boundary, undo, redo and reopen. Repeat after a long terrain history and check input, preview, replacement time and saved bytes. A controller ID in a unit test exercises shared editor logic only. Dense terrain, headset frame rate and live collaboration still need device tests.
