# Port a game into BitPortal

The one place to start when an agent is asked to bring a game that already
exists (Three.js, Godot or any engine that exports to a web page) into
BitPortal: to make it a world on the spatial web, with the kit's menu,
controls, sign-in, saves, items and rooms. Each step below names the guide
or skill that does it. Read that, not this, for how. The kit's plugin has
this as a skill too: `plugins/bitportal-kit/skills/port-a-game/SKILL.md`.

**COMBATRIG is the reference design.** Use its game-owned interface as
the example for direct and door visits. Record every adapter gap and
assumption. Test each port independently, including the device checks below.

**COMBATRIG is the one port so far.** No game from outside this project has
yet been ported by these steps, so this guide lists its guesses: tell the
owner so before you begin, and write down each place you had to guess. That
list is the port's other result.

## Before you start

- **Which way in.** A Three.js game uses the kit itself (`nswp-sdk`). A
  Godot 4 game uses the addon. Any other engine with a web export uses the
  engine script. Unity and Unreal are not done: say so, and port only what
  the script covers. ([integrating.md](integrating.md), "Four ways to build";
  [other-engines.md](other-engines.md))
- Read [the agreement](integrating.md) and the [game interface standard](world-owned-interface.md).
  Inventory destinations and preserve the game's own presentation, options,
  pause and results. Replace duplicate sign-in, navigation and storage paths
  with shared services. Keep one entry experience per device.

## The steps, in order

Each step leaves a game that still runs. Check it at a desk before the next.

| # | Step | Three.js | Godot, and other engines |
|---|---|---|---|
| 1 | **Arrival and doors.** Read how the visitor arrived, send them on only through their Airlock, offer the way home. The crossing's room in place of the engine's loading screen. | Skill `add-the-kit-to-an-existing-site`; [add-your-site.md](add-your-site.md), "3. Welcome travellers"; skill `doors-and-announcing`, "Doors out of a world" | [other-engines.md](other-engines.md), "What has to happen", "The script", "The crossing's room" |
| 2 | Game-owned menu, settings, pause and HUD. The Arch alone switches to visitor UI, and is a toggle: while that is up, the game's mark is in the Arch's spot and goes back ([world-owned-interface.md](world-owned-interface.md), "The Arch is a toggle"). | [controls-kit.md](controls-kit.md), "Using it", "Sharing the screen with a world's own interface"; skill `controls-in-every-mode`, "Your world's own menu, beside the arch" | [other-engines.md](other-engines.md), "The same menu and the same sounds", "What an engine draws for itself" |
| 3 | **Controls in every mode.** Meanings, not keys: fire, reload, jump as the kit names them, so a headset, a desk and a phone each have them. | Skill `controls-in-every-mode`; [controls-in-every-mode.md](controls-in-every-mode.md); [controls-kit.md](controls-kit.md), "Casual and intense" | `NSWP.hands()` in a headset, `NSWP.press()` for every press, `jump` among the menu's events ([other-engines.md](other-engines.md), "The same menu and the same sounds", "Things visitors carry"); in Godot `NswpVisitor`. An engine has fewer meanings than the kit: say which the game misses |
| 4 | **Saves.** The game's progress as a save: on the device at once, and with their account when signed in, encrypted. The game's own storage of progress goes. | [controls-kit.md](controls-kit.md), "Keeping their progress"; [NSWP-12](../protocol/12-saves.md) | [other-engines.md](other-engines.md), "Keeping a visitor's progress" |
| 5 | One trusted sign-in service reachable from the game and visitor controls. No game credential form. The game's own save screen may carry a Sign in press that opens the kit's sign-in. | [controls-kit.md](controls-kit.md), "Who the visitor is, and signing in"; [integrating.md](integrating.md), "Signing in is not a world's job" | [other-engines.md](other-engines.md), "The same sign-in" |
| 6 | **Items.** What a visitor carries works in the game, where the game has a use for it. | Skills `make-an-item` and `a-game-with-items`; [making-an-item.md](making-an-item.md); [a-game-with-items.md](a-game-with-items.md); [controls-kit.md](controls-kit.md), "What they carry, and hold" | [other-engines.md](other-engines.md), "Things visitors carry" |
| 7 | **Other people.** The kit's room: joining, voices, chat, blocking. A game that keeps its own multiplayer must still connect nobody to someone they have blocked (the agreement, 11). | [controls-kit.md](controls-kit.md), "People and the camera", "Where the room's others are, for your scene"; [NSWP-06](../protocol/06-rooms.md) | [other-engines.md](other-engines.md), "Other people" |
| 8 | **The paid gate,** only where the owner sells entry or keeps lists. The world draws the gate; the visitor's sign-in address takes the money. | [integrating.md](integrating.md), "The defaults", a gate (`addGateControls`); [NSWP-10](../protocol/10-identity.md), "The front room" | [other-engines.md](other-engines.md), "A paid world's gate" |
| 9 | **Announcing.** The manifest at `/.well-known/nswp.json`, a signed note, a door to it. Signing and publishing stop at the human. | Skill `doors-and-announcing`; [add-your-site.md](add-your-site.md), "2. Announce yourself" | The same |

Where a step names something the game's kit doesn't have, the kit may be
older than this guide: [keeping-up.md](keeping-up.md). Where the kit stops
(a world's code can't yet hear where an item's shot landed, for one), say so
and leave it out: [a-game-with-items.md](a-game-with-items.md) says where.

## Done means this

The port is not done until each line holds, and you say how you know. What
only a person on a device can see, hand them as a list of exact things to
look for (skill `check-in-every-mode`); never report it as seen.

| The bar | How it is checked |
|---|---|
| Smooth on a Quest 3S | Within the budget in skill `write-a-scene`, "Keeping it fast" (about 100,000 triangles, 50 draw calls, four lights, no real-time shadows or post-processing), or say by how much it is over. Then the owner's headset with `?meter`, which reports frame times and missed frames: [headset-checklist.md](headset-checklist.md), "Measuring the frame rate". A game that doesn't use the kit's view controls turns the meter on with one line, `startMeter({ label })` from `@nswp/core`, before VR starts; `meterPhase("briefing")` as each of its phases begins shows where the time goes. The report gives each phase's draw calls and triangles (`drawsMax` and the others) against `DRAW_BUDGET` from `@nswp/core` (50 draws and 100,000 triangles an eye at the arrival); in a kit world `?meter=live` shows them live on a card in view, red where over |
| Works in VR, at a desk and on a phone | Skill `check-in-every-mode`; `node scripts/probe-world.mjs <address>` ([integrating.md](integrating.md), "Saying what devices a world is for") |
| The kit's menu and controls, the same as every world | The key left of 1 summons the game menu. Only the Arch opens the visitor interface, and while that is up the game's mark is in the Arch's spot, to go back. Shift with the key left of 1 stays the game's, for its own console; every action of the game has a meaning in all three modes (skill `controls-in-every-mode`, "What to check") |
| No flat pages of its own mid-game | Nothing opens a page, a tab or a window of the game's own while playing; keep the game's own panels inside the game |
| Saves kept | Play, reload, and it is where it was; signed in, on a second device, the same |
| A way home | Home in the menu, and every door through the Airlock: skill `check-in-every-mode`, "The agreement, by hand" |
| The agreement and the announcement | `nswp check <address>` once it is online ([integrating.md](integrating.md), "Checking your own world") |

## What is the human's

These are never the agent's; stop, say what will be sent and where, and give
the exact command (skill `bitportal-kit`, "Making ready, and the human's
steps"):

- **Keys.** Making a key is the agent's only when the owner asked for the
  world to be made ready, and only with the kit's `keygen`. Their real keys
  are never read, moved or asked for.
- **Announcing.** Publishing the note, and any list, to relays.
- **Deploys.** Putting the site online, and accepting any host's or relay's
  terms.
- **Money.** Prices and what is sold behind a paid gate.
