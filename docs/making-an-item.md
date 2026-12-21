# Making an item

An item is a thing a visitor carries from world to world: a lantern, a mug, a
toy blaster. It is a signed description that points at its files: a model,
and optionally sounds, things it sends out, and a small script
([NSWP-17](../protocol/17-items.md)). This guide goes from a model file to a
signed item, written from the kit as it is. Where the kit stops, it says so
and names the backlog entry.

You run the kit's command-line tool (`packages/cli`):
- in the [world template](https://github.com/PR0M3TH3AN/nswp-world-template),
  as `node vendor/nswp/nswp-cli.js`;
- in this repository, as `npm run nswp --`.

The commands below are written as `nswp`.

## The steps

1. **A key.** Signing needs a publisher key. `nswp keygen` writes a new one to
   a file only you can read (mode 600). Keep it outside every repository (here,
   a `keys` folder in your home), so it can never be committed, and keep it to
   yourself. Nothing in the kit prints a key or sends it anywhere, and no guide,
   agent or tool should read it for you.

   ```bash
   nswp keygen ~/keys/nswp-items.key
   ```

   **No model yet?** `docs/examples/held-item/` has a tiny one to start from:
   `lantern.glb` (2.9 KB, two parts, its body's colour the holder's to
   choose) and the script that made it, which needs nothing but Node:
   `node docs/examples/held-item/make-lantern.mjs`. Copy it and change the
   shape. A thing that is held is laid out as NSWP-17 measures it ("Where it
   is held from"): in metres, +y up, its front toward -z, and its origin the
   middle of its base.

2. **A description from the model.** `make-item` takes a GLB file and writes a
   description:

   ```bash
   nswp make-item lantern.glb --title "Brass lantern" --host https://my-world.example/items/ --files items --out lantern.item.json
   ```

   - It checks the model against the kit's budget (below) and names the file
     by its SHA-256, so every copy can be checked.
   - `--host` is the address its files will be served from, and `--files` the
     folder they are copied into. In a world made from the
     [template](https://github.com/PR0M3TH3AN/nswp-world-template), that is
     always your world's own address with `/items/` after it, and the folder
     `items`: the template's build serves `items/` at `/items/`, open to every
     site. Anywhere else, the folder you serve at that address.
   - What it writes is the least an item is: a name (`d`), its title, its
     model, its size, one box to bump into, and where it goes: held in
     either hand, or set down (`fits`: `place`, `hand-left`, `hand-right`). Materials named `tint:<slot>` become colours the holder can
     choose.
   - `--kind placed` makes a thing that stands in a room and isn't held
     (`fits`: `place`); `--kind worn` a hat, worn on the head, read against a
     hat's far smaller limits (`HAT_BUDGET`) and with nothing to bump into.
     Left out, it is held, as above.
   - Anything more you add by hand (below). Where it has to guess how the item
     is held, it says so.
   - A page makes the same description with the same checks: `makeItem` in
     `@nswp/core` takes the model's bytes and returns the description by its
     parts and the files with their hashes (its model, a picture, a script),
     for a signer that keeps the files and writes the tags itself (the Forge,
     with BitLogin's `item` ask). Nothing there fetches, signs or publishes.
     `publishItem(signer, made)` (`nswp-sdk/three`) then puts it to the
     visitor's sign-in address. At one press it saves the files where they
     keep theirs, signs the note naming them, and publishes it. What comes
     back is checked to be exactly that item, or says why not in words.
     `unanswered` means a sign-in address that doesn't take items yet.

3. **Its files, online.** The model, and any sounds and script, must be at
   https addresses under the `--host` you gave, sent with
   `Access-Control-Allow-Origin: *`, so that other worlds' pages can read
   them. Their SHA-256 must match what the description says. In a world made from the
   template, `npm run build` puts `items/` in `dist/items/` and writes that
   header for it, and `npm run check` fails if an item made there names a file
   at the world's address that isn't in `dist/`. They go online when you
   upload `dist/`. Before you publish the item, `npm run check:live -- https://<your world>/`
   fetches each file your signed items name (`signed/items/`) as a world would, and says
   whether each answers, is sent with that header, and is the file signed. An
   address no world would ask (not ending in the file's hash, or not https on a
   public name and the default port) isn't fetched: it says why.

   **Where it is drawn.** In every world that allows it, its files are
   fetched from where you keep them, first at the address the description
   names (as `make-item` writes it: `https://<host>/<sha256>.glb`, on a public
   name), then by its hash from the visitor's own file hosts and the kit's.
   So keep them online, open, at that address. Each visitor's browser asks
   your site for them: your site learns their address, the time, and which
   world they are in, as visiting your world would. A visitor who chose
   "Only load files from hosts I use" sees your item as a plain box. Its card
   says where it is kept, with one press to let it come. A box for any other
   reason says that instead: an address that isn't the file's own, a site that
   didn't answer or doesn't send the open header, or a file that isn't the one
   signed.

   **Or keep them on BitBlocks' Blossom server.** `https://blossom.bitblocks.network/` is one of the kit's
   default file hosts (`FILE_HOSTS`), beside the Grove. A file saved there, as the Forge's items and looks are
   through the visitor's sign-in address, is fetched by its hash in every world, by every visitor, whatever
   their own list says. Your site is never asked.

4. **The words** (below): what it sends out, how many it holds, its sounds and
   poses, how it is held, its script.

5. **Checking it.** `nswp validate` reads the description as a reader will,
   and says each word that stops it being signed and each word a reader
   would leave out, by itself and why. With `--model` it checks the model
   too: that its hash is the one named, that it is within the budget, and
   that it measures the size the description says.

   ```bash
   nswp validate lantern.item.json --model lantern.glb
   ```

6. **Trying it, before it is signed.** In a world made from the
   [template](https://github.com/PR0M3TH3AN/nswp-world-template), from kit
   0.118.0, `npm run try-item` checks the description as `validate` does,
   copies the files it names into the world's `try/` (each checked by its
   SHA-256), and hands it to `npm run dev`. The world's Bag shows it as
   "Try: …", seen only by you, and one press holds it.

   ```bash
   npm run try-item -- lantern.item.json
   ```

   It takes the files from `items/`; `--files <folder>` names another.

   It works only on your own machine (`createItems({ trying })`,
   [NSWP-17](../protocol/17-items.md#trying-an-item-before-it-is-published)).
   It is never put in a bag or shown to anyone else in the room, and
   `npm run build` leaves `try/` out. `npm run try-item -- --clear` tries
   nothing.

   In a template from 2026-12-04 on (`grep -c -- '--hold' scripts/look.mjs`
   says 1 or more), two more:

   - **In hand, without a browser.** `npm run look -- --hold lantern` (the
     item's `d`) writes `look.png` with it held, for an agent or anyone who
     can't open the page.
   - **Giving it away, before it is published.** Where `items_offered` in
     `world.json` names a coordinate whose last part is the tried item's `d`
     (`37303:<key>:lantern`), the tried item stands in for it on your own
     machine: a press on the thing `ctx.offerItem` names holds the tried one,
     and `try-item` says so. Nothing is put in a bag.

7. **Signing.** `sign-item` signs the description with your key and writes a
   signed event. It needs no network, and publishes nothing. It refuses a
   description `validate` refuses, with the same words. Once signed, it says
   the item's coordinate (`37303:<your key's public half>:<d>`) and its
   address (`naddr1…`), which is what the Bag takes.

   ```bash
   nswp sign-item lantern.item.json --key-file ~/keys/nswp-items.key --out lantern.event.json
   ```

   For an item signed already, `nswp address` says the same two lines.

   In a world made from the template, from kit 0.118.0, `npm run sign-item`
   does the same with the world's own key, or `--key-file` for a key kept for
   items, and writes `signed/items/<d>.event.json`. The key decides who made
   it, everywhere: every item signed with one key reads as one maker's, in
   every world and every bag.

   ```bash
   npm run sign-item -- lantern.item.json
   ```

   ```bash
   nswp address lantern.event.json
   ```

8. **Publishing is yours to do, by hand.** `nswp publish` sends the signed
   event to public relays (nos.lol, relay.primal.net, relay.snort.social,
   nostr.mom, unless `--relays` names others). It publishes to public relays,
   for good. It asks nothing first.

   ```bash
   nswp publish lantern.event.json
   ```

9. **Holding it.** In BitPortal, the Bag tab puts an item in your bag by its
   address (`naddr1…`, as `sign-item` and `nswp address` say it), and "Hold" puts it in your hand in any world whose
   items rule lets it (`allowed` or `play`, NSWP-17). A guest can do it too, with no sign-in: BitPortal makes every
   visitor a guest account at their sign-in address, and the bag is that account's.

## The budget

A model may be at most 2,000,000 bytes, with 20,000 triangles, 40 meshes, 16
materials, and no picture over 1024 px a side (core `MODEL_BUDGET`). No side of
an item may be longer than 4 m.

## The words

The core's `buildItem` refuses a description that breaks any of these, and
`parseItem` reads them (`packages/core/src/item.ts`).

| Word | What it says | Most |
|---|---|---|
| `title` | Its name, in characters. | 60 |
| `summary` | A sentence or two about it, in characters. | 280 |
| `size` | Its box, `[across, up, front to back]`, in metres a side. | 4 |
| `colliders` | The shapes it is bumped into by: box, sphere or capsule. | 8 |
| `sounds` | Its own sounds, by name. A sound may have takes (`fire-2`, up to `-4`); one is chosen each time. | 12 |
| `sends` | The things it sends out: each with a model, a size, its flight (`speed`, `stick`, `spread`, `lift`) and its sounds. | 4 |
| `speed` | How fast a thing sent out leaves, in metres a second. | 40 |
| `trail` | The trail behind a thing sent out, in seconds of its flight. | 0.6 |
| `rounds` | How many of a thing it holds, `count`, and how long a reload takes. The kit keeps the count. | 99 |
| `clips` | Which of its model's animations plays at each moment. | 16 |
| `tints` | Colours a holder may choose. | 4 |
| `grips` | Where a hand holds it: one or two grips, each with a palm, the way the fingers run, and how they close. | 2 |

And:
- **`behaviors`:** what can be done with it: `holdable`, `sittable`,
  `touchable`, `readable`, `wearable`.
- **`fits`:** where it goes: `place`, `head`, `back`, `hand-left`,
  `hand-right`, `side`.
- **`plays`:** which of its sounds goes with which moment.
- **The moments:** `held`, `away`, `use`, `reload`, `reloaded`, `empty` and
  the rest. The `rounds` clip shows the count left: its name has a `#` for the
  number (`pose#`). A clip named `pose…` stays as it ended.
- **`effects`:** what a thing sent out does to a person it reaches: for now,
  takes from their health.
- **`does`:** the words for its two presses, `use` and `second` ("Fire",
  "Reload").
- **`aim`:** the point you look along when it is raised to the eye, and how
  far it zooms.
- **`carry`:** how it hangs when not aimed: `side`, `level`, `front`, `aimed`
  or `shoulder`.
- **`muzzle`:** where what it sends out leaves from.

## Its script

An item that does something has a short script. It runs only on its
carrier's device, after they have said yes to that script once. It runs
shut away in a worker, in a sandboxed frame of its own (`item-box`).

It is told:
- of its own item: `held`, `away`, `use`, `second`;
- of its count: `sent` (with how many are left), `empty`, `reloading`,
  `reloaded`;
- of the passing of time: `tick`.

It may ask for `play` (one of its own sounds), `clip` (one of its own
animations), `send` (one of the things it describes), `show` (a few words, a
counter) and `reload`, and set a timer (`item.after`). Each ask has a rate the
kit keeps (core `ITEM_ASKS`).

It may not:
- reach the network, any storage, the world or the visitor;
- learn whether what it sent hit anything.

It may be at most 64,000 bytes. It is stopped if it doesn't answer for 3 s.
A visitor's press does nothing for an item with a script that isn't running.

## A worked example: the dart blaster

The kit's own dart blaster is in [`sites/items/items.json`](../sites/items/items.json),
made by `scripts/make-items.mjs`. Its words, apart from its files:

```json
{
  "d": "dart-blaster",
  "size": [0.075, 0.24, 0.306],
  "behaviors": ["holdable"],
  "fits": ["hand-left", "hand-right"],
  "rounds": [{ "of": "dart", "count": 5, "reload": 1.4 }],
  "clips": { "reload": "reload", "rounds": "pose#" },
  "plays": { "use": "fire", "reload": "reload", "held": "equip", "away": "unequip" },
  "effects": [{ "of": "dart", "state": "health", "take": 1 }],
  "does": { "use": "Fire", "second": "Reload" },
  "aim": { "at": [0, 0.217, -0.076], "zoom": 0.6 },
  "carry": "aimed",
  "muzzle": [0, 0.144, -0.153]
}
```

It sends one thing, a `dart`: speed 40, stuck for 3 s where it lands, a
little spread, a trail of 0.22 s, and a sound for landing, dropping, striking
someone and the tick of a hit being told. Its script is all of this:

```js
item.on("use", function () {
  item.send("dart");
});
```

The count, the reload, the sounds and the poses all come from the words; the
script only says that a press fires. The gate checks this example
(`packages/core/test/making-an-item.test.ts`):
- the words above are the blaster's in `items.json`;
- the script is its script file;
- every file's SHA-256 is the file's;
- `buildItem` takes it and `parseItem` reads it back;
- the limits in the table are the core's.

## A hat

A hat is an item worn on the Docent's head ([NSWP-17, "Worn things"](../protocol/17-items.md#worn-things)), one at a
time, beside whatever is held:

- **Its words:** `behaviors: ["wearable"]` and `fits: ["head"]`. `clips: { idle: "idle" }` if it moves.
- **Its file:** within a hat's limits (`HAT_BUDGET`: 100 KB, 800 triangles, 8 parts, no picture and no skeleton), well
  under an item's. Every wearer in a crowd draws it. Its origin is the middle of its base, with -Z forward and +Y up: it
  sits on the Docent's `headTop` as it is, in place of the look's accessory, and stays within 0.22 m of it.
- **Its colours:** the materials named `tint:<part>`, each with a `tints` entry (`slot` the part, a label, the colour
  the file gives it). A part that glows, glows in its wearer's colour.
- **Far away** (a Docent drawn at its lowest detail), no hat is drawn.

**Our own twelve** are the 3D artist's (bitportal-art 552b432): `horns`, `aerial`, `bubbles`, `party`, `propeller`,
`sprout`, `crown`, `ears`, `bulb`, `dish`, `flame` and `unihorn`. Their files are in `sites/items/models/` by hash, and
their words in `sites/items/hats.json`. `node scripts/make-items.mjs` writes those words, after checking each file
against its hash, the hat's limits, its tints and its clip. They are signed with the project's key through
`scripts/sign-as.mjs`, and published, both only at the owner's word. They are given to everyone through "Your look":
its Hat row offers them beside the hats already in a bag, and one press puts one on and in the bag
(`LookHats.offered`, the Bag's `hatsOffered`; docs/plans/docent-figure.md, phase 3, slice 6). The Bag tab doesn't offer
them: it shows only the dart blaster (the owner's word).

## Its picture

A shop's tile shows the picture its note names (`thumb`, protocol/17-items.md, "An item's picture"). Ours are drawn from
the items themselves: `node scripts/item-pictures.mjs --sheet <file.png>` draws every signed item in one small studio,
from the same view and in the same light, and puts them all on one sheet to look at. Each picture is a WebP beside the
models, under its SHA-256, and `sites/items/pictures.json` says which is whose. Draw an item again when its model or its
colours change (`--only <name>`). A note names its picture once it is signed again, at the owner's word.

## Selling it

**Not open yet: nothing in this section can be done today.** Selling is closed in the kit (`SELLING_OPEN`), and the
sign-in address's half of buying is built and not yet live (NSWP-10). This says how it will go.

To sell it, add its price to the description and sign it as you already do. BitPortal sells it, and pays you at
each sale. You keep what the platform's terms leave you: 92% at its 8% today. Selling isn't open yet: until the owner
opens it (the kit's `SELLING_OPEN`), `--price` is refused, but for a trial against a sandbox.

```bash
nswp make-item crown.glb --title "Crown" --host https://my-site.example/items/ --price 1000 --terms bitportal-terms.json --out crown.item.json
```

- `--price` is whole sats, 1 or more. Under what the selling service can sell over Lightning today (138 sats at 8%,
  with its fee of 1%, one sat at least), it is said and not refused: the service may refuse a price that small until
  ecash.
- `--days <n>` sells it for a time; left out, it is bought for good.
- `--shop <percent>` offers a shop that sells it a share (BitPortal suggests 10%). It is yours to offer or not, and
  a shop is paid only where the world it was bought in is let be one and stocks it; otherwise that share is yours.
  The platform's terms may say the most a shop can be offered.
- `--terms <file>` is the platform's own signed terms note (`bitunlock:platform-terms:v1`). The platform, its rate,
  the selling service and what you keep are all read from it, never fixed in the kit.
- `validate` says the sale as a buyer's kit reads it: "for sale through d011…, 1,000 sats: you keep 82%, a shop that
  sells it 10%".
- `sign-item` signs it with the sale's tags, your own share under your key ([NSWP-10](../protocol/10-identity.md),
  "A maker's own note as the listing").
- **It isn't for sale until it is registered** with the selling service: that is "Sell this" on your sign-in
  address, not a command here. Signing it again changes its note, and a sale holds to the note registered: register
  it again after any change.
- **Before you sell:** BitPortal is the seller of record; trying a thing first stands in for refunds; and what others
  see on you is proved by the proof that comes with your receipt.
- Shares for others who made it with you (`--share`) come later.

## Where it may not work

A world decides which items it takes, never the item. Besides its rule (`none`,
`allowed`, `play`), it may name items or whole makers in its own lists
(`items_only`, `items_refused`; [NSWP-17, "A world's lists"](../protocol/17-items.md#a-worlds-lists)).
There, your item isn't drawn and does nothing, and its holder sees "Not
allowed here" on it. It stays in their bag, and works again in the next
world that takes it. A door says "Only some items here" before anyone goes
in.

## Where the kit stops

- **Script asks that aren't built yet:** glowing, changing its own state, and
  saying what happened to the world in its own words. NSWP-17 says so, and
  lists what a script may ask (`ITEM_ASKS`). Building them is in the same entry.
- **The six starter items' signed copies** (`sites/items/*.event.json`) were
  signed again from their words in `items.json` on 2026-12-02 (PR 903).
  Publishing them is the owner's step.
