# A world can skin its UI completely, and the visitor can always get back to the client's

- **Asked:** 2026-12-09, by the owner, after `client-bar-in-the-worlds-colours`: "and eventually some worlds might want
  to skin the UI completely. Like i know CombatRig will have a very different looking UI. So the UI should be data
  driven and modular/dynamic. or maybe we can have the UI be hidden unless the world calls it with a bitportal UI
  button in its UI? Not sure how exactly to structure that. But HUD and UI both on flat screens and in VR need to be
  customizable while also accessable back to the bitportal HUD somehow"
- **Who:** the NSWP builder (the design, NSWP-02's words, the kit); BitPortal (its shell); COMBATRIG (the first world
  to try it; `game-worlds-kit-gaps`).
- **State (2026-12-09):** `building`. Step 1 (the words in NSWP-11 and NSWP-02, core's `ui-skin.ts`, `vectors/ui-skin.json`) is merged (NSWP 1392). Step 2, the kit's drawing at a desk, on a phone and in a headset, with `controls.setSkin`, `controls.openMenu`, own as the mark and the visitor's own look (`ownLook`), is in the NSWP builder's PR; then the template, BitPortal and COMBATRIG; named `hud` with `own` for the plan's Quiet (the plan says why). Before: `docs/plans/worlds-skin-their-ui.md`, with pictures sent to the orchestrator,
  who answered its decisions the same day (D1, D2, D3 yes). Built in the plan's order after the crossing card and
  BitLogin's Allow. Before the plan: the orchestrator's structure below, to be designed by the builder as a plan with
  pictures before code. What exists: the kit's quiet form (one button in a corner, the mark: `the-mark-everywhere`), the
  summons (the key left of 1, two fingers held still; held B or Y in a headset), and the world's keys on the
  client's bar (`menus-are-the-clients`).
- **Builds on:** `client-bar-in-the-worlds-colours`, `menus-are-the-clients`, `the-mark-everywhere`,
  `intent-in-every-mode`, `game-worlds-kit-gaps`.

## The structure (the orchestrator's, 2026-12-09)

Three levels a world chooses from, as data in its page (and its `world.json`), the same on a flat screen and in a
headset:

1. **Full** (today's, the default): the client's bar, menu and panels, in the world's colours
   (`client-bar-in-the-worlds-colours`), with the world's own keys on it.
2. **Restyled:** the same pieces, drawn from the world's skin as data: colours, corner shape, a type from a short
   list, an icon set, where the bar sits, how large. The kit's HUD is made of pieces (bar, console, panels, prompts,
   meters) each drawn from that data, so a world can restyle one and leave the rest.
3. **Quiet:** the world draws all of its own HUD (COMBATRIG). The client shows only the mark in a corner, small, in
   the world's colours, and in a headset nothing until it's called.

**Always back to the client, whatever the level:**

- the mark (flat), which a world can dim but never remove or cover;
- the summons (the key left of 1, two fingers held still; held B or Y in a headset), which no world can take;
- and, as a convenience, a world's own "BitPortal" button: the world sends `{ nswp: "menu", open: true }` and the
  client opens its menu. Never the only way back.

**Always the client's, at every level:** sign-in, the wallet, files, purchases, leaving, and the visitor's own
settings. A world asks for them; the client draws them, so no world can draw a copy.

**The world's actions as data:** its keys (Fire, Reload, Map…) are declared once, as the kit's `controls.means`
already does. In full or restyled the client shows them; in quiet the world draws them. Either way, remapping,
captions and the VR console read the same list, so nothing a visitor can do is lost when a world skins it.

## Done looks like

A plan in `docs/plans/` with pictures of all three levels at a desk, on a phone and in a headset, and of the way
back at each. The builder sends it to the orchestrator before code; then NSWP-02's words, the kit, BitPortal's shell,
and COMBATRIG as the first quiet world.
