---
name: controls-in-every-mode
description: Use when a world's own code needs input for play, such as fire, reload, take or jump, and must work in a headset, at a desk and on a phone. Teaches meanings in place of keys, what each way of playing gives, what is not built, and what to check on each device.
---

# Controls in every way of playing

A world is visited in a headset, at a desk and on a phone, and should play the same in all three. The kit's guide is `docs/controls-in-every-mode.md` in the NSWP repository. Where this skill and the world's `RULES.md` or `AGENTS.md` differ, those files win, `RULES.md` first.

In a world from the template the controls are `ctx.controls`. In the kit repository's own worlds they are `kit.controls`. Both are the same `Controls`.

## Which kit has what

Compare with the world's kit version before you write a line (see `bitportal-kit`).

| Thing | Where it is |
|---|---|
| `controls.means` with `on`, `is`, `mean`, `done` | Kit 0.108.0 and later. In the template's kit 0.110.0 |
| `controls.moving()`, `controls.onMoving(fn)` | Kit 0.108.0 and later. In the template's kit 0.110.0, but see below |
| `controls.cover()`, `controls.onCover(fn)` | Kit 0.108.0 and later. In the template's kit 0.110.0 |
| `ctx.grabbable` with `release: "throw"` | Kit 0.108.0 and later |
| `ctx.grabbable` with `strikes`, `onStrike`, `blocks`, `onBlock` | Kit 0.110.0 |
| A meaning's `things`, and the listener's second argument | On the kit's main, not released |
| `controls.offer` | On the kit's main, not released |

The guide says `things` and `offer` reach the template with the next release. Check a world's own kit:

```sh
grep -n "things?:" vendor/nswp/sdk-types/means.d.ts
grep -n "offer(" vendor/nswp/sdk-types/ui/model.d.ts
```

The first is for `things`, the second for `offer`. One that prints nothing means this world's kit does not have it. Do not use it there.

**In the template on kit 0.110.0, `ctx.controls.moving()` always says `casual`.** The controls are told how the visitor plays by the world's page (`controls.setMoving`). The kit repository's worlds do that. The template's plumbing does not:

```sh
grep -n "setMoving" src/plumbing/boot.ts
```

If that prints nothing, `moving()` stays `casual`, `onMoving` is never called, and keys are heard by the casual desk's column of the table for every visitor. Do not lay a place out by `moving()` there, and do not call `setMoving` from a scene: it is the page's to call.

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
- on the kit's main, a click or a tap on a thing you named (below).

Nothing there gives a mouse button or a headset's trigger to a world's listener. Those go to the item the visitor holds. So do not count on `fire` reaching `means.on("fire", ...)` from the left mouse or the trigger.

Not built, in any world:

- a phone's stick and its Crouch button;
- a casual desk's drag to throw, and a phone's swipe;
- `steer`, `speed`, `brake`, `pitch` and `roll`, in any way;
- a visitor's own keys over the table;
- keys the browser keeps for itself while playing;
- at an intense desk, F on the thing in the middle of the view. F gives `take`, `use` and `interact` with no thing.

## A click or a tap on a thing (kit main, not released)

At a casual desk and on a phone, a meaning is given by pressing the thing it is meant on. Name the things:

```ts
ctx.controls.means([{ meaning: "take", says: "Take the ball", things: [ball] }]).on("take", (_, thing) => {});
```

- A click or a tap on one gives its meaning, and the listener is told which thing.
- Further off than 2 m along the floor, the visitor walks there first. `fire` reaches anything in view.
- A hold such as `fire` is given and let go at once.
- Only these meanings take things: `use`, `interact`, `take`, `let-go`, `fire`, `strike` and `choose`.
- A meaning takes at most 200 things. Name a big place's things a room at a time, with a `means` for each.

## Offering more than walking about (kit main, not released)

A place may offer a stick and buttons on a touch screen, or the intense way at a casual desk. The visitor takes it or not.

```ts
const offered = ctx.controls.offer({ pad: true, intense: true, says: "This room is played with a stick and buttons." });
offered.onAnswer((taken) => {});
offered.done();   // as the place is left
```

- Your line is said once a visit. Every other word is the kit's own.
- Taken at a casual desk, the visitor moves the intense way.
- Taken on a phone, you are told it was taken. **The kit's own stick and buttons are not built.** Until they are, your world draws its own.
- Turned down, you are told `false`, and that kind stays turned down for the visit.
- In a headset there is no offer. You are told `false` at once.
- A place must still be playable by walking about. Never take the intense way or the stick for the visitor.

## In a headset

The hands are the controls, with no help.

- The trigger of the hand that holds a thing uses it. The other hand's trigger selects.
- A or X jumps. B or Y is the menu, except on the holding hand while what it holds has a second press.
- The grip takes a thing you made grabbable: `ctx.grabbable(mesh, options)`. `release: "throw"` lets it go with the hand's own speed and way. `strikes` and `onStrike` tell you when it meets a shape of the world at 1 m/s or more, and how hard. `blocks` and `onBlock` tell you when it is held across the front of the body.
- Never make the grip the only way to do something a visitor needs.

If your scene's `update` throws, do not count on anything catching it. The kit repository's worlds guard each step of a frame. The template's own frame does not yet.

## Keeping clear of the controls

`ctx.controls.cover()` gives how much room the kit's bar, title and buttons take on each edge, in pixels. `ctx.controls.onCover(fn)` says when it changes. The same numbers are CSS variables on the page's root: `--nswp-cover-top`, `--nswp-cover-bottom`, `--nswp-cover-left`, `--nswp-cover-right`.

## What to check

Use `check-in-every-mode` for how to reach each device. For play, check these:

- **At a desk, both ways of moving.** Open Moving in the menu and choose the intense way. Each meaning with a key is heard. In the template on kit 0.110.0 only the casual column's keys are heard, whichever way is chosen (above). Nothing is heard while writing or while the menu is open. The number keys still press the bar unless the place means `choose`.
- **On a phone.** A desktop browser's phone view is not enough for presses: a real phone, on an https address. The Fire and Reload buttons show while something is held. The Jump button works. Everything the round needs can be done by tapping.
- **In a headset.** `?xr=emulate` gives a pretend headset. A real one opens the same https address. The trigger uses what is held, A or X jumps, B or Y opens the menu, and the grip takes what you made grabbable.
- **In every way.** The place is still playable by walking about, and the visitor's own controls still come up.

Tell the owner which ways of playing you tried, and which nobody has.
