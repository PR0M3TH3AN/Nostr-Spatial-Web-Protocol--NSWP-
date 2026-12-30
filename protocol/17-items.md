# NSWP-17: Items

**Status:** Decided by the owner on 2026-11-20, and built in the reference library and kit: for worlds drawn with Three.js and for worlds made with Godot, on a flat screen (in a headset, only with Three.js). Built: an item's description, a world's rule for items, the warning on a door, a visitor's bag, holding one item, the visitor's switch for all items, an item's own logic in its locked box, things an item sends out, people being reached by them (the person reached decides), health where a world has no rule of its own, and muting one person's items. Every reference world draws what its visitors hold and runs their items' logic, since a world has items unless it says otherwise; the Grove keeps five starter items ([`sites/items`](../sites/items)); and a dart blaster. Not built: a ceiling the visitor sets on how loud and bright items may be, granted items, a world giving an item, items in a headset in a world made with Godot · **Kinds:** 37303, 37308 · **Vectors:** [`items`](../vectors/items.json) · **Code:** core [`item.ts`](../packages/core/src/item.ts), [`bag.ts`](../packages/core/src/bag.ts), [`play.ts`](../packages/core/src/play.ts), [`item-box.ts`](../packages/core/src/item-box.ts), [`constants.ts`](../packages/core/src/constants.ts) (`ITEM_RULES`); SDK [`items.ts`](../packages/sdk/src/items.ts), [`bag.ts`](../packages/sdk/src/bag.ts), [`bagging.ts`](../packages/sdk/src/bagging.ts), [`play.ts`](../packages/sdk/src/play.ts), [`item-box.ts`](../packages/sdk/src/item-box.ts), [`item-controls.ts`](../packages/sdk/src/item-controls.ts)

An **item** is a thing a person can carry from world to world, or put in
their home: a lantern, a book, a map, a chair, a tool, a weapon. It has a
shape, and it may do something.

**A world has items unless it turns them off** (the owner, 2026-11-20:
"allow items in all the worlds unless its turned off specifically"). One
that says nothing about items lets them work. One that says `none` has
none: nothing carried is drawn there, and nothing runs. A world that can't
draw what its visitors carry says `none`, so that its doors tell the truth.

## The rules everything else follows from

1. **An item never touches another person's device or account.** Whatever
   an item does of its own runs only on the device of the person carrying
   it. Nothing of theirs runs on anyone else's machine, reads anyone else's
   data, or signs anything as anyone else.
2. **A world has the last word.** An item says what it did: "I was swung",
   "I hit that with power 3". What that means, if anything, is decided by
   the world it is in. This is what lets one item work across worlds that
   have nothing else in common.
3. **In a world, a person is part of the game.** Where a world lets items
   work, the people in it can be reached by them: not ghosts who can be
   seen and never touched, but as much a part of its rules as anything the
   world made itself.
4. **A visitor is told before they go in,** and where items are not what
   the place is for, they can turn them off for themselves.

## What a world does with items

A world says which of three kinds of place it is, with an `items` tag in its
announcement ([NSWP-01](01-worlds.md)):

| | What it means |
|---|---|
| `none` | Nothing carried is drawn or works there |
| `allowed` (or nothing said) | Items work, and can affect other people. Anyone there may mute them |
| `play` | Items are part of the game. Nobody there is out of their reach |

A word that isn't one of the three is read as `none`: a place that said
something a reader doesn't understand is taken to have turned items off,
never on.

**A door says so, where it isn't the ordinary rule.** A door to a place
where items are part of play says "Items are part of play here" on its
sign, and so does the visitor's Airlock before they cross. A place that has
turned them off says "No items here", for whoever is carrying something. A
place that only allows them says nothing: it is what a visitor expects.
The words are the core's (`itemsWords`), so they are the same everywhere.

### A world's lists

Beside its rule, a world may say which items it takes, with two lists in
its world.json, `items_only` and `items_refused`. Its announcement carries
them as one tag for each entry:

```
["items-only", "37303:<maker>:<name>"]
["items-refused", "<maker's key>"]
```

An entry is one of two things:

- an item's coordinate (`37303:<64 lowercase hex>:<name>`);
- a maker's key (64 lowercase hex), which names every item that maker makes.

The rules:

- `none` refuses every item, whatever the lists say.
- **`items-only`:** only the items and makers it names work there.
- **`items-refused`:** every item works there except those it names.
- **Both:** a refusal beats an allowing. A world can allow a maker and
  refuse one of their items.

**A malformed entry is skipped and counted, never read as every item.**

- **An `items-only` list that is present but has nothing usable in it lets
  no item in.** No item works in that world, as with an allow list that
  can't be read.
- An `items-refused` list with nothing usable in it refuses nothing.

`nswp sign-world` won't sign a list with a malformed entry, so a maker can't
shut every item out by mistake.

Each list names at most 64 entries (`ITEMS_LISTED_MOST`). Each entry is at
most about 140 bytes, so two full lists are about 18 KB. That keeps the
announcement well inside what relays take for one event, and every door and
lobby fetches it. A maker's key names all of their items in one entry.
`nswp sign-world` won't sign a list that is longer. A reader ignores
whatever comes past the 64th.

**The world decides, never the item.** Whether a world takes an item is the
core's `itemAllowed(world, item)`, the same everywhere. An item a world
refuses:

- isn't drawn on anyone there, in a hand or on a head;
- doesn't run its script;
- has nothing it sends out, sounds or plays taken from anyone;
- shows its holder "Not allowed here" on it, in their Bag
  (`ITEM_REFUSED_WORDS`);
- stays in their bag. A bag is the visitor's own, and nothing takes from it.

**A door says so.** A door to a world with either list says "Only some items
here" on its sign, and so does the visitor's Airlock, for whoever is carrying
something, as "No items here" works. A world whose items are part of play
says "Items are part of play here" whatever its lists: that is the larger
thing to know before going in.

**A world can't offer what it refuses.** Its `items_offered` (["A world
putting one thing it offers in the bag"](#a-world-putting-one-thing-it-offers-in-the-bag))
is checked against its own rule and lists when it is built and signed.

### What a world stocks

A world may sell paid things as a shop: a maker may offer a share of a
sale to the world the buyer stood in (the `place` share, [NSWP-10](10-identity.md),
"Shares"). What it stocks is a list of its own, `stock` in its world.json,
and its announcement carries it as one tag for each entry, beside its lists
of the items it takes:

```
["stock", "37303:<maker>:<name>"]
["stock", "<maker's key>"]
```

An entry is one of two things:

- a thing's coordinate (`<kind>:<64 lowercase hex>:<name>`, any
  addressable kind: an item, a skin, and later an agent's skill);
- a maker's key, which names everything that maker sells.

The rules:

- **It is its own list, not `items-only`.** A world that takes every item
  can stock some of them without putting itself into "only these" for
  everyone else.
- **A world stocks only what it takes.** An item its rule (`none`) or its
  own lists refuse is never stocked, whatever `stock` says. `nswp sign-world`
  won't sign a world that stocks what it refuses.
- **A malformed entry is skipped and counted, never read as everything.**
- At most 64 entries (`ITEMS_LISTED_MOST`), as each list of items. A reader
  ignores whatever comes past the 64th.

Being stocked is one of the things the place's share needs, not all of
them: the platform's terms must also let the world be a shop, and the world
must be able to be paid (NSWP-10). It is signed by the world's own key,
since it is in its announcement, so a selling service can read it from the
relays ahead of time and never needs to ask the world during a sale.

## An item's description

What a thing is, is said once by its maker, in an addressable note
(experimental kind **37303**; `d` names it among its maker's items):

```json
{
  "kind": 37303,
  "tags": [
    ["d", "brass-lantern"],
    ["title", "Brass lantern"],
    ["summary", "A lantern that swings as you walk."],
    ["model", "https://items.example/<sha256>.glb", "glb", "<sha256>"],
    ["thumb", "https://items.example/<sha256>.webp", "<sha256>"],
    ["size", "0.18 0.42 0.18"],
    ["collider", "box", "0 0.21 0", "0.18 0.42 0.18"],
    ["clip", "idle", "Swing"],
    ["clip", "use", "Flare"],
    ["behavior", "holdable"],
    ["fits", "place", "hand-left", "hand-right"],
    ["script", "https://items.example/<sha256>.js", "<sha256>"],
    ["sound", "fire", "https://items.example/<sha256>.ogg", "<sha256>"],
    ["sends", "dart", "https://items.example/<sha256>.glb", "glb", "<sha256>", "0.02 0.02 0.09", "lands=impact", "strikes=hit"],
    ["effect", "dart", "health", "-1"],
    ["does", "use", "Fire"],
    ["does", "second", "Reload"],
    ["license", "CC-BY-4.0"],
    ["alt", "Item: Brass lantern"]
  ],
  "content": ""
}
```

- **Every file is named with its hash.** The model, the picture and the
  script are each checked against it before they are used. What is drawn
  or run is exactly what the maker signed, and can't be changed later.
- **`model`** is a GLB file, which Three.js and Godot both read.
- **`size`** is its box in metres, 4 at most a side. A file that is larger
  is scaled down to fit.
- **`collider`** is its hit box, as simple shapes: a `box` (centre, size), a
  `sphere` (centre, radius) or a `capsule` (centre, radius, height). What
  touches what is worked out from these, never from the drawn shape.
- **`clip`** ties a moment (`idle`, `touch`, `held`, `move`, `use`;
  `reload` as a reload begins, `reloaded` as it ends, `empty` when one is
  asked for with none left, `away` as it is put away) to an animation in
  the file. And `rounds`, a count's own clip: a name with one `#`, which
  stands for how many are left (`["clip", "rounds", "pose#"]`: `pose5` full,
  `pose0` empty). Sixteen at most. Of the animations in the model's own file,
  the first forty are kept (`MODEL_CLIPS`). A kit from before that kept eight:
  put the ones that matter most first, and an older world still plays them.
- **`plays`** ties a moment to one of its own sounds
  (`["plays", "use", "fire"]`), for whoever draws it without running its
  script: a world's own body holding it, or someone watching. Any moment but
  `rounds`.
- **`behavior`** is what it can be, from a closed list: `holdable`,
  `sittable`, `touchable`, `readable`, `wearable`. A reader ignores one it
  doesn't know.
- **`fits`** is where it may go: `place` (in a room), or a person's `head`,
  `back`, `hand-left`, `hand-right` or `side`.
- **`use`** is `anyone` (the default) or `granted`: only for someone its
  maker has granted it to.
- **`guests`**, `no`: a guest account may not use it, wherever they are
  ("Guests", below). Left out, guests may, where the world lets them.
- **`script`** is what it does of its own, where it does anything. See
  below.
- **`sound`** is one of its own sounds, by a short plain name: twelve at
  most, each a small file (150 KB) no longer than four seconds. A sound
  may have more takes than one, named `<name>-2` up to `<name>-4`: a
  renderer plays one of them each time, and not the same twice running.
- **`sends`** is a thing it may send out: a dart, a ball. It has a name, a
  model of its own, and its box. After those it may say which of the item's
  sounds go with what happens to it: `lands` (it stuck to something),
  `drops` (it let go and fell), `strikes` (it reached a person), and `tells`
  (heard only by whoever sent it, when it reached a person). And `trail`:
  a streak of light behind it as it flies, so many seconds of its flight
  long (0.6 at most). And how it flies: `speed=` (metres a second, up to
  40), `stick=` (seconds it stays stuck, up to 10), `spread=` (how far its
  aim may be thrown off at random, radians either way, up to 0.1) and
  `lift=` (radians above the aim, -0.5 to 0.5). Where said, these are what
  it flies by, whatever its script asks. And `bullet=`, for one too fast to
  be seen ("A bullet"). Four things at most. **A thing sent is drawn turned
  along its flight, its model's +z the way it goes:** the other way round
  from a held item, whose front is its -z.
- **`rounds`** is how many of a thing it sends it holds, and how it is
  loaded: `["rounds", "dart", "5", "reload=1.4", "every=0.3"]` is five darts,
  a 1.4 s reload (0.1 to 10), and at least 0.3 s between one sent and the
  next (0.05 to 5). 1 to 99, at most one for each thing it sends. Where an
  item says it, the reader keeps the count, whatever the script counts (as
  built: the kit keeps it from the next step; see
  `docs/plans/games-with-items.md`). Three more words may say how it is
  reloaded in a headset; each may be left out, and one a reader doesn't
  know is as left out:
  - `by=hand` (its magazine is taken out and another put in), `by=button`
    (a press on the hand that holds it) or `by=itself` (as soon as it is
    empty). Left out: `itself`. With `hand` and `button` a reload never
    begins of its own accord: not after the last round, and not when the
    trigger of an empty thing is pulled.
  - `from=shoulder`, `from=hip` or `from=chest`: where on the holder's body
    another magazine is taken by hand. Left out: `shoulder`. Where a hand
    can't be followed there, a renderer takes a place it can.
  - `dropped=kept` or `dropped=gone`: what becomes of the rounds left in a
    magazine taken out. Left out: `kept`.

  The renderer decides, and so may whoever holds it; on a flat screen
  these words say nothing. (As built: read and written. The kit still
  reloads everything by itself.)
- **Out of their limits,** a maker's tool refuses to sign any of these; a
  reader leaves out the word or tag out of them, that one alone, and never
  the note.
- **`effect`** is what one of those things asks of a person it reaches. It
  is words, never code: take 1 to 5 from their `health`. A reader ignores
  an effect on anything else.
- **`does`** is what its two presses are called, for the buttons a visitor
  is shown: `use` and `second`, sixteen letters at most each.
- **`aim`** is how it is aimed, where it has a sight: the point of the
  sight in the item's own space as it is drawn (metres from the middle of
  its base, its front toward -z), and how much narrower the holder sees
  while they aim, from just over 0 to 1. It asks; a renderer decides, and
  none goes narrower than a little under half.
- **`tint`** is a colour of the item that whoever holds it may choose:
  `["tint", "accent", "Accent", "#f2691c"]` is its name, what a visitor is
  shown it as, and the colour it is until they choose. Four at most. Every
  material in the item's models named `tint:<name>` (or `tint_<name>`,
  for a tool that won't write a colon) takes that colour, and
  a part that glows, glows in it. See "A holder's own colours".
- **A lamp and a laser** are parts of the model by name, with no tag. See
  "A lamp and a laser".
- **`grip`**, **`carry`** and **`muzzle`** say where it is held from, how
  it is carried, and where what it sends leaves it. See "Where it is held
  from".

**One site can hold any number of items.** An item is a note and some
files, and the files can be anywhere that serves them over `https`. A
maker keeps as many as they like in one place. Where most viewers will
fetch them from is a file host they already use: see "Where a file is
fetched from".

**A file is served open:** with `Access-Control-Allow-Origin: *`, since
each viewer fetches it from the world they are in, and another world's page
can read it only so. It is named by its hash and never changes, so it can
be kept for ever by whoever fetched it.

### Where a file is fetched from

An item's files come from where its maker keeps them, in any world where
the item is allowed (the owner, 2026-12-04: "Their worlds can host items
they make and anyone on anyworld if they are allowed should be able to use
them"). The address beside each hash is the maker's word, so it is held to
bounds that cost a visitor nothing:

- **The note's own address is asked first,** where it names the file by its
  hash: an `https` address, no name or password in it, nothing after a `?`
  or `#`, its last part the hash with or without an extension
  (`<sha256>.glb`), on a public name (not an IP address, `localhost`, a name
  of one label, nor one ending `.local`, `.localhost`, `.internal`, `.test`
  or `.home.arpa`) and the default port, 443. An address that isn't so is
  asked nowhere but the hosts below. A world on the builder's own machine
  still asks its own files at its own address.
- **Then each file host on the viewer's list, by the hash itself.** A file
  host is an `https` address prefix ending in `/` that serves a file at
  `<prefix><sha256><ext>`, the extension (`.glb`, `.ogg`, `.js`) taken from
  the note's address; a Blossom server is one, at its root, and so is any
  folder of files named by their hashes. The viewer's list is the file hosts
  their own sign-in address keeps their files on (their file host list, kind
  **10063**, Blossom's user server list: a `server` tag for each, six at
  most, from the newest list really signed by their key), then the kit's
  short default list (`FILE_HOSTS`: hosts BitBlocks runs, the Grove and its
  Blossom server, `https://blossom.bitblocks.network/`). A guest has only
  the default list. So a starter item, or anything on a listed host, comes
  without touching a maker's site.
- **Whatever comes is taken only if its bytes have the hash,** and within the
  file's size. Nothing of the visitor's goes with the request (no cookies, no
  referrer), and no redirect is followed.
- **The stricter choice is the visitor's:** "Only load files from hosts I
  use" (`files-own-hosts` in the console, off by default) keeps every file to
  their list and the kit's. A file kept only elsewhere is then drawn as its
  marker, and its card says where it is kept. It travels with them
  (`filesOwnHosts: true`); a link or a client may turn it on, never off
  ([NSWP-11](11-the-visitors-console.md), "Settings that travel").

**What a maker's site learns:** the visitor's address and the time, for each
file, once for as long as it is kept; the browser's language and its own
name; and the world's site, which a browser names (`Origin`) on any request
whose answer a page reads. Not who the visitor is, nor what else they hold.

People's own avatar models are fetched the same way, with the same bounds.

As built: `fetchByHash(sha256, hint)` in the kit, with the list as
`fileHosts()`, the address held to its bounds by `hintProblem` (core) and
`hintAsked`, and the stricter choice as `ownHostsOnly()`; every file of an
item (its model, its sounds, its script, the things it sends out) is
fetched this way, in every engine, since the page fetches for all of them.

**Made once, for every world.** An item is a description, a binary glTF,
small sounds and perhaps a script: nothing in it belongs to an engine, so
the same item works in a world drawn with Three.js and one made with Godot,
and there is nothing to convert. `nswp make-item thing.glb --title … --host
…` describes one from a model made in any tool: it reads the file as every
world will, measures it and names it by its hash.

**Signing one.** `nswp sign-item item.json --key-file <key>` signs a
description from a file of what `buildItem` takes (`d`, `title`, `model`
with its address and hash, `size`, and the rest), or each of a list of
them with `--out-dir`. `nswp publish` sends it.

**The maker is always on show.** A description is signed, so anything that
draws an item can say who made it.

## What an item does

**Most items need no script.** A book says it is `readable`, a chair that
it is `sittable`, a hat that it is `wearable`. Each world knows what those
mean, and they work in every world that draws items, including one that
runs no scripts.

**An item's own logic** is for a thing that does more: a tool, an
instrument, a weapon.

- **It runs only for the person carrying it.** Everyone else sees what it
  did, never its code.
- **It runs shut away.** No network, no storage, nothing of the scene,
  nothing of the visitor: not their key, their name, or where they are. It
  can be stopped at once if it hangs.
- **It hears about its own item and nothing else:** picked up, put away,
  used, touched, and the passing of time.
- **It may ask for things from a fixed list** (`ITEM_ASKS`; below, "What
  a script is given"): play one of its own sounds or animations, show its
  own few words, send out one of the things it has described (a bolt, a
  ball), and begin a reload. Each has a ceiling on how often and how much.
  Glowing and changing its own state are not asks yet: a part glows as its
  model's material does, and a pose (below, "A pose stays") is the state
  it can show.
- **What it does is told to the world by the kit, not by the script:**
  what it sent out, and where that came to rest. The world decides what
  that means. A script saying more of its own ("I was used", "I hit that
  with power 3") is not built yet.
- **Two switches.** A world chooses whether scripted items run there at
  all. A visitor approves an item's script the first time they use it, and
  is shown who made it.

One form serves every engine: the script is JavaScript, run in the
browser's own locked box, and the kit passes what it asks for to whichever
engine is drawing the world.

### An item's picture

An item's own picture is its `thumb`: an address and the file's sha256, in
the item's note. A shop's list or an item's own page shows it, so that nobody
loads a whole model to look at a row of things. Only the item's maker writes
it, in the note they sign. Anyone may be a maker, so a page that shows one
treats it as a stranger's file:

- **What it may be:** a PNG, JPEG or WebP, told by its own first bytes and
  never by its name or what a host says it is. At most 200,000 bytes
  (`ITEM_THUMB_MOST`), and at most 1024 pixels along either side
  (`ITEM_PICTURE_SIDE`), read from the file's header before anything unpacks
  it: a small file may be of a huge picture.
- **Where it is asked for:** the file hosts first, by its hash
  (`FILE_HOSTS`), then the address in the note, only where that may be asked
  at all ("Where a file is fetched from", above). A shop shows many makers'
  things at once, and in this order the fewest hosts learn who is looking.
  In a list, a maker's own address is asked only for what is on the screen or
  about to be.
- **How:** no cookies, no referrer, no redirect followed, and no more read
  than it may weigh. A page draws the bytes it checked, and never puts the
  note's address in an image of its own.
- **Where there is none, or it isn't shown:** a plain tile with the item's
  name. The model isn't loaded in its place in a list, and the picture isn't
  asked for again on that visit to the page.

A reader's Bag asks for it as it does an item's other files, under the same
limits. Core's `itemPictureAddresses` and `checkItemPicture` are these rules,
and `vectors/item-pictures.json` holds cases for a reader of its own.

### The box

The box is a page of its own (`ITEM_BOX_HTML` in the core), which a world
that runs items' logic serves as `item-box.html`.

- **It may reach nothing.** It is served with exactly these content rules,
  and with none of the world's own: `default-src 'none'; script-src
  'unsafe-inline' blob:; worker-src blob:; frame-ancestors 'self'`. No
  address may be fetched, and nothing may be worked out from text as code.
- **It is nobody.** The world frames it with `sandbox="allow-scripts"`: an
  origin of its own that is no site's, with no storage and no way to the
  page that holds it.
- **The script runs in a worker inside it,** given one object, `item`. The
  names it might reach anything else by are empty for it.
- **A script that stops answering is ended,** after three seconds. It can
  hang nothing but itself. A device that was only busy for a moment isn't
  mistaken for a script that hung: silence has to be seen twice.
- Where the page isn't served, or is served under other rules, no script
  runs there, and an item is a shape.

### What a script is given

```js
item.on("held", fn)      // taken in hand
item.on("away", fn)      // put away
item.on("use", fn)       // its first press
item.on("second", fn)    // its second press
item.on("tick", fn)      // ten times a second, with the milliseconds since it began
item.play("fire")        // one of its own sounds, by name
item.clip("reload")      // one of the animations in its own model, by name
item.send("dart", { speed: 40, stick: 3, spread: 0.015 })   // one of the things it described
item.show("4 / 5")       // its own few words: a counter, shown on it
item.after(1400, fn)     // later, by the kit's clock
item.reload()            // begin a reload, where its note says how many it holds
item.on("sent", fn)      // one was sent, with how many are left (where its note says `rounds`)
item.on("empty", fn)     // one was asked for with none left
item.on("reloading", fn) // a reload began
item.on("reloaded", fn)  // and ended
```

**Where its note says how many it holds (`rounds`), the kit keeps the
count,** whatever its script counts. A send while it reloads, or closer
than `every` to the last, is refused. With none left, the script is told
`empty` and it reloads. It reloads by itself when the last is sent, on its
second press, and when its script asks. The count is shown on it
("3 / 5", "Reloading"), its script's own words beside it. What it sends
flies by its note's numbers (`speed=`, `stick=`, `spread=`, `lift=`) where
its note says them, whatever the script asks. And what its note ties to a
moment (`plays`, `clip`, a count's `rounds` clip) the kit plays at that
moment and says to the room, as a script's own asks are. So a script can be
as short as "a press fires": the dart blaster's, signed again, is that.

**A pose stays.** An animation whose name begins `pose` is a pose and not
a moment: the thing stays as the animation ended, until another pose is
played. Anything else is played once, over whatever pose the thing is in,
and the thing is as it was. So a magazine shows the darts that are left,
and a lid stays open. Which is which is the maker's to say, in the name
they give the animation in the model; a note ties sixteen at most to its
moments.

**A little off, each time.** `spread` throws what is sent out off its aim
at random, by up to that many radians (a tenth at most, about six degrees):
no two go quite the same way. It is worked out once, by the device of
whoever sent it, and what is told to the room is where it really went.

That is all of it. Each ask has a ceiling (`ITEM_ASKS`): six sounds, eight
animations, six things sent out, eight changes of its words and two reloads
a second, after a small burst. What it shows is 24 plain characters at most, so it
can't pass for anything of the kit's. It is told nothing of the visitor,
the world, or anyone in it: not even whether what it sent out reached
anything.

### Two switches, as built

- **The world's:** `itemScripts` on its presence. Left out, items are
  shapes there.
- **The visitor's:** the first time they take in hand an item that has a
  script, they are told so, and who made it; a second press lets it. It is
  remembered by the script's hash, so a changed script is asked about
  again.

## Things sent out

A script decides *when* something is sent out. Everything after that is
the kit's, the same on every device.

- **It flies on an arc.** Straight on from where it left, and falling at
  9.8 m/s². So it only goes so far, and has to be aimed higher to go
  further (`shotAt`). 40 m/s is the fastest anything but a bullet may
  leave.
- **It leaves from the carrier,** toward the middle of what they see; in a
  headset, from the hand that holds the item, the way it points.
- **It sticks to whatever solid shape it meets.** Any mesh of the world: a
  wall, a bench, the floor. **Nothing of a world has to be an item** for
  items to meet it. A sky drawn from the inside and a glow are passed
  through, and a world may say what else isn't solid (`solid`).
- **It lets go after its time** (ten seconds at most), drops to the floor,
  and is gone.
- **Its trail follows its arc.** Where its item gives it one, a streak of
  light runs back from it along the very path it flew, bright at the thing
  and fading to nothing, in the colour of the tint that has the thing's own
  name. It draws itself in once the thing has stopped. It is the kit's to
  draw: how wide and how bright it is are not the item's to say.
- **A world may be told what was struck** (`onStruck`), and decide what
  that means by its own rule: a target that counts, a bell that rings.
- **Only so many fly at once on each device:** 48, everyone's together
  (`PLAY_LIMITS.flown`), and no one sender (a person or a world's body)
  more than 12 of them (`flownEach`); the oldest go first. A world's own
  code may raise the 48 (the kit's `flownMost`), never past 192
  (`flownTop`). The 48 is safe on a headset in a full room; the cost
  rises with the number (`trials/flown-cost.ts`).

### A bullet

A thing sent may be a bullet: `bullet=<speed>,<slows>,<lift>,<spread>`
among the words of its `sends`, all four or none.

- **`speed`** is how fast it leaves, up to 1,000 m/s.
- **`slows`** is how much the air slows it, 0.001 to 1: each second its
  speed falls by `slows` × speed^1.5. That is near what is measured
  between 900 and 300 m/s, and it has an answer in one step, so every
  device gets the same place at the same moment however often it draws.
  It is for a shot sent near level, as nearly all are: one sent steeply up
  or down is up to 2 m from its true place at the end of its way.
- **`lift`** is how far above its sight's line it is sent (radians, -0.05
  to 0.05), so that it meets that line again some way off.
- **`spread`** is as above, up to 0.1.

With u₀ = 1/√speed and u = u₀ + slows × t / 2, after t seconds it has
flown 2/slows × (1/u₀ − 1/u) metres along the way it was sent, has fallen
4g/(3 slows²) × ((u² − u₀²)/2 + u₀³/u − u₀²) metres below it, and goes at
1/u² (`bulletAt`, `shotAt`). It is gone after 2 s or 800 m.

- **It strikes the first thing on its whole step,** however long that is:
  30 m at thirty pictures a second. A reader tests all of it.
- **A barrel put through a wall strikes the wall.** The sender asks from
  the shoulder to the muzzle first, and on a flat screen, where the thing
  is drawn well out before them, from the eyes to the shoulder before that.
- **Its shape isn't drawn.** Where its number can be divided by four it is
  a tracer: a streak a fiftieth of a second of its flight long. The sender
  gives those numbers to every fourth round and to the last three of a
  magazine. A world may show all of them, or none (`tracers`).
- **Where it strikes** the reader draws a small mark (32 at most, the
  oldest going first) and dust, sparks or a splash, by what the thing is
  made of: `concrete`, `metal`, `wood`, `ground`, `water` or `glass`, as the
  world says it (the kit's `object.userData.nswpMadeOf`), else by its look.
  Never on a person.
- **What is heard besides the item's own sounds is the reader's:** what it
  strikes, the crack of one faster than sound that passes within 5 m of
  one's head, the case that falls, and the shot from far off, which comes
  as late as sound does (343 m/s), duller, with its thump left. At most
  twelve such sounds at once. The item's own shot is the sound `plays` ties
  to `use`.
- **The view may climb a little with a shot on a flat screen, and never
  moves in a headset.**
- **How often one may be sent is as for anything else.**

**A reader that doesn't know the word leaves it out** and flies the thing by
`speed`, `lift` and `spread` beside it, or as its script asks: so an item
with a bullet says those too. What it hears in a room, `shot:` at 920 m/s,
it brings down to 40. So someone on an older kit sees a slow dart where
others see a bullet: it goes the same way at first, falls sooner and more,
and may strike something else, or nothing. Whom it reached is still said by
the one who was struck, by what their own kit flew. A reader that knows it takes a speed over 40 only from
someone whose item says `bullet`, and never over that item's own.

What is said in a room, on the connection poses use, each once:

| | |
|---|---|
| `shot:<n>,<name>,<x>,<y>,<z>,<vx>,<vy>,<vz>,<stick>` | A thing sent out: its number, which of the item's things, where from, how fast in metres a second, and how long it sticks |
| `hit:<sender>,<n>,<dx>,<dy>,<dz>` | "That thing reached me", said by the person it reached, with where on them, from their feet |
| `did:sound,<name>` or `did:clip,<name>` | The item in their hand made one of its sounds, or played one of its animations. A count's own clip (`rounds`) isn't said for every one sent: a reader counts the `shot:` words, and takes the number from the clip whenever one is said |
| `st:health,<value>,<full>` | How they are |
| `tint:<name>=<rrggbb>,…` | The colours they chose for what they hold. Said when they take it up, when they change them, and to whoever comes in later |
| `lit:lamp,laser`, `lit:lamp`, `lit:laser` or `lit:` | What is on of its lamp and its laser ("A lamp and a laser"). Said when they take it up, when they turn one on or off, and to whoever comes in later while one is on |

A reader takes a thing sent out only from someone who holds an item that
says it sends that thing, only if it starts where they stand, and no more
than six a second from one person.

The channel these are said on doesn't try again, so everything but `did` is
said twice, a moment apart, and **a reader takes each thing once, by its
sender and its number**. It must remember that for a little while after the
thing is gone: one sent from close by has arrived, and gone, before its
second saying, which would otherwise be a second thing and a second hit.

## People as part of the game

For an item to matter, a world has to be able to treat a visitor as it
treats anything else in its game. The kit gives every world the same
picture of a person:

- **A body:** a simple shape that things can hit.
- **State the world defines:** health, a score, a side, whatever its rules
  need, shared with the room.
- **Things done to them:** "hit, with power 3, by that item of that
  person's". The world's rules decide what follows.

**Who decides.** These worlds are pages with no server behind them, so
there is no referee. **The person something was done to decides what it
did to them, by the world's own rules running on their own device**, and
tells the room. Nobody's code runs on anyone else's device for it.

As built: a person is a standing capsule, from their feet to the top of
their head. A thing that crosses it has reached them, **if their own
device says so**: it says `hit`, and only then is whoever sent it shown the
mark that says so. To everyone else the thing looks stuck to them at once,
and drops off if they never say it reached them. Nobody can say they were
reached by a thing that never flew, or say so twice. **Nor by one whose
flight passed nowhere near them:** each device takes someone's `hit` only
if the thing's flight, as it worked it out, passed within a metre of their
shape at some moment up to half a second on (`HIT_MARGIN`, wide because
poses come about fifteen times a second and devices disagree a little).
A word that comes after the thing dropped off them, or was gone, is taken
all the same, for ten seconds, against its flight; the thing stays where it
is. Measured between two real browsers with their words held back and one
slowed four times: no honest hit refused.

**A world's own page is told where each thing came to rest** (the kit's
`onLanded`, `play.on("landed")`): whose and which thing, where, and on what
(`world`, a person, or a world's own body). On a person, whether it struck
their **head**: where its flight passed within a ball the size of their
head (0.14 m radius, about a middle a little behind and above their eyes,
turned with them), so a seated or short visitor's head is where it is. And
how it is known: `flown`, worked out by that device from the flight (on
the world); `said`, a person saying so. A world that keeps score counts
only `said` for people, and what a head is worth is its own rule.

**"No end of darts" is the item's; counting them is the world's.** A
world's own code may say how many of a thing a visitor carries beyond
what is loaded, and the most (the kit's `play.supply`), and refill it when
they pick something up (`play.refill`). It is kept on the visitor's own
device, as their health is: nothing goes in the item, their bag or the
room, and nothing of it goes through a door. Where the item's note says
how many it holds (`rounds`), a reload draws on what is carried, and a dry
one with none carried can't reload; where it doesn't, each thing sent takes
one. Either way its script is told `empty`, and is never run differently.
The visitor sees it on the item's counter ("3 / 5 · 20"). A device changed
to lie could send more, as it could say it has more health; a world that
cares counts what each member sent (`play.sentBy`) against what it gave.

**A world's own bodies hold and fire the same items, by their notes.** A
figure the world draws (a guard, a target that fires back) is not a
visitor, so no item's script runs for it. Everything it needs to fire is
in the item's note: its grip, its muzzle, how what it sends flies, how
many it holds and how long a reload takes, and its moments' sounds and
clips. A world's code stands the body and says what it holds (the kit's
`play.bodyHolds`), and when it fires, and at what (`play.sendFor`). The
kit fires from the muzzle on what is drawn in its hand, counts its rounds
and reloads it by itself, draws on what the world gave it
(`play.supply` with its id), and plays the moments where it stands.
**Every device runs the world's bodies itself,** the same way (one seed,
the same choices), so nothing of them is said in a room. On each device
a body is a standing capsule as a person is, under its eyes; that device
decides when a thing reached it (`flown`), and its head as a person's.
A body reached the visitor: their own device decides, as for anyone's.
One device running the bodies for everyone is not here: the room could
not tell its word from anyone else's.

**Where a world has no rule of its own,** a person has `health`: five, of
which a thing takes what its `effect` says.

- **It comes back by itself:** after four seconds with nothing reaching
  them, one each second until they are full.
- **With none left,** they are out for three seconds: nothing more reaches
  them, their figure blinks to everyone else, and their own view breaks up
  for a moment. Then it is all back.
- **Nothing else happens to them.** Nobody dies, is moved, sent away,
  made to watch or stopped from doing anything, unless the world's own
  rules say so.

**How it is shown is the kit's, never an item's.** Several people's items
may reach someone at once, and an item's code doesn't run on the device of
the person it reaches: so there is one display of how someone is, in the
look of the kit's other controls and the world's own colour. To them: a
pill low in their view, a block for each of what they have, the next one
filling as it comes back; the edge of their view reddening for a moment
when something reaches them. To the others: a bar over their head. In a
headset, and for anyone who has asked for stillness, nothing flashes or
breaks up. An item says only how much a thing takes.

That is honest in the way a claimed score is honest ([NSWP-15](15-scores.md)):
someone who alters their own page could shrug off a hit. It is enough for
play among people who came to play. A world that needs more needs a
referee, which is a later thing, laid over this one.

## Muting

In a place where items are **allowed**, a visitor may:

- **Mute one person's items.** They no longer see or hear what those items
  do, and those items can't affect them. Nobody is told, as with muting a
  voice.
- **Mute all items,** with a switch of their own that goes with them from
  world to world.

In a place where items are **part of play**, nobody is out of their reach:
that is what the door said. A visitor can still leave.

**Everywhere, whatever the place:**

- A ceiling on how loud and how bright anything an item does may be, set by
  the visitor, holds.
- Blocking a person removes them and everything of theirs.

As built: muting one person's items is on their card in a place that
allows items, and isn't offered where items are the game. An item's sounds
are played at the visitor's own volume for effects, each levelled as it is
read so that none is louder than the kit's own, heard from where it
happened, quieter and duller the further off, and not at all beyond 45
metres. A ceiling of the visitor's own for items alone is not built.

## What is the item's, and what is not

As little as possible is fixed for everyone, and as much as possible is
the item's own.

- **Said the same by everyone** (the least there can be): what people must
  agree on to see the same thing, and the ceilings. A thing left from here
  going this way; it reached me; how I am; the colours I chose.
- **The kit's, and a world may do it differently:** drawing, how someone's
  state is shown, and turning a tap, a click or a trigger into one of the
  item's two presses.
- **The item's:** its shape, its sounds, its numbers and its logic. How
  many darts, how long a reload, what a press does when it is empty, where
  its sight is and how far it asks to zoom.

An item never sees a tap, a key or where anyone is looking. It hears
"use" and "second", and anything it wants of the view (a zoom) it asks
for in its description, for a renderer to grant within a ceiling.

**The two presses, in the kit:**

- On a touch screen, both presses are under the thumb: a sight in the
  middle of the view, the first press as a large round button by the right
  thumb, the second as a smaller one beside it (by the left thumb, if the
  visitor says so). The first sends along the sight. A tap on the view is a
  walk, exactly as with nothing in hand, so a walk never fires. With
  nothing that does something in hand, none of it shows.
- At a desk, a click on the view is the first press, and what it sends out
  goes where the visitor clicked. A press held is still how they walk.
- Moving the intense way at a desk, the mouse button is the first press.
  The other mouse button brings the item's sight up to the eye and leaves
  it there; pressed again, it puts it down. Nothing is held while aiming.
- What is in the hand sways a little in step with the visitor's walking.
  It is how the thing looks and nothing else: where it is aimed is worked
  out from the view, so no shot is moved by it. Not while it is up at the
  eye, in a headset, or where they asked for no motion.
- R is the second press at a desk; both are on the bar everywhere but a
  touch screen, where they are under the thumb (and in the menu's Bag tab).
  Where a client draws the menu above the world, the world says them up as
  `hand` ([NSWP-02](02-doors.md), "A world's description"), and they lead
  the client's bar as they lead the world's own.
- In a headset, the trigger of the hand that holds it.

## A holder's own colours

An item may leave some of its colours to whoever holds it (`tint`). A
blaster's accent, and the colour of its darts.

- **They choose in the Bag tab,** from a short list of colours
  (`TINT_PALETTE`), wherever they are. It is recoloured at once.
- **The others are told,** in the room, and see the item, what it sends
  out and its trail in those colours. A reader takes only colours for
  tints the item says it has, each written as a colour.
- **The choice goes with the thing.** At the visitor's own client, which
  can change their bag, it is written into the bag beside the item (a
  `tint` line: the item's coordinate, then `<name>=#rrggbb` for each), a
  moment after the choosing stops. In a world, which can't change a bag,
  it is kept for that place on that device, over what the bag says.
- **It is only ever a colour.** Nothing about how bright, how large or how
  loud anything is can be chosen this way.

## A lamp and a laser

A thing one holds may have a lamp, a laser, or both: parts of its own model,
known by their names. No tag says so, and a kit that doesn't know them draws
the thing with both off.

- **`flashlight`** and **`laser`** are nodes of the model. The origin of each
  is in the middle of its lens, and its front (-z, as the model's is) is the
  way it shines.
- **`flashlight-lit`** and **`laser-lit`** are the lenses as they glow. Their
  maker makes them no size at all (a scale of 0); a renderer shows them full
  size while the thing is on.
- **Both begin off.** Turning them on is the holder's, by the kit's own keys
  and buttons: the item's script is not asked and not told.
- **What is on is said to the room** (`lit:`, above), and everyone draws it
  from the part's own place.
- **Nobody's lamp may flash at others.** A renderer shows at most two changes
  a second of what one person has on, and the last word wins: fast flashing
  light can harm. A lens lies on its thing (within 5 cm of its box) and what
  glows is no larger than it; a renderer offers no lamp otherwise. Somebody
  whose items a visitor muted shows that visitor neither light nor glow.

In the kit, `kit.lamps` (`packages/sdk/src/held-lamp.ts`) says each frame which
held things have one, whether it is on, where it is and which way it points.
The kit draws the laser, and makes a lamp's light
(`packages/sdk/src/held-light.ts`): this visitor's own with shadows, the
nearest two of other people's without. A world that makes the light in its own
way says so (`lampLight: false` and `lightsLamps` in its setup). Where nobody
makes it, no lamp is offered.

## A visitor's bag

A person keeps a list of the items they have: ones they made, ones they
took up from someone else's site, ones a world gave them. It is theirs,
signed by their key, and public to begin with: what someone carries is on
show anyway.

It is one addressable note (experimental kind **37308**, `d` is `bag`),
naming each item by its coordinate:

```json
{
  "kind": 37308,
  "tags": [
    ["d", "bag"],
    ["a", "37303:<maker>:brass-lantern"],
    ["a", "37303:<maker>:old-book"],
    ["alt", "A bag: the items this person has"]
  ],
  "content": ""
}
```

- **It is changed the way a follow list is** ([NSWP-14](14-people-and-messages.md)):
  from the newest that can be found, one item at a time, with everything
  else kept; nothing is changed when no relay could be reached; and a first
  bag is written only when the person has said they have none (`changeBag`).
- **It is changed at the visitor's own client.** A world can look through
  its visitor's bag, which is public, and can't change it. A world may put
  one thing it offers in it, through the visitor's sign-in address (below).
- **A client may offer a few items to start with,** to put in with one
  press. They are items like any other: someone else's, taken up.
- 200 items at most are read from one.

Carrying an item into a world is tied to who they are there. A guest of
one visit, with no key of their own, carries nothing.

### A world putting one thing it offers in the bag

A world never signs a bag, nor hands one over to be signed: a world that
could write the list could empty it. It names **one item** it offers, and
the visitor's sign-in address finds the newest bag itself, puts that item
last, keeps everything else and signs (`bagAdd`; BitLogin's
`docs/bag-add.md` has it whole). Never a removal, never more than one item.

- **What a world offers** is listed in its manifest: `items_offered`, an
  array of items' coordinates or `naddr`s naming items, the first **60**
  read (spec.md §7.2). The sign-in address reads that
  file itself, from the address the browser says the world is at, and adds
  nothing else.
- **Who is asked:** an account, once for that world (the `items` ask,
  "Let this world put things it offers in your bag."). A guest account is
  not asked.
- **What comes back** is the visitor's bag, signed, with the item in it
  (`bagAdded`, with `had` where it was there already), for the world to
  publish; the world checks it is theirs and names the item before it does.
  Or a refusal, which may say why: `full`, `unread` (too few relays answered
  to be sure of the newest bag), `item` (not one this world may add, or its
  maker keeps it from guests) or `slow` (too many asks).
- **In the kit:** a press on a thing a world offers, on its tile in the Bag
  or on the thing in the world (`kit.offerItem`), holds it and adds it in
  the same press, where no client writes the bag. Under a client that does
  (BitPortal's shell), the client writes it as before.
  `kit.layItem` lays an item a world offers somewhere in its scene, drawn
  from its own files, to be picked up there with the same press or by hand.

### Guests

A **guest account** ([NSWP-10](10-identity.md), "A guest") has a key of its
own and a bag, the same in every world: its client may start it with a
few things (BitPortal's starter set). A guest holds and uses an item where
both of these let them:

- **the world:** its announcement's own entry says `"guest_items": false`
  to keep guests from its items ([NSWP-01](01-worlds.md)). Left out, guests
  may use items wherever its `items` rule lets anyone;
- **the item's maker:** its description says `["guests", "no"]` to keep
  guests from it, wherever they are.

Where either says no, a guest is told so when they reach for it, with
"Secure your account" to use it. Nobody else draws what a guest holds there
either, since nobody there may use it. A guest has no wallet, so what they
have is what was given to them free.

## Holding one

A visitor takes one thing from their bag in hand, in a world that draws
items, and puts it away again.

- **They say only what it is.** In a room, a visitor tells the others the
  coordinate of what they hold, and nothing else.
- **Everyone who sees them fetches it for themselves:** the description
  from relays, taken only with a real signature by the maker its
  coordinate names; the model from where the description says, taken only
  if its bytes have the hash the description gives.
- **A model is read and counted before anything draws it,** by one reader
  that every engine shares (`readGlb`): a binary glTF with everything it
  needs inside itself. One that names a file outside itself, or needs a
  special reader, is refused: a model can't send a browser to an address
  of its maker's choosing. Then: 2 MB, 20,000 triangles, 40
  meshes, 16 materials, and pictures no larger than 1024 on a side. Lights
  and cameras a file brings are left out. Then it is scaled to the box its
  description gives.
- **Where any of that fails, a plain marker of the item's size is drawn**
  in its place. Nobody is left holding nothing because a file was missing.
- **Only something that can be held:** `holdable`, or one that fits a hand.
- **Not one that has to be granted,** yet: nothing checks a grant.
- **A world that draws items reaches further.** It fetches models from
  wherever their makers keep them, so its page has to be allowed to. A
  world with no items reaches only itself, relays and, by name, its room's
  ICE service (for TURN), and a paid world the services that signed its
  receipts. Since a world has
  items unless it says otherwise, that wider reach is what most worlds'
  pages allow: whoever wants the narrow one says `none`.

**A bag shows the things themselves.** In the Bag tab each item is drawn
from its own model: the model that would be in the visitor's hand, read and
checked the same way, in the colours they chose. So nobody has to make a
thumbnail for an item, and none can mislead for long: a maker's own small
picture (`thumb`) is shown only until the model is drawn, and only where no
drawn still is kept. The one they choose is
shown large, turning, with taking it in hand as the first thing under it.
Where it can't be held, the tab says so there, and says why: each place
says whether things can be carried in it. The page draws these pictures, in
a small view of its own, whatever draws the world. So looking in a bag
fetches the models of the things on show, from wherever their makers keep
them, in a place with no items too: unless the visitor has items off.

**Kept on the visitor's device, so a bag shows at once.** A reader may
keep what it has read of items on the device, and only there: nothing is
mirrored anywhere. The kit keeps each item's note by its coordinate, each
still it drew by the model's hash and the colours, and each model's file by
its hash, a bounded number, the least recently used going first.
- A kept note shows its item at once, while the relays are asked again. It
  is checked again whenever it is read, as a note from a relay is (really
  signed, of the item's kind, by the maker its coordinate names), so nothing
  is believed for being kept.
- With nothing kept, the first valid note is taken the moment it comes, and
  the other relays are heard out for a newer one.
- A newer note (by `created_at`) replaces the one shown, never an older one
  over a newer; a kept note its maker has deleted (kind 5 naming it) is
  dropped.
- A kept still is shown before anything is fetched or drawn, and only for
  the model the item's current note names: when a newer note names another,
  the old still is not shown again, and the tile shows the item's `thumb` or
  its name until the new model is drawn. Only what the reader drew itself is
  kept, never a `thumb`. A `thumb` stands in only while the model may yet be
  drawn: where drawing it was given up on, the model was refused, or some
  time has passed, the tile shows the item's name.
- A model's file is kept only once its bytes matched the hash its note
  gives and the reader took it, and it is checked against that hash again
  whenever it is read; so a thing held, worn or pinned is there at once on
  the next visit, and never as anything but the file its note names.
- Nothing is kept or read while the visitor has items off, and turning them
  off clears what was kept. Where a browser keeps nothing (a private
  window), the bag works as it does without it.
- Each world is its own site, so each keeps its own; a client keeps one for
  every world its bag shows.

**What is in their hand goes through a door with them.** It is one of the
settings that travel ([NSWP-11](11-the-visitors-console.md), `holding`):
the item's address, the colours they chose, and the hash of its script if
that was running for them. A link says it, and anyone can write a link. So
the world they arrive in takes the thing in hand only if it is in their
own bag, as they signed it; and lets its logic run unasked only if it is
the very script the link names, since they were told of that one and let
it. Anything else is as if nothing had been said. Someone who put it away
themselves arrives with nothing. A site also keeps what its visitor last
held there, for when they come back or load it again.

Through a client that draws the menu above the world, the client says it to
the next world itself, once, in its first word to it (the kit's client end,
`port-below.ts`), under the same rule. A client that carries it on the link
its own Airlock builds, as BitPortal's shell does (with the script's mark),
may leave it out of that first word: the world hears it from the link, and
either way is the same. A thing they hold that isn't in their bag isn't
carried at all, and the door says so as they go.

### Where it is held from

A thing may say where a hand takes it, as a seat says where it is sat
from. None of it is required: a thing that says nothing is held as a
reader works out from its box and its `aim` (below). Every point and way is
in the item's own space as it is drawn, as `aim`'s is: metres from the
middle of its base, its front toward -z, +y up.

```json
["grip", "0.023 0.056 0.108", "-1 0 0", "0 -0.35 -1", "wrap", "trigger=0 0.092 0.053"],
["grip", "0 -0.01 0.105", "0 1 0", "1 0.25 0", "flat", "closed=0.5"],
["carry", "aimed"],
["muzzle", "0 0.141 -0.153"]
```

- **`grip`** is where a hand takes it: where the middle of the palm goes;
  the way the palm faces (out of it, toward the thing); the way the fingers
  run; and how the hand closes, from a closed list: `wrap` (round a handle,
  a gun's grip, a pot), `pinch` (a card, a teacup's handle), `flat` (under a
  tray or a box, or cupped under another hand). Ways needn't be of length
  1. After the four, as words: `closed=` how far the hand closes, 0 open to
  1 closed, where its fingers meet the thing; `trigger=` where the index
  lies along a frame to pull. **One grip** is held in one hand. **Two** take
  both: the one further toward -x is the left hand's.
- **`carry`** is how it is carried when nothing is being done with it,
  from a closed list: `side` (hanging in one hand), `level` (upright and
  steady before the body: a cup of tea), `front` (both hands before the
  chest: a box), `aimed` (brought up along its `aim`), `shoulder`. **A body
  that can't draw `shoulder` yet draws it as `side`:** the kit's Docent, so
  far.
- **`muzzle`** is where what it sends leaves it: a point, and only on a
  thing that `sends` something. `aim` is a sight, not where a dart comes
  from.

**The limits.** At most two grips, one carry and one muzzle; every number
within 4 m; every point (a grip's, its trigger, a muzzle) no more than
0.1 m outside the thing's box (its colliders, else its size); a grip's palm
and fingers at least 30° apart; `closed` from 0 to 1. A maker's tool
refuses to sign anything out of them.

**A reader never refuses a note for them.** A tag out of the limits is
dropped, that tag alone, and the rest worked out. A close it doesn't know
closes as `wrap`; a word after a grip's four that it doesn't know is
ignored; a carry it doesn't know is worked out, as a behaviour it doesn't
know is left out.

**Worked out, where a thing doesn't say** (the kit's `howHeld`, the same
in every reader that draws a held thing, so a thing that says nothing looks
the same in every world):

| what it says | how it is held |
|---|---|
| no grip, an `aim` | aimed: the main hand round a handle under its back, the index along the frame, the other hand cupped under the first |
| no grip, wider than 0.35 m | front: two flat hands under it |
| no grip, anything else | side: hanging from one hand as by a handle on its top |
| grips, no `carry` | the grips as said; aimed with an `aim`, front with two grips, else side |
| no `muzzle`, it sends | from the middle of its front, at 0.7 of its height |

**As built so far:** the kit writes and reads all three (`buildItem`,
`parseItem`), works out the rest by this table (`howHeld`), and draws
others' held things in their Docent's palm by both. What a thing sends
leaves from its muzzle (said, or worked out) on the thing as the holder
sees it drawn, toward where they aim: the middle of their view, a tap, or
their hand's ray; where nothing held is drawn, from just beside the view or
the ray, as before. In a headset a visitor's own held thing is in their
hand by its grip: a thing aimed pointing along their hand's ray, anything
else hanging upright from the palm. The six starter items as signed say none of it yet; their
descriptions saying all of it are written, for their publisher to sign
again. `nswp make-item` and `nswp sign-item` say of a thing that can be
held what of it is a guess, and sign it anyway.

**Which hand holds it.** A visitor says it to the room (`hand:left` or
`hand:right`, [NSWP-06](06-rooms.md)), and the right is what nothing said
means. Others draw what they hold in that hand: in the left, by the main
grip mirrored across the thing's middle (x → −x, in its place, the way
its palm faces and the way its fingers run), with the right hand on a
second grip, mirrored too. A visitor's own thing in their headset is where
their hand is, and at a desk the whole of it is drawn the other way across
the view. (Kit 0.141.0 on; before it, others drew it in the right
whatever hand held it.)

## Worn things

A hat is an item whose `behavior` is `wearable` and which `fits` the
`head`. A visitor wears one at a time, on their head, as they hold one
thing in their hand: one press on it in the Bag puts it on, and a press on
the one worn takes it off. Its card says "Wear" and "Take off". A thing can
be both kept on their bar and worn, and worn while something else is in
their hand.

- **Said as a held thing is.** In a room a visitor says `wear:` and the
  hat's coordinate, with the colours they chose for it as a held thing's
  are said ([NSWP-06](06-rooms.md)): `wear:37303:<maker>:party
  tint:cone=ff5fa2,pom=ffe14d`. `wear:` alone is nothing on their head.
  Everyone who sees them fetches and checks it for themselves, as with a
  thing in hand, or draws none.
- **Drawn on the Docent's head,** at the point the figure's file names for
  it (`headTop`, -Z forward, +Y up): the hat's origin, the middle of its
  base, sits on it as it is, with no offset and nothing scaled. It is drawn
  in place of the look's own accessory, which is back when it comes off.
  The wearer's own Docent wears it in their selfies. A Docent drawn far off
  (the kit's furthest level of detail) draws no hat, as it draws no
  accessory. On the simple figure, and on a person's own model, nothing is
  drawn: the hat is still said, and shows wherever they are drawn as the
  Docent.
- **Its colours** are its materials named `tint:<part>`, as a held thing's
  are. A part that glows (its material has an emissive colour, which its
  maker lists) glows in the colour chosen.
- **It moves only by its own clip.** The clip its `idle` moment names (or
  one named `idle`) loops; a visitor who wants no motion sees it stand as
  its file has it.
- **A hat's limits are far smaller than a held thing's:** everyone in a
  crowd may wear one, on every head someone sees. Read by the same reader
  (`readGlb`), it may weigh 100 KB, have 800 triangles, 8 parts, a material
  to each colour its wearer may choose (4), and no picture, skeleton or
  shapes that morph; and it names no script. A hat over them is not worn,
  and a plain line says why. It is never drawn made simpler, nor as a
  marker.
- **A world's rule.** A world that draws no items draws no hats. A guest
  account wears one only where the world and the hat's maker let guests
  ("Guests", above). A hat that has to be granted isn't worn, yet.
- **Through a door,** as what is in their hand goes: one of the settings
  that travel ([NSWP-11](11-the-visitors-console.md), `wearing`), the hat's
  address and its colours, put on in the next world only where it is in
  their own bag, as they signed it. Someone who took it off themselves
  arrives with nothing on their head. A site keeps what its visitor last
  wore there too.

**The visitor's switch.** "Items: off" in the Bag tab, and nothing of
anyone's is fetched, drawn or run for them. It is one of the settings that
travel ([NSWP-11](11-the-visitors-console.md)), so it is off in the next
world too.

## Trying an item before it is published

A maker may try an item they haven't signed, in a world on their own
machine, before they publish it. A reader may take such an unsigned
description as an item under the maker `0` × 64 (`TRYING_MAKER`), a key
nobody signs with, on these conditions:

- **Only from its own page,** handed it there, and only where the page's
  host is the builder's own: `localhost`, `127.0.0.1`, `::1`, a name under
  `.localhost` or `.test`, or a private network address (192.168/16, 10/8,
  172.16/12) as the kit's local serving uses for a headset on the same
  network. Nowhere else, and never on a public host.
- **Checked as any item is,** under the same budget, its files by their
  hashes, its script in the same box. A file it names on the page's own
  host is asked of the page itself, at that file's path, whatever the
  page's scheme and port: the description must name an `https` address,
  and a builder's page may be served over plain http.
- **Seen only by its builder.** It is never said to a room: holding one is
  holding nothing to everyone else. And a reader takes a coordinate of that
  maker from nobody else, so `hold:37303:000…` from another person is
  holding nothing.
- **Never in a bag:** a bag is signed, and anyone can read it.

## What is not here

- **Scarcity.** Nostr can prove who made a thing and who it was given to.
  It can't stop a maker giving the same thing a thousand times, and there
  is no ledger here that would. A maker may number what they give
  ("12 of 100"), and anyone can count; enforcing it needs a service a
  reader trusts.
- **Winning an item that must be granted.** A world that is only a page
  can't sign a grant. It can add an item anyone may use to its visitor's
  bag; a granted one waits for that same service.

## The order it is being built in

1. **Done:** an item's description; a world's rule for items; the warning
   on a door.
2. **Done:** a visitor's bag, and holding one thing in a hand, drawn in
   worlds that allow it; the switch for all items.
3. **Done:** a person's body and state, and things done to them, with the
   affected person deciding.
4. **Done in part:** muting one person's items. The visitor's own ceilings
   for items are not built.
5. **Done:** an item's own logic, in its locked box; the things it sends
   out.
