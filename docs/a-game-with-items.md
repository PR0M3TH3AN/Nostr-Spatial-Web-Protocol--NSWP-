# A game with items

Visitors carry items from world to world ([making an item](making-an-item.md)).
A world says what it does with them: nothing, `allowed` (drawn and held), or
`play` (drawn, held and working: what they send out flies, sticks and reaches
people). This guide is for anyone making a game in a world: what the kit does
by itself in a place where items are in play, what a world's own code can do
today, and where the kit stops. It is written from the kit as it is, and
names the backlog entry wherever the kit stops.

## Which items

A world can also say which items it takes: `"items_only"` (only the items or
makers it names) or `"items_refused"` (every item but those), in its
world.json and its announcement ([NSWP-17, "A world's lists"](../protocol/17-items.md#a-worlds-lists)).
Each entry is an item's coordinate, or a maker's key for all of their items.
A refusal beats an allowing, and `none` still refuses everything.

An item the world refuses isn't drawn on anyone, does nothing, and nothing it
sends out is taken. Its holder sees "Not allowed here" on it, and it stays
in their bag. Its door says "Only some items here". A world can't offer
(`items_offered`) what it refuses: the build and `nswp sign-world` stop.

## Items in play: what the kit does by itself

A world says `"items": "play"` in its configuration, and the same in its
announcement ([NSWP-17](../protocol/17-items.md)). Then, with nothing more
from the world:

- **The held item's presses work.** The trigger in a headset; the mouse or a
  click at a desk; the Fire and Reload buttons on a phone. They work through
  the item's own script. The count, the reload, the sounds and the poses come
  from the item's words ([making an item](making-an-item.md)).
- **What it sends out flies the same way on every device,** from the few
  numbers its sender said, and falls. It sticks to whatever solid shape it
  meets for a few seconds, then drops off and is gone.
- **The person reached decides that it reached them,** on their own device,
  and says so. Until they have, it only looks stuck to them.
- **What it does to them:** where the world has no rule of its own, it takes
  from their health:
  - a person is full at 5;
  - health begins to come back after 4 s with nothing reaching them, one every
    second;
  - at nought they are down for 3 s.

**What is said to the room**, and only this: a thing was sent (`shot:`), it
reached someone (`hit:`), something was done (`did:`), how someone is
(`st:`, health only), an item's colours (`tint:`), and whether the lamp and
the laser on it are on (`lit:`). The kit says the rest nowhere:
- where a thing landed;
- a world's own bodies;
- an item's supply;
- how anyone plays;
- anything of the visitor, to an item's script.

## What a world's own code can do today

- **Lay a place out for how the visitor plays,** mean things in its own words,
  and offer the stick and buttons or the intense way
  ([controls in every way of playing](controls-in-every-mode.md)).
- **Run a round.** The kit has no round of its own: a round is your code. While
  one runs, `controls.setPlaying(true)` steps the bar and the title aside, and
  `setPlaying(false)` brings them back as it ends. Say what is happening with
  `controls.say`.
- **Keep score,** in this repository's worlds:
  - name your boards (`boards` in the world's configuration);
  - record a visitor's best with `kit.scores.record(board, score)`;
  - posting it is the visitor's own press, from the Scores tab
    ([NSWP-15](../protocol/15-scores.md)).
- **Mark what someone has done** with `kit.achievements.earn(id)`.
- **Take a thing the visitor reaches for,** with a click or a tap on it at a
  desk or on a phone (`things`), or with the grip in a headset
  (`grabbable`). In a headset a ring shows where a hand can take it, a thing
  held can be thrown, can strike and can block, and your physics may move it
  (`attach: false`).
- **Offer a thing to take away,** in this repository's worlds: list it in
  the world's `items_offered` (its world.json, and `itemsOffered` in its
  configuration, the same list; the build checks they agree), and name a
  thing in the scene as it with `kit.offerItem(thing, item)`. A click or a
  tap on it is one press: held, and put in the visitor's bag at once, by
  their own sign-in address (an account is asked once to let this world; a
  guest isn't). The Bag shows it as a thing offered here too. Only what
  `items_offered` lists: `offerItem` refuses anything else, with one line in
  the console. One offer for each thing: offering it again replaces the
  last, and `kit.offerItem(thing, "")` takes it away, as a scene leaves a
  room whose things it offered. Under a client that writes the bag (BitPortal's shell), the
  client does, as before ([NSWP-17](../protocol/17-items.md), "A world
  putting one thing it offers in the bag").
- **Lay it there to be picked up,** in this repository's worlds:
  `kit.layItem(place, item)`, where `place` is an object of your scene's (a
  spot on a desk) and `item` is the coordinate, or its own name alone
  (`"rifle"`). The kit draws the item there from its own checked files,
  standing on the middle of its base with its front toward -z; turn `place`
  to lay it on its side. A press on it, or a hand that takes it in a
  headset, holds it, in the hand that took it. Moving the intense way at a
  desk, the press is a click or F with the middle dot on it, from within
  2 m; the click that takes the mouse doesn't take it. While a visitor has it in
  hand their place is empty, and it lies there again once they put it away.
  Each visitor picks up their own. Where `items_offered` doesn't list the
  item it returns `null` and says nothing, so keep a stand-in and put it
  away in `drawn`: `kit.layItem(place, "rifle", { drawn })`. The Forge's
  guard quarters do this (`sites/forge/src/guard-dressing.ts`).

The Arcade's Lantern Run (`sites/arcade/src/main.ts`) is a whole game made
this way.

## Items in play, from a world's own code

Where a world's items rule is `play`, its code has `kit.play` (in the
template, `ctx.play`, from the release after 0.110.0). It is `null` anywhere
else. It hands over six calls of the kit's own play (`worldPlay`, in
`packages/sdk/src/world-play.ts`):

- **`onLanded(fn)`:** each thing sent that comes to rest here, as a
  `WorldLanded`:
  - `on`: `"world"` (one of the world's own shapes, given as `object`),
    `"body"` (one of its own bodies) or `"person"`;
  - `who`: the person's key or the body's id;
  - `by`: who sent it;
  - `mine`: whether this visitor did;
  - `at` and `part`: where.

  A landing on a person reaches your code only as that person's own say
  (`how: "said"`), which the room already carries. This page's own guess that
  a flight reached someone else is never handed, and `object` is never a
  person's figure.
- **`supply(name, { carried, most })` and `refill(name, n)`:** your say over
  how many of a thing the visitor carries beyond what is loaded. `null` means
  no end of them.
- **`sentBy(key)`:** how many things a member of the room, or one of your
  bodies, has sent since the page began.
- **`bodyHolds(body, item)` and `sendFor(id, { at })`:** one of your world's
  own bodies (an NPC, an agent's figure) takes an item by its coordinate and
  fires it by the item's own words.
  - The item is fetched and checked as anyone's held item is: its description,
    its files' hashes, the model budget. A model that fails a check is a plain
    marker of its size.
  - No script ever runs for a body.
  - At most 32 bodies hold at once (`WORLD_BODIES_MOST`); past that,
    `bodyHolds` gives `null`.
  - A body's id may never look like a person's key (64 hex characters).

None of it is said to the room. Nothing here fires, reloads, gives or takes
what a visitor holds.

## A worked example: a round of target practice

[`examples/a-round.ts`](examples/a-round.ts) is a round of target practice:
- 30 seconds;
- a hit for each target fired at;
- the bar stepped aside while it runs;
- the score handed to `record` at the end.

Where items are in play (given `kit.play`), a hit is the visitor's own shot
(`mine`) coming to rest on a target. That is the same in every way of playing:
- a click or a tap fires what they hold;
- in a headset, the trigger;
- at an intense desk, the left mouse.

Where they aren't, a click or a tap on a target is the shot (`fire`, said of
the targets as `things`).

The gate runs it against the kit's own controls
(`packages/sdk/test/game-guide.test.ts`). It checks:
- the bar steps aside as the round starts and comes back as it ends;
- with items in play, only the visitor's own shots on a target count: not a
  wall, not someone else's, not a body's, not a person;
- without, a click on a target counts, and anything else doesn't;
- the time ends the round and records the score;
- nothing more is heard once the visitor has left.

A trial (`trials/world-play.mjs`) has real shots come to rest on a target in
the Grove: a click at a desk, the trigger in a made-up headset, and a world's
own body firing.

## Where the kit stops

- **The template's scene doesn't have `ctx.play`, scores or achievements
  yet.** They come with the release after 0.110.0
  ([play-from-a-worlds-code](backlog/play-from-a-worlds-code.md)).
- **One page deciding for everyone** (a referee, the bodies run once for the
  room): [game-worlds-kit-gaps](backlog/game-worlds-kit-gaps.md).
- **Checked scores:** [scores-checked](backlog/scores-checked.md).
- **Achievements given by a world:**
  [achievements-granted](backlog/achievements-granted.md).
- **Things to pick up, levels, items given or won:**
  [things-to-pick-up-and-an-inventory](backlog/things-to-pick-up-and-an-inventory.md),
  [levels-in-one-world](backlog/levels-in-one-world.md),
  [items-given-and-won](backlog/items-given-and-won.md).
- **A world's things on loan to a visitor, recoil and push:**
  [game-worlds-kit-gaps](backlog/game-worlds-kit-gaps.md).
