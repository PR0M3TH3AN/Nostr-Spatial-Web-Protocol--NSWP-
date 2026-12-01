# What a player means, the same in every way of playing

**A plan; nothing is built until it is answered.** The owner, 2026-11-30, of the twelve games: "we need a consistent
way to translate user intent in these games to all modes of play. VR is the most important one to get right. then
desktop intense then casual and mobile". And on 2026-12-01, asked whether the builder should plan it next: "Yes, plan
it next". The shape is the orchestrator's (`docs/backlog/intent-in-every-mode.md`); the playground has tried it in
bowling, the café and the wave yard (D156, D157, D177: nswp-agents `src/intent.ts`, `src/interact.ts`,
`src/embed/touch-pad.ts`, `src/embed/held-view.ts`, read at `agents/playground` a9ba684). This turns that into the
kit's pieces, in the order the owner gave: a headset first, then an intense desk, a casual desk, a phone.

## The short answer

- **A game says what a player can mean, as data, from one short list, and never names a key** (section 1). The kit
  turns each meaning into each way of playing, the headset's designed first and the others made from it.
- **One table of inputs, in the kit** (section 3): each meaning's press in each way, the same in every world, with a
  visitor's own changes over it (remapping, later, is that table and nothing else).
- **What is missing today, most of it in a headset** (section 2): the item's second press has no button; a throw
  doesn't carry the hand's speed; a swing isn't a strike; nothing tells a world how the visitor is playing.
- **A place may offer more than walking about, and the visitor takes it or not** (section 6, `controls.offer`): a
  stick and buttons on a touch screen, the intense way at a desk. **On a phone, the stick, the buttons and the held thing are laid out
  together** (section 5): the orchestrator's reservation about step 6's pictures, answered there.
- **An agent means the same things, through the same call** (section 7), so a player and an agent are one
  implementation and a fair match.
- **Eight small PRs, a headset's first** (section 9). Every headset step lists what the owner looks at on his Quest.

## What is there now, in the kit

Getting about is done in every way (`actions.ts`, `input.ts`, `stroll.ts`, `form.ts`); an item's two presses (`does`:
`use`, `second`, NSWP-17) are the only game meanings, and the sight is the only other.

| meaning | headset | intense desk | casual desk | phone |
|---|---|---|---|---|
| walk, turn | sticks (steps or smooth, `Comfort`) | WASD, the mouse | a click on the floor; drag to look | a tap on the floor; drag to look |
| run | press the moving stick in | Shift | Shift | none |
| jump | A or X | Space | Space | the Jump button on the bar |
| menu | menu button; held, the summons | M, Escape | M, Escape, the mark | the mark |
| `use` (Fire) | the trigger of the hand that holds it | left mouse (pointer locked) | a click where to fire | the Fire thumb button; a tap walks |
| `second` (Reload) | **none: only on the console** | R | R, the bar | the Reload thumb button |
| sight (aim along it) | none: the hand is the aim | right mouse, toggled | none (the right mouse needs the pointer locked) | none |
| `take`, `let-go` | the grip at a grabbable thing (`grabbable`) | none | none | none |
| crouch | the body | none | none | none |

**What a world can't do today:**
1. Say any meaning but `use` and `second`, and those only through an item's own logic.
2. Know how the visitor is playing: `movingNow()` is the world page's own (`sites/shared/world.ts`), told to doors,
   and not to a world's code (D177, D157).
3. Ask for more than walking about in one place (a stick, buttons, the intense way) (D177).
4. Have a throw leave with the hand's speed, or a swing count as a strike, in a headset.

## 1. Meanings, as data

**From the backlog's list, with what the playground found missing** (D156, D167, D177). Each is one word, in a list a
game writes (`let-go`, not "let go"):

| meaning | kind | | meaning | kind |
|---|---|---|---|---|
| `aim` | pointing | | `jump` | press |
| `use` | press | | `crouch` | hold |
| `second` | press | | `run` | hold |
| `fire` | hold | | `sight` | hold |
| `take` | press | | `steer` | amount (−1 to 1) |
| `let-go` | press | | `speed` | amount (0 to 1) |
| `throw` | **release** (a way, a speed and a turn at once) | | `brake` | amount (0 to 1) |
| `strike` | hand-motion | | `pitch`, `roll` | amount (−1 to 1) |
| `block` | hold | | `choose` | press (an option said or pressed) |
| `reload` | press | | `place` | amount (where to stand, along a line) |
| `swap` | press | | `interact` | press |

- **`fire` beside `use`** (D167): a held weapon's press, held for more. On a desk, `use` is F and is for things in the
  world; the mouse fires.
- **`reload` beside `second`:** an item's `second` is whatever its note says (the blaster's is Reload). A game that
  means reload, apart from any item, says `reload`; an item whose `second` is Reload is bound as `reload`.
- **Not meanings:** "next ball" (the match moves on by itself, D156); walking and turning, which stay the kit's own.

**A game says which it uses, and in words of its own:**

```ts
const means = controls.means([
  { meaning: "fire", says: "Fire" },
  { meaning: "reload", says: "Reload" },
  { meaning: "crouch", says: "Crouch" },
]);
means.on("fire", (on: boolean) => …);   // a hold: down, then up
means.on("reload", () => …);            // a press
means.is("crouch");                     // a hold's state now
means.mean("fire", true);               // said by the world's own code or an agent: the same call (section 7)
means.done();                           // this place's meanings put away
```

- **`controls.means(list)`**: a world says them while they apply (in a place, in a round), and puts them away
  (`done`). Two at once add together, the later winning a shared input.
- **A held item's meanings come with it:** taking up an item whose note says `use` and `second` means `fire` (or
  `use`, for a thing that isn't aimed) and `reload` (or `second`) while it is held, as now, through the same table.

## 2. A headset, first

Designed first; the others are made from it. **By the body where it can be,** and by the controller's buttons only
where the body has nothing to say.

| meaning | in a headset | today |
|---|---|---|
| `aim` | where the hand holding it points (its ray; a held thing aimed from its grip, along it) | built |
| `fire`, `use` | the trigger of that hand | built |
| `second`, `reload` | **undecided: B or Y, or A or X, on that hand (below)** | **missing** |
| `take` | close the hand (grip) at a thing's grip; from afar, point and grip and it comes | built (`grabbable`) |
| `let-go` | open the hand | built |
| `throw` | open the hand while moving it: the thing leaves with the hand's own speed and way, its turn from the wrist | built (step 3: `release: "throw"`, `onRelease`'s `thrown`) |
| `strike` | a swing of what is held: its speed where it meets | **missing** |
| `block` | holding what is held across the body's front | missing |
| `sight` | bringing what is held to the eye: nothing to press | the hand is already the aim |
| `crouch` | crouching | built (the body) |
| `jump` | A or X | built |
| `run` | press the moving stick in | built |
| `steer` | both hands on a wheel's grips, turned as a wheel | missing (karts) |
| `speed`, `brake` | the triggers, while steering | missing |
| `pitch`, `roll` | a held stick, tilted | missing (flying) |
| `choose` | point and trigger at an option, or say it | built (the console) |
| `place` | walk there | built |
| `interact` | point and trigger, or touch it with the hand | built (select) |
| `swap` | B or Y held, then the other hand's grip at the holster | missing |

**The headset's own rules:**
- **The holding hand's second press: undecided, the owner's** (the orchestrator, 2026-12-01). Step 1's check found B
  and Y are not free: they are the kit's menu button on either hand (`actions.ts`: a press opens the console, held
  it is the summons), as `docs/controls-kit.md`, the owner's Quest checks and the Godot add-on say. Put to him:
  1. **B or Y on the holding hand is `second` while something is held;** the menu and the summons then come from the
     free hand's B or Y, and with nothing held both work as today (recommended: reload where headset shooters put it).
  2. **A or X on the holding hand is `second` while something is held;** jump from the free hand only.
  Whichever he picks, its PR says what the holding hand's button does while the console is open (it still closes it),
  what happens to a summons begun before something is taken up, and that with tracked bare hands nothing changes.
- **The trigger of the free hand selects,** as now: pointing at a panel, a door or the console. The trigger of the
  holding hand fires, except while it points at the kit's own console or a panel (as now, `itemControls.trigger`).
- **A throw is the hand's own, with no help at all for the first build:** its speed over the last 0.1 s before the
  grip opens, as WebXR gives it, limited to what a thrown thing may carry (`SEND_FLIGHT_LIMITS`, 40 m/s). The owner's
  Quest judges it; any help added later is said, never hidden.
- **A strike is the held thing's speed where it meets a body or a shape,** told to the world as `strike` with how
  hard (a `Landed` with `how: "struck"`), so a melee game decides what it does, as it does for things sent.
- **Help a headset doesn't get:** aim brought to the target (a casual desk's and a phone's, said; section 8).

**What it costs:** a hand's speed is kept over the last few frames of each hand only (2 × 6 numbers); a strike tests
only what is held against the bodies within a metre. Nothing is said in a room beyond what is said now: a throw is a
`shot:` as now, a strike is decided by the one struck, as a hit is.

## 3. One table of inputs, in the kit

**Each meaning's input in each way, in one place, as data in core** (so another engine's world says the same words;
the SDK binds it to keys, buttons and hands): words to show (`Trigger`, `F`, `Click`, `Tap`) and, on a keyboard,
the key's code. **A game never names a key;** a visitor's own changes go over the table (remapping, later).
From the playground's `BINDINGS` (D157, D167, D177), checked against the keys the kit already takes (WASD, Shift,
Space, M, T, 1 to 6, Escape, R, both mouse buttons):

| meaning | headset | intense desk | casual desk | phone |
|---|---|---|---|---|
| `use`, `interact`, `take` | Trigger (take: Grip) | **F** | Click | Tap |
| `let-go` | Open your hand | G | Click | Tap |
| `fire` | Trigger (held) | Left mouse (held) | Click a target | the Fire button (held), or tap a target |
| `second`, `reload` | the holding hand's B or Y, or A or X (undecided) | R | R, or the Reload button | the Reload button |
| `sight` | Raise it to your eye | Right mouse | Right mouse | none (the sight is the middle) |
| `throw` | Swing and open your hand | Hold F, let go | Drag | Swipe |
| `strike` | Swing it | Left mouse | Click a target | the Fire button |
| `block` | Hold it across you | Right mouse (held), with nothing to aim | the Block button | the Block button |
| `crouch` | Crouch down | C (held; toggled in the visitor's settings) | C, or the button | the Crouch button |
| `jump` | A or X | Space | Space | the Jump button |
| `run` | Press the stick in | Shift (held) | Shift | Push the stick right out |
| `choose` | Point and pull the trigger | 1 to 9 | Click | Tap |
| `swap` | B held, then the holster | Q | the bar | the bar |
| `steer`, `speed`, `brake` | the wheel; triggers | A and D; W; S | A and D; W; S | the stick; the pedals on screen |

**Keys change with where the player is** (D156): A and D walk, except while a place means `steer` or `place`. **The
number row is the bar's (1 to 6) unless the place means `choose`;** then 1 to 9 choose, and the bar's keys wait. Escape
is always the kit's menu on an intense desk, so a game's own conversation never uses it (D157).

## 4. A desk, intense and casual

- **Intense:** the mouse aims along the middle of the view, which is the sight; F is use for things in the world, the
  left mouse fires, the right raises to the sight, and every other meaning is one fixed key from the table (section
  3), the same in every game. Which thing is meant: what the middle of the view is on, within 4 degrees and within
  reach (D157). A prompt says what F does where you look ("F  Take the middle ball").
- **Casual:** a click on a thing does its obvious meaning (take, talk, press, fire at it); far off, the visitor walks
  there first (point and click, D157). A click on a target fires at it; a drag throws. The few meanings left are
  buttons on screen, the game's most needed first, in the bar.

## 5. A phone, and the held thing laid out with the thumbs

A touch screen's own way is a tap on the floor and a drag to look: enough to walk about a world, not to fight in one.
**Where a place asks for more, and the visitor says yes** (section 6), the kit lays three things out together, never
one moving out of another's way. **This answers the orchestrator's reservation about step 6** (the blaster above the
thumb buttons on a phone held upright, its grip in the air over the door ahead).

```
 phone upright (390 × 844)                    phone on its side (844 × 390)
 ┌──────────────────────────┐                ┌───────────────────────────────────────────┐
 │ mark                mark │                │ mark                                 mark │
 │                          │                │                                           │
 │            ◎ sight       │                │                ◎ sight                    │
 │                          │                │                                    (Fire) │
 │                          │                │  ( stick )               ▟blaster▙ (R)(C) │
 │                     (R)  │                └──────────────────────────────╨────────────┘
 │  ( stick )   ▟▙   (Fire) │
 │              ▐▌     (C)  │
 └──────────────╨───────────┘
```

- **The stick under the left thumb** (walk; pushed right out, run), **the buttons under the right:** Fire large,
  Reload and Crouch small, set **in an arc round the corner**, up the right edge.
- **The held thing between them, low and right of the middle, its grip off the foot of the view,** as at a desk: on
  a phone upright across 0.6 and smaller (no more than 0.38 of the view's height); on its side as at a desk. The
  buttons stand to its right and above, never over it.
- **The bar while the pad is up: undecided, the owner's, from pictures.** Stepped aside, as it is while a round is
  played (`setPlaying`; the summons brings it back), so the foot of the view is the held thing's grip; or kept small.
  Step 6's pictures show both, upright and on its side, for him to choose.
- **The rest of the view still drags to look;** a tap on a target fires at it, said.
- **In code:** `HELD_HOLD` gets a touch-pad hold beside it (`HELD_HOLD_TOUCH`), and `clearOf` stays for whatever a
  world draws itself. The pad's own sizes are the playground's (`RUN_PAST` 0.85, `STICK_REST` 0.18).
- **Pictures first, before code:** a phone upright and on its side, with the blaster, from the holder's view, the bar
  stepped aside and the bar kept small.

## 6. A place offers more, and a world knows how the visitor plays

- **`controls.moving()`:** `"headset"`, `"intense"`, `"casual"` or `"touch"`, and `controls.onMoving(fn)` when it
  changes, so a world lays out for how the visitor plays (D157, D177). From what the kit already knows (`movingNow`,
  `currentForm`).
- **`controls.offer({ pad?: true, intense?: true, says })`** while the visitor is in a place: the place offers a
  stick and buttons, or the intense way, and the visitor takes it or not. (Not `ask`, which already means three
  other things in the kit: the bag's, an item box's, the VR way's.)
  - **On a touch screen, `pad`:** one line says what the place offers ("This place has a stick and buttons:
    Show them"), and a press shows them. Taken, it is kept for that world and that place.
  - **At a casual desk, `intense`:** the same line offers the intense way, at the visitor's own press (the owner's
    rule: nothing switches by itself).
  - **In a headset:** nothing to offer; it is already the body.
  - Put away (`done`) as they leave the place, and everything is as before.
- **The order, and never twice:**
  1. **The kit's own questions come first, always:** the VR way's asks, the one-time question on how they like to
     move, sign-in. An offer waits until none of those is up and none is due; it is never drawn over one.
  2. **One offer at a time:** a second place's offer waits for the first to be taken, turned down or put away.
  3. **Never made twice in a visit unasked:** turned down, it isn't shown again until they come again, or until
     they ask for it themselves, from the place's row in the menu ("Show the stick and buttons").
- **What a world sees when the visitor says no:** the offer is told `taken: false`, and `controls.moving()` is as it
  was. **The place must still be playable by walking about** (a tap to walk, a drag to look; with a thing in hand,
  a tap on a target to fire at it, as now). **Where it isn't, the world says so plainly, in its own words** ("This
  room is played with the stick and buttons"), and never takes them or the intense way by itself.

## 7. Agents mean the same things

**An agent's skills end in the same meanings, through the same body with the same limits:** `means.mean("fire", true)`
is what the Fire button does, and what an agent's "shoot" does. A world's own body (step 5 of the games plan) fires
through `sendFor`, which is that call for a body. So a player and an agent are one implementation and a fair match.
**At scale** (the owner's rule for agents): a meaning is a function call, not a message; nothing is said in a room for
it but what the meaning itself says (a shot, a hit).

## 8. Help, said, never hidden

Casual and a phone get help a headset and an intense desk don't: aim brought to the target, a throw worked out from a
drag, a thing far off walked to first. **Each help is in the table, beside its input** (the playground's `help`), and
shown where it applies ("Aim helped"). **A match that pits people against each other says whether it mixes ways of
playing, and how much help each gets;** a world says it, in its own rules, from `controls.moving()`.

**How someone plays is theirs, and stays on their page.** A world may read `controls.moving()` of the visitor on their
own page only. Nothing new is said to a room about how anyone plays unless a later plan names a word for it: a match
that wants to show who plays in a headset and who at a desk needs that word from the orchestrator first.

## 9. Order (each its own small PR, a headset's first)

1. **A world told how the visitor plays** (`controls.moving()` and `onMoving`), then **a headset's second press**
   once the owner has chosen its button (section 2): two small PRs.
2. **Meanings as data and the one table** (`controls.means`, the table in the kit, words to show), with an item's
   two presses through it, and the intense desk's keys from it (F is use; the number row as said).
3. **A headset's throw**, with the hand's own speed and turn: the bowling ball, then any thing taken. Needs the
   owner's Quest.
4. **A headset's strike and block**: what is held, swung. Needs the owner's Quest.
5. **A place offers more** (`controls.offer`), and the casual desk's clicks by meaning.
6. **The phone's pad, laid out with the held thing**: the pictures first, then the code.
7. **Steer, speed, brake, pitch, roll** in every way: with kart racing and flying, when those are built.
8. **Remapping**: a visitor's own keys over the table, in their settings.

**For the owner's Quest, from step 1:** each headset step lists exactly what to look at and do.

## Answered (the orchestrator, 2026-12-01)

1. **Names, given:** `controls.means`, `means.on`, `means.is`, `means.mean`, `means.done`; `controls.moving`,
   `controls.onMoving`; `HELD_HOLD_TOUCH`; the meanings as in section 1, `let-go` as one word. `controls.ask` became
   **`controls.offer`** (section 6).
2. **B or Y on the holding hand as `second`: answered yes, then reopened** when step 1's check found B and Y are the
   kit's menu button; now the owner's (section 2).
3. **Crouch at an intense desk: held by default,** with "toggle" in the visitor's settings (the common way and the
   playground's; the owner is told, and can turn it round).
4. **The bar while the pad is up on a phone: the owner's, from pictures** (section 5): both in step 6's pictures.
5. **A headset's throw: no help at all** for the first build; his Quest judges it.
6. **The table lives in core, as data;** the SDK binds it. The kit is first and the same for everyone.

**Also changed at the answer:** an offer is never made twice in a visit unasked, never over the kit's own questions,
and a world told no must still be playable or say plainly that it isn't (section 6); how someone plays stays on their
own page (section 8).
