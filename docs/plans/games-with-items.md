# Games played with the items visitors hold

**State: approved, with five changes folded in (the orchestrator, 2026-12-01); the names as given below. Nothing in it
is built yet; the order at the end is being followed, one PR at a time.** On the owner's pick ("Game needs from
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
  `reloaded`. And a new ask, `reload` (rate-limited as `clip` is).
- **An item without `rounds`** is as today: its script counts, if it counts at all.
- **The starter blaster** is signed again with `rounds` and the `sends` numbers, and a shorter script that leaves
  counting to the kit (a new script hash: the owner's signing, as for the grips). The old one keeps working: an old
  note says no `rounds`. **A visitor who said yes to the old script is asked again** the first time they take up the
  new one, by the kit's own rule (a yes is for a script's hash); step 2's PR says what they see.

## 2. A world told where a sent thing landed, and on whom or what

**No new word in a room.** Every page already flies every thing from the same words (`shot:`, `shotAt`), and a person
reached already says so (`hit:`). What is new is telling the world's own page.

- **`PlayOptions.onLanded` / `play.on("landed")`**, for every thing that comes to rest, sent by
  anyone:
  `{ by, item, name, id, at: [x, y, z], on: "world" | "<pubkey>" | "<body id>", object, part: "head" | "body" | null,
  how: "flown" | "said" }`.
  - **On the world's shapes:** worked out by this page from the flight, the moment it strikes (`how: "flown"`).
    Today `onStruck` says this for shapes only; `onLanded` replaces it, and `onStruck` stays as an alias.
  - **On a person:** when that person's `hit:` arrives (`how: "said"`), or at once on this visitor's own page when
    it reaches them. **A head is where the head is:** `part` is `head` when the thing passes within a ball about the
    head's own size where that person's pose places it (a ball of 0.14 m radius, its middle 0.06 m behind and 0.04 m
    above their eyes, turned with their head), else `body`. People are of different heights now, and seated, so no
    share of a shape's height is a head. For a world's body, the ball is on its own head joint. What a head is worth
    is the world's.
  - **On a world's own body** (section 4): worked out here, as on a shape.
- **What a world may trust, and what it must check:**
  - **Trusted:** that a member of the room sent it (the room's own membership), and its path, which every page works
    out the same from its words.
  - **Checked by the kit already:** a `shot:` said to start more than 3 m from its sender's head is dropped, and no
    more are taken from one sender than `PLAY_LIMITS` allows. Kept as it is: a long gun held out needs the room.
  - **Checked by the kit, new, only if it drops no honest hit:** a `hit:` is taken only if the flight, worked out
    here, passes within a margin of the person's shape at about that time. Poses come 15 times a second and pages
    disagree by a frame or two, so the margin is stated and measured: about 1 m and half a second to start with. Step
    3's trial counts hits dropped with two real browsers and some lag, and its PR says that number. If any honest hit
    is dropped at a sensible margin, the check is left out and the PR says so. Today a hit is taken of any thing still
    about. The one hit decides either way.
  - **The world's to check, if it scores:** a person's say-so is final for whether they were reached (the owner's
    rule: the one hit decides until there is a referee). A world that keeps score counts only `how: "said"` for
    people and may refuse one its own flight check disagrees with. A world that wants one truth for a scoreboard
    names one page to keep it; the kit won't pick one.
- **Cost at scale:** nothing said in the room; one callback per thing landed, on every page. Flights are already
  worked out on every page: `PLAY_LIMITS.flown` (48 at once, all senders) is the bound; section 4 adds a share per
  sender.

## 3. A world's say over an item's supply

**"No end of darts" is the item's; counting them is the world's.** Held in this visitor's page only: nothing in the
note, the bag or the room.

- **`play.supply(name, { carried, most })`** and **`play.refill(name, n)`**: the world says how many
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

- **`play.bodyHolds(body, item)`** and **`play.sendFor(body, { at })`**. A Docent the world draws
  holds the item in its palm by its grip (`DocentFigure.hold`, built). `sendFor` flies the thing from the muzzle on
  that model toward `at`, by the note's numbers, counting its `rounds` and any supply the world gave that body, and
  plays the moments' clips and sounds (5).
- **In a room: each page runs the world's bodies itself** (one seed, the same choices; the playground's yard is that),
  and nothing is said. Step 5 builds this case only.
- **Open, not built and not named: one page running the bodies for everyone.** Two problems to decide first:
  - **any member could say a shot as a world's body:** the room can't tell the page that runs them from any other;
  - **who that page is, and what happens when they leave:** a hand-over, and what the others see meanwhile.
- **How many are flown at once:**
  - **`PLAY_LIMITS.flown` stays 48 for everyone by default:** that default has to be safe on a Quest in a full room.
  - **`PLAY_LIMITS.flownEach`, 12** (a little over the burst of 8), so no one sender (visitor or body) takes all 48.
  - **A world may raise the overall ceiling by its own code, up to a hard top of 192.**
- **Cost at scale, 100 visitors and 50 bodies** (estimates; step 5 measured them on a laptop: "Step 5, as built"):
  - **Words:** a visitor sends at most 6 a second steadily (`PLAY_LIMITS.perSecond`), so at worst 600 `shot:` words
    a second reach each member, about 54 KB/s. The bodies say nothing, since each page runs them.
  - **Flights, each page, each frame:** one ray against the world's shapes and one test against each of the 150
    people and bodies, per thing in flight. At the default 48: 48 rays and 7,200 tests a frame. At the top 192:
    192 rays and 28,800 tests.

## 5. Which moving part goes with which moment

**Said as data, so a body not running the script shows what is in it.** Today a note maps a few moments to its
clips (`["clip", "use", "Flare"]`: `idle`, `touch`, `held`, `move`, `use`). The blaster's clip is shown by eleven
clips played by its script: `fire`, `reload`, and `pose0` to `pose5`, one for each count left.

- **More moments:** `reload` (a reload begins), `reloaded`, `empty` and `away`.
- **A count's own clip:** `["clip", "rounds", "pose#"]`, where `#` is replaced by how many are left. With `rounds`,
  the kit plays `pose<n>` after each send and `pose<full>` when a reload begins (the blaster's own order: `reload` and
  `pose5` together).
- **Sounds by moment,** for a body with no script: `["plays", "<moment>", "<sound name>"]`, from its own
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
| Nothing new said to a room or put in a note without a name from the orchestrator | Every new word is named below. Nothing new is said to a room. |
| The one hit decides, until there is a referee | Kept: a world counts a person's `hit:` as said; the kit's new check only refuses a hit nothing flew near. |
| Many players, NPCs and agents in one world | Costs per second in each section; `flown` 48 by default, `flownEach` 12, a world's ceiling up to 192. |

## Two smaller things, from today's look and the playground

### The blaster's clip, seen by its holder

**Looked at on this checkout's build of kit 0.106.0** (stand-in relay; pictures in the orchestrator's notes folder,
`games-look/`):
- **At a desk (1100 × 700):** shown. The kit draws the held thing to the right of the view, turned 0.1 rad inward,
  and the clear clip faces the holder. Its darts read right at 5, 3 and 1.
- **On a phone (390 × 844):** hidden. On a tall screen the kit draws it nearly straight ahead and smaller
  (`placeMine`'s narrow case), seen from behind, so the body covers the clip. The Reload thumb button and the hint
  also sit over its lower half.

**Decided:** the kit's narrow case turns a held thing toward its holder as the desk case does (about 0.35 rad on a
tall screen), and draws it clear of the thumb buttons, with a picture from the holder's view before and after. No
`faces` tag.

### How much of the view the kit's bars take

**One answer is already worked out, in one place:** `Hud.cover()` answers for the world's own menu, and takes in what
a client above says it covers. An engine's world reads it through `cover()` (`engine-menu.ts`). What's missing is a
way for any world's own code to reach it without holding the `Hud` that made it. The playground measured `nswp-hud`'s
inner elements by class name instead.

**Decided** (names given):
- **`controls.cover()`** on the `Controls` every world has, answering what `Hud.cover()` answers, whoever draws the
  bars. A world without a HUD gets zeros.
- **The same four as CSS variables** on the page's root: `--nswp-cover-top`, `-bottom`, `-left`, `-right`, in pixels,
  kept current, so a game's own words keep clear with no script.
- **A `cover` event** on `controls` when they change.
- **What it costs:** nothing said; a measure on each change of the bars, not each frame.

## Every word, as named (the orchestrator, rule 11)

- **In a note:** on `sends`, `speed=`, `stick=`, `spread=`, `lift=`; the tag `rounds` with `reload=` and `every=`; the
  tag `plays`; the clip moments `reload`, `reloaded`, `empty`, `away`, and `rounds` (with `#`).
- **A script hears and asks:** the events `sent`, `empty`, `reloading`, `reloaded`; the ask `reload`.
- **In a room:** nothing new.
- **In the kit:** `PlayOptions.onLanded` / `play.on("landed")` (and `onStruck` kept), `play.supply`, `play.refill`,
  `play.sentBy`, `play.bodyHolds`, `play.sendFor`, `ITEM_LIMITS.clips` 16, `controls.cover()`, the `cover` event (as built,
  `controls.onCover`), and
  the CSS variables `--nswp-cover-top`, `-bottom`, `-left`, `-right`.
- **Named:** `PLAY_LIMITS.flownEach` (12), and the world's raised ceiling's hard top (192, `PLAY_LIMITS.flownTop`).
- **Proposed in step 5, for the orchestrator to confirm:** `PlayOptions.flownMost` (a world's own ceiling), `PlayBody`
  (`{ id, head, held, eye? }`), `play.info().bodies`, and the test hooks `body` and `sendFor`.

## Step 2, as built: the kit counts and flies by the note

- **What it sends flies by the note** (`play.ts`): `speed=`, `stick=`, `spread=` and `lift=` where the note says them;
  what the script asked fills in the rest.
- **Where the note says `rounds`, the kit keeps the count:**
  - each item taken in hand starts full;
  - a send while it reloads, or closer than `every` to the last, is refused;
  - a send with none left tells the script `empty` and reloads;
  - it reloads by itself when the last is sent (as the blaster's own script did), on the second press, and when the
    script asks `reload`;
  - the script is told `sent` (with how many are left), `reloading` and `reloaded`;
  - the count is shown on the item, its script's words beside it.
- **The moments the note ties to sounds and clips** (`plays`, `clip`, the `rounds` clip `pose#`) are played by the kit
  at each moment (`held`, `away`, `use` on each send, `empty`, `reload` with the full count's pose, `reloaded`) and said
  to the room as a script's own asks are (`did:`): no new word, and the same two words a shot as the blaster's script
  says today. So someone watching sees the darts that are in it.
- **A `use` clip now plays on each send, and a `held` clip on taking up,** where a note says them: protocol/17 always
  tied them to those moments, and nothing played them. No starter item has either.
- **The starter blaster's new note and script** (`scripts/make-items.mjs`, `sites/items/items.json`): the dart's
  numbers, five rounds with a 1.4 s reload, `clip` `reload` and `rounds` `pose#`, `plays` fire, reload, equip and
  unequip; its script is now only `item.on("use", () => item.send("dart"))`. Its model's hash is unchanged; its
  script has a new hash, so **a visitor who let the old one run is asked again** the first time they take up the new
  one: Hold says the item "does things of its own, with code written by its maker … Press Hold again to let it", as
  for any script not yet let. Not signed or published: the owner's step.
- **An item whose note says none of it** is as before: its script counts, and it flies as its script asks.

## Step 3, as built: told where things land, and the check on `hit:`

- **`onLanded` / `play.on("landed")`** (`play.ts`; `PresenceOptions.onLanded` passes it on), for every thing that
  comes to rest: on the world's shapes (`flown`, as `onStruck` still says), on this visitor (`said`, as they decide
  it), and on someone else when their `hit:` is taken (`said`). `Landed`: `by`, `item`, `name`, `id`, `at`, `on`,
  `object`, `part`, `how`.
- **A head is where the head is** (`HEAD_BALL`: radius 0.14 m, its middle 0.06 m behind and 0.04 m above the eyes,
  turned with the head). `PlayPerson.turn` carries each person's head's turn; this visitor's is the camera's. A
  person's shape is wider than a head, so the flight is followed a little past where it met the shape.
- **The check on `hit:` is in** (`HIT_MARGIN`: within 1 m of the person's shape, at any moment of the flight up to
  0.5 s on): it dropped no honest hit in any run of the trial.
- **Found by the trial, and mended:** the kit's 0.6 s wait (`PLAY_LIMITS.agree`) lost honest hits under lag: a thing
  that looked stuck on someone dropped off before their word came, and the word was then ignored (about 4 in 20 with
  Ben strafing at a run). Now a word is taken when the thing has dropped off or is gone (kept 10 s, 64 at most),
  checked against its flight, the thing left where it is.
- **Measured** (`trials/hits-landed.mjs`): two real browsers, every word over the room's channel held back 80 to
  220 ms in order, Ben's page slowed four times, Ben strafing 0.35 m each way at a walk and at a run while Ada fires
  40 darts each round. In the last two runs, 37 and 36 honest hits: every one kept, none dropped, none late.

## Step 4, as built: a world's say over what is carried

- **`play.supply(name, { carried, most } | null)`, `play.refill(name, n)`, `play.sentBy(pubkey)`** (`play.ts`): kept
  in this page only, for each thing sent by name (so it stays when the item is put away and taken up again).
- **With `rounds`:** a reload draws on what is carried, and what goes in stops being carried the moment it begins
  (the playground's D176: a pack taken mid-reload must not read wrong); a dry clip with none carried doesn't reload,
  and a press tells the script `empty`.
- **Without `rounds`:** each send takes one; with none, nothing is sent and the script is told `empty`.
- **Left unsaid, or `supply(name, null)`:** no end of them, as before.
- **The counter:** "3 / 5 · 20" (loaded / holds · carried), "Reloading · 20", or "20" for an item that holds no count.
- **`sentBy`** counts each member's things as this page hears them (and this visitor's own), for a world that checks
  what was sent against what it gave.
- **The clip arrives full** when an item is taken up, here or through a door; a world that wants to count what is
  loaded as well says so with its own rule (taking up again isn't a free reload unless the world lets it be).

## Step 5, as built: a world's bodies, each page running them itself

- **`play.bodyHolds(body, item | null)`** (`PlayBody`: `{ id, head, held, eye? }`, the head a world's object at its
  eyes, `held` what is drawn in its hand): the kit knows a body while it holds something, a full load in it, and plays
  its `held` moment there. `null` puts it away, and what was stuck on it goes.
- **`play.sendFor(id, { at, name? })`** (by the body's id, not the body): from `muzzleOn` the model in its hand (else
  its eyes), toward `at`, by the note's numbers (`speed`, `stick`, `spread`, `lift`; 12 m/s and 3 s where the note
  says none). It counts `rounds` and reloads by itself after the last, refuses while it reloads or closer than
  `every`, draws on `play.supply(name, given, id)` and `play.refill(name, n, id)`, plays `use`, `empty`, `reload`,
  `reloaded` and the `rounds` pose where it stands, and counts in `sentBy(id)`. Nothing is said to the room. True
  where it fired.
- **Reached:** each body is a capsule under its eyes (`eye`, 1.5 m by default, below its head), tested as people are;
  this page decides (`flown`), the head by `HEAD_BALL` turned with its head. Told as `Landed` with `on` its id.
  Its own things pass it by. A body's thing reaching the visitor is decided by the visitor's page, as anyone's.
- **How many fly at once:** no one sender more than `flownEach` (12); everyone's together no more than the world's
  `flownMost` (48 unsaid; never past `flownTop`, 192; anything but a number is 48). The oldest go first.
- **Found and mended on the way:** a thing stuck on a body was cleared the next frame (the "are they still here"
  rule looked only at people). And testing every person and body on every step was most of what flight cost:
  someone beyond a step's reach is now passed by without the whole test, and bodies are placed once a frame.
- **What it costs, `trials/flown-cost.ts`** (this machine's Node, `play.update` alone, nothing drawn; a world of 300
  shapes, 100 people standing about, 50 bodies, the ceiling kept full; three runs at load 4 to 8):

  | in flight | before the reach test | now: mean | now: 95th of 100 frames |
  |---|---|---|---|
  | 48 (the default) | 2.8 ms a frame | 0.9 to 1.4 ms | 1.1 to 2.2 ms |
  | 192 (the top) | 11.3 ms a frame | 3.4 to 4.1 ms | 3.9 to 5.2 ms |

  What is left is mostly one ray a step against the world's shapes, which grows with how many shapes a world has.
  Not measured on a Quest, which is slower than this machine: 192 at once is for a world that has measured itself on
  one, which is why it is the world's to raise and not the kit's default.

## Step 6, as built: the held thing on every screen, and what the menu covers

- **Placed by shares of the view, the same rule at a desk and on a phone** (SDK `held-view.ts`, used by `placeMine`
  in `presence.ts`): the playground's way (`src/embed/held-view.ts`, D177) with its hold (D178), `HELD_HOLD`:
  across 0.72, down 0.9, turned in 0.07 rad (tipped 0.05, canted 0.02), no more than 0.3 of the view's width or 0.62
  of its height. **Yes, one rule for desk and phone:** by shares it is in the same corner and about the same size on
  every screen, and the narrow case is gone. The plan's 0.35 rad was too much: tried in pictures, it shows the thin
  grip flat on, as D178 found; 0.18 shows little more of the clip than placement does.
- **Sized by its near end:** a thing held from behind runs away from the eye, and its near end is what fills the
  view. Sized at its middle (the playground's measure), the blaster on a phone upright took half the view.
- **Clear of what is pressed** (`clearOf`, `heldClearOf`): the bar at the foot, and on a touch screen the thumb
  buttons. It moves the least it can: across first (at a desk, past the bar in the middle), then up (on a phone
  upright the thumb buttons fill the corner and the bar the foot, so it rises above Reload). A grip running off the
  foot of the view is never in the way.
- **No light of its own:** in the Grove the world's own light shows it at every screen shape, as before. A light of
  its own would light more than the thing and change every lit material's program in the world. Not tried in a dark
  world; if one shows it too dark, that is a later step.
- **`controls.cover()`, `controls.onCover(fn)` (the `cover` event) and the CSS variables `--nswp-cover-*`**: told by
  the kept menu (`keepMenu`, `controls.setCover`) a moment after the controls, the answer from above or the window's
  size change; never each frame. Whoever draws the menu: the world's own, or a client's above.
- **Measured** (`trials/held-view.mjs`): wide desk 1440 × 900, desk 1100 × 700, a narrow window 500 × 800, a phone
  upright 390 × 844 and on its side 844 × 390 (touch). The blaster is shown at each, clear of the thumb buttons,
  and the cover read by `controls.cover()` equals its CSS variables.

## Order, once answered (each its own PR)

1. **Core:** the note's numbers, `rounds`, moments and `plays`, written and read with limits; vectors; protocol/17.
2. **The kit counts and flies by the note:** the script's new events and ask; the counter; the kit plays the moments
   for another visitor's held thing. The starter blaster's new note and script, ready for the owner to sign.
3. **`onLanded`,** and the new check on `hit:`, only if its trial drops no honest hit.
4. **Supply:** `supply`, `refill` and `sentBy`.
5. **A world's bodies, each page running them itself:** `bodyHolds` and `sendFor`, `flownEach`, and a world's ceiling.
   Before it, the orchestrator is told if 3 or 4 changed the plan's shape.
6. **The phone's held thing turned toward its holder,** and `controls.cover()` with its variables (small, either
   order).
7. **The playground's wave yard moved onto the kit's real item:** the agents session's; the orchestrator tells it
   when the kit's pieces are live. The blaster's new note is the owner's to sign, as the grips are.
