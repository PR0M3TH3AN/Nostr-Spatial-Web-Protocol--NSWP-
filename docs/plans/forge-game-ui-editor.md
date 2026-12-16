# Optional game interfaces for kit worlds

The first local implementation is documented in [Building a game HUD in Forge](../forge-game-hud.md). The design below includes future capabilities and illustrative data. Use the kit decoder for the implemented format. See the [maker request](../backlog/forge-game-ui-editor.md) and [visitor and editor split](../backlog/forge-worlds-are-bitportal-worlds.md).

## First playable example

A maker opens Woodland in the Forge, then chooses **Game interface**. The preview looks like the published room. All game pieces are off. Turning on **Other** creates a meter. Name it Oxygen, bind it to the world’s diving rule, choose an edge or a wrist, then scrub a preview value from 100 to 20. The meter shows 20, a low mark and an icon even without colour. The author can select a second piece, a crafting menu, and bind a row to the local air refill recipe. The preview can simulate unavailable ingredients and a successful refill without modifying any real possessions.

In play, the visitor sees Oxygen only when the world reports a diving state. Point at the refill station and select Refill. The world checks the action, consumes the ingredients once and updates the meter and inventory together. A nearby agent offered the same recipe can request the same action for itself. Opening the arch pauses game input and clears the game menu. The kit keeps its own HUD, identity, privacy, Bag and route home. A world with no enabled pieces allocates no extra drawing surface or update loop.

## Who builds what

| Owner | Deliverable |
| --- | --- |
| Kit builder | Versioned data types, strict decoder, capability checks, value subscriptions, action dispatch, accessible panel and meter rendering, controller focus, safe areas and conformance fixtures in a template world |
| Forge | Composition, placement, live simulated values, import review, save, undo, publishing, dependency pinning and a preview using the same kit renderer |
| World author | Approved state providers, item permissions, named actions, recipe rules, costs and authoritative results. The Director may update game state through those rules |
| BitPortal and BitLogin | Account, Bag and approved handoff through doors. A maker confirms publishing using their own signed-in identity |
| Tessera and kit maintainers | Agree on a searchable data package type, compatibility metadata and publication vectors before publishing any package |

The kit example must work without importing Forge. The playground and COMBATRIG can adapt their existing meters to that API. Worlds with an existing interface opt in one piece at a time.

## Proposed data, version 1

A piece declares an id, role, visible label, the data it needs, presentation tokens and optional action bindings. A layout declares enabled instances with unique ids, slots, order, bindings and a pinned piece reference. Built-ins ship with the kit. Imported references include maker, immutable event id, version and SHA-256 of canonical data. Local edits create an override or a fork carrying attribution. A missing binding appears in the editor with a repair action. In play the affected piece stays hidden or its action stays disabled.

```json
{
  "schema": "game-layout/1",
  "pieces": [
    {
      "id": "air",
      "builtin": "meter",
      "label": "Oxygen",
      "value": "self.oxygen",
      "visibleWhen": "self.diving",
      "lowPercent": 25,
      "slot": "edge-end",
      "xrSlot": "wrist",
      "style": "cool"
    },
    {
      "id": "station",
      "builtin": "menu",
      "label": "Refill station",
      "slot": "panel",
      "rows": [
        {"label": "Refill", "action": "craft", "recipe": "air-refill"}
      ]
    }
  ]
}
```

The world registers self.oxygen as a bounded numeric value with current, minimum, maximum, unit and revision, and self.diving as a boolean. Names resolve in a registry. They cannot traverse objects or run expressions. Unavailable values show a gap while stale, with no invented zero or division by zero. Each binding declares scope, visibility and accessible text. Unknown versions, duplicate ids, invalid ranges, unbounded strings and circular references fail validation. A kit decoder accepts no HTML, CSS, scripts, arbitrary shader text, network destinations or executable plugins.

| Piece | Source and interaction |
| --- | --- |
| Health | Current and maximum from the world’s authorized player state. Support segments or a continuous bar and a text reading |
| Stamina | World movement provider with sprint and recovery state. Disabling the bar leaves movement rules alone |
| Other | A named world value such as oxygen, magic or fuel, with optional visibility flag, low threshold, icon and units |
| Toolbar | A filtered ordered view of eligible Bag and held item references. The kit resolves the item, checks room rules and owns equip and unequip |
| Inventory | A paged view over the shared inventory provider. It exposes only actions the current actor can take on each item |
| Map | A world-approved map layer and known markers, with zoom, recenter and accessible list view. Hidden actors and undiscovered rooms stay private |
| Menu | Pages of labelled rows, lists and meters. Actions include opening an approved page, selecting an item, requesting a recipe and invoking a named local game action |

## State, crafting and agents

Use [carried state](../backlog/state-carried-through-doors.md) and the [shared inventory](../backlog/things-to-pick-up-and-an-inventory.md). The Bag and held item already have kit paths. Full health transfer and a multi-item pickup inventory are dependencies. Until available, bind only supported local values and omit unsupported commands. A layout stores no health, balances, ownership, sign-in credentials or live inventory. A destination explicitly accepts compatible state and rechecks limits and item permissions. A missing or rejected transfer follows the destination’s spawn rules.

For crafting the world advertises visible recipes by stable id, station, ingredient ids and quantities, output, capacity, timing, prerequisites and a disabled reason. The UI reads a scoped projection. A request carries recipe id, station id, count, expected revision and a unique request id. The authoritative world derives the actor from the session and checks range, permissions, costs, capacity and cooldown again. Commit the consumption and output together. Repeated requests return the same result. A stale revision or dropped connection prompts a refresh before retry. A layout cannot create stock, change costs or direct an agent to spend another player’s items.

Agents read a filtered semantic view of their own meters, available choices, costs and disabled reasons through the skill system. They submit the same requests as a human through the same validator. An agent cannot open the visitor console, sign, publish, approve a crossing, transfer property or consent on someone’s behalf. Agent decisions run on changes and a bounded schedule. A screen reader reads the same labels and states.

## Layout and input

- At a desk, drag pieces between safe anchored slots. Use wheel or arrows while a game strip has focus. Click or confirm to select. Escape steps back. Avoid claiming a wheel gesture already owned by the kit, an editor tool or map zoom.
- On touch, drag the strip, tap a large target and use the kit panel for long lists. Respect safe insets, thumb controls, text scale and orientation. Preview narrow landscape and portrait.
- In VR, prefer an optional wrist group outside the arch and its hit region. Offer a stable peripheral slot or a world instrument as alternatives. Use the kit panel, ray, trigger, thumbstick and Back. Support either hand. Never require number keys. Avoid head motion, forced camera movement and large bright panels that follow every gaze change.
- A single input owner handles each press. The visitor console takes precedence, then modal game panel, then focused strip, then gameplay. Restore prior focus when closed and require release before handing a held trigger back. Reserve kit controls and respect reduced motion, handedness, captions and high contrast.

## Authoring, distribution and rollback

Start from independent toggles. Point to a piece to edit its source, condition, placement, size and theme. Snap to available regions and preview device profiles without moving the maker. Show overlaps, missing providers and denied actions before save. Preview sample events locally. Undo and redo each edit as one operation. Save a draft privately with the world. Saving a layout separately makes it reusable across the maker’s worlds.

Follow [published skills](../backlog/agent-skills-published.md). Propose signed Nostr discovery records for individual pieces and whole layouts, with type, maker, name, description, version, license, dependencies, required capabilities, immutable content hash and a preview. Tessera indexes signed releases. Small data may be inline. Larger content is pinned by hash on the world host or an approved mirror. Agree the kind and canonical format with the kit before signing. A relay or catalog is a source of candidates. Verify signatures, hashes, limits and license before importing. Show attribution and requested actions. Importing never enables new permissions. The world allowlist is authoritative. No automatic upgrades. Pin the dependency closure in the world revision and retain the previous revision for rollback. A missing package falls back to kit defaults with the route home intact.

## Performance and acceptance

Proposed limits for initial profiling are 16 visible pieces, 32 visible rows per page, 4 nested pages and 64 KiB of decoded layout data. Cap dependency depth and total decoded bytes before instantiation. Use one local presentation per visitor, shared texture atlases, cached glyphs and dirty rows. Update a bar’s fill without redrawing text every frame. Subscribe only to displayed values. Never send a player’s UI tree every frame. Use per-actor state deltas, snapshot on join, revision checks on reconnect and authoritative host recovery. Visibility culling affects drawing only.

1. **Kit prototype.** A plain template, one health meter and a named action on all three input types. Test no-layout baseline, invalid layouts, hidden arch conflicts, focus and missing providers.
2. **Forge composition.** Edit Oxygen and a crafting panel in Woodland. Reopen on a second signed-in device. Verify undo, rollback and all-off equivalence to a plain kit room.
3. **Shared state.** Test pickup, Bag selection, restrictive destinations and a crossing with partial state. Race two actors on one ingredient and replay after reconnect. The host must commit once.
4. **Sharing.** Import two creators’ pieces, reject a changed hash, denied action and dependency cycle, then run an approved pinned layout offline in a second kit world.
5. **Quest 3S.** Compare disabled, idle, rapidly changing meters and scrolling inventories on real hardware. Capture CPU and GPU frame times, missed frames, draw calls, allocations, long tasks and input latency for ten minutes at 72 Hz. Target under 13.89 ms per frame with no new persistent allocations while idle. Repeat with 16 visitors and 64 simulated agents. Publish measurements separately from simulated headset results.
