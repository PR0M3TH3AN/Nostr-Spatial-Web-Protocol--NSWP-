# NSWP-07: Homes

**Status:** Layouts and the built-in catalogue are implemented; published items are proposed · **Kinds:** 37302 (layout); 37303 (item, proposed) · **Code:** [`layout.ts`](../packages/core/src/layout.ts), SDK [`home.ts`](../packages/sdk/src/home.ts) · **Tests:** [`layout.test.ts`](../packages/core/test/layout.test.ts)

A home is a place of a person's own, described by a signed event and drawn by
a renderer. The person owns the description. Anyone can run the code that
draws it, and switching renderers doesn't lose the home, because the layout
isn't stored there.

## The layout

An addressable event of kind `37302`. `d` names the place.

```json
{
  "kind": 37302,
  "tags": [
    ["d", "home"],
    ["title", "Ada's place"],
    ["room", "hall", "#101217", "#3fc584"],
    ["item", "frame", "0 1.6 -3", "0", "https://blossom.example/<sha256>.webp", "<sha256>"],
    ["item", "portal", "2.5 0 -2.5", "-40", "37300:<pubkey>:example-museum"],
    ["item", "plant", "-2 0 -1", "0"],
    ["item", "note", "-3 1.5 0", "90", "Welcome. Shoes off."],
    ["access", "follows"],
    ["alt", "Home layout: Ada's place"]
  ],
  "content": ""
}
```

- `room` is a template and two colours: the ground, and the light.
- Each `item` is a type, a position in metres as `x y z` from the home's
  origin, a rotation about the vertical in degrees, then whatever that type
  needs.
- `access` is the default rule for rooms held there: `open`, `invite`, `list`,
  `follows` or `ticket`.

Axes: x to the right, y up, z towards the visitor. A visitor arrives looking
along -Z.

## The built-in catalogue

Every renderer draws these. A home made only of them is light and safe to
open anywhere, since nothing is fetched but pictures named by hash.

| Templates | `hall` (three walls, open towards the visitor), `open` (no walls), `foyer` (a wider hall for a Home people visit, below) |
|---|---|

| Item | Takes |
|---|---|
| `frame` | A picture's `https` address and its SHA-256 |
| `portal` | A world's coordinate `37300:<pubkey>:<d>`, or an `https` address; then an optional label |
| `note` | A short text, at most 280 characters |
| `plant`, `lamp`, `bench`, `table`, `plinth` | Nothing |

How each looks is the renderer's own. The catalogue names things, not shapes.

## Limits

- At most 64 placements, none more than 50 m from the origin.
- At most 16 different published items among them.
- A placement the reader doesn't understand is dropped with a warning, and the
  rest of the home is drawn.
- A picture is checked against its hash before it is shown.

## A renderer

A renderer is any static site that reads a layout and draws it. A home's
address is `https://<renderer>/#<naddr of the layout>`.

A site that draws many people's homes for visitors gives each an address with
its owner's key in the path instead ([NSWP-01](01-worlds.md), "A site of
Homes"). Rooms are told apart by an address without its `#`, so with the key
after a `#` everybody's visitors would meet in one room.

A home is a world like any other: announced ([NSWP-01](01-worlds.md)), reached
through the Airlock, and able to hold rooms. Two parties stand behind it, and
the Airlock names both: who runs the renderer, and who laid out the place. Its
announcement is verified when its entry address is on the renderer's origin
and names the layout, the renderer's manifest admits the layout's key, and one
key signed both the announcement and the layout.

Someone who runs their own site can be their own renderer. The world template
starts as one.

## A Home people visit

A layout can say "my worlds" instead of listing doors, so that a world
announced tomorrow gets its door without the layout being signed again. These
tags do that. A reader that doesn't know one draws the rest.

| Tag | Says |
|---|---|
| `["worlds", "on"]` | The owner's announced worlds get doors by themselves. `off`: only the ones put first. Left out: none |
| `["world-first", "37300:<owner>:<d>"]` | This world first; at most 11, in order |
| `["world-hidden", "37300:<owner>:<d>"]` | No door to this world here; at most 200 |
| `["talk", "signed-in"]` | Only people who are signed in are heard and read here. Guests visit and look |
| `["status", "retired"]` | The Home is closed: it isn't drawn, and nobody is taken into its room |

**Which worlds.** The ones the owner's own key announced, the newest
announcement of each: first those put first, then the others by when each was
first announced, newest first. Never the Home itself, a hidden world or a
retired one; hidden wins over first, and over a door the owner set by hand to
that world. A world by invitation, or found only through doors
([NSWP-01](01-worlds.md)), has a door only where the owner put it first.

"First announced" is the announcement's `["published_at", "<seconds>"]`, kept
as the announcement changes. Where it is missing, or later than `created_at`,
it is `created_at`.

**Where they stand.** In a `foyer` the doors have eleven places, filled in
this order (metres and degrees, as for an item):

| | Place | | Place | | Place |
|---|---|---|---|---|---|
| 1 | 0 0 −5.8, 0° | 5 | 5 0 −5.8, 0° | 9 | 6.3 0 −0.5, −90° |
| 2 | −2.5 0 −5.8, 0° | 6 | −6.3 0 −3, 90° | 10 | −6.3 0 2, 90° |
| 3 | 2.5 0 −5.8, 0° | 7 | 6.3 0 −3, −90° | 11 | 6.3 0 2, −90° |
| 4 | −5 0 −5.8, 0° | 8 | −6.3 0 −0.5, 90° |  |  |

- A visitor arrives at `0 0 5.5`. The walls stand at `z` −6.8 and `x` ±7.5,
  and the hall is open towards the visitor from `z` 4.
- **Place 6 is the way back's,** the door every world has, and never
  another's.
- **With more worlds than places, place 3 is the door to all of them.** It is
  one of the three an upright phone sees on arriving. Where the owner has set
  a door there, it is the last free place.
- A door set by hand keeps its place, and its world gets no second door. A
  place less than 2.5 m from one isn't filled. One set by hand less than 2.5 m
  from place 6 goes to the first free place instead.

`homeWorlds`, `homePlaced` and `homeDoors` in `@nswp/core` do all of this
([`homes.ts`](../packages/core/src/homes.ts)). They ask no network: whoever
draws the Home finds the announcements, and checks each world's site.

## A home someone starts in

A client decides where its visitor starts, and may let them choose a world of
their own. That choice is the client's to offer and the visitor's to make.
The protocol's part is small: how a world says it can be one, and what it
then owes.

A world says so with `home` among the `capabilities` of its manifest entry
([NSWP-01](01-worlds.md)). It is a promise of one thing:

- **To the visitor whose home it is, it offers the way to their doors where
  every other world offers the way home** (`doors=1`,
  [NSWP-02](02-doors.md)). At home, home leads nowhere new, and someone with
  no way to their doors is stuck in their own house. It stands in the same
  place as the way home, so the first key does the same kind of thing in
  every world ([NSWP-11](11-the-visitors-console.md), "What is in it").

A client bringing its visitor home says so with `home` in the arrival
context ([NSWP-03](03-arrival.md)), so the world can leave the way home out
and show the way to their doors in its place.

What a client should hold to before it lets a world be someone's home:

- **It is theirs, both ways.** An announcement signed by the visitor's own
  key names this address, and the site's manifest admits that key
  ([NSWP-01](01-worlds.md), "verified"). One without the other is not
  enough: anyone can write a key into a manifest, and anyone can announce an
  address they don't run.
- **It says it can be one.**
- **It is on an encrypted address anyone can reach.** A home on one computer
  is not somewhere to start on another device.
- **The visitor chose it.** Never a link, a door or a world asking.
- **The client keeps a start of its own,** and falls back to it when the
  home doesn't answer. Nobody is left with nowhere to start.

A visitor's saved doors stay with their client. A home that is a world
doesn't hold them, and isn't told them.

## What a client must not do

A person's saved doors say what they are interested in. A client that draws
them in a home does so for the owner alone. They are never written into the
public layout, and a guest's copy of the home doesn't show them.

## Proposed, not built

- **Published items** (kind 37303): a thing described once by its maker, with
  a 3D file, a size and simple collision shapes, placed in a home by its
  coordinate. A renderer says in its manifest which it draws: none, those on
  lists it names, or any. One it won't draw is shown as a plain marker.
- **Things a person carries** from world to world.
- An editor, and a schema and vectors for layouts.

Who decides what is in the catalogue is an open question (Q23). Background and
reasoning: [`spec.md`](../spec.md) §4.5, §7.5, §10.4, §10.5.
