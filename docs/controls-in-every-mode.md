# Controls in every way of playing

**Games** follow the [game interface standard](world-owned-interface.md). Direct and door visits share one UI and sign-in service. The desk summons and two-finger hold open game pause first. Only the Arch opens visitor UI. Restore the game on dismissal. Generic console examples below describe the default renderer. Report adapter gaps explicitly.

A world is visited in a headset, at a desk and on a phone, and it should play
the same in all three. This guide is for anyone writing a world's own code
with the kit: what the kit already does for every way of playing, what your
world says to it, and how to check it. It is written from the kit as it is.
Where the kit stops, it says so and names the backlog entry.

It assumes a world built on the kit: the
[world template](https://github.com/PR0M3TH3AN/nswp-world-template), where
your scene gets `ctx.controls`, or one of this repository's own worlds
(`sites/`), where it gets `kit.controls`. Both are the same `Controls`
(`packages/sdk/src/ui/model.ts`).

**Kit version.** `controls.offer` and a meaning's `things` are newer than
kit 0.110.0. They reach the template with the next release.

## The four ways of playing

The kit names four ways of playing (core `PLAYING_WAYS`):

| Way | Who |
|---|---|
| `headset` | In an immersive session, with controllers or hands. |
| `intense` | At a desk, the mouse looking and the keys walking (the visitor chose it). |
| `casual` | At a desk, pointing and clicking. A visitor who chose nothing is casual. |
| `touch` | On a touch screen. |

`controls.moving()` says which one the visitor is using now, and
`controls.onMoving(fn)` says when it changes, for example when they put a
headset on. Use them to lay a place out for how the visitor plays.

The template's own page tells the controls how the visitor plays, each frame,
as this repository's worlds do, since 2026-12-02. A world copied from the
template before then reads `casual` for everyone: `npm run update` brings the
change.

How someone plays is theirs. Read it on their own page; never say it to the
room. The kit says nothing about it to anyone.

## Meanings, not keys

A world never names a key or a button. It says what a player can mean, from
one short list (core `MEANINGS`, in `packages/core/src/meanings.ts`), in words
of its own:

```ts
const means = controls.means([
  { meaning: "fire", says: "Fire" },
  { meaning: "reload", says: "Reload" },
]);
means.on("fire", (down) => …);   // a hold: true when pressed, false when let go
means.is("fire");                // a hold's state now
means.mean("fire", true);        // the same as the press, from code: an agent's, the world's own
means.done();                    // as the place is left: nothing more is heard, anything held is let go
```

The meanings are `aim`, `use`, `second`, `fire`, `take`, `let-go`, `throw`,
`strike`, `block`, `reload`, `swap`, `interact`, `jump`, `crouch`, `run`,
`sight`, `steer`, `speed`, `brake`, `pitch`, `roll`, `choose` and `place`. Each
is one of seven kinds: a press, a hold, an amount, a direction, pointing, a
hand's motion, or a release.

**What your listener hears:**
- **A key at a desk,** from the way's column of the table below.
- **A click or a tap on a thing** you named (below).
- **`means.mean`,** from code: yours, or an agent's.

**What it doesn't hear: the held item's own presses.** These are the mouse
buttons at an intense desk, a headset's trigger and the holding hand's B or
Y, and a phone's Fire and Reload buttons. They go to the item in hand, its
`use` and `second`, and its script hears them. What it sends out reaches your
code as where it came to rest (`kit.play`, in
[a game with items](a-game-with-items.md)).

Keys are heard only while a meaning that takes them is meant. They are never heard while the visitor is writing or has their menu
open, and Escape is never one. The number row belongs to the bar (1 to 6)
unless a place means `choose`; then 1 to 9 choose.

An agent means the same things through the same call (`means.mean`), so a
player and an agent are one implementation.

## The one table

Every meaning's input in every way of playing is in one table in the kit,
the same in every world (core `MEANING_TABLE`). `meaningSaid(meaning, way)`
gives its words to show. Some of it:

| Meaning | Headset | Intense desk | Casual desk | Touch |
|---|---|---|---|---|
| fire | Trigger | Left mouse | Click a target | The Fire button, or tap a target |
| reload | B or Y on the hand that holds it | R | R | The Reload button |
| take | Grip | F | Click | Tap |
| jump | A or X | Space | Space | The Jump button |
| crouch | Crouch down | Ctrl or C | Ctrl or C | The Crouch button |
| throw | Swing and open your hand | Hold F, let go | Drag | Swipe |

The table says how each meaning will be given. Not all of it is built:

- **Built, and heard by a world's `means`:** every key at a desk, a click or
  a tap on a thing (below), and a touch screen's Fire, Reload and Crouch
  buttons while the kit's stick and buttons are up (below).
- **Built, and the kit's own or the held item's:**
  - a desk's mouse buttons;
  - a headset's trigger, grip, B or Y and A or X;
  - the throw, strike and block below;
  - on a touch screen, the Fire and Reload buttons while something is held,
    and the Jump button.

  A world hears what these do (a jump, where a shot came to rest, a strike on
  a thing it made grabbable). It doesn't hear the press itself.
- **Not built:**
  - a casual desk's drag to throw, and a phone's swipe;
  - steer, speed, brake, pitch and roll in any way (step 7);
  - a visitor's own keys over the table (remapping, step 8);
  - keys the browser keeps for itself while playing (backlog
    [keys-held-while-playing](backlog/keys-held-while-playing.md)).

## A click or a tap on a thing

At a casual desk and on a phone, a meaning is given by pressing the thing it
is meant on. Name the things:

```ts
controls.means([{ meaning: "take", says: "Take the ball", things: [ball] }]).on("take", (_, thing) => …);
```

- A click or a tap on one of them gives its meaning, and the listener is told
  which thing.
- Further off than 2 m along the floor (`MEAN_REACH`), the visitor walks there
  first, and the meaning is given once they get there.
- `fire` reaches anything in view.
- A hold such as `fire` is given and let go at once.
- At a desk, the pointer over such a thing shows your words beside the
  controls, and a hand.
- Only the meanings a click gives take things (`CLICKED_MEANINGS`): `use`,
  `interact`, `take`, `let-go`, `fire`, `strike` and `choose`.
- A meaning takes at most 200 things (`MEANT_THINGS_MOST`). Past it, the rest
  give nothing, and the console says so once. Name a big place's things a
  room at a time, with a `means` for each.
- **Not built:** at an intense desk, F on the thing in the middle of the view.
  F gives `take`, `use` and `interact`, with no thing.

## In a headset

The hands are the controls, with no help.

- **The trigger** of the hand that holds a thing uses it. The other hand's
  trigger selects.
- **A or X** jumps.
- **B or Y** stays with the world or the held item's secondary action.
  Turn a palm up and select the forearm Arch to open visitor controls.
- **The kit says which is which.** A tag over the holding hand reads "Trigger
  Fire" and "B Reload" (Y on the left), in the item's own words, for a few
  seconds when it is taken up and again while the thumb rests on B or Y. The
  menu's bar in a headset leads with the same two while it is held. You draw
  neither.
- **The other hand takes what one holds.** The free hand's grip pressed on
  the held item takes it into that hand, by that hand's grip, nothing dropped
  between; the tag, the trigger and B or Y follow it. A free bare hand's
  pinch on it does the same, and that pinch presses nothing else. At a desk and on a phone
  it is the Bag tab's "Swap hands" press, which draws it on the left of the
  view (the kit repository's worlds; the template's page gets it in a later
  template release), and the lines said over the view then stand on the
  right, clear of it. Everyone else in the room sees it move to that hand
  (the room word `hand`, NSWP-06).
- **The grip** takes a thing you made grabbable (`ctx.grabbable(mesh,
  options)`):
  - `release: "throw"` lets it go with the hand's own speed and way;
  - `strikes` and `onStrike` tell you when it meets a shape of the world at
    1 m/s or more, and how hard;
  - `blocks` and `onBlock` tell you when it is held across the front of the
    body;
  - a ring shows where a hand can take it, and closes where a squeeze does.
    `may` says who may, `grips` where it is held
    ([the options](controls-kit.md)).

What the kit says (`controls.say`) is shown low in view for a few seconds, as
the desk's said line is.

In this repository's own worlds, every step of the frame runs under a guard
(`createFrameGuard`). If your `update` throws, it is said once in the console
and left out of that frame; the scene still draws, the menu opens, and the way
out of VR works. The template's own frame does the same, with the kit's
`createFrameGuard` (vendored since 0.110.0). Either way, don't count on it: a
world that throws every frame does nothing in that step.

## Offering more than walking about

A place may offer a stick and buttons on a touch screen, or the intense way at
a casual desk. The visitor takes it or not:

```ts
const offered = controls.offer({ pad: true, intense: true, says: "This room is played with a stick and buttons." });
offered.onAnswer((taken) => …);
offered.done();   // as the place is left
```

- **Your line is said once a visit.** Every other word is the kit's own: in
  the Moving tab, "Show game controls" or "Play the intense way", with
  "Not now" beside it. In the kit's own menu the first also leads the bar,
  where the stick and buttons are "Controls".
- **Taken at a casual desk,** the visitor moves the intense way, by the same
  switch as their own row in Moving.
- **Taken on a phone,** you are told it was taken, and the kit's own stick and
  buttons come up until the place is left (`offered.done()`), upright and on
  its side alike, and the bar steps aside while they are up:
  - the stick under the left thumb walks, and pushed right out, runs;
  - Fire large, with Reload and Crouch small, round the corner on the right.
    Each gives its meaning to your `means`, and Fire and Reload are the held
    item's own presses too;
  - a button shows only where something here means it, or the held item has
    that press;
  - the held thing is laid out with them, low and right of the middle and
    clear of every button (`HELD_HOLD_TOUCH` upright, the desk's hold on its
    side). The view between still drags to look.
- **Turned down,** you are told `false`, and that kind is turned down for the
  visit: a later offer of the same kind, whatever its words, comes up already
  turned down. Its row is in Moving only, nothing is on the bar or said, and
  you are told `false` at once. The row stays for them to ask for it, and
  asking takes it.
- **In a headset there is no offer:** you are told `false` at once.
- **One offer at a time,** always after the kit's own questions (how they
  move, BitLogin's asks).
- **A place must still be playable by walking about.** Where it isn't, say so
  plainly in your own words. Never take the intense way or the stick for the
  visitor.

## Keeping clear of the controls

The kit's bar, its title, the menu button and (on a phone) the thumb buttons
take room at the screen's edges.

- `controls.cover()` gives how much room on each edge, in pixels.
  `controls.onCover(fn)` says when it changes.
- The same numbers are CSS variables on the page's root: `--nswp-cover-top`,
  `--nswp-cover-bottom`, `--nswp-cover-left` and `--nswp-cover-right`. Words
  of your own can keep clear with no script.

What a visitor holds is placed clear of the bar and the thumb buttons by the
kit itself.

## A worked example

[`examples/controls-in-every-mode.ts`](examples/controls-in-every-mode.ts) is
a range in a world:
- it reads how the visitor plays;
- it means `fire`, `reload`, and `take` on a ball;
- it offers the stick and buttons or the intense way;
- it puts all of it away as the visitor leaves.

The gate runs it against the kit's own controls
(`packages/sdk/test/controls-guide.test.ts`). The test checks the reload
from R at an intense desk, the take from a press on the ball, an agent's fire,
the offer turned down at a casual desk, and nothing heard once the visitor
has left. The table above is checked against the kit's table there too.

## How to check it

- **At a desk:** in the template, `npm run dev` and open the address it
  prints. In this repository, see [Trying sites on your own
  machine](local-server.md). Check it both ways of moving at a desk: Moving,
  then the intense way, in the menu.
- **On a phone:** the page must be https on your network. This repository's
  local server gives every site such an address
  ([local-server.md](local-server.md)). A desktop browser's phone view is not
  enough for presses: try a real phone.
- **In a headset:** the template's `?xr=emulate` gives a pretend headset in
  the browser. For a real one, open the same https address on the headset.
  The [headset checklist](headset-checklist.md) says what to look at.
