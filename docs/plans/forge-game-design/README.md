# A game starts with one thing that reacts

> “keep in mind that not every game will need cross world maps, or crafting or character stats or progression stuff.” — Adam, 27 December 2026

**Proposed · 1 of 4 · Pick only what you use**

With no choices, load and save nothing for games. No worker, meter, inventory, goal, map, menu row or empty wrist panel. One world is a whole game. In under a minute, point at the mat, choose **When somebody steps here**, point at the door, choose **Open**, then **Try it**. Walk off and back on. Time this with a first-time maker.

Each first use brings in just that piece. Derive imports from the steps left in the world. No setup page. A maker can remove the last use to drop its controls, code and data from the next release. Show dependent steps first. Offer to reconnect them, remove those uses together in one Undo, or go back. Keep old checkpoints tied to their release. Agents follow the same rule. “Make a puzzle room” adds no stats or crafting.

| Pick | Needs |
|---|---|
| Trigger | A source and response. A plain door works alone. |
| Talking | A speaker or recording and words. Replies may stand alone. |
| Items | A named thing and who holds it. Use directly, even without a menu. |
| Crafting | Items. A tool, station or lesson only if named. |
| Meter | One bounded value. A score can end with the round. |
| Goal | A named outcome. A switch alone can finish it. |
| Remember my place | One safe return point. Other pieces may opt into that save. |
| Map of worlds | Linked doors. Discovery may last just this visit. |

**Five games**

**Story walk** · Talking and triggers.<br>
A voice reads a letter when you reach the pier.<br>
Choose a reply to hear the ending. No numbers.

**Puzzle room** · Triggers only.<br>
Stand on the mat to open the shutter.<br>
The reflected light tells you which button opens the door.

**Race** · Triggers and a score meter.<br>
Pass the flags in order and earn a point at each.<br>
Cross the line to see your score. Restart clears it.

**Together** · Triggers only.<br>
Hold a lantern button to light a friend's path.<br>
Two people can hold it. It goes dark when both let go.

**Island** · Triggers, talking, items, crafting, meters, a goal and a save.<br>
Restart a bunker while something circles outside.<br>
A later chapter can add the map.

<div style="break-after:page"></div>

## 1 · One Director under every view — 2 of 4

**Read in code.** [PlayRules](../../../sites/forge/src/play-rules.ts) already turns eight local cards into [WorldDirector](../../../sites/forge/src/world-director.ts) rules with an output slot and no agents. [Circuits](../../../sites/forge/src/circuits.ts) carries 16 local signals, including reserved objectives. The Director has conditions, flags, counts, delayed events, skills, scenes and named calls. [Rule tools](../../../sites/forge/src/rule-tools.ts) shows a trace. Skipped conditions need an explanation.

**Proposed.** Keep one World Director. Cards edit simple rules. Wires show inputs and outputs. The life simulation supplies observations and carries out skills. Events enter the Director once. It tests conditions, commits changes and queues consequences for the next tick. Circuits display the result. A solo run lives locally. Only a shared campaign hands durable decisions to its writer. Start once per run. Restore steady levels with `reconcile` without pressing switches or replaying announcements. Show occupied channels. Advanced rules stay intact when a card cannot express them.

Install a Director like a skill through Tessera. Pin its publisher and revision, list needed skills, items, calls and places, check them against local offers, show missing bindings and preview before applying. Data only. Check nested types, names, targets and arguments. A call selects a checked operation by slot. No imported code.

## 2 · Make it with one hand

**Proposed.** Point at the generator. **When…** → press Start. **Only if…** → fuse fitted. **Then…** → light the hall. One big card, one picker, Back keeps your work. Point along the thread to see the fuse socket, bench and supply shed. **Why is this waiting?** shows the last press, “No fuse fitted”, who has it and the next place to look. Flag a key behind its own door. Walk the path to verify reach.

**Try it** at any step with test supplies, a missing character or a later time. Step once, rewind, then discard the copy. No real saves, room effects, rewards or trips. Desk clicks and taps use the same actions. Beside the card, **Ask an agent** previews the same checked edit as an agent command such as `addStep(generator, press, fuseFitted, lightHall)`. One confirmation, one Undo. No free-form command runs from a world.

## 3 · The player's wrist

**Read.** [Woodland Dive](../../forge-game-hud.md) has a station, filters and a refill. [Expedition](../../../sites/forge/src/dive.ts) checks revision, proximity and recent requests. The HUD delegates Bag actions to the kit.

**Proposed.** Show only chosen readouts. Raise a wrist for the current goal and charge, tap **Pocket** for held items. At the bench **Make fuse** shows “Wire 1 of 2 · find more at the shed”, a casing and reusable pliers. Pause offers Resume and Restart. The Arch keeps its controls.

<div style="break-after:page"></div>

## What the game remembers — 3 of 4

**Proposed.** Each entry names its owner, start and reset. Keep only the types in use.

| Type | Example |
|---|---|
| Item and tool | Whole count up to capacity. Wire is spent, pliers stay. |
| Recipe and station | Inputs, required tools, allowed bench, output, optional unlock. |
| Meter | Integer range and unit for health, stamina, charge, trust or score. |
| Goal | Waiting, active, done. A repeat names its reset. |
| Knowledge | A fact known by this player, character or group, with a source. |

Buttons, wrist and agents submit the same request. Check authority, revision, reach, stock, knowledge, tools and space together. Commit costs, output, unlock and result together or none. Retry by run, actor and request ID returns that decision. Reject changed inputs under the same ID. A new request cannot collect the same one-time reward. A game item stays in this game. Only a separate approved gift or sale through the kit can make a Bag possession.

## 4 · When to react

**Proposed.** Each row offers **Once** per player or together, **Every time**, or **Again after…** in game time. A cooldown permits the next fresh event. It never repeats a held condition.

| When | Rearm |
|---|---|
| Enter, leave, stay for five seconds | Track each occupant. Leaving cancels a stay. |
| Button, reply, tool fitted | Release, new choice, remove tool. |
| Weather changes, clock reaches dusk | Next change or next scheduled dusk. |
| Charge passes 80 | Fall below 75 first. |
| Seen, heard, person arrives | Lose sight, distinct in-game sound, new arrival. No microphone. |

Two players can each hear a personal clue. For a shared fuse the writer orders inputs, breaks ties by stable actor then command ID, checks the latest state and tells the second player “Already fitted”. Consume **Once** on success. Record failures and next wake. Cap chains, stop a looping rule and discard its pending effects.

## 5 · People can be missing

**Proposed.** Ask a character by role or name to go, say, teach, give, follow or attack. Check learned skills, target, permission, evidence and reach. The Characters team supplies movement and gestures. The life simulation uses the same outcome checks away from view, or waits if contact is required. An animation awards nothing. On refusal, lost skill, timeout or death release unspent claims. A diagram offers the same lesson as the missing mechanic, under the same completion key. A late reply cannot grant it twice.

<div style="break-after:page"></div>

## 6 · A table of worlds, only when wanted — 4 of 4

**Read.** [Volumes](../../../sites/forge/src/volumes.ts) open listed or addressed doors. [Journal](../../../sites/forge/src/journal.ts) checks maker, world and revision. [NSWP-12](../../../protocol/12-saves.md) scopes saves to the asking origin. [NSWP-02](../../../protocol/02-doors.md) crosses via the Airlock.

**Proposed.** On a table, join website cards by entrance and return door. Makers see dead ends. Players see discoveries and clues. Districts stay inside one site. An unlisted world can accept an exact visit. Ordinary visits carry no progress.

* **Kit** specifies permitted readers, proof, expiry, replay checks and optional controls. Agree protocol, schema, vectors and core before transfer.
* **BitPortal** checks consent, origins, entrances and maker-signed releases. Solo on one origin uses a local writer. Between origins, a client trusted by both signs a single-use receipt binding run, alias, trip, source, revision, destination and facts. Bunker alone sets “power on” for Lab. Lab alone sets “scanner learned” for Bunker. No facts in links. Never transfer private saves, keys, Bag rights or creator files.
* **BitHost** later admits players, orders play, signs shared decisions and restores snapshots and events. One campaign owns a run, roster, clock and facts across rooms, even for a split party. One writer decides. **BitBrowser** handles XR exit, gesture, focus and return.

Reserve before leaving. Confirm arrival and spend together. Cancel releases the hold. After Back, timeout or reload, look up that trip before retrying. Return the previous decision once settled. Offline, untrusted or outdated, keep the source recoverable. Guest saves stay local.

## 7 · Quest 3S

**Proposed, unmeasured.** Require 72 Hz before another site. Page under 4 ms, game handoff p95 ≤0.5 ms. Start with 64 campaign rules, eight actions each, 16 targets and 128 events per cause per tick. Respect the Director’s shorter chain limit. Pause solo on suspension. Compare empty, playing, editing, map and crossing. Measure downloads, memory, missed frames, p95/p99 work, lag, restore time and focus. Load no distant assets.

## 8 · Play in this order

**Proposed · ten minutes on the [island](../../backlog/forge-island-game.md), one website.**

* **0–2** Walk from the beach to the dark bunker. Crossing the sill wakes the radio. Answer “I'm inside” and the mechanic opens a shutter. Play this first with only a trigger and a reply.
* **2–5** The generator lacks a fuse. Fetch two wires and a casing beyond the broken fence. Something follows your footsteps.
* **5–8** Make one fuse at the bench, fit it and watch charge rise.
* **8–10** At 80%, return to the entrance. Its powered camera shows a dinosaur and the convoy the army denied.

Next, replay in a storm without the mechanic. Then close and resume at the bunker. Later, visit the lab website and return with a clue. Finally race a friend for the fuse.

**For the owner.** Should the creature be visible before power returns? I recommend footprints and sound until the camera works.
