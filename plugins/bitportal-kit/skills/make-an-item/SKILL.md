---
name: make-an-item
description: Use when asked to make an item, a thing a visitor carries from world to world such as a lantern or a toy blaster. Takes a model file to a description that is ready for the human to sign, and says what cannot be done yet.
---

# Make an item

An item is a signed description that points at its files: a model, and optionally sounds, things it sends out, and a small script. This skill goes from a model file to a description. Signing and publishing are the human's.

Items stay signed notes published to relays. They are not shared through Tessera.

`make-item` and `sign-item` are in the template's `vendor/nswp/nswp-cli.js` from kit 0.110.0. What is newer says which kit it needs. The kit's guide is `docs/making-an-item.md` in the NSWP repository. Where this skill and the world's `RULES.md` or `AGENTS.md` differ, those files win, `RULES.md` first.

## Which world has what

Check the world before you start, and say to the owner what it lacks. Do not work round it.

- **Checking, the word refused, and the address** are in the kit from 0.117.0: `validate` takes an item (with `--model`, its model too), `sign-item` says each word it refuses and, once signed, the coordinate and address, and `address` says them for a signed item.

  ```sh
  node vendor/nswp/nswp-cli.js | grep -c "nswp address"
  ```

  `1` means the world's kit has them. `0` means it does not: then a description can only be checked by signing it, `sign-item` does not say which word it refused, and nothing prints an item's address (`naddr1...`).
- **Trying it before it is signed, and signing it with the world's own key,** are the template's `npm run try-item` and `npm run sign-item`, from kit 0.118.0.

  ```sh
  grep -c '"try-item"' package.json
  ```

  `1` means the world has them. `0` means its kit is older: the owner's `npm run update` brings them (it adds the template's new commands to `package.json`). Never write them by hand, and never hand the kit an unsigned item any other way.

## What cannot be done yet

- **Script asks the protocol names that are not built:** glowing, changing its own state, saying what happened to the world in its own words. NSWP-17 lists what a script may ask (`ITEM_ASKS`): play, clip, send, show and reload. Do not write a script that asks for anything else.
- **Nobody but the owner sees a tried item.** Trying it shows it in their own world on their own machine, and nowhere else. Until it is signed and published, nobody else has seen it held. Where the world can't try it, nobody has seen it held at all: say so plainly.

## 1. A key: yours to make when the owner asked for the item to be made ready, else theirs

Signing needs a publisher key, at a path the owner chooses outside every repository. Making it sends nothing. Never read, print or look for the file.

```sh
node vendor/nswp/nswp-cli.js keygen <key-file>
```

## 2. You: a description from the model

The model is a binary glTF file (`.glb`), with everything packed inside. One unit is one metre. `make-item` reads the file, checks it against the budget, names it by its SHA-256, and writes a description. It needs no network and no key.

```sh
node vendor/nswp/nswp-cli.js make-item lantern.glb --title "Brass lantern" --host https://my-world.example/items/ --files items --out lantern.item.json
```

- `--title` and `--host` are required. `--host` is the https address the item's files will be served from: in a world made from the template, the world's own address (`url` in `world.json`) with `/items/` after it. Do not make one up.
- `--files items` copies the model, named `<sha256>.glb`, into the world's `items/` folder. The template's build serves `items/` at `/items/` with `Access-Control-Allow-Origin: *`, and `npm run check` fails if an item made there names a file at the world's address that isn't built. Serve an item's files from no other folder.
- `--out` writes the description to a file. Without it the description goes to standard output.
- `--d` sets the item's name (lower-case letters, digits and hyphens). Left out, it is made from the title, or from the model's hash where the title has no letters for one. `--summary` adds a sentence about it.
- `--kind` says what it is for (from the kit after 0.166.0): `held` (the default, below), `placed` (in a room only, nothing to hold) or `worn` (on the head, as a hat: within a hat's far smaller limits, 100,000 bytes, 800 triangles, 8 meshes, no picture, no skeleton, and nothing to bump into).

What it writes is the least an item is: its name (`d`), its title, its model, its size, one box to bump into, and that it can be held. A material named `tint:<slot>` becomes a colour the holder can choose. Where it has to guess how the item is held, it says so.

It refuses a model that is not a binary glTF, that names a file outside itself, or that needs a compression such as Draco or Meshopt or a picture that is not PNG, JPEG or WebP. It refuses one over the budget: 2,000,000 bytes, 20,000 triangles, 40 meshes, 16 materials, any picture over 1024 px a side. And it refuses one with a side longer than 4 m.

## 3. You: the words

Add anything more to the description by hand. The kit refuses a description that breaks a limit.

| Word | What it says | Most |
|---|---|---|
| `title` | Its name, in characters | 60 |
| `summary` | A sentence or two about it, in characters | 280 |
| `size` | Its box, `[across, up, front to back]`, in metres a side | 4 |
| `colliders` | The shapes it is bumped into by: box, sphere or capsule | 8 |
| `sounds` | Its own sounds, by name. A sound may have takes (`fire-2`, up to `-4`) | 12 |
| `sends` | The things it sends out, each with a model, a size, its flight (`speed`, `stick`, `spread`, `lift`) and its sounds | 4 |
| `speed` | How fast a thing sent out leaves, in metres a second | 40 |
| `trail` | The trail behind a thing sent out, in seconds of its flight | 0.6 |
| `rounds` | How many of a thing it holds (`count`), and how long a reload takes. The kit keeps the count | 99 |
| `clips` | Which of its model's animations plays at each moment | 16 |
| `tints` | Colours a holder may choose | 4 |
| `grips` | Where a hand holds it: one or two grips | 2 |

And:

- `behaviors`: `holdable`, `sittable`, `touchable`, `readable`, `wearable`. A hat is `wearable` and fits the `head`. Its file must be within the hat's limits (100 KB, 800 triangles, no picture, no skeleton), with its origin at the middle of its base, and its recolourable parts as materials named `tint:<part>` (see "A hat" in `docs/making-an-item.md`).
- `fits`: `place`, `head`, `back`, `hand-left`, `hand-right`, `side`.
- `plays`: which of its sounds goes with which moment. The moments include `held`, `away`, `use`, `reload`, `reloaded`, `empty`.
- `effects`: what a thing sent out does to a person it reaches. For now, it takes from their health.
- `does`: the words for its two presses, `use` and `second`.
- `aim`, `carry` (`side`, `level`, `front`, `aimed` or `shoulder`) and `muzzle`: how it is aimed, how it hangs, and where what it sends out leaves from.

The kit's own dart blaster, apart from its files:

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

Each file is named in the description by its address and its SHA-256, as the model is: `{ "url": "https://.../<sha256>.ogg", "sha256": "<sha256>" }`. The blaster's `script` is one such pair, and each entry of its `sounds` is one. Its whole description is in `sites/items/items.json` in the NSWP repository. Read it there before you write `sends`, `grips` or `sounds`: this skill does not give their inner fields.

## 4. You: its script, if it does something

A script runs only on its carrier's device, after they have said yes to it once, shut away in a locked box. It may be at most 64,000 bytes. It is stopped if it does not answer for 3 s.

- It is told of its own item (`held`, `away`, `use`, `second`), of its count (`sent`, `empty`, `reloading`, `reloaded`), and of time (`tick`).
- It may ask for `play` (one of its own sounds), `clip` (one of its own animations), `send` (one of the things it describes), `show` (a few words, a counter) and `reload`, and set a timer (`item.after`). The kit keeps a rate for each ask.
- It may not reach the network, any storage, the world or the visitor. It cannot learn whether what it sent hit anything.

The blaster's script is all of this. The count, the reload, the sounds and the poses come from the words:

```js
item.on("use", function () {
  item.send("dart");
});
```

Use only `item.on`, `item.send` and the asks named above. Do not guess at others.

## 5. You: check it

Where the world's kit has it (above), check the description, and its model, before the owner signs. It needs no network and no key.

```sh
node vendor/nswp/nswp-cli.js validate lantern.item.json --model lantern.glb
```

It says each word that stops it being signed (✖), and each a reader would leave out (!), by itself and why. Put each ✖ right. With `--model` it checks that the file's hash is the one named, that it is within the budget, and that it measures the size the description says.

## 6. You, then HUMAN: try it

Where the world has `npm run try-item` (above), try it before the owner signs it. It checks the description as `validate` does, copies the files it names into `try/` (each checked by its SHA-256), and hands it to `npm run dev`. It needs no network and no key, and is safe to run.

```sh
npm run try-item -- lantern.item.json
```

It takes the files from `items/`, where `make-item --files items` put them. `--files <folder>` names another.

Then the owner holds it: with `npm run dev` running, their world's Bag shows it as "Try: …", seen only by them, and one press holds it.
- It works only on their own machine.
- It is never put in a bag or shown to anyone else in the room.
- `npm run build` leaves `try/` out.
- `npm run try-item -- --clear` tries nothing.

To see it held yourself, where the world's `scripts/look.mjs` has `--hold` (`grep -c -- '--hold' scripts/look.mjs` says 1 or more), take a picture with it in hand, and look at `look.png`. It needs Google Chrome installed. Where it doesn't have it, ask the owner what they saw.

```sh
npm run look -- --hold lantern
```

`lantern` is the item's `d`. If the world gives the item away (`items_offered` in `world.json`, and `ctx.offerItem` in its scene), a tried item whose `d` is that coordinate's last part stands in for it on this machine. A press on the thing that offers it holds the tried one, so the owner can try the offer before anything is signed or published. `try-item` says when it does.

## 7. HUMAN: put its files online

The model, and any sounds and script, must be at https addresses under the `--host`, and each file's SHA-256 must match what the description says. The model must be served with `Access-Control-Allow-Origin: *`, so that other worlds' pages can read it. Uploading is the owner's step. Once online, the item is drawn in every world that allows it, fetched from that address: each visitor's browser asks the owner's site for it (the site learns their address and which world they are in), unless the visitor chose "Only load files from hosts I use". Once it is up, `npm run check:live -- <the world's address>` (it only reads) fetches each file the signed items in `signed/items/` name, and says whether each answers, is sent open and is the file signed: run it before the owner publishes the item. An address no world would ask (not ending in the file's hash, or not https on a public name and the default port) isn't fetched, and it says why: worlds would fetch that file only from file hosts, by its hash. In a world, a box's card says which of these it is. Files kept on BitBlocks' Blossom server (`https://blossom.bitblocks.network/`, one of the kit's default file hosts, as the Forge saves them) are fetched there by their hash in every world, and the owner's site isn't asked.

## 8. Sign: yours when the owner asked for the item to be made ready, else theirs

Signing needs no network and publishes nothing. Sign with the key the owner named, never one you choose: the key decides who made the item, everywhere.

Where the world has `npm run sign-item` (above), it signs with the world's own key (the one `npm run sign` uses), or with another key of the owner's:

```sh
npm run sign-item -- lantern.item.json
npm run sign-item -- lantern.item.json --key-file <key-file>
```

It writes `signed/items/<d>.event.json` and says the coordinate and address. Tell the owner, before they choose: **every item signed with one key reads as one maker's, in every world and every bag.** Signed with the world's key, it reads as made by that world, and a world that refuses that maker refuses all of its items. That can't be changed later.

Elsewhere, the kit's command, with the owner's own key file's path:

```sh
node vendor/nswp/nswp-cli.js sign-item lantern.item.json --key-file <key-file> --out lantern.event.json
```

For a file that holds a list of descriptions, the owner gives `--out-dir <dir>` in place of `--out`.

Where the world's kit has it, a refusal says each word, as `validate` does, and once signed it says the item's coordinate (`37303:<key>:<d>`) and its address (`naddr1...`). For an item signed already:

```sh
node vendor/nswp/nswp-cli.js address lantern.event.json
```

On kit 0.116.0 or older, a refusal does not say which word was wrong. Go back over the limits in step 3.

## Selling it (kit 0.121.0 and later; not open yet)

"To sell it, add its price to the description and sign it as you already do. You are its seller, BitPortal is where it is sold, and you are paid at each sale. You keep 92%." The figure is read from the platform's terms, never assumed.

Selling isn't open yet: until the owner of the kit opens it, `make-item --price` is refused, and nothing is sold. When it is open:

```sh
node vendor/nswp/nswp-cli.js make-item crown.glb --title "Crown" --host https://my-site.example/items/ --price 1000 --terms <platform-terms.json> --out crown.item.json
```

- `--price` is whole sats. Too low a one is refused with the reason and the least there is: say both to the owner, and let them choose. `--days <n>` sells it for a time. `--place <percent>` offers the world it is bought in a share (BitPortal suggests 10%; it is the owner's to offer or not).
- `--terms` is the platform's own signed terms note, which the owner is given. Never write one, and never guess its numbers. Several shops at once: `--terms one.json,another.json`; the owner makes and signs the thing once.
- **Tell the owner before they sign:** they are the seller of what they make; trying a thing first stands in for refunds; what others see on them is proved by the proof that comes with their receipt.
- **Tell the owner after they sign:** it isn't for sale until they register it with "Sell this" on their own sign-in address. Signing it again changes its note, and it must be registered again.

## 9. HUMAN: publish

Public relays, for good. It asks nothing first. Tell the owner so.

```sh
node vendor/nswp/nswp-cli.js publish lantern.event.json
```

## 10. HUMAN: hold it

In BitPortal, the Bag tab puts an item in the bag by its address (`naddr1...`), and "Hold" puts it in the hand in any world whose items rule lets it. The address is what `sign-item` and `address` say, where the world's kit has them. On kit 0.116.0 or older nothing prints it: say so.

## In a world from the template

- A world draws what visitors hold unless `world.json` says `"items": "none"`. Do not set `"items"` for the owner: it changes what their world announces.
- From the kit release after 0.114.0, a world may also name items or whole makers it takes or refuses (`items_only`, `items_refused`; NSWP-17, "A world's lists"). In a world that refuses an item, it isn't drawn and does nothing, and its holder sees "Not allowed here" on it. It stays in their bag. That world's door says "Only some items here". Tell the owner that a world can refuse their item. Never write those lists into someone's world for them: they change what it announces.
- Never run an item's script yourself, and never draw an item any other way. The plumbing does it all. See "Things people carry" and "Items that do something" in `RULES.md`.
- For what a world's code can do with items in play, see `a-game-with-items`.
