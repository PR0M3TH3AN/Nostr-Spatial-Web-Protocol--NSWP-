---
name: controls-in-every-mode
description: Use when a world's own code needs input for play, such as fire, reload, take or jump, and must work in a headset, at a desk and on a phone. Teaches meanings in place of keys, what each way of playing gives, what is not built, and what to check on each device.
---

# Controls in every way of playing

**Games** follow the game interface standard in NSWP `docs/world-owned-interface.md`. Direct and door visits share one UI and sign-in service. The desk summons and two-finger hold open game pause first. Only the Arch opens visitor UI. Restore the game on dismissal. Generic console examples below describe the default renderer. Report adapter gaps explicitly.

A world is visited in a headset, at a desk and on a phone, and should play the same in all three. The kit's guide is `docs/controls-in-every-mode.md` in the NSWP repository. Where this skill and the world's `RULES.md` or `AGENTS.md` differ, those files win, `RULES.md` first.

In a world from the template the controls are `ctx.controls`. In the kit repository's own worlds they are `kit.controls`. Both are the same `Controls`.

## Which kit has what

Compare with the world's kit version before you write a line (see `bitportal-kit`).

| Thing | Where it is |
|---|---|
| `controls.means` with `on`, `is`, `mean`, `done` | Kit 0.108.0 and later |
| `controls.moving()`, `controls.onMoving(fn)` | Kit 0.108.0 and later. The template's page tells the controls how the visitor plays (`setMoving`) |
| `controls.cover()`, `controls.onCover(fn)` | Kit 0.108.0 and later |
| `ctx.grabbable` with `release: "throw"` | Kit 0.108.0 and later |
| `ctx.grabbable` with `strikes`, `onStrike`, `blocks`, `onBlock` | Kit 0.110.0 and later |
| `ctx.grabbable` with `may`, `grips`, `farReach`, `mark`, `attach`, `onCarry`, and the ring that shows what can be taken | Kits after 0.174.0 |
| Taking a thing back (`grabbable` returns a function for it) and `letGo(mesh)` | Kit 0.175.0 and later, from `createXrInput`. In a template scene, `ctx.grabbable` returns it and `ctx.letGo(mesh)` lets go: look for `letGo` in `src/plumbing/types.ts`, and run `npm run update` where it isn't there |
| In a headset, the line and the dot on what a press would act on, for the things you name with `controls.means` | By itself, in our worlds and in a template world whose `src/plumbing/boot.ts` has `createPressPointer`. Draw no pointer of your own |
| In a headset, the way to an open menu when a hand points beside it, and a press just beside a button counting as that button's | Kits after 0.177.0, by itself in our worlds. In a page of your own, `createMenuAim` from `nswp-sdk/three` does all of it; after kit 0.181.2 also call its `down` on `selectstart`, `up` on `select` and `drop` on `selectend`, so that the headset's keyboard types a key as the trigger goes down. After kit 0.185.0 `up` also answers true where the hand is let go on something that came up while the trigger was held: return then, and press nothing. The kit knows which of its own rows that is safe for. A row of yours takes only a press on itself until it says it is harmless: `{ id: "map", label: "Show the map", careful: false, act: showMap }`. Say it of each that only opens, shows or changes something the same press puts back |
| A meaning's `things`, and the listener's second argument | Kit 0.111.0 and later. The template's page gives a click or a tap on a thing (`controls.meanOn`) |
| `controls.offer` | Kit 0.111.0 and later |

The template's kit today is 0.175.0, which has all of these but what says otherwise. A world made earlier may not. Check a world's own kit:

```sh
grep -n "things?:" vendor/nswp/sdk-types/means.d.ts
grep -n "offer(" vendor/nswp/sdk-types/ui/model.d.ts
```

The first is for `things`, the second for `offer`. One that prints nothing means this world's kit does not have it. Do not use it there.

**`moving()` is told by the world's page** (`controls.setMoving`), as the kit repository's worlds and the template's plumbing both do. In a world made from an older template, check:

```sh
grep -n "setMoving" src/plumbing/boot.ts
```

If that prints nothing, `moving()` stays `casual` there, `onMoving` is never called, and keys are heard by the casual desk's column of the table for every visitor: run `npm run update`. Never call `setMoving` from a scene: it is the page's to call.

## Meanings, not keys

A world never names a key or a button. It says what a player can mean, from one short list, in words of its own:

```ts
const means = ctx.controls.means([
  { meaning: "fire", says: "Fire" },
  { meaning: "reload", says: "Reload" },
]);
means.on("fire", (down) => {});   // a hold: true when pressed, false when let go
means.is("fire");                 // a hold's state now
means.mean("fire", true);         // the same as the press, from code
means.done();                     // as the place is left: nothing more is heard
```

The meanings are `aim`, `use`, `second`, `fire`, `take`, `let-go`, `throw`, `strike`, `block`, `reload`, `swap`, `interact`, `jump`, `crouch`, `run`, `sight`, `steer`, `speed`, `brake`, `pitch`, `roll`, `choose` and `place`.

- Keys are heard only while a meaning that takes them is meant. They are never heard while the visitor is writing or has their menu open. Escape is never one.
- The number row belongs to the bar (1 to 6) unless a place means `choose`. Then 1 to 9 choose.
- An agent means the same things through the same call, `means.mean`. A player and an agent are one implementation.
- Always call `means.done()` as the place is left.

How someone plays is theirs. Never say it to the room.

## What each way of playing gives

The kit has one table of every meaning's input in every way (`MEANING_TABLE` in `@nswp/core`). `meaningSaid(meaning, way)` gives the words to show. Some of it:

| Meaning | Headset | Intense desk | Casual desk | Touch |
|---|---|---|---|---|
| fire | Trigger | Left mouse | Click a target | The Fire button, or tap a target |
| reload | B or Y on the hand that holds it | R | R | The Reload button |
| take | Grip | F | Click | Tap |
| jump | A or X | Space | Space | The Jump button |
| crouch | Crouch down | C | C | The Crouch button |
| throw | Swing and open your hand | Hold F, let go | Drag | Swipe |

The table says how each meaning will be given. It does not say your listener hears it. In the kit's code, what a world's `means` listener hears is:

- a key the table gives, at a desk;
- `means.mean(...)` from code;
- at a desk or on a phone, a click or a tap on a thing you named (below, kit 0.111.0 and later). **Not a headset's trigger:** in a headset a thing named for a meaning isn't pressed by the trigger yet (a gap in the kit). For anything a headset visitor must start, give them `ctx.grabbable` or a ring they walk into as well.

Nothing there gives a mouse button or a headset's trigger to a world's listener. Those go to the item the visitor holds. So do not count on `fire` reaching `means.on("fire", ...)` from the left mouse or the trigger.

Not built, in any world:

- a casual desk's drag to throw, and a phone's swipe;
- `steer`, `speed`, `brake`, `pitch` and `roll`, in any way;
- a visitor's own keys over the table;
- keys the browser keeps for itself while playing;
- at an intense desk, F on the thing in the middle of the view. F gives `take`, `use` and `interact` with no thing.

## A click or a tap on a thing (kit 0.111.0 and later)

At a casual desk and on a phone, a meaning is given by pressing the thing it is meant on. Name the things:

```ts
ctx.controls.means([{ meaning: "take", says: "Take the ball", things: [ball] }]).on("take", (_, thing) => {});
```

- A click or a tap on one gives its meaning, and the listener is told which thing.
- Further off than 2 m along the floor, the visitor walks there first. `fire` reaches anything in view.
- A hold such as `fire` is given and let go at once.
- Only these meanings take things: `use`, `interact`, `take`, `let-go`, `fire`, `strike` and `choose`.
- A meaning takes at most 200 things. Name a big place's things a room at a time, with a `means` for each.

## Offering more than walking about (kit 0.111.0 and later)

A place may offer a stick and buttons on a touch screen, or the intense way at a casual desk. The visitor takes it or not.

```ts
const offered = ctx.controls.offer({ pad: true, intense: true, says: "This room is played with a stick and buttons." });
offered.onAnswer((taken) => {});
offered.done();   // as the place is left
```

- Your line is said once a visit. Every other word is the kit's own.
- Taken at a casual desk, the visitor moves the intense way.
- Taken on a phone, you are told it was taken, and the kit draws its own stick and buttons (a stick under the left thumb, Fire, Reload and Crouch under the right; kit 0.111.0 and later) in the kit repository's own worlds. **The template's page doesn't draw them yet:** in a world made from the template, your world draws its own until it does.
- Turned down, you are told `false`, and that kind stays turned down for the visit.
- In a headset there is no offer. You are told `false` at once.
- A place must still be playable by walking about. Never take the intense way or the stick for the visitor.

## In a headset

The hands are the controls, with no help.

- The trigger of the hand that holds a thing uses it. The other hand's trigger selects.
- A or X jumps. B or Y is yours (`onUpper(slot)` on a free hand), and on the holding hand it is the held thing's second press. No controller button opens the menu: the visitor turns a hand palm up and presses the arch on that forearm. Bind every button you like, but never take a palm turned up for anything of your own.
- The kit says which is which: a tag over the holding hand reads "Trigger Fire" and "B Reload" (Y on the left), in the item's own words, when it is taken up and while the thumb rests on B or Y, and the headset's menu bar leads with them while it is held. Draw neither yourself.
- The other hand takes what one holds: its grip pressed on the held item takes it (with bare hands, its pinch), by that hand's grip, nothing dropped between, and the tag, trigger and B or Y follow it. The pinch that takes it presses nothing else: keep asking `input.claimed(i)` before a select presses anything. Everyone else in the room sees it move to that hand. At a desk and on a phone, held in the left, the lines said over the view stand on the right, clear of it. Do not draw your own way to swap, or move your own messages for it.
- What is held is drawn over the world at a desk and on a phone, so a wall never cuts into it, and true to depth in a headset. The kit does it for a Bag item and for `holdOwn` / `ctx.hold`; do not clear depth or add a pass for it yourself. A held thing you draw outside them: `drawnOver(thing, true)` from `nswp-sdk/three`, `false` when it is put down.
- What is held turns faint while it is before one of the kit's panels or its keyboard, in every mode, so that they can be read (`held-clear.ts`). Nothing to write.
- A thing of your world's own held as a Bag item is: `presence.holdOwn(thing, how, { use: "Fire", second: "Reload", onSecond, onSide })` in the kit's worlds. It gives the hand, the other hand's take, the room's hand word, the tag and B to the second press; keep the trigger's first press. `how` is `howHeld({ size, colliders: [], carry, muzzle })`, with the thing's origin at its foot. In a template scene it is `ctx.hold(thing, how, { use, second, onSecond, onSide })` (template 243), which gives back `{ side, release() }`. Only the hand, with none of the rest: `holdInHand(thing, palm, how, side, points)` from `nswp-sdk/three`, with `palm` from `heldModelOn(grip)?.palm`. Do not copy the kit's grip arithmetic.
- Signing in or out changes who the room sees. With the world's own signer the kit leaves and joins the room again by itself, the microphone back on if it was. A page that signs a visitor in or out itself without a reload (a client's own room; a world never shows a sign-in) calls `rejoinAsSignedIn()` on what `addRoomControls` returned, after each change. Never write the leave and join yourself.
- Values of your world's own that everyone in the room should see alike (which hall a group is in, a turn, a place on a board): `presence.say("<world>:<word>", value)` and `presence.heard(name, (sessionPubkey, value) => …)` (`kit.say` / `kit.heard` in our worlds' page, `ctx.say` / `ctx.heard` in a template scene, `Nswp.room_say` / `Nswp.room_hear` and the signal `room_heard` in Godot). JSON of 4096 bytes at most, the latest of each, one a second at most, over the room only and kept by nobody; `heard` is told `null` when a member lets it go or leaves, and stays through a rejoin. Never `juke:` or `room:`. Details: docs/controls-kit.md, "Values of your own, said to the room".
- The grip takes a thing you made grabbable: `ctx.grabbable(mesh, options)`. `release: "throw"` lets it go with the hand's own speed and way. `strikes` and `onStrike` tell you when it meets a shape of the world at 1 m/s or more, and how hard. `blocks` and `onBlock` tell you when it is held across the front of the body. In kits after 0.174.0 a ring shows where a hand can take it, with nothing for you to do: `may` answers `true` or why not, `grips` says where it is held, and `attach: false` with `onCarry` leaves the moving to your own physics.
- Never make the grip the only way to do something a visitor needs.

If your scene's `update` throws, the frame goes on without it: the kit's worlds and the template guard each step, and the visitor is told once that a part of the world has stopped. What threw is not finished that frame, so do not lean on it.

## Keeping clear of the controls

`ctx.controls.cover()` gives how much room the kit's bar, title and buttons take on each edge, in pixels. `ctx.controls.onCover(fn)` says when it changes. The same numbers are CSS variables on the page's root: `--nswp-cover-top`, `--nswp-cover-bottom`, `--nswp-cover-left`, `--nswp-cover-right`.

## A world's skin (kit 0.144.0 and later)

A world can have the visitor's console drawn in its style: `ui` in world.json, `{ hud, skin, mark }` (the kit guide's "A world's skin"). `hud: "restyled"` draws the same pieces with the world's corners, type, icon weight, bar side and size; `hud: "own"` leaves only the mark, for a world that draws its own HUD.

- `own` needs `controls.means`: with no action meant, the kit keeps the bar (drawn restyled), because it is then the only place a visitor finds the keys.
- A lectern, a search panel or a wall of text of your own that people stand close to: name it in `createConsole`'s `reading: () => [board]`, so nothing the kit says in a headset comes up over it: lines go over its top edge while somebody reads it (kits after 0.174.0). The kit's own panels and keyboard count by themselves.
- Keep the Arch reachable. Reserve opening the visitor UI for deliberate Arch activation. Give the game its own menu action, below.
- Colours under the contrast floors are lifted by the kit; `uiProblems` (core) says which, so fix them in world.json.
- Check it in all three modes: the bar on top on a phone sits under the name and the mark; at `own` there is no bar on a phone either, and nothing in a headset until a hand is turned palm up.

## Your world's own menu, beside the arch (kit 0.149.0 and later)

One call puts your world's tile top right, just left of BitPortal's arch, in your world's colour, the same at a desk, on a phone and on a headset's forearm (the kit guide's "The world's tile"):

```ts
controls.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout", "range"] }); // your tabs, drawn by the kit
controls.worldMenu({ name: "Inventory", icon: "bag", press: () => inventory.open() });   // or a menu you draw
controls.worldMenu({ name: "COMBATRIG", icon: "trophy", press: () => game.showInterface(), toggle: true }); // a game's own interface
```

- In games the key left of 1 and a two-finger hold summon your own menu first. The Arch opens BitPortal directly. Hide game panels until dismissal and restore the same state.
- Start with tabs the kit draws (the first line above): they are the same at a desk, on a phone and on the forearm, so the menu works in a headset from the first second. The template's example game does this (`src/scenes/game.ts`: Pause, Start over, Sign in, and play stops on `menuOpen`). A menu you draw yourself as a page over the view isn't shown in a headset: keep the game playable there without it.
- A game that draws its own interface gives `toggle: true` with its `press`: the arch is then a toggle. No tile beside it; while BitPortal's menu is open the arch's spot shows your tile ("Back to …"), and its press puts BitPortal's menu away as Close does: restore your view on `menuClose` (`controls.onSignal`). Your `press` is the summons's; the arch, the quiet mark too, is BitPortal's. At a desk, on a phone and on the arm alike. `trials/game-standard.mjs` in the NSWP repository checks a game against the standard; `trials/game-example/game.js` there is a reference.
- It is refused (false, and a line in the console) for a name that could pass for BitPortal's ("BitPortal", "Menu"), the arch's or a door's icon, BitPortal's own tabs, or a name over 24 characters.
- Shift with `~` is yours, for a console of your own. The plain `~` is the visitor's.
- In Godot: `Nswp.world_menu("The Range", "trophy", tabs)` and the signal `world_row_pressed(id)`, or `Nswp.world_menu("The Range", "trophy", [], {"press": true})` and `world_menu_pressed` (add `"toggle": true` for the arch as a toggle).
- A world needs nothing else of this change: the arm, the step in at a desk and the phone's mark come with the kit.

## What to check

Use `check-in-every-mode` for how to reach each device. For play, check these:

- **At a desk, both ways of moving.** Open Moving in the menu and choose the intense way. Each meaning with a key is heard (in a world made from an older template, only the casual column's: see above). Nothing is heard while writing or while the menu is open. The number keys still press the bar unless the place means `choose`.
- **On a phone.** A desktop browser's phone view is not enough for presses: a real phone, on an https address. The Fire and Reload buttons show while something is held. The Jump button works. Everything the round needs can be done by tapping.
- **In a headset.** `?xr=emulate` gives a pretend headset. A real one opens the same https address. The trigger uses what is held, A or X jumps, a hand turned palm up shows the arch on its forearm (the other hand presses it for the menu), what you open yourself (`controls.signal("show:<tab>")`) is on the arm that is up or waits at the wrist, B or Y do only what you give them, and the grip takes what you made grabbable.
- **In every way.** The place is still playable by walking about, and the visitor's own controls still come up.

Tell the owner which ways of playing you tried, and which nobody has.
