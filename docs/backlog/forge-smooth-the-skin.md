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
