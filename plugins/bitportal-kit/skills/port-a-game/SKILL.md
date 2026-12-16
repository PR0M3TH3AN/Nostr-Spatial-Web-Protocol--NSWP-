---
name: port-a-game
description: Start here when asked to port a game that already exists (Three.js, Godot, or another engine with a web export) into BitPortal, or to add BitPortal support to a game. Gives the steps in order, each with the skill or guide that does it, the bar the port must pass before it is called done, and which steps are the human's.
---

# Port a game into BitPortal

A ported game is a world: a website with the kit's menu, controls, sign-in, saves, items and rooms, reached through doors. This skill is the order of the work and the bar at the end. Each step names where the how is written: another skill here, or a guide in the NSWP repository. Read that before you write code, and do not guess a call it does not name. The same steps, with every link, are `docs/port-a-game.md` in the NSWP repository.

**COMBATRIG is the reference design.** Use its game-owned interface as
the example for direct and door visits. Record every adapter gap and
assumption. Test each port independently, including the device checks below.

**COMBATRIG is the one port so far.** No game from outside this project has
yet been ported by these steps, so this guide lists its guesses: tell the
owner so before you begin, and write down each place you had to guess. That
list is the port's other result.

## Before you start

- **Which way in.** Three.js uses the kit itself: skill `add-the-kit-to-an-existing-site` says how to copy it in. Godot 4 uses the addon, `engines/godot/addons/nswp/`. Another engine with a web export uses the engine script, `engines/nswp-engine.js`, and Unity and Unreal are not done: say so. The engine's calls are in `docs/other-engines.md`.
- Call `arriveImmersive()` first thing at boot, before the game loads anything, so a visitor arriving in a headset stays in it (existing-site skill, Step 3).
- Read the agreement in the existing-site skill and follow `docs/world-owned-interface.md` in NSWP. Preserve the game's own UI across direct and door visits. Keep guest play and show Enter VR beside Fullscreen when supported. Remove redundant sign-in and storage paths. Test restoration, focus, account continuity and room continuity on every device.

## The steps, in order

Each step leaves a game that still runs. Check it at a desk before the next.

| # | Step | Where the how is |
|---|---|---|
| 1 | Arrival and doors: how they arrived, the Airlock, the way home | Skill `add-the-kit-to-an-existing-site`; skill `doors-and-announcing`, "Doors out of a world"; for an engine, `docs/other-engines.md`, "The crossing's room" |
| 2 | Game-owned menu, settings, pause and HUD. The Arch alone switches to visitor UI, and is a toggle: while that is up, the game's mark is in the Arch's spot and goes back (`docs/world-owned-interface.md`, "The Arch is a toggle"). | `docs/controls-kit.md`, "Using it" and "Sharing the screen with a world's own interface"; skill `controls-in-every-mode`, "Your world's own menu, beside the arch"; for an engine, `docs/other-engines.md`, "The same menu and the same sounds" |
| 3 | Controls in every mode: meanings, not keys | Skill `controls-in-every-mode`; for an engine, `docs/other-engines.md`, whose meanings are fewer: say which the game misses |
| 4 | Saves: the game's progress kept on the device and with their account | `docs/controls-kit.md`, "Keeping their progress"; for an engine, `docs/other-engines.md`, "Keeping a visitor's progress" |
| 5 | One trusted sign-in service reachable from the game and visitor controls. No game credential form. The game's own save screen may carry a Sign in press that opens the kit's sign-in. | `docs/controls-kit.md`, "Who the visitor is, and signing in"; for an engine, `docs/other-engines.md`, "The same sign-in" |
| 6 | Items: what a visitor carries works in the game, where it has a use for it | Skills `make-an-item` and `a-game-with-items`; for an engine, `docs/other-engines.md`, "Things visitors carry" |
| 7 | Other people: the kit's room; a game's own multiplayer still connects nobody to someone they blocked | `docs/controls-kit.md`, "People and the camera"; for an engine, `docs/other-engines.md`, "Other people" |
| 8 | The paid gate, only where the owner sells entry or keeps lists | `docs/integrating.md`, its row for a gate; for an engine, `docs/other-engines.md`, "A paid world's gate" |
| 9 | Announcing: the manifest, a signed note, a door to it | Skill `doors-and-announcing` |

Skill `a-game-with-items` says plainly where a world's code can't reach yet. Leave those parts out and say so.

## Done means this

Do not call the port done until each line holds and you can say how you know. What only a person holding a device can see, hand them as a list of exact things to look for. Never report it as seen.

- **Smooth on a Quest 3S.** Within "Keeping it fast" in skill `write-a-scene`, or say by how much it is over. Then the owner's own headset, with `?meter` in the address for numbers (docs/headset-checklist.md, "Measuring the frame rate"); a game without the kit's view controls calls `startMeter({ label })` from `@nswp/core` once before VR. To see where the time goes, the game calls `meterPhase("name")` from `@nswp/core` as each of its phases begins (its own names: a hangar, a briefing, the cockpit): the report gives each its start-up time, long tasks and VR frames, and its draw calls and triangles (`drawsP50`, `drawsMax`, `trisP50`, `trisMax`; both eyes, `views` a frame). The budget is `DRAW_BUDGET` from `@nswp/core`: 50 draws and 100,000 triangles an eye at the arrival. In a kit world, `?meter=live` shows them on a small card in view, red where over; a game with its own renderer passes `stats: () => ({ calls, triangles, views })` to `startMeter`.
- **Works in VR, at a desk and on a phone.** Skill `check-in-every-mode`, all three.
- **The kit's menu and controls.** The key left of 1 summons the game menu. Only the Arch opens the visitor interface, and while that is up the game's mark is in the Arch's spot, to go back. Shift with the key left of 1 stays the game's, for its own console. Every action has a meaning in all three modes: "What to check" in skill `controls-in-every-mode`.
- **No flat pages of its own mid-game.** Nothing opens a page, tab or window of the game's own while playing.
- **Saves kept.** Play, reload, and it is where it was. Signed in, on a second device, the same.
- **A way home.** Home in the menu, every door through the Airlock, and "The agreement, by hand" in skill `check-in-every-mode`.

## What is the human's

Keys, announcing and deploys, as skill `bitportal-kit` says under "Making ready, and the human's steps": stop there, say what will be sent and where, and give the exact command. Prices, and what a paid gate sells, are the owner's too.
