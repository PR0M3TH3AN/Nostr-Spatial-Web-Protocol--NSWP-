# NSWP-02: Doors and the Airlock

**Status:** Implemented · **Schema:** [`portal`](../schemas/portal.schema.json) · **Vectors:** [`portals`](../vectors/portals.json), [`destinations`](../vectors/destinations.json) · **Code:** [`portal.ts`](../packages/core/src/portal.ts), [`destination.ts`](../packages/core/src/destination.ts), SDK [`index.ts`](../packages/sdk/src/index.ts)

A door (the spec calls it a portal) is a link from one place to another. A
world can't be trusted to say where its own doors lead, and a web page can't
draw anything trustworthy inside someone else's VR session. So every crossing
stops on a plain page the visitor's own client controls: the **Airlock**.

## A destination

```json
{
  "schema": "nswp/portal/0.3",
  "label": "Enter the Art Gallery",
  "destination": {
    "naddr": "naddr1…",
    "url": "https://gallery.example/world",
    "entry_point": "main-entrance"
  }
}
```

A destination has an `naddr` (a world's coordinate), a `url`, or both, and
optionally a named entry point.

- When both are present the `naddr` wins. The client resolves it, compares the
  announcement's `r` with `url`, and treats a mismatch as a warning.
- A bare `url` is always shown as an unlisted destination.
- Destinations are `https` only. Everything else (`javascript:`, `data:`,
  `file:` and the rest) is refused before anything is done with the value.

## Going through

A world sends the visitor to an Airlock with the destination in the
**fragment**, never the query string, so no server logs where anyone went:

```text
<airlock>#to=<naddr or url>&url=<url, when both are given>&entry=<entry point>&item=<naddr>&who=1|look&xr=1&moving=intense&joined=1&mic=1&form=touch&set=<settings>&blocked=<key>,<key>
```

Each value is percent-encoded. `item` names one thing to have in reach there
("A door to one thing", below). `xr=1` is there only when the visitor is in a
headset session as they leave, which the world ends first. It lets the next
place offer the way back into one at once.

`who=1` is there only on a door a world makes back to itself, when its
visitor has asked to say who they are: to sign in, to switch to another
profile, or to go on as a guest. `who=look` is the same, when they have asked
to change how they look, and `who=agents` when they have asked to see their
agents (BitAgents: the people's and computers' agents that are theirs,
never a world's to see). Their client shows them its own place for that, and
then takes them back through the door as it would through any other. It is a
request and nothing more: it signs nobody in, sends nobody by name,
changes no look and opens nothing of their agents but the panel they see ([NSWP-10](10-identity.md), "Signing in from inside a
world"; [NSWP-05](05-looks.md), "Changing a look"). A client with no such
place takes no notice of it. It is never sent on the way home.

`joined=1` is there only when the visitor is in the world's open room as they
leave, and `mic=1`, only beside it, when their microphone is on. They are
what lets someone stay among people from one world to the next ("Staying
joined", below).

`moving=intense` is there when the visitor has chosen the intense way of
moving, so that they needn't choose it again in every world ("How a visitor
moves", below).

`form=touch` or `form=desk` says what the visitor was using a flat screen
with, so that they arrive laid out the same way
([NSWP-11](11-the-visitors-console.md), "The same form on the other side").
It is not sent on the way home.

`set=<settings>` is the visitor's settings as they leave: their volumes, the
size of their text, whether things move, their hands in a headset, whether
their screen was filled. The place they arrive starts from them
([NSWP-11](11-the-visitors-console.md), "Settings that travel"). It is sent
on the way home too.

`blocked` is there only when the visitor blocked someone in this world during
this visit: the identity keys of the people, as hex, at most sixteen
("Blocks that travel", below).

### Which Airlock

1. **The one the visitor came from.** The arrival context carries a return
   address ([NSWP-03](03-arrival.md)). The world remembers it for the browser
   tab's session and sends its doors back there.
2. **The world's default,** when there is no return address: the `airlock` in
   its manifest.
3. **A built-in screen,** when there is neither: the destination's origin, a
   confirm button, nothing else.

### Going home

An Airlock opened with **no destination** takes the visitor to that client's
start place, with no confirmation, since nothing is being crossed into. It is
still the way home if the fragment says `xr=1` and nothing else. A
world offers this wherever the visitor can reach it. It is the one exit a
world can offer that leads somewhere the visitor already trusts.

A client may let a visitor choose where they start: a world of their own
([NSWP-07](07-homes.md)). Then home and the place their client keeps their
doors are two places. An Airlock opened with no destination and `doors=1`
takes the visitor to their doors: the client's own place, never a world. A
client with one place for both takes them there either way. `doors=1`,
`xr=1`, `moving=intense`, `joined=1`, `mic=1`, `set` and `blocked` may come
together, and nothing else may.

## What an Airlock does

Before the visitor commits, it shows:

1. The real destination, with the **registrable domain** emphasised. That
   comes from the Public Suffix List including its private section, so two
   sites under `vercel.app` don't display as the same domain.
2. Whether the world is verified for that address, or only listed and by whom,
   and a warning if the verified key has changed since the last visit.
3. The world's name, what kind of place it is, its intensity, any content
   warning, any price, and whether this device can run it. That includes
   how big the world says its first download is, from its manifest's
   `budgets.initial_download_mb`, worded as the world's own claim
   ("The world says about 45 MB to download"), and called a lot on a
   phone's data above 50 MB (core `worldDownload`). Where the manifest says
   nothing, nothing is said.
4. How the visitor will go: anonymously, or as themselves, and wearing which
   look ([NSWP-05](05-looks.md)).

Then it waits for a **gesture**.

Hard rules:

- It is a static page with no analytics and no server side. Anyone can host one.
- It never forwards on its own to a destination that doesn't check out
  ("Doors straight through", below). Otherwise it is an open redirect carrying
  the client's good name.
- It navigates with `no-referrer`, so the destination doesn't learn where the
  visitor came from.

**Doors straight through.** Every world is part of the same place, not a
different site to be let into each time (the owner, 2026-12-09). So a door
that **checks out** goes straight through, with no card: the site proves it is
who it says (verified, by the same publisher as last time), nothing is fatal,
nothing is warned about, nothing is waiting for an answer, nothing is being
paid, and it suits the device. Anything else stops at the whole card, as for
somewhere new, whatever the visitor's setting.

- **The first door shows the card once,** with a note on what straight
  through means and where to turn it off, said the same in every client (core
  `DOORS_NOTE`). After it, `doorsNoted: true` goes with the visitor's settings
  ([NSWP-11](11-the-visitors-console.md), "Settings that travel"), so no client
  shows the note again.
- **"Ask at each door"** is the one setting, the same in every client and
  synced with the visitor's others: `doors: "ask"` shows the card at every
  door; `doors: "through"`, or nothing said, goes straight through doors that
  check out.
- **`ask` is taken from anyone; `through` never over the visitor's own
  `ask`.** A link or a world can make a visitor more careful, never less: only
  their own press turns "Ask at each door" off. `doorsNoted` is taken from
  anyone, and only as `true` (core `doorsSetting`).
- **One rule in every Airlock** (core `atTheDoor`): the client's own word on
  whether the door checks out, and the visitor's two settings, give `through`,
  `note` (the card, once) or `card`.
- **A door someone else chose** is never gone through straight: a link
  written in a room's chat ([NSWP-06](06-rooms.md), "Words") comes with
  `ask=1`, and the Airlock shows the whole card, whatever the visitor's
  setting (`atTheDoor`'s `ask`). Anyone can add `ask=1` to a link: it only
  ever makes an Airlock ask. A browser that takes doors itself is handed
  `ask: true` with the rest of what the visitor carries.
- An Airlock going straight through still says where while it goes.

## What every door shows

Wherever a destination is offered (a lobby, a door inside a world, the
Airlock), the visitor is shown, before committing: the real address as its
registrable domain; verified or only listed, and by whom; the world's name;
what kind of place it is; its intensity when stated; any content warning; any
price; and whether this device can run it.

A door inside a world is drawn by that world, so it is the world's word. The
Airlock checks it, which is why it goes straight through only a door that
checks out, and shows the whole card for any other.

### What a door says its destination offers

A door may show what the place it leads to offers
([NSWP-01](01-worlds.md), "What a world offers"): beside it, lit for what
that place's announcement says and dark for what it doesn't. Whoever draws
the door learns it in one of two ways, and no other:

- **From the destination's announcement,** where the page has it: a client's
  lobby or room does, and so does a world that looks its doors' destinations
  up on relays.
- **From the builder's own word, checked when the world is built:** the
  world's build is handed what each destination's announcement says, and
  refuses to go on if what it was handed differs from the announcement it
  can read. A door then says what was true when it was placed.

**Never by asking the destination's site when a door is looked at.** Looking
at a door contacts nobody; only going through one does.

What is shown is the same list in the same order, with the same words,
whichever way it was learned and whoever draws it. Pointing at one of them
says what it means; it is never something to press.

## How many actions a crossing takes

Between two sites a browser shows flat pages, and it won't let a page start a
headset session unasked. No world can change that. What everyone on the way
can do is ask for nothing more.

| Step | Whose page | Asks for |
|---|---|---|
| Leave | The world | One action: selecting a door, or walking through it |
| Confirm | The visitor's Airlock | One, the first time. None for a door that checks out |
| Arrive | The destination | One, to go back into the headset. None on a flat screen, and none where the browser carries the session over |

So a crossing in a headset is three actions at most, two to a familiar world,
and one where the browser allows it. Each party keeps its own count down:

**A world, as the visitor leaves**

- Goes at once. No "are you sure?", no farewell screen, nothing to dismiss:
  the Airlock is the confirmation, and it is the visitor's own.
- Says `xr=1` if they were in a headset session.

**An Airlock**

- Asks one thing: whether to go. Everything else on it is already chosen, the
  way the visitor chose last time, and none of it needs a second action.
- Passes `immersive` on in the arrival context ([NSWP-03](03-arrival.md)) when
  it was told `xr=1`.
- Goes straight through a door that checks out ("Doors straight through",
  above). The question is for a door with something off. Stopping someone at
  every door teaches them to press Continue without reading, which is the
  opposite of what the question is for. If any part of checking out fails,
  the whole screen is shown and they are asked.
- Still shows where they are going on the way through, and lets them say
  "Ask at each door".
- On the way through, joined goes along and a microphone only if they had
  already said it may, as on the way home ("Staying joined", below).

**A world, as the visitor arrives**

- When the arrival says `immersive`, the way back into the headset is the
  first thing on the page, alone, and **the whole page is its button**: a
  press anywhere on it, with a controller, a hand, a finger or a key,
  starts the session. Nobody is made to aim at anything on the browser's
  flat panel. The one other thing there is the way to stay on the screen.
- Asks nothing else on arriving. No splash, no "click to begin", no consent
  wall, no sign-in.
- Listens for `sessiongranted`, from the moment the page loads and for as
  long as it lives. Where a browser gives it, the session carries over and
  there is nothing to ask at all; given again later on the same page (as a
  browser may when a window it opened over the world closes), the session
  starts again as if Enter VR were pressed. Few browsers do, and none between two sites, which is what two
  worlds are: so the press above is what a visitor meets.
- Where a browser has a control of its own for starting a session
  (`offerSession`), gives it the world to start.
- Lets the visitor in before it is ready, and finishes loading behind the
  chamber's doors.

## A door to one thing

A shop's page, a message or a note may lead to a world with one item in reach:
`item=<naddr>` beside the destination, naming an item (kind `37303`,
[NSWP-17](17-items.md)). Anyone can write such a link, so it names a thing and
does nothing else:

- **It never buys, signs, equips, holds or bags anything,** opens no sign-in
  and no payment, and starts no item's script. Each of those is the visitor's
  own press, in the world.
- **It says nothing of the item but which it is.** Its title, picture, maker
  and price are read from its own signed note. Any relay addresses in the
  `naddr` are left out, so a link never chooses where a page connects. A value
  that isn't an item's address is ignored, and the visit is as any other.
- **An Airlock passes it on** as `item` in the arrival context
  ([NSWP-03](03-arrival.md)), by its coordinate, and keeps it while the visitor
  signs in or changes their look on the way. It shows nothing more for it.
- **The world stands it near where they arrive,** with its card, for this
  visitor alone. Where the world refuses the item, or the visitor has items
  off or has blocked its maker, or no note is found for it, they arrive as
  usual, and one quiet line says the item isn't shown here.
- **It is for that one arrival.** A world never passes it on to the next. A
  world that sends its visitor to their Airlock and back (`who=1`) names it
  again, so it still stands there when they return.
- **A stranger may have written it,** as they may the entry point. Both
  describe a place, and neither is ever read as saying who the visitor is or
  where they came from. So both go to a site with a manifest even when the
  visitor shares nothing about themselves; a site without one gets nothing.
- **A browser that takes doors itself** says it carries both from
  `navigate`'s first argument with `nswp.can("arrivalItem")`.

## Staying joined

Someone in a room with other people, who walks through a door, expects to
still be with people on the other side. Asking them to join again in every
world is the kind of small thing that makes a place feel like separate
websites. So being joined can travel, and so can a microphone that is on.

It travels as a claim, and the rules are about who may make it and who may
act on it:

- **A world says it** by adding `joined=1` to the link it sends the visitor
  through, and `mic=1` beside it. It says so only for an **open** room: its
  own, or an open room by name such as Cyberspace's
  ([NSWP-06](06-rooms.md), "Open rooms by name"). A private room does not
  travel: the open room in the next world is other people.
- **A link is something anyone can write.** A link in a message can say
  `joined=1&mic=1` as easily as a world can. So neither flag is ever an
  instruction to the destination. The visitor's own client reads them and
  decides.
- **Joined** may be passed on by default. Being seen in a room is what
  joining was, the visitor is told the moment they arrive, and leaving is one
  press. The client shows it on its screen and lets them say no there.
- **A microphone is passed on only when the visitor has said, in their own
  client, that theirs may stay on as they travel.** Off until they say so,
  and remembered once they do. Without that, a link somebody sent could put
  a live microphone into a room of strangers. A microphone never travels
  without joined.
- **The destination trusts its arrival context, not the link.** It joins its
  open room when the arrival says `joined`, and when it says `mic`, offers the
  microphone one press away, beside leaving the room ([NSWP-03](03-arrival.md)).
  It says both to the visitor at once.
- **The client's own word opens the microphone.** Where the visitor's client
  shows the world in its frame and kept its own record that they were in the
  open room with their microphone on where they came from (not a link's
  word), it says so in its first word to the world: `room: { joined: true,
  mic: true }` beside `has` ("The client has the menu", below). Only then, and
  only beside an arrival that says `joined` and `mic`, does the world open the
  microphone without a press: it asks the browser at once, shows the
  microphone on before anything is said, and tells the visitor it is on. The
  world believes the word only from a client it names itself (its own
  default Airlock's site, its signer's, or a client it lists) or one on its
  own site: the page above's origin, as the browser gives it with the word,
  must be one of those. An origin that isn't a web address (`null`, as every
  sandboxed page's is) is nobody's own site. Never by what an arrival says,
  since a link writes that. Anything else that frames the world is not
  believed about it.
  A client that says nothing, or a world that has waited 1.5 seconds without
  its word, offers the microphone in one press, as above. So does a world
  whose client says the microphone was on where the arrival has no `mic`: it
  tells the visitor the microphone is off, and which press turns it on.
- **The first press in a frame that wasn't lent the microphone.** A client
  lends its own grant to a frame by naming `microphone` in the frame's
  `allow`, and the browser reads that only when the frame loads. So where
  the browser says the frame may not have it (or can't say), and a client
  has the menu, the world's microphone row asks the client first:
  `{ "nswp": "menu", "mic": "wanted" }` up, and nothing asked of the
  browser meanwhile. The client answers down: `"yours"` where the frame has
  it already; `"again"` where it has just lent it, which it does only for
  a press it saw itself: the visitor's own press, a moment before, on the
  world's microphone row (`room-mic`) in the client's own menu or bar, and
  its page still active from it. One press lends once. The client draws
  that row in its own words and icon ("Turn microphone on"), whatever the
  world calls it, so what the visitor pressed is what it says; and draws it
  off wherever it hasn't lent the frame the microphone, whatever the world
  says of it, since a frame never lent it can't have it on. Activation
  alone is never enough: a press anywhere in a frame makes the page above
  it active too, for a moment, so a world could ask after any press (a
  step, a door) and be lent it. Otherwise `"no"`. In a headset the world
  draws its own console and the client sees no press there, so the answer
  is `"no"`, and the world says to leave VR for a moment and turn it on in
  the client's menu: one press more than at a desk, where a client that
  frames a world with the visitor's microphone switch on lends it from the
  start and nothing is asked. On `again` the world keeps the room with the microphone on, as it
  does for a refresh, and loads again: where they stood is kept as on any
  refresh, the microphone is opened on the new page without another press,
  and a headset session ends, as any load ends one, with the way back in
  offered first. On `no` it says the microphone is off here and that the
  page it is shown in didn't lend it. No answer within 1.5 seconds, or no
  client, and it asks the browser as before. A frame the browser says has no
  microphone is never asked for one unpressed: the microphone is offered.
  A client keeps its own record of where it lent the microphone, from its
  own `allow` and its own `again`, never from what a frame reports.
- **On the way home** nothing is asked, so joined goes along and a microphone
  goes only when the visitor had already said it may.

## How a visitor moves

There are two ways to move, and people are firmly of one kind or the other.
The menu calls them the same thing wherever the visitor is:

| | Casual | Intense |
|---|---|---|
| At a desk | Click where you want to stand, drag to look round | The mouse looks, keys walk and run, a key uses what is in front of you |
| In a headset | Point at the floor to step there, turn a notch at a time, the view narrowed while moving, and fading to black and back when the client jumps them | One stick walks and the other turns, smoothly, with the whole view; a jump is an instant cut |

At a desk, casual is what a visitor gets. In a headset the reference SDK
starts a visitor who has never chosen the intense way, and tells them so
once, with one press for steps ([NSWP-11](11-the-visitors-console.md),
"Asked once"). Having chosen, nobody wants to choose again at every door.

- **A world says** `moving=intense` on the link when its visitor is moving
  that way, on the device they are using.
- **The visitor's client passes it on** as `moving` in the arrival context
  ([NSWP-03](03-arrival.md)).
- **A world that offers the two ways starts them in it, with nothing to
  press first.** A browser hands a page the pointer only after a press, and
  a visitor who has just arrived has pressed nothing. That is no reason to
  put them back to the casual way: the mouse looks round at once, and the
  pointer is taken at their first key or click without their being asked.
- **It is for the device they arrive on:** in a headset if they left one (`immersive`), at a desk
  otherwise. Choosing intense at a desk never makes a headset slide: that is
  a different choice, and one that makes some people ill.
- **It is a preference and nothing more.** It gives a world nothing, takes
  nothing from the visitor, and is theirs to change the moment they arrive.
  A link that says it falsely has changed a setting. So, unlike a
  microphone or a block, there is nothing here for a client to ask about.

## Blocks that travel

A visitor who blocks someone in one world expects not to meet them in the
next. But each world is its own site, and one site can tell another nothing.
The one thing that goes everywhere a visitor goes is their own client. So a
block that travels is a list the client keeps.

- **A world reports** who its visitor blocked there, during this visit, on
  the link it sends them through: `blocked=<key>,<key>`. Identity keys only:
  people who came by name. A guest is a new key every visit, and no list can
  follow one.
- **A report is a link, and anyone can write a link.** One in a message could
  name a visitor's friends. So a client never adds to its list unseen. It
  shows who, and adds them only when the visitor says so. It doesn't hurry
  past that question, and where there is no screen to ask on (the way home)
  the report waits.
- **Nobody is ever taken off the list by a link.** That is done in the
  client, by the visitor.
- **The client hands the list on** in the arrival context, as `blocked`
  ([NSWP-03](03-arrival.md)). The world leaves the visitor unconnected to
  anyone on it, for that visit, and keeps nothing.
- **The cost, said plainly.** Each world a visitor arrives in learns the keys
  on their list. A client says so where the list is shown.
- **What it doesn't do.** It hides two people from each other. The blocked
  person is still in the room for everyone else: removing someone is for a
  room's host.

## The chamber

The two ends of a crossing can be the same place. The reference SDK ships a
small round room for it. As a visitor leaves, its walls rise round them and
the sign over its doors names where they are going. They arrive standing in
the same room, and its doors open onto the new world when that world is
ready. The flat pages in between are the lift moving.

**It is scenery, and it proves nothing.** The world a visitor is standing in
draws it, so a dishonest world can draw it any way it likes. So:

- A world's chamber never asks for anything and has nothing in it to press. A
  chamber with a "continue" in it would be a world pretending to be an
  Airlock.
- **A client's own chamber may hold its Airlock's card.** A client that draws
  the chamber in its own page, where no world's script runs (BitPortal's shell
  around a framed world), may put its Airlock's question on a card in the room
  (the reference SDK's `crossing.ask`): where the door leads, its address
  whole, what the Airlock knows, and at most three buttons, none pressed
  sooner than 0.9 seconds after the card came up or its buttons changed. Only
  the client asks with it; a world's page never does, and the reference SDK's
  worlds draw no card. What a visitor sees on it is the client's, and it is no
  more a proof than any page: the Airlock still checks the destination.
- It never says a destination is verified. It shows the address as the world
  names it, and says the visitor's Airlock checks it next.
- It never delays a departure. The reference one is shut in about half a
  second, and the visitor leaves even if it fails to draw.
- It is skipped for someone who has asked for less motion.
- A door is **chosen from near it**: in the reference SDK, within ten feet.
  Further off, a door doesn't answer to being pointed at or pressed, so a
  stray click across a room is not a crossing. Walking into a doorway always
  goes through, and moving the intense way it is the only way through one.
- It comes up for a door **chosen from where the visitor stands**: a click, a
  trigger, the menu. A visitor who **walks into** a doorway is already going
  through it, so they go at once without waiting for a departing chamber.
  A client can immediately cover the view to stop either eye seeing behind
  the door. Such a preview is reversible. Leaning into it never gives
  permission to travel. A crossing or deliberate choice starts the usual
  checks without waiting for an animation. Keep the real client's questions
  usable throughout. Reveal the destination only when its view is ready,
  or offer recovery if it fails.

A world may draw a chamber of its own, or none. `createCrossing` in
`nswp-sdk/three` is the reference one.

## A client that keeps the screen

**Status:** implemented for the reference worlds (kit 0.61.0 on;
BitPortal's `/shell/`, the way in at a desk). Not yet a rule for anyone
else.

A browser gives up a filled screen whenever the page changes, so a visitor
who prefers one has it taken away at every door, and gets it back at their
next press. A client can do better for the worlds that let it: it stays
where it is, as one page that fills the screen once, and shows each place
in a frame inside that page. Going through a door then changes what is in
the frame and nothing else: the page that holds the screen never changes,
so the screen stays filled.

Nothing about a crossing is different. A world still sends its visitor to
their Airlock, the Airlock still shows where they are going, and the next
world still reads how they arrived: all of it happens in the frame.

- **A world says who may frame it,** in its own content rules: itself, and
  the client it sends its visitors through (`frame-ancestors`), under each
  of its names while it moves from one address to another. Nobody else: a
  page that framed a world could lay something of its own over it.
  A world that says nothing of the kind is not shown in a frame.
- **A place that can't be framed is gone to the ordinary way.** The client
  leaves its own page for it, and the screen is filled again there at the
  visitor's next press, as before.
- **The client holds the screen, and a world asks it.** A world in a
  frame is not given the screen to fill (`fullscreen` is not handed on:
  a frame that filled the screen would take the client's with it when it
  left). It asks the page above it instead, in a few words passed between
  the two pages, so the visitor's own control for the screen works in a
  frame as it does anywhere, and their preference is what decides:
  - the world, as it loads: `{ nswp: "here", at }`, its own path. The
    client then knows the place came up, and where to come back to;
  - the client, in answer and whenever it changes:
    `{ nswp: "screen", holds: true, filled }`;
  - the world, at the visitor's press: `{ nswp: "screen", fill }`.
  Nothing about the visitor is in any of it, and a world takes these
  words only from the page directly above it.
- **The client's own bar is drawn in the world's colours** (kit 0.141.0 on;
  the world's end in every world on the kit, the client's in `portBelow`).
  Where a client draws its bar, menu and panels over a world ("The client
  has the menu", below), it draws them as the world would have, in the
  world's colours:
  - the world, after its `here` and again whenever they change:
    `{ nswp: "look", accent, ink, glass, warn }`. These are the colours the
    world asks of its console: its own ask, never the visitor's choice. Each
    is six-digit hex (`#rrggbb`), and a word with anything else in one of
    them is ignored whole. Nothing else is taken: no words, pictures, font
    files or layout of the world's own;
  - and, where the world has a skin (NSWP-11, "A world's skin"; proposed,
    with core's cleaning only), the same word carries it whole as `ui`:
    `{ nswp: "look", accent, ink, glass, warn, ui: { hud, skin, mark } }`.
    A client cleans it field by field as core's `cleanUi` does, so one wrong
    field costs none of the rest, and a client that knows nothing of `ui`
    reads the four colours as before. It draws its bar, menu and panels in
    the skin (at `full`, its colours only; at `restyled`, its shapes, type,
    icons and size too, piece by piece). At `own` it draws only its mark,
    at `mark.corner` and never fainter than 0.4, and its bar steps aside.
    The world says `hud` as it is drawn now (core's `uiHudNow`): `own` only
    while it means an action, so a client never has to know its actions.
    Every colour of it, a piece's too, is kept readable as the four are;
  - the client takes it only from the page in its frame that said `here`
    last and speaks the menu's words. It keeps text readable whatever the
    colours: the ink at least 4.5 to 1 against the glass, the accent and
    the warning colour at least 3 to 1, each moved toward white or black
    only as far as it needs. The visitor's own choice of colours, made in
    the client, still wins;
  - the change fades rather than flashing. A page that says no colours
    within a second of coming up, or a place of the client's own, has the
    client's own colours back. The client's own keys (Home, sign-in, Leave)
    keep the mark a world's keys don't have, so a world's colours never
    make one of its keys look like the client's;
  - the same in a headset, wherever the client draws its own console.
- **Signing in doesn't take a window either.** A window opening gives up
  a filled screen just as a door does. A client that keeps the screen can
  show the sign-in address's own panel over the world instead, where the
  world's menu is (kit 0.63.0; NSWP-10, "The window, and a panel in its
  place"):
  - the client says it has one, with its first answer:
    `{ nswp: "screen", holds, filled, signIn }`, where `signIn` is the
    sign-in address the panel belongs to. A world uses it only if that
    is its own signer's address: no other panel could find its signer;
  - the world, at the visitor's press:
    `{ nswp: "sign-in", mode, menu? }`. `mode` is `"ask"` (let this world
    sign), `"switch"` (another account), `"account"` (the account's own
    pages), `"files"` (their own files), `"wallet"` (their own wallet) or
    `"library"` (what they have bought);
    `menu` is where the world's menu is on the screen
    (`left`, `width`, `bottom`, in CSS pixels), which the client may use
    and must clamp;
  - the client, as the panel comes and goes:
    `{ nswp: "sign-in", open }`, with `failed: true` if it never came up
    (the world then opens the window at the next press, as before), and
    `allowed` as it goes.
  The panel is the sign-in address's own page, in a frame the client
  draws above the world's. The world can't see into it, cover it or
  press it, and neither page learns anything about the visitor from
  these words: whether they said yes is asked of the world's own
  signer, as ever. A client shows the panel only at a press, only for
  the page in its frame, and one at a time.
  **While the panel is up the world holds neither the pointer nor the
  keys.** It is the visitor's to press. A world that takes the pointer to
  look round with the mouse lets it go as the client says the panel is
  up, takes no key and no movement of the mouse for moving the visitor,
  and does not ask for the pointer again until the client says the panel
  has gone; then the next press on its view takes it, as after its menu.
  A visitor never has to press Escape to reach the panel, which in full
  screen would end full screen too.
- **The mouse left free.** A client may lay a window of its own over a
  world and leave it up beside it. For as long as it is up, the client
  adds `mouse: "free"` to its word about the screen:
  `{ nswp: "screen", holds, filled, mouse: "free" }`. It says so in every
  such word meanwhile, the first one to each new place included; one
  without it ends it.
  - While it lasts the world neither takes the pointer nor keeps it, and
    lets go of one the browser gives a moment later. It isn't stopped, as
    it is under the sign-in address's panel: a click, a drag and the keys
    go on in it, as for a visitor moving the casual way.
  - As it ends, the world doesn't take the pointer by itself. The
    visitor's next press or key in it does, if they move that way.
  - How they chose to move is not changed by it, nor what goes with them
    through a door.
  - It can only free the pointer. Any other value is no word at all, and
    a world believes it only from a client it names or on its own site.
  - A page from before doesn't know it, so the client keeps another way
    to put its window away. (Kit: `clientFreesMouse`, `createFps`, the
    engine script.)
- **The world is leaving.** Until the next place has loaded, a client hears
  nothing of a door taken in its frame, and the frame may go dark. So the
  world says it, and a client that draws a crossing of its own can cover
  that stretch:
  - the world, just before it changes its address for a way out the visitor
    took (a door, the way home, their doors, their client's own page):
    `{ nswp: "leaving", going: true }`. Not when it loads itself again.
    A second one is another way out taken instead;
  - the world, if they are still there after all:
    `{ nswp: "leaving", going: false }`. They pressed Stop, they chose to
    stay where the page asks before it is left, or no page came (kit: 10
    seconds in view). That page may still come, and the client then takes
    it as any arrival.
  It never says where to: the client learns that as it always has, from its
  Airlock. A client takes it only from the page in its frame that said
  `here` last. A world can say it and never go, so the client keeps its own
  way out above whatever it draws, and takes that away after a time of its
  own, longer than the world's 10 seconds. The next page's `here` ends the
  leaving, not what the client draws: that may stay until there is something
  to be seen, since an Airlock often sends a visitor straight on.
- **A place that doesn't say it came up is gone to the ordinary way.**
  The client leaves its own page for it, so a world that has changed who
  may frame it, or can't be reached, is never a blank frame.
- **A microphone and a headset are handed on by name,** to the worlds the
  client frames and no others. The browser asks the visitor in the
  client's name, so the client answers for which worlds it hands them to.
- **A headset session still ends at every door.** That is the browser's,
  and a frame changes nothing about it ("A world, as the visitor arrives").

What is not settled: which clients a world should let frame it when its
visitor's client is theirs to choose; what a browser keeps for a world in
a frame, as against the same world opened by its address (the same for
worlds on one site as their client, not otherwise); and a phone, where a
screen can't be filled at all.

## The client has the menu

**Status:** the words, their limits and the reading of them are in the
kit's core (`packages/core/src/menu.ts`), with examples in
`vectors/menu-words.json`. The reference worlds speak the world's end
(`nswp-sdk/menu-above`), and so do worlds on the engine script and the
Godot add-on. The
client's end is in the kit (`portBelow`, in `nswp-sdk/menu`) and is tried
in a stand-in client. No client anyone uses speaks them yet, so every
world still draws its own console. Not yet a rule for anyone.

A client that keeps the screen can draw the visitor's console itself,
above the world, so that it is the same in every world
([NSWP-11](11-the-visitors-console.md)). The world's own console then
steps aside. As with the screen, it is done in a few words between the two
pages, and a world takes them only from the page directly above it.

- the world, as it loads: `{ nswp: "here", at, menu: 1 }`. `menu` is the
  version of these words it speaks. A world that leaves it out draws its
  own console, as before. The lower of the two sides' versions is the one
  spoken, and each side ignores what it doesn't know.
- a page that goes to another address of its own **without loading** (a
  client's own room, whose places share a page) says `here` once more with
  `again: true`: `{ nswp: "here", at, menu: 1, again: true }`. The client
  answers as to any `here`, and keeps the console it draws as it is until
  the page describes another, so no key goes or moves. It is taken only
  from the page the console is drawn for, on the same origin, with no load
  of the frame since; otherwise, and by a client that doesn't know the
  word, it is taken as a new page's `here`.
- the client, after a load of the frame at which it let go of the console it
  drew: `{ nswp: "here", ask: true }`, to whichever page is there. Nothing
  tells it which page a `here` came from, so where one page loaded without a
  word, the next one's `here` can be taken for that load, and its own load
  then drops it. A page that has said its `here` answers with it again
  (`again: true`), says its colours again, and describes itself whole as if
  for the first time. A page that hasn't said it yet doesn't answer: its own
  is still to come. A page answers once in its life, and only after its own
  load: it loads once, so more questions change nothing. The question holds
  nothing of the visitor, and a page takes it only from the page directly
  above it.
- so `again: true` has one meaning in both: "the page that is up says where
  it is". With no load of the frame since the page's last `here`, what the
  client has of it stands. After a load at which the client let go of it, it
  has nothing to keep, takes the word as a first `here`, and the description
  that follows brings all of it back.
- that is about the console alone. **A client must not take `again: true` for
  an arrival or a reload**: the page was there already and only says where it
  is. What the client remembers of the visit stays as it was, such as whether
  the visitor's microphone was on or which room they had joined. It tells a
  new page by a load of the frame and by a `here` without `again`.
- the client, in answer: `{ nswp: "menu", has: true, v: 1, settings }`,
  and, in this first word only, `room: { joined: true, mic: true }` where
  its own record says the visitor came with their microphone on ("Staying
  joined", above). The client draws the console for this world. `settings` are the
  visitor's, in the shape of NSWP-11's "Settings that travel". The world's
  own console draws nothing from then on: no bar, no mark, no sheet. The
  client says `{ nswp: "menu", settings }` again whenever they change,
  and `{ nswp: "menu", has: false }` if it stops, at which the world's own
  console comes back.
- the world, whenever what it says changes, whole each time, and no
  oftener than eight times a second: `{ nswp: "menu", world }`, its
  description (below).
- the client, at the visitor's press on a world's tile that is a press of
  its own (`tile.press`, below): `{ nswp: "menu", tile: true }`. The same
  holds of it as of any press, just below.
- the client, at the visitor's press on something the world described:
  `{ nswp: "menu", press: id }`. Only for an `id` in the world's last
  description. **The word is not the visitor's press:** a browser doesn't
  count it as one in the world's page. So a world never copies, opens a
  window, takes the pointer or starts a headset session on it. Asked to
  start a headset session this way ("Enter VR", in the client's menu), a
  world asks for a press of its own, across its view, under another name
  ("Launch"): two presses, and the visitor can tell them apart.
- the world, for the few keys that are the visitor's and are pressed while
  it has the keyboard: `{ nswp: "menu", key }`, where `key` is `"summon"`,
  `"escape"`, `"menu"`, a digit `"1"` to `"9"`, or a desktop bar command.
  `"bar-next"` and `"bar-prev"` move a temporary highlight on the visible
  bar. `"bar-choose"` confirms that selection only while it is still
  visible and current. Older clients ignore these commands. Never send
  wheel distances, pointer positions, other keys or typed text.
- the client, as its menu comes up and goes: `{ nswp: "menu", open }`. The
  world leaves the visitor's input alone in between, as NSWP-11 asks, and
  lets go of the pointer if it holds it: the page above can't. While its
  menu is up the client keeps the keys, and a press anywhere outside the
  menu puts it away and reaches nothing in the world. As the menu goes the
  client gives the world the keys, and leaves them there. With the menu up
  it may say which tab it shows, `{ nswp: "menu", open: true, tab }`, and
  says it again whenever the visitor changes tab: so that a world sends a
  turning card's pictures only while that card is in sight (below,
  "Pictures"). A world told no tab sends none.
- the client, as the visitor leaves by their own Home:
  `{ nswp: "menu", go: "home" }`. The world may go itself at once,
  carrying what the visitor carries. Whether it does or not, the client
  takes them home within a second. Where the world didn't go itself, what
  was in the visitor's hand doesn't come with them: only the world knew
  it. A client says so as it takes them.
- the client, as the visitor signs out of this world by their client's own
  row: `{ nswp: "menu", sign: "out" }`. It carries nothing and can only
  take away: the world locks whatever signs for them there and forgets
  their name, without asking, and then says `state.named: false`. There
  is no word for signing in. A client signs a visitor in by showing their
  sign-in address's own panel for the world in its frame, which is the
  client's to do ("A client that keeps the screen", above).
- the client, as the visitor's own music starts and stops in its page:
  `{ nswp: "menu", playing: true }`, and `false`. A visitor's own music is
  their client's to play, so that it doesn't stop at a door, and a world
  has music of its own; heard together they are a muddle. While it is
  `true` a world steps its own music back to a tenth, and brings it up
  again at `false`, when the client no longer has the menu, and when the
  client's page goes. Only the place's own music: its hum, and music
  shared by people nearby, are left as they are. The word carries nothing
  else: not what is playing, nor where it is from. It is said at each
  change, and once after the client says it has the menu if something is
  already playing; a world that has heard nothing takes it that nothing
  is. A world never says it: said upward, it is not read.
- the client, with what of the world's view its menu covers:
  `{ nswp: "menu", covers: { top, bottom, left, right, sheet? } }`. A
  world whose client draws the menu can't see it, and so can't keep what
  matters clear of it: a caption, a thing being looked at, an interface
  of its own. The four edges are how far the menu reaches in from each
  edge of the world's view, for what is always there (a bar, the marks);
  all four are always said, 0 where nothing is covered. A part not laid
  out yet covers nothing, and is said once it has a size. `sheet`, there
  only while the sheet is up, is its box: `{ x, y, width, height }`, from
  the view's top left. The sheet is said as a box and never as an edge,
  so that a view moved clear of the edges stays still as the sheet comes
  and goes. Every number is a whole number of CSS pixels of the world's
  own page, from 0 to 8192; a client that shows the frame scaled divides
  by the scale, so that a world never has to know of it. A word with a
  number that is none of those, or with an edge left out, is not read at
  all; a world reads more of a side than its view has as the whole side.
  It is said with the client's answer that it has the menu, and after
  that only when a number changes and no oftener than eight times a
  second; a sheet on its way up or down is said once, where it comes to
  rest. A world that has heard nothing takes it that nothing is covered,
  and forgets what it heard when its client no longer has the menu. A
  world on an older kit ignores the word, and the version of the words
  stays 1. A world never says it: said upward, it is not read.
- the world, asking for the menu on a tab: `{ nswp: "menu", show: "<tab
  id>" }`. A row of a world's own that would have opened its menu on a
  tab ("Change how you look", on Your look) asks its client for the same.
  The menu comes up on that tab; if it is up already, it goes to that
  tab. **It is never put away by it:** this is not the visitor's summons,
  which is their own key and toggles. A tab the client doesn't have, or a
  `show` that is no id, brings the menu up on the tab it was last on. **A
  tab the client doesn't have yet is waited for, two seconds:** a world
  may ask for a tab of its own before its description of that tab has
  reached its client, so the menu comes up at once where it last was and
  goes to the tab if it arrives within two seconds of the asking, unless
  the visitor has chosen a tab or put the menu away meanwhile. A tab that
  arrives later moves nothing. The word carries the tab's id and nothing
  else. A client honours it so that
  no world can hold the menu up against the visitor or move them about in
  it. With the menu up, only in answer to a press: within a second of a
  press the client sent that world, and once for each press. With the
  menu down, the visitor's closing wins: for two seconds after they put
  the menu away nothing a world says brings it back, and where what they
  put away was a menu `show` had brought up, with nothing pressed in it,
  that rest doubles each time in a row, to a minute at the most. A client
  that doesn't know the word does nothing, and the version of the words
  stays 1. A client never says it: said downward, it is not read.
- the world, with words to show for a moment: `{ nswp: "menu", say }`, at
  most 200 characters of plain text, shown under the world's name. It may
  add `more`, at most 300 characters of plain text: the rest of the words,
  shown only when the visitor presses More beside the line, in place. A
  `more` that isn't such text refuses the word whole; a `more` without
  `say` is nothing. A client that doesn't know `more` shows the line alone.
  Shown whole, the two are joined by ". ", or by a space alone where the
  line already ends in a mark of its own (. ! ? … : ; or ,, and any closing
  quote or bracket after it): "room." and "Others…" read "room. Others…",
  never "room.. Others…". The kit's `sayWhole(say, more)` joins them so.
- the world, with a line it said that no longer holds:
  `{ nswp: "menu", unsay }`, the words as they were said in `say`. Where
  the line is still up under that world's name, it goes at once; where it
  has gone, nothing happens. It never touches the client's own lines. A
  client that doesn't know the word leaves the line up for its few seconds.
- the client, with a file the visitor chose for a row that takes one:
  `{ nswp: "menu", press: id, file }`; and the world, with a picture or a
  clip to be saved: `{ nswp: "menu", save, id }`, and before it, where
  the making may take a while, `{ nswp: "menu", making: id }` ("A file
  going down, and something to save going up", below).

One word says one thing. A word with anything in it that only the other
side says is not read.

### A world's description

Plain data. Nothing in it is run, and every word is shown as text.

- `title`, at most 80 characters. The address shown beside it is never the
  world's word: it is the origin the browser reports for the page that
  last said `here`. Until a `here`, a client shows none.
- `level` (`full`, `quiet`, `hidden`) and `corner`: how much room the
  console takes (NSWP-11, "The world leads"); `playing: true` while a round
  is being played, when the row and the world's name step aside and the
  mark sits in `corner`; and `keys: false` while the world has taken every
  key.
- `mouse: true` while the world's page holds the mouse (pointer lock), left
  out otherwise. The client's page can't see that for itself, and there is
  then no pointer to press its menu's button with, or to rest on it for a
  hint: a client shows on the button which key brings its menu up, its own
  key and never one the world names.
- `state`: the things every place has and only the world can run.
  `room` (`has`, `joined`, `mic`, `count`), `headset` (`supported`,
  `presenting`), `named` (whether this world has the visitor's name),
  `guest` (whether who it has is a guest account, [NSWP-10](10-identity.md),
  "A guest"; only where `named`),
  `signIn` (where the world's own way of signing in stands: `none`,
  `ready`, `asking` or `unanswered`),
  `signOut` (whether the world does anything when the client says
  `sign: "out"`, below: `false` where it doesn't, and the client then
  shows no "Sign out"; a world that doesn't say is taken to),
  `holding` (the address of what is in their hand), `heldSide` (`left`
  while what is held is in the left hand, drawn low on the left of the
  view at a desk and on a phone, so the client's lines said over the
  view stand on the right; anything else, or nothing held, is `right`),
  `items` (the
  world's rule for items), `hum` (whether the place has a hum under
  its music) and `echo` (whether the place has an echo, its
  `acoustics.reverb`).
- `target`: what is pointed at, as its name and then at most five more
  lines about it. `loading`: what is still loading (`fraction`, `words`),
  as NSWP-11 has it.
- `sections`: the tabs the world fills. Each has an `id` and its `rows`,
  and may have a `note` and a `card` at its head. A card's words are the
  world's own. Its `proven` (the mark for a name the person's own client
  vouched for) is not taken from a world: a client that drew that mark,
  in its own style, on a world's say-so would be vouching for what it
  hasn't checked. A client draws it only for what it checked itself. A row has an `id` and a
  `label`, and optionally `short`, `icon` (a name from the console's own
  set), `kind`, `on`, `tone`, `color` (as `#rrggbb`), `mark`, `faint`,
  `bar` and a small `picture`.
- `hand`: what the thing in the visitor's hand does now, its first and
  second press ("Fire", "Reload"; [NSWP-17](17-items.md), "Pressing it"),
  as at most two buttons that are rows of no tab. They stand in the
  visitor's Bag, which no world fills, so they go up on their own. Pressed
  by `id`, as any row is. Left out while nothing in hand does anything, and
  on a touch screen, where the world draws them under the thumb. Since they
  stand ahead of the client's own Home, a client takes them only while
  `state.holding` is set, and never one with the icon of its Home or its
  menu's mark (`home`, `menu`), the word "home", its own name, or the icon or
  words of a key of its own.
- `buttons`: the buttons the world draws over its own view while the client
  has the menu (an item's Fire and Reload under the thumb, the touch pad),
  as at most eight boxes `{ x, y, width, height }` in whole pixels of the
  world's page, from its top left. A client keeps the lines it says over the
  view clear of them, standing above them where they don't fit beside, as the
  world's own menu does: below them is what the visitor holds, its count and
  its sight. Left out while there are none. A world speaks only for what it
  draws, and its words are never trusted to move the client's own: a client
  clips each box to the world's frame, dropping one that falls outside it,
  and never moves its lines out of the lower half of the view for them. Where
  clearing the buttons would take the lines higher, they stay where they
  always stand.
- `tile`: the world's own tile, which a client draws beside its own mark
  (the arch) at a fixed place, always the same size, in the world's own
  colour: `{ name, icon, tabs }`, `{ name, icon, press: true }` or
  `{ name, icon, press: true, toggle: true }`. `name`
  is at most 24 characters, and `icon` is a name from the console's own set.
  `tabs` are ids of the world's own `sections`, which then make the world's
  menu and leave the client's. `press: true` means the world draws its own
  menu: the client says `{ nswp: "menu", tile: true }` at the visitor's press
  on the tile, and only while the world's last description has a press tile.
  That word, like a row's press, is not the visitor's press in the world's page.
  `toggle: true`, with `press` alone, makes the arch a toggle with a game's own
  interface: the client draws no tile beside the arch; while its own menu is
  open, the arch's own spot shows the tile (its icon, its name read aloud,
  in the world's colour), and a press there puts the client's menu away, as
  its Close does (`{ nswp: "menu", open: false }`, never `tile`); with the
  menu put away, the arch is
  there as always. It is in the arch's spot only while the client's menu is
  open, and only to go back: never over the arch. `toggle` on a tile of `tabs`
  is not read. A client that doesn't know it draws the tile beside the arch.
  Since the tile stands beside the client's own way in, a client never takes one
  that could pass for that way in:
  - the names "BitPortal", "Menu", "BitPortal's menu" or "BitPortal menu", in
    any case, or its own name;
  - a name over 24 characters;
  - the icons of its own mark or its doors (`menu`, `door`): the tile keeps
    its name and goes without the icon;
  - a tab that is the client's own, or one the world never described;
  - a tile with neither `tabs` nor `press`.

  A picture, where a client draws one, stays inside the world-coloured frame,
  never full-bleed. For a game with a tile, route the desk summons and
  two-finger hold to the game menu first. The actual Arch must go directly
  to the visitor interface. Return via the game tile or dismissal and
  restore the previous view. See [NSWP-11](11-the-visitors-console.md). A
  client that doesn't know `tile` ignores it, and the world's tabs stand in
  its menu as before.

**The bar.** A client lays its bar out as a world's own bar is laid out, in
one order everywhere. The place's own keys come first: the main place, Home
(the client's own, or a place's own way home, `go-home`) and joining the
room. Then what is in the hand, then the client's other keys, then the
world's rows marked `bar` while the place has fewer than six keys in all,
then the things the visitor keeps there themselves. When it is full, the world's `bar` rows
are left off, the last first. Nothing in the hand, nothing of the client's
own and nothing the visitor keeps is left off: the bar scrolls past the
edge of the screen instead. The tabs the visitor pinned follow. A client
also puts `hand` at the head of its Bag tab, where the world's own menu
has it.

A client keeps a description only as long as the page that sent it. At
every load of the frame it is dropped, with its title, its tabs and its
address, before the next page says anything.

**Which tabs.** A world may fill the tabs that are its to fill: `travel`
(its own doors: never the visitor's main place, Home or their own doors,
which are the client's rows there and come first in the client's order),
`room`, `people`, `camera`, `panels`, `view`, `scores`,
`achievements`, its keeper's `guests` ("Who comes in"), `sound`, `help`,
`moving`, and **at most two tabs of its own**, each with a `label`. A world's own
tab is drawn in the client's style, stands after the visitor's tabs, and
carries the world's name. The tabs every place has are named by the
client, not the world. A world never fills, reads or presses the visitor's
own tabs (`you`, `agents`, `figure`, `bag`, `wallet`, `files`, `following`,
`messages`, `look`), and is never told what is in them or which is open.

**A page of the client's own** is the one exception, and it is the
client's rule about itself: a page whose origin is exactly the client's
(its own room, shown in its own frame) may fill any tab, the visitor's
too. Such a page describes those tabs as well. Any page may describe
them; a client takes them only by the origin the browser gives for the
page in its frame, never by what a page says of itself, so a world that
describes the visitor's tabs has them left out as before.
The visitor's agents (`agents`) are shown once even then: where the client
has that tab, its own stands alone, and nothing such a page puts there is
drawn.

**You is the client's alone.** A world never puts a row there: a sign-in
row under a world's name, naming a host, is exactly what a visitor should
never be taught to trust. The world says facts (`state.named`,
`state.guest`, `state.signIn`, `state.signOut`), and the client words its own rows from
them: "Sign in to <the world>", "Asking your sign-in address…", "Your
sign-in address didn't answer", "Sign out"; and to a guest account, "Other
ways to sign in" and "Keep this guest as your account". A world never supplies
those words.

**The Bag is the client's alone too.** What is in the visitor's hand is
the world's to say (`state.holding`), with its rule for what is carried
(`state.items`). When they take something up or put it away in the
client's Bag, the client says so with `settings` (`holding`), and the
world acts on it as it acts on a link's word and no further: only for a
thing in their own bag as they signed it, and its own logic runs unasked
only for the very script named. A thing that does things of its own is
asked about by whoever draws the Bag, before it is first held. A hat put
on or taken off there is said the same way (`wearing`), under the same
rule.

**A world's part of a tab is always visibly the world's.** Several of
those tabs are filled by both: the client has rows of its own in them (the
way home in Travel, the visitor's switches in People and Room, the volumes
in Sound, its help in Help, how they move in Moving). There the client's
own rows come first, and
the world's stand below them under the world's name. A world's `note` is
never drawn as the client's own words: it comes after the client's, under
the world's name, in every tab but one of the world's own, where the name
is on the tab. Nobody reading a client's menu should be able to take a
world's sentence for the client's.

And every row of a world's is marked as the world's, wherever the client
draws it: in a tab both fill, in a tab of the world's own, on the bar, in
the visitor's Bag (what is in hand) and on a card. It is drawn in a look of
its own, apart from the client's rows, and says the world's name to a
screen reader with its words ("Pay, from the Gallery"). A world's rows and
keys never stand among or before the client's own: on the bar, all of the
client's keys come first and the world's after them, behind a line; in the
Bag, what is in hand comes after the client's rows. A world may name a row
anything (its own "Pay" for its shop, or a "Wallet" in a game): it is
plainly the world's. The client's own sign-in, and anything of its own
that pays or holds money, stand only in its own rows, in its own words.

- **Sound.** The volumes, "all sound", the switch for a place's hum and
  the visitor's own music are the client's. A world adds what is its own:
  the piece it is playing, and the way on to its next. It says whether
  the place has a hum (`state.hum`), and the client shows its switch for
  one only where it does. The same for its echo (`state.echo`), and the
  visitor's "Room echo".
- **Help.** How to move and how to bring the controls up are the client's
  to say. A world may add a `note` about itself, of at most 400
  characters, and rows of its own.
- **Moving.** How the visitor moves is theirs, and travels: at a desk
  (casual or intense), how fast they look round, and in a headset how
  they move and turn, which hand, the narrowing and the fade. Those
  switches are the client's. A world adds what it does for them: a jump.
- **Nothing typed goes to a world from any of these:** a `field` row
  there is left out, as in every tab but `guests` and a world's own.

**A row that changes one of the visitor's travelling settings is the
client's own, wherever it stands.** Whether they see people's pictures and
people's own models, whether they see what people write, how wide they
see: the client holds these and says them to each world. A world leaves
such rows out of the tabs it describes, and the client draws them itself
inside those tabs. A world that changed one itself would leave the
client, and so the next world, with the old value.

*As built so far:* until a client runs Room's chat, Following and Messages
itself, it still takes `following` and `messages` from a world, as a
world draws them today, and the world keeps its chat's pane in its own
frame. Until a client draws People from passes it checks itself, nobody
in a framed world's People carries the proven mark.

**A row may say how far something is.** A row of `kind: "line"` may carry
`progress`: a number from 0 to 1, or `null` while it goes on and nobody
knows how far. The client draws a bar with the row's words, tells a screen
reader that it is progress, and takes no press on it. It reads the number
in whole hundredths, rounded down, so that nothing looks done before it is.
Any other value, and `progress` on another kind of row, is as if it weren't
said. The words must stand alone: a client from before this shows only them.

**Two kinds of row the client does itself,** because the word of a press
is not a press in the world's page:

- `kind: "copy"`, with `copy`, the text. At the visitor's press the client
  writes that text to the clipboard itself, and says it did. The world is
  told of the press like any other.
- `kind: "field"`: a row the visitor types into. The client draws the box
  and a button with the row's `label`. At the visitor's press on that
  button, and only then, it sends `{ nswp: "menu", press: id, field }`,
  where `field` is what they typed. A client keeps four rules for it:
  - it shows, under the world's name, that what is typed there goes to
    that world;
  - it is plain text, of a limited length;
  - the client never fills it from anything the visitor didn't type or
    paste there: not the clipboard, not what they typed before, not the
    browser's own filling-in;
  - nothing typed is sent before the press, and nothing of it is kept
    after.

  A `field` row may stand only in `guests` and in a world's own tabs.
  Anywhere else it is left out.

**A file going down, and something to save going up.** Two things a
browser gives only to the page that was pressed: its chooser of files,
and (it may be) a save to the device. A press on the client's menu is a
press in the client's page. So the client's page does the browser's part,
and the result is handed across. Each stays one press.

- `kind: "file"`, with `accept`, the kinds of file the row takes: `image`,
  `video`, or both. Those two are all there are, and a row that names
  neither is left out: no world can ask for any file at all. The client
  draws a button with the row's `label`, and under it, in its own words,
  which world gets the file ("The file you choose goes to The Gallery.").
  At the visitor's press the client's page opens the browser's chooser,
  offering only those kinds. Choosing a file there is the visitor's yes:
  the client then sends `{ nswp: "menu", press: id, file }`, the file as
  it is, to the one world that described the row. Nothing is said before
  a file is chosen, and nothing if none is. A client keeps these rules:
  - one file to a press, and never with `field`;
  - 64 megabytes at most (67,108,864 bytes);
  - its kind, by the type the browser gives it, is one the row asked for:
    a chooser can be made to offer anything, so the client checks;
  - its own name goes with it, as a chooser in the world's own page would
    give it, up to 255 characters. A name that is longer, has a `/` or a
    `\` in it, or has anything unseen in it, is left out, and the file
    goes without one. Nothing else of the device goes: no path;
  - over a limit, nothing is sent, and the client says why.

  A world checks again as it reads the word: a file only for a row it
  described as taking one, and only of a kind that row asked for. A `file`
  row may stand only in `panels` and in a world's own tabs, and never on
  the bar: where the file goes is written under it.
- `kind: "save"`: a button whose press may end in something to save ("Take
  a picture", "Stop recording", "Save 3 pictures"). The world then hands
  it up: `{ nswp: "menu", save, id }`, a picture or a clip for the row
  `id`, and the client's page saves it. A client keeps these rules:
  - it takes one only as the answer to a press it sent, on a row of this
    kind in the world's last description, for that row, within ten
    seconds of the press. A world can't put a file on the visitor's
    device unasked;
  - a slow device may take longer than that over a picture. So a world
    that has begun making what the press asked for says so at once:
    `{ nswp: "menu", making: id }`, for the row `id`, carrying nothing
    else. The client then holds that one press open for sixty seconds,
    counted from the press, and tells the visitor in its own words that
    the world is making it (a client may leave that unsaid for a picture
    that comes in a moment); and if nothing has come by then, that
    nothing came. It takes the word only for the press that is waiting, within
    the first ten seconds, before anything has come for that press, and
    once: said again it changes nothing, so no world holds a press open
    by repeating it. A world says it only when it has begun the making,
    not for a press that starts something to be saved later ("Record a
    clip"). And it lets the word go before it begins anything long: a
    page's word to the page above leaves only when the script that said
    it has finished, and drawing a picture is one long piece of script.
    Said and then drawn straight away, the word arrives after the
    drawing;
  - up to 12 for one press. More wait for the next;
  - 64 megabytes at most, and of one of five types: `image/jpeg`,
    `image/png`, `image/webp`, `video/webm`, `video/mp4`. What follows a
    `;` in a type is not counted (a recorder adds how it packed a clip).
    Anything else is not read;
  - the name is the client's own: the world's name, the date and time,
    and an ending from the type. A world never names a file on the
    visitor's device;
  - it is never silent: the client says, for a moment and in its own
    words, what it saved and from which world.

  A client that keeps the visitor's files somewhere of its own may take
  it there in place of the device. A world keeps what there is no press
  to answer (a clip that ran to its end by itself) and offers a row that
  saves it, as it does for pictures taken in a headset.

**Sharing the screen is not handed down.** A world in a client's frame is
not given the browser's "choose what to share", and a client does not
allow its frame `display-capture`: that chooser names the page above and
not the world asking, and a frame allowed it can bring it up with no
press at all. So a world there offers no row for it, and says in two
lines why, and that it works at the world's own address. The way it will
work in a frame is for the client's page to share the screen and hand
the picture down. That is not built.

**Pictures.** A description is text, said again whenever a word of it
changes. A picture is sent alone: `{ nswp: "menu", picture, id }`, a
bitmap for the row `id` of the last description, or for the card at the
head of a tab as `card:` and the tab's id (`card:people`). So that the two
can't be confused, no row's id begins `card:`: a row that does is left
out as the description is read. At most eight
a second for one thing, 256 pixels a side, and only while the menu is up.
A client keeps each until another comes for the same thing or the world
stops describing that thing; it draws them only for what is in sight, and
may drop any. A picture for something the world hasn't described is not
kept.

A card about a thing that turns or changes as it is looked at (the
visitor's own body in "Your look") says `turning: true`. Its picture comes
as `card:` and the tab's id, five a second (`MENU_TURNING_HZ`), and only
while the client's last `{ open: true, tab }` named that tab: never with
the menu down or on another tab. A client draws it large, as a thing and
not a face, from the newest picture each frame, and need not lay its menu
out again for each.

Pictures cross as bitmaps the browser copies between the pages: a client
never fetches an address a world names. Someone's picture on a card is
fetched by the world, as a world fetches it today, and crosses as a
bitmap. A world that feeds a picture as it runs (a camera's view, a
watched screen) sends each new one the same way.

**Limits a client holds a world to,** whatever it sends: 16 tabs, 60 rows
in one, 200 rows in all, 120 characters in a label or any other short
line, 400 in a note, a picture of 256 pixels a side, 2000 characters of
text to copy, 500 typed into a field, 64 megabytes in a file going down
or something to save going up, and 64 kilobytes of description without
its pictures. Characters are counted as a reader counts them
(code points). What is over is left out, not cut to fit: a row with a
label too long is no row, and a description too big is no description.
Tabs past the sixteenth are left out too, and a client says so where whoever
made the place can see it (the kit, in the console, naming them). A
row of a kind the client doesn't know is left out, never guessed at.

Nothing about the visitor is in any of the world's words. The client's
words carry their settings and nothing else of them: the same settings a
link already carries into a world.

**A switch that guards the visitor's privacy is not a comfort setting.**
"Only load files from hosts I use" (`filesOwnHosts`) is the stricter
choice, and a client may say it on, as a link may: nothing above a world
can turn it off. The older `filesAnywhere` is read as it always was and
means nothing now. The same care
holds for whether they see people's pictures and people's own models:
those are the client's own rows, a client says each as the visitor set
it, and never widens one on a world's word.

**What a world may say back.** While its headset session runs, where only
it can draw the console, a world may report the settings the visitor
changed there: `{ nswp: "menu", settings }`. It says them when one
changes, not what they had as the session began, and not what the client
itself said down. A client takes a report only while the world says its
session is running (`state.headset.presenting`). A client takes from it only
comfort and layout, by name: how they move and turn (`headset`, `intense`,
`turn`, `hand`, `narrow`, `fade`, `look`, `fov`, `wrist`), the volumes
(`sound`), whether things move (`motion`), the size of text (`text`), and
the order of their tabs and their pins (`tabs`, `pins`), and that they were
told once about the mouse (`mouseNoted`). And their size
(`size`), which only a headset reads, and so only the world they wear it
in: the client keeps it, and says it to the next world in its first word,
since a link never carries it. "Drawn at my own size" (`ownSize`) is taken
from a report only as off. "Keep a fault log" (`faultLog`) is taken only
from a world on a site of the client's own ("The fault log", below).
Everything else in it is dropped: a world's
report can never turn a privacy switch on, or change who the visitor is,
what they hold or what they see of other people.

**What a world still can do,** said plainly: draw, inside its own frame,
something that looks like the menu. Nothing but a browser of the
visitor's own can stop that. What changes is that the real one is always
in the same place, above the world, and a world's drawing can never be
above it; and that the way home is the client's, whatever the world does.

### A tab the client lends

In a headset session only the world can draw, so a tab of the client's
own can't be seen there. A client may **lend** one of its tabs to the
world in its frame, for the world to draw in its own menu. BitPortal lends
its BitAgents tab this way to the visitor's own worlds, so that their agents
are in their headset in those worlds, with one copy of everything, the
client's (docs/plans/agents-panel-in-every-worlds-vr.md, way 4).

- the client: `{ nswp: "menu", clientTab: { id, label, icon, note, rows,
  letters } }`, said again whenever the tab changes, no oftener than
  eight times a second, and `{ nswp: "menu", clientTab: null }` to take it
  back.
  - `rows` are rows as a world describes them, of four kinds only:
    `button`, `line`, `field` and `copy`. No pictures, nothing on the bar.
  - `letters`, where the tab has a conversation up: `{ id, with, title,
    lead, said, suggestion, limit, lines }`. Each line is `{ key, mine,
    who, text, at, state }`, `state` being `"sending"` or `"failed"` where
    it isn't simply sent. `text` is plain text, with anything unseen but
    line breaks and tabs taken out, at most 8,000 characters
    (`MENU_LIMITS.letter`). Only the newest 60 lines are said, fewer where
    the whole would be over 64 KiB. Each conversation has an `id` of its
    own, and the same one when it is up again: the world keeps what is
    typed for one apart from the next, and a message for another than the
    one that is up is refused.
- the world, at the visitor's press on one of its rows:
  `{ nswp: "menu", tabPress: id }`; on a `field` row, with what they typed:
  `{ nswp: "menu", tabPress: id, typed }`; and a message sent in its
  conversation, or its suggestion taken: `{ nswp: "menu", tabPress:
  letters.id, typed }`.

**The client acts on a press only for an id it last lent, and only as
that row's kind allows:** a button with nothing typed, a field with what
was typed, the conversation with a message while it is still the tab's.
A line and a copy row are never a press. Any other `tabPress`, a forged
one for an id the world wasn't given, one from another origin, or one
after the tab was taken back, is refused and nothing is done for it.

**It is lent to one page.** Only to the page that said `here`, and only
until another page comes up in the frame: the client lends again, for each
page, only once it has decided that page may have it. A world draws a lent
tab after its own, and never describes it back upward. It is gone from the
world when the client says `has: false`.

**Whatever is lent, the world can read and press.** It is in the world's
page. So a client lends a tab only to a world it trusts as the visitor's
own. BitPortal lends BitAgents only to a world announced by a key the visitor
has listed as theirs, while they are in a headset in it. A world opened
any other way, straight in BitBrowser with no BitPortal around it, or by
a key that isn't theirs, is lent nothing: its menu's BitAgents row takes the
visitor to their own room instead (`who=agents`, above).

### The fault log

A world may keep a short fault log on the visitor's device, and so may the
client above it. The visitor is shown one: one Read, one Copy, one Clear and
one switch, "Keep a fault log". Neither page sends the log anywhere.

- **A world that keeps one says so in its description:** `log: { open }`,
  where `open` is whether it is open for reading just now. In its Help tab its
  rows are `log-read` (which opens and closes it), `log-copy`, `log-line-0`
  and on, `log-clear` and `log-on`.
- **The switch is a setting that travels,** `faultLog`
  ([NSWP-11](11-the-visitors-console.md)). Off stops both logs and empties
  them.

**Where the client draws the menu** (at a desk, on a phone) it draws these
rows itself, in place of the world's, so a press on one is a press it saw. It
opens the world's log with a press on `log-read`, shows the world's lines
under the world's name and its own under its own, and copies both together.
On Clear it says `{ nswp: "menu", log: "clear" }` down, which carries nothing.
A world acts on that only from a client it names itself, or one on its own
site. Nothing of the client's own log goes down to the world.

**In a headset** the world draws the menu, so it asks:

- `{ nswp: "menu", log: "wanted" }` up, when the visitor presses Read, and
  `{ nswp: "menu", log: "clear" }` up, when they press Clear.
- The client answers `wanted` with `{ nswp: "menu", log: [{ which, words,
  report }] }`, three at most: `which` is `now`, `before` (its page before
  this one) or `door` (the last door they went through); `words` is the list
  of fixed words the report is written in.
- A client answers, and takes `clear`, only while the world says its headset
  session is running, and only from a place on a site of its own. It leaves
  out whatever is only for its own page. Any other world hears nothing, and
  its switch and Clear are for its own log alone.
- The world shows an answer only if it asked within the last 1.5 seconds, the
  client is one it names itself or on its own site, and every word and number
  in the report is on the list that came with it. It heads those lines with
  the client's address as the browser gave it, never a name the page says of
  itself, and lets go of them when the session ends.

So in a headset, in a world on somebody else's site, turning the log off stops
that world's and not the client's. The client's is turned off at a desk, on a
phone, or in any world on the client's own sites.

## A world that moves

A browser keeps what a world stores by the world's address: a visitor's
settings, a guest's saves, the world's own keys. When a world moves to a new
address, the new address starts with none of them. So, once, in the
visitor's own browser, the old address hands what it keeps to the new one,
and after that only sends on, with the path, query and fragment kept. No
server is asked, nothing is pressed, and nothing is written over anything the
new address already keeps.

- **Where.** A page of the world's own, `/carry/`, at both its addresses,
  with its own script (`/carry/carry.js`). The same script comes first in
  the world's own page, so the old address hands over before the world
  loads. Three loads, each replacing the one before, so nothing is added to
  the visitor's history: the new address makes a one-time key, the old one
  seals what it keeps to it, and the new one opens it with the key it kept
  and forgets the key.
- **Only to the addresses it was built with.** Each step goes only to the
  world's own other address, never one a link names, and goes on only to a
  path on the new address.
- **Never in a frame.** A browser keeps a framed page's storage apart from
  the same address at the top, so a frame would read nothing and write where
  the visitor never looks. In a frame the carry does nothing.
- **What goes:** everything the old address keeps for the visitor but what
  is fetched again on its own. Nothing of identity: a sign-in is kept for one
  tab, and a guest's account is its sign-in site's to carry.
- **What stays:** a visitor's own music and pictures, files far bigger than
  an address can hold, still on their device. The new address says so once:
  "Your music and pictures from before aren't here yet: choose them again."
- **A client's chain.** A client that showed these worlds in its frame,
  where their old addresses were never the top page, may send the visitor
  through each world's carry in turn, by the worlds' names from the list the
  world was built with, and back to itself. A world with nothing to hand over
  is passed at once, and the whole chain has a time limit.

## What this does not do

A hostile world is a website, and a website can navigate anywhere without
asking. The Airlock guarantees that crossings made through honest doors are
checked, and that the visitor has one known place to judge a destination. A
world that asks for a sign-in in the middle of a crossing is the warning sign:
signing in is only ever done in a window at the visitor's own sign-in
address.

## In code

```js
import { portal } from "nswp-sdk";
portal.go({ naddr: "naddr1…", url: "https://gallery.example/world", entryPoint: "main-entrance" });
portal.home();
```

Both say `xr=1` when given the session to end: `portal.go(dest, { xrSession })`.

Both say `joined=1`, `mic=1` and `blocked` when given them:
`portal.go(dest, { xrSession, ...room.travelling() })`, where `room` is what
`addRoomControls` returned.

## Not decided

Whether browsers will carry a headset session across a crossing between
different sites. Until one does, the action on arriving can't be removed, only
made the one thing asked. Background and reasoning: [`spec.md`](../spec.md) §6.
