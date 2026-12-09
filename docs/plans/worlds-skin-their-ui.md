# A world skins its UI, and the visitor can always get back to the client's

The plan for `docs/backlog/worlds-skin-their-ui.md` (the owner, 2026-12-09: "HUD and UI both on flat screens and in
VR need to be customizable while also accessable back to the bitportal HUD somehow"). It follows the orchestrator's
structure: three levels a world chooses from, as data, and the same ways back at every level. It is written before
any code, with pictures. Nothing here is built.

## Pictures

These were taken on 2026-12-09 in the Grove as built, sealed, at a desk (1280×760), on a phone (390×844, touch) and
in a made-up Quest 3. They were sent to the orchestrator and are not committed.

- **"Full"** is today's kit.
- **"Restyled"** is a stand-in skin put on the kit's real HUD: its colours through `setTheme`, plus five CSS rules for
  square corners, a monospace type in capitals and the bar at the top.
- **"Quiet"** is the kit's own playing form (`setPlaying`, the mark top right), with a made-up game HUD drawn by the
  page over the world: health, ammo, a map, a round clock, a crosshair, and the game's own "BitPortal" button.

| Picture | What it shows |
|---|---|
| `desk-1-full`, `desk-2-full-menu` | Full at a desk: the title card, the bar, the mark; the menu open |
| `desk-3-restyled`, `desk-4-restyled-menu` | Restyled: the same pieces in the world's skin, the bar at the top |
| `desk-5-quiet` | Quiet: the world's HUD, and only the client's mark (top right) |
| `desk-6-quiet-way-back` | The way back: the menu over the world's HUD (the mark, the summons, or the world's own button) |
| `phone-1` to `phone-6` | The same six on a phone |
| `headset-1-full`, `headset-2-full-menu` | Full in a headset: the wrist bar and the console |
| `headset-3-restyled-menu` | Restyled in a headset: the console and bar take the skin's colours |
| `headset-4-quiet` | Quiet in a headset: nothing of the client's until it is called |
| `headset-5-quiet-summoned` | The way back in a headset: the menu button (Y) held brings the console |

## What the pictures showed

1. **One skin reaches every mode already, for colour.** `setTheme({ accent, ink, glass })` recoloured the flat HUD,
   the phone's thumb bar and the headset's console and wrist bar together (`headset-3`). The headset's console is
   drawn from the same pieces as the flat HUD. So "restyled" is one piece of data the kit draws everywhere, not three
   skins.
2. **Shape and type are not data yet.** Corners, type, the bar's side and the icon set could be changed only by CSS
   rules put into the HUD's shadow root. A world can't do that, and it shouldn't: they become skin fields (below).
3. **Today's quiet form keeps the bar on a phone,** by design: "Where the visit started by touch the bar stays"
   (`setPlaying`). In `phone-5` it covers the bottom of a game's own HUD (its health and ammo). A world at the
   Quiet level needs the bar to step aside on a phone too. Its actions are then the world's to draw (decision D1).
4. **The way back works today at every level.**
   - At a desk, the mark (top right) and the summons (the key left of 1) open the menu over the world's HUD.
   - On a phone, the mark does.
   - In a headset, the menu button held (`headset-5`) does.
   No world can take these: the summons is the client's own key (NSWP-11).
5. **The world's own "BitPortal" button needs nothing new on the wire.** A framed world already says a menu key
   upward (`{ nswp: "menu", key: "menu" }`, core `MENU_KEYS`). The kit gives it one call, `controls.openMenu()`.
   This opens the client's menu where a client draws it, and the kit's own menu where none does.

## The three levels, as data

**As built (2026-12-09):** the field is `hud`, and the level called Quiet here is `own`. The console's presence
already says `level` with `full`, `quiet` and `hidden` (NSWP-11, "The world leads"), in the same description a client
reads, and `quiet` there means something else (the keys are the world's). Below, "Quiet" is the plan's word for
`own`. The words are in NSWP-11, "A world's skin", and the look word that carries it upward in NSWP-02.

In `world.json` (and the same from a page, `controls.setSkin`), checked by core like every other field:

```json
"ui": {
  "hud": "full",
  "skin": {
    "accent": "#7cf0c8", "ink": "#e8fff6", "glass": "#04130f", "warn": "#ff7566",
    "corners": "square",
    "type": "mono",
    "icons": "line",
    "bar": "top",
    "size": 1,
    "pieces": { "bar": { "corners": "round" }, "meters": { "accent": "#ff5a36" } }
  },
  "mark": { "corner": "top-right", "dim": 0.6 }
}
```

| Field | Values | Meaning |
|---|---|---|
| `hud` | `full` (default), `restyled`, `own` | How much of the client's UI is drawn |
| `skin.accent`, `ink`, `glass`, `warn` | `#rrggbb` | Today's theme colours, as the world's |
| `skin.corners` | `round` (default), `soft`, `square` | |
| `skin.type` | `sans` (default), `mono`, `narrow`, `serif` | Each is a system font stack: no font file is fetched |
| `skin.icons` | `line` (default), `solid` (as built: `bold`, the same icons with a heavier line, since the kit has one set of drawings) | The kit's two icon sets. A world's own icons are later, and only as the kit's shapes |
| `skin.bar` | `bottom` (default), `top` | Where the bar sits at a desk and on a phone. In a headset the bar is on the wrist either way |
| `skin.size` | 0.85 to 1.25 | Multiplied by the visitor's own size, never in place of it |
| `skin.pieces` | `bar`, `console`, `panels`, `prompts`, `meters` | Any of the fields above for one piece only |
| `mark.corner` | the four corners | Where the mark sits at the Quiet (`own`) level |
| `mark.dim` | 0.4 to 1 | How faint the mark is. It can never be 0, covered, or moved off screen |

- **Full** draws the client's bar, menu and panels in the world's colours (`client-bar-in-the-worlds-colours`), with
  the world's keys on the bar. `skin` is read for colours only.
- **Restyled** draws the same pieces, each from `skin` and its `pieces`. A world can restyle one piece and leave the
  rest.
- **Quiet** means the world draws all of its own HUD. The client draws only:
  - the mark, in the world's colours, at `mark.corner`, at a desk and on a phone, the bar stepped aside on a phone too
    (D1);
  - nothing in a headset until it is called.

The menu, once opened, is drawn at every level in the skin's colours, and in its shapes when Restyled.

**The visitor's own settings win.** Their size, motion and contrast still apply on top of any skin. There is a new
row under You, "Use BitPortal's look in every world" (off by default), for a visitor who reads one look better than
another (D2). It adds a choice and narrows nothing.

## Always back to the client

At every level, in every mode:

1. **The mark** at a desk and on a phone: a world can dim it (`mark.dim`, 0.4 at least) but never remove, cover or
   move it off screen. The kit draws it above the world's own HUD layer, as the menu is.
2. **The summons:** the key left of 1, two fingers held still, or the menu button held in a headset. No world can
   take it.
3. **The world's own "BitPortal" button,** as a convenience: `controls.openMenu()`. It is never the only way back.

**Always the client's, at every level:**
- sign-in, the wallet, files and purchases (the VR way's asks);
- leaving, and the crossing and its card;
- the visitor's own settings.

A world asks for these; the client draws them, in the skin's colours, so no world can draw a copy.

## The world's actions, as data

A world's keys are declared once, as `controls.means` already does: Fire, Reload, Map, and so on.
- At Full and Restyled, the client shows them on its bar.
- At Quiet, the world draws them.
- Either way, remapping, captions, the headset console's list and the tag over a held thing all read the same list.

So nothing a visitor can do is lost when a world skins it. Core checks that a Quiet world still declares its actions,
and `nswp check` warns when it declares none.

## Decisions

Answered by the orchestrator, 2026-12-09: D1, D2 and D3 yes, with the conditions written under each.

- **D1. A phone at the Quiet level: does the bar step aside?** Recommended: yes. The world's actions are then the
  world's to draw: its own touch buttons, which it declares as `controls.means`, so captions and remapping still read
  them. The kit's movement stick stays the kit's at every level. Not drawing it would leave a phone visitor unable to
  walk in a world that forgot to.
  **Yes,** on two conditions. The mark stays on screen at every level on every device. A Quiet world that declares no
  actions keeps the bar, so the check's warning is also the fallback that is used.
- **D2. "Use BitPortal's look in every world"** under You. Recommended: yes, off by default. It is the visitor's own
  way to read a world that styled itself in a way they can't read, and the mark and the summons already guarantee the
  way back.
  **Yes,** off by default, and kept per visitor.
- **D3. Type as system font stacks only** (no font files) to begin with. Recommended: yes. A font file is weight and
  a fetch from the world, and the client draws in it. A world's own font can come later, as one of a short list the
  kit ships.
  **Yes, for now.** A world's own font files would need the client's CSP `font-src` widened, and CSP is the owner's
  word. They are a later backlog item, `worlds-own-font-files`.

## Order, after the agreement

1. **Words (NSWP-02):** the `ui` field, the three levels, and what is always the client's. This includes:
   - core's cleaning of `ui`, with generated vectors;
   - `nswp check` warning about a Quiet world with no actions, which then keeps its bar (D1). As built, a world's
     actions are said only at run time (`controls.means`), so no check of its files can see them: core's `uiHudNow`
     keeps the bar while a world means none, the world says `hud` upward as drawn now, and the kit says so in the
     console once (step 2). The template's check reports `uiProblems` (step 3).
2. **The kit:**
   - the HUD's pieces drawn from `skin`: corners, type, icons, the bar's side and size, per piece;
   - the headset console from the same;
   - `controls.setSkin` and `controls.openMenu()`;
   - the Quiet level as only the mark on a phone too (D1), and the You row (D2);
   - unit tests, and a trial with pictures of all three levels in all three modes and of each way back;
   - the kit docs, the template's README and RULES, and the skill.
3. **The template:** `world.json`'s `ui` read by the plumbing, with the plumbing re-recorded, after a release carries
   2.
4. **BitPortal's shell:** draws its menu and bar in a framed world's skin and level. Its own question for BitPortal.
5. **COMBATRIG** as the first Quiet world.
