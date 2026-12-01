# Games played with the items visitors hold

**State: a plan, for the orchestrator's answer. Nothing in it is built.** On the owner's pick ("Game needs from
kit"), briefed 2026-12-01. The goal: the agents playground's wave yard (the owner's "unreal tournament style game"),
or any world, played with the real item a visitor holds from their Bag, where today it can only copy the dart
blaster's numbers, models and sounds and play them by its own rules (D172 to D176 in `docs/plans/agents-lessons.md`;
`docs/backlog/game-worlds-kit-gaps.md`, the 2026-12-01 sections).

Read for it, not copied: the playground at nswp-agents `agents/playground` da97428 (`src/games/waves/game.ts`:
`KIT_BLASTER`, packs, the darts it counts; `src/arena/sim.ts`: `shootAs`, `ownHand`, `landed`; `src/arena/stage.ts`:
`showLoaded`, `pointAlong`; `src/arena/weapons.ts`), and the kit's own (`packages/sdk/src/play.ts`, `item-box.ts`,
`hud.ts`, `engine-menu.ts`; `packages/core/src/play.ts`, `item.ts`; `scripts/make-items.mjs`'s blaster script).

## One idea for all five

**An item says what it is as data; the kit does the arithmetic everyone must agree on; the item's script decides
when, and dresses it; the world decides the rules.**

- What must come out the same on every page and for every body (how far a dart flies, how many a clip holds, which
  pose shows two darts left) is said in the item's note and done by the kit, the same way for a visitor, for another
  visitor watching, and for a world's own bodies.
- What only the visitor's own item decides (that this press fires, a burst mode, its words) stays in its script,
  which runs only in its box, only for its carrier, only with their yes.
- What a game decides (how many darts you carry, what a pack gives, what a dart on a head is worth) is the world's,
  given to the kit by the world's own code, never written into the item or the visitor's bag.

Today the blaster's numbers live only in its script (`FULL = 5`, `item.after(1400, …)`, `send("dart", { speed: 40,
stick: 3, spread: 0.015 })`, `clip("pose" + darts)`), so nothing but running the script can know them: the yard
copied them by hand, and its NPCs showed a full clip on an empty blaster.

## 1. An item's numbers as data

**Proposed words** (rule 11: names for the orchestrator to give):

- **On `sends`, after its sounds, as `key=value`** (as `trail=` is now): `speed=` (metres a second, up to
  `PLAY_LIMITS.speed`, 40), `stick=` (seconds, up to 10), `spread=` (radians either way, up to 0.1), `lift=`
  (radians, -0.5 to 0.5). How each thing it sends flies.
  `["sends", "dart", "<url>", "glb", "<sha>", "0.02 0.02 0.09", "lands=impact", "speed=40", "stick=3", "spread=0.015"]`
- **A new tag, `rounds`:** how many of a thing it holds, and how it is loaded.
  `["rounds", "dart", "5", "reload=1.4", "every=0.3"]`: five darts, a 1.4 s reload, at most one sent every 0.3 s.
  At most one per thing it sends; 1 to 99 rounds; reload 0.1 to 10 s; `every` 0.05 to 5 s (left out:
  `PLAY_LIMITS.perSecond`'s pace).
- **What stays the script's:** *when* to send (it still asks `item.send("dart")` at a press), whatever it does that
  isn't arithmetic everyone shares (a burst of three, a charge, its own words), and anything the note doesn't say.

**How the two can't disagree:** where the note says a number, the kit uses the note's, and what the script asks with
is ignored for it.
- A send's flight comes from the note's `sends` where it says `speed=` and the rest; the script's
  `{ speed, stick, spread }` fill in only what the note leaves out (and are held to `PLAY_LIMITS`, as now).
- **Where the note says `rounds`, the kit keeps the count.** A send with none left is refused. A reload starts on the
  item's second press, or when the script asks for one, or when the clip runs dry, and refills after `reload=`
  seconds. A send closer than `every` to the last is refused. The counter the visitor sees is the kit's
  ("3 / 5"); a script's `show` words still show beside it.
- **The script is told, so it needn't count:** new events `sent` (with how many are left), `empty`, `reloading` and
  `reloaded` (names proposed). And a new ask, `reload` (rate-limited as `clip` is).
- **An item without `rounds`** is as today: its script counts, if it counts at all.
- **The starter blaster** is signed again with `rounds` and the `sends` numbers, and a shorter script that leaves
  counting to the kit (a new script hash: the owner's signing, as for the grips). The old one keeps working: an old
  note says no `rounds`.

## 2. A world told where a sent thing landed, and on whom or what

**No new word in a room.** Every page already flies every thing from the same words (`shot:`, `shotAt`), and a person
reached already says so (`hit:`). What is new is telling the world's own page.

- **`PlayOptions.onLanded` / `play.on("landed")`** (names proposed), for every thing that comes to rest, sent by
  anyone:
  `{ by, item, name, id, at: [x, y, z], on: "world" | "<pubkey>" | "<body id>", object, part: "head" | "body" | null,
  how: "flown" | "said" }`.
  - **On the world's shapes:** worked out by this page from the flight, the moment it strikes (`how: "flown"`).
    Today `onStruck` says this for shapes only; `onLanded` replaces it, and `onStruck` stays as an alias.
  - **On a person:** when that person's `hit:` arrives (`how: "said"`), or at once on this visitor's own page when
    it reaches them. `part` is from how high on them it struck: `head` on the top 0.32 m of the shape
    (the yard's headshot, D173), else `body`. What a head is worth is the world's.
  - **On a world's own body** (section 4): worked out here, as on a shape.
- **What a world may trust, and what it must check:**
  - **Trusted:** that a member of the room sent it (the room's own membership), and its path, which every page works
    out the same from its words.
  - **Checked by the kit already:** a `shot:` said to start more than 3 m from its sender's head is dropped, and no
    more are taken from one sender than `PLAY_LIMITS` allows. Kept as it is: a long gun held out needs the room.
  - **Checked by the kit, new:** a `hit:` is taken only if the flight, worked out here, passes within the person's
    shape at about that time. Today a hit is taken of any thing still about.
  - **The world's to check, if it scores:** a person's say-so is final for whether they were reached (the owner's
    rule: the one hit decides until there is a referee). A world that keeps score counts only `how: "said"` for
    people and may refuse one its own flight check disagrees with. A world that wants one truth for a scoreboard
    names one page to keep it; the kit won't pick one.
- **Cost at scale:** nothing said in the room; one callback per thing landed, on every page. Flights are already
  worked out on every page: `PLAY_LIMITS.flown` (48 at once, all senders) is the bound, and section 4 asks for it
  per sender.

## 3. A world's say over an item's supply

**"No end of darts" is the item's; counting them is the world's.** Held in this visitor's page only: nothing in the
note, the bag or the room.

- **`play.supply(name, { carried, most })`** and **`play.refill(name, n)`** (names proposed): the world says how many
  of a sent thing this visitor carries beyond the clip, and the most. Taking a pack is `refill("dart", 10)`.
  - **Left unsaid,** there is no end of them, as now.
  - **With `rounds`:** a reload draws from what is carried, and a dry clip with none carried can't reload.
  - **Without `rounds`:** each send takes one from what is carried, and with none the send is refused.
- **The script isn't run differently or changed:** it is told `empty` as it would be with a dry clip. The
  visitor sees the kit's counter with what is carried ("3 / 5 · 20"), and the world may draw its own as well.
- **Through a door:** what is carried is the world's and doesn't travel. NSWP-17's rule for what is in the hand (the
  item, its colours, its script's hash) is unchanged, and the next world gives its own supply or none. The clip
  arrives full.
- **Trust:** like health, it is kept by the visitor's own page. A page changed to lie can fire more. A world that
  cares counts each member's `shot:` against the packs it gave them and may refuse the excess; the kit adds
  `play.sentBy(pubkey)` for that.
- **Cost:** nothing said; a number in one page.

## 4. A world's own bodies holding and firing the same item

**By the same note, grips and muzzle, with no script run for them.** An item's script runs only for the visitor
carrying it, with their yes (protocol/17's rules), and a world's body isn't a visitor. Everything a body needs to
fire is data: the numbers (1), the moments (5), the grip and muzzle (NSWP-17, built).

- **`play.bodyHolds(body, item)`** and **`play.sendFor(body, { at })`** (names proposed). A Docent the world draws
  holds the item in its palm by its grip (`DocentFigure.hold`, built). `sendFor` flies the thing from the muzzle on
  that model toward `at`, by the note's numbers, counting its `rounds` and any supply the world gave that body, and
  plays the moments' clips and sounds (5).
- **In a room:** where each page runs the world's bodies itself (one seed, the same choices), nothing is said. Where
  a world wants one page to run them and the rest to see, that page says each shot with `shot:` plus `as=<body id>`
  (proposed), and the others fly it as any shot. A body's hit is decided by the page that runs it.
- **Cost at scale:** 20 bodies firing twice a second is 40 `shot:` words a second (about 90 bytes each, 3.6 KB/s to
  every member) where one page runs them, and none where each page does. Flights: `PLAY_LIMITS.flown` (48 for
  everyone) would be met at once, so the plan asks for it per sender (48 a visitor, 48 for each body) and a world-wide
  ceiling the world sets.

## 5. Which moving part goes with which moment

**Said as data, so a body not running the script shows what is in it.** Today a note maps a few moments to its
clips (`["clip", "use", "Flare"]`: `idle`, `touch`, `held`, `move`, `use`). The blaster's clip is shown by eleven
clips played by its script: `fire`, `reload`, and `pose0` to `pose5`, one for each count left.

- **More moments** (proposed): `reload` (a reload begins), `reloaded`, `empty` and `away`.
- **A count's own clip:** `["clip", "left", "pose#"]`, where `#` is replaced by how many are left. With `rounds`,
  the kit plays `pose<n>` after each send and `pose<full>` when a reload begins (the blaster's own order: `reload` and
  `pose5` together).
- **Sounds by moment,** for a body with no script: `["plays", "<moment>", "<sound name>"]` (proposed), from its own
  `sound`s: `use` fire, `reload` reload, `held` equip, `away` unequip.
- **Who plays them:** the kit, for a world's body and for another visitor's held thing (whose script doesn't run on
  this page), and for the visitor's own where the script doesn't ask otherwise. A script asking `clip` and `play`
  still does as now.
- `ITEM_LIMITS.clips` (8) would rise to 16.

## Where it touches what is already decided

| decided | here |
|---|---|
| An item's script runs only in its box, only for its carrier, only with their yes | Unchanged. Numbers and moments as data mean a world's body and another's view need no script; nothing runs a script for anyone else. |
| A world never signs for a visitor or writes their bag | Supply and refills live in the visitor's page, given by the world's code; nothing goes in the bag or a note. |
| NSWP-17: what is in the hand goes through a door (item, colours, script hash) | Unchanged; what is carried and the clip's count are the world's and don't travel. |
| Nothing new said to a room or put in a note without a name from the orchestrator | Every new word is listed below, proposed. The room gains one optional word (`as=` on `shot:`), and only where one page runs a world's bodies. |
| The one hit decides, until there is a referee | Kept: a world counts a person's `hit:` as said; the kit's new check only refuses a hit nothing flew near. |
| Many players, NPCs and agents in one world | Costs per second in each section; `PLAY_LIMITS.flown` asked per sender. |

## Two smaller things, from today's look and the playground

### The blaster's clip, seen by its holder

**Looked at on this checkout's build of kit 0.106.0** (stand-in relay; pictures in the orchestrator's notes folder,
`games-look/`):
- **At a desk (1100 × 700):** shown. The kit draws the held thing to the right of the view, turned 0.1 rad inward,
  and the clear clip faces the holder. Its darts read right at 5, 3 and 1.
- **On a phone (390 × 844):** hidden. On a tall screen the kit draws it nearly straight ahead and smaller
  (`placeMine`'s narrow case), seen from behind, so the body covers the clip. The Reload thumb button and the hint
  also sit over its lower half.

**Proposed:** the kit's narrow case turns a held thing toward its holder as the desk case does (about 0.35 rad on a
tall screen), and draws it clear of the thumb buttons. That fixes every item at once, with no new word. An item saying
how it turns toward its holder (`["faces", …]`) is kept for an item the kit's turn doesn't suit, if one comes.

### How much of the view the kit's bars take

**One answer is already worked out, in one place:** `Hud.cover()` answers for the world's own menu, and takes in what
a client above says it covers. An engine's world reads it through `cover()` (`engine-menu.ts`). What's missing is a
way for any world's own code to reach it without holding the `Hud` that made it. The playground measured `nswp-hud`'s
inner elements by class name instead.

**Proposed** (names for the orchestrator):
- **`controls.cover()`** on the `Controls` every world has, answering what `Hud.cover()` answers, whoever draws the
  bars. A world without a HUD gets zeros.
- **The same four as CSS variables** on the page's root: `--nswp-cover-top`, `-bottom`, `-left`, `-right`, in pixels,
  kept current, so a game's own words keep clear with no script.
- **A `cover` event** on `controls` when they change.
- **What it costs:** nothing said; a measure on each change of the bars, not each frame.

## Every word proposed (for names, rule 11)

- **In a note:** on `sends`, `speed=`, `stick=`, `spread=`, `lift=`; the tag `rounds` with `reload=` and `every=`; the
  clip moments `reload`, `reloaded`, `empty`, `away` and `left` (with `#`); the tag `plays`.
- **A script hears and asks:** the events `sent`, `empty`, `reloading`, `reloaded`; the ask `reload`.
- **In a room:** `as=` on `shot:`, only where one page runs a world's bodies.
- **In the kit:** `PlayOptions.onLanded` / `play.on("landed")` (and `onStruck` kept), `play.supply`, `play.refill`,
  `play.sentBy`, `play.bodyHolds`, `play.sendFor`, `PLAY_LIMITS.flown` per sender,
  `ITEM_LIMITS.clips` 16, `controls.cover()`, the `cover` event, and the CSS variables `--nswp-cover-*`.

## Order, once answered (each its own PR)

1. **Core:** the note's numbers, `rounds`, moments and `plays`, written and read with limits; vectors; protocol/17.
2. **The kit counts and flies by the note:** the script's new events and ask; the counter; the kit plays the moments
   for another visitor's held thing. The starter blaster's new note and script, ready for the owner to sign.
3. **`onLanded`,** and the new check on `hit:`.
4. **Supply:** `supply`, `refill` and `sentBy`.
5. **A world's bodies:** `bodyHolds` and `sendFor`, and `flown` per sender.
6. **The phone's held thing turned toward its holder,** and `controls.cover()` with its variables (small, either
   order).
7. **The playground's wave yard moved onto the kit's real item:** the agents session's, once these are in.
