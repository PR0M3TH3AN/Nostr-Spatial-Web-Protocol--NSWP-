# Add a site you already have

How to make an existing website a world on the spatial web: a game, a gallery,
a scene, anything with a 3D view. It does not have to support VR, and none of
its code has to change for the first two steps.

This is the short version. Each step names the part of [`spec.md`](../spec.md)
it comes from, for when you need the detail.

There are three steps, and each works without the next:

| Step | What a visitor gets | What it costs you |
|---|---|---|
| 1. Be listed | A door to your site in a lobby, marked "listed by" whoever listed it | Nothing. Ask the lobby's curator |
| 2. Announce yourself | The door shows as **verified**: your site and your key vouch for each other | One static file, one signed note |
| 3. Welcome travellers | Arriving feels like arriving, and there is a way back | A few lines of code |

## Before you start

You need the `nswp` command-line tool and, for step 3, the SDK. Neither is on
a package registry yet. Take both from the
[world template](https://github.com/PR0M3TH3AN/nswp-world-template): copy its
`vendor/nswp/` folder into your project. It holds:

- `nswp-cli.js`: the tool. Run it as `node vendor/nswp/nswp-cli.js`.
- `nswp-core.js` and `sdk/index.js`: the library and the SDK, for step 3.

The examples below call the tool `nswp`.

## 1. Be listed

A lobby's curator can list any site, with their own description of it, without
the site doing anything. Nothing here is yours to do. The door will say who
listed it, and it will not say "verified", because your site hasn't said
anything about itself yet.

## 2. Announce yourself

Two things have to agree: a signed note saying "this world is at this
address", and a file on your site saying "that key speaks for me" (spec §5.2,
§5.3).

**Make a key.** Keep the file out of your repository. Anyone who has it can
announce worlds as you.

```bash
nswp keygen ~/.config/nswp/my-site.key
```

It prints the public key: 64 letters and digits. You need it below.

**Describe your world** in a file, `world.json`:

```json
{
  "d": "my-game",
  "title": "My Game",
  "url": "https://game.example/",
  "summary": "One line about it.",
  "modes": ["inline-3d"],
  "comfort": { "locomotion": "smooth", "intensity": "medium" },
  "inputs": ["keyboard-mouse", "gamepad"],
  "perf": "desktop",
  "topics": ["game"],
  "languages": ["en"],
  "status": "beta"
}
```

- `d` is your world's name under your key. Pick it once: changing it later
  makes a different world, and doors people saved stop leading to you.
- `url` is where a visitor lands. It must be `https`.
- `modes` says how it can be seen: `inline-3d` for a 3D view on an ordinary
  screen, `immersive-vr` if it has a VR mode. A site with only `inline-3d` is
  a full citizen. In a headset, its door says it opens in the browser.
- `comfort`, `inputs` and `perf` let a lobby tell a visitor, before they go,
  whether it suits them and their device. Be honest: `intensity` is `low`,
  `medium` or `high`; `perf` is `mobile`, `standalone` (a headset on its own)
  or `desktop`.

**Put a manifest on your site** at `/.well-known/nswp.json`:

```json
{
  "schema": "nswp/manifest/0.3",
  "listing": "allow",
  "publishers": { "<your public key>": { "worlds": ["my-game"] } },
  "worlds": {
    "my-game": {
      "entry": { "url": "https://game.example/", "modes": ["inline-3d"] },
      "airlock": "https://portal.bitblocks.network/go/"
    }
  },
  "relays": ["wss://relay.bitblocks.network", "wss://nos.lol", "wss://relay.primal.net"]
}
```

Serve it with the header `Access-Control-Allow-Origin: *`, or a lobby's page
can't read it and you won't verify. `"listing": "deny"` asks lobbies not to
list you at all.

**Sign and publish.**

```bash
nswp sign-world world.json --key-file ~/.config/nswp/my-site.key --out announcement.json
nswp validate announcement.json
nswp publish announcement.json
```

`sign-world` stops at a name written slightly wrong, such as `acces` for
`access`, and says which was meant. It passes over names it doesn't know at
all, since `world.json` may hold your site's own.

It sends to the usual relays, BitRelay (`wss://relay.bitblocks.network`) first, or to those you name with `--relays`.
At the end it says how many took it and which didn't. On one relay alone your place is hard to find: publish it again.

Publishing is public and can't be taken back, so deploy the manifest first and
publish last.

**Check.**

```bash
nswp check https://game.example/
```

It reads your manifest, finds your announcement on the relays, and says
"Verified world" when the two agree. That is the whole of step 2. If you
change `world.json`, sign and publish again: the new note replaces the old.

### A picture in the doorway (required)

A world must have the picture its doors show ([NSWP-04](../protocol/04-previews.md);
`nswp sign-world` won't sign without it). A place that can be stood in gives
a 360° `pano`: equirectangular, twice as wide as tall, at most 4096 × 2048
and 2 MB, taken from where a visitor arrives at eye height, the middle of the
image looking along -Z. Take it with `capturePanorama` (`nswp-sdk/three`) or
with your own renderer; the protocol sets the picture, not the tool. A place
that is only an ordinary web page gives a `flat` instead, added to
`world.json` like this:

```json
"previews": [{
  "url": "https://game.example/previews/<sha256 of the file>.webp",
  "type": "flat", "sha256": "<sha256 of the file>", "width": 1280, "height": 720
}]
```

`flat` is an ordinary picture, at most 1920 × 1080 and 500 KB. `pano` is a
360° picture, at most 4096 × 2048 and 2 MB. Name the file by its SHA-256
(`sha256sum picture.webp`) and serve it with `Access-Control-Allow-Origin: *`.
A lobby keeps its own copy, checked against the hash, and shows that, so
looking at your door never contacts your site. In a headset, a lobby may ask
your site for its manifest once somebody has stood at your door for a moment
([NSWP-08](../protocol/08-lists.md), "Rules for a client").

### A logo, pictures and clips (optional)

A world may give a logo, shown over its doors where its name is now, and up to
12 pictures and clips for its details, its store page in a world and on the web
([NSWP-01](../protocol/01-worlds.md), "Its logo, pictures and clips"). Each is
named by its hash and served from your host, like the picture in the doorway.
`nswp world-file` hashes a file, reads its size, checks it against the
ceilings, and writes the entry to add to `world.json`:

```bash
nswp world-file logo.webp --host https://game.example/media/ --logo --files media/
nswp world-file courtyard.jpg --host https://game.example/media/ --alt "The courtyard at dusk" --files media/
nswp world-file trailer.webm --host https://game.example/media/ --size 1920x1080 --alt "A minute of play" --files media/
```

```json
"logo": { "url": "https://game.example/media/<sha256>.webp", "type": "webp", "sha256": "<sha256>", "width": 1024, "height": 512 },
"logoModel": { "url": "https://game.example/media/<sha256>.glb", "type": "glb", "sha256": "<sha256>" },
"media": [
  { "url": "https://game.example/media/<sha256>.jpeg", "type": "jpeg", "sha256": "<sha256>", "width": 1920, "height": 1080, "alt": "The courtyard at dusk" }
]
```

A 2D logo (png or webp, transparency allowed) is at most 1024 × 512 and 256 KB;
a 3D one (`logoModel`, a glb) at most 1 MB, under an item's model rules. A
picture is at most 1920 × 1080 and 1 MB, a clip 1080p and 30 MB, wide or tall.
Give every picture its `alt`: the words for those who can't see it. `nswp
sign-world` won't sign one a reader would leave out. Serve `media/` with
`Access-Control-Allow-Origin: *`. A paid world's price is its listing's, not
something you add here.

## 3. Welcome travellers

A visitor who comes through a door arrives with a short note in the address:
where they came from and how to get back (spec §4.4). Three things make the
trip feel like one place leading to another.

Point your bundler at the copied files, so `nswp-sdk` means
`vendor/nswp/sdk/index.js` and `@nswp/core` means `vendor/nswp/nswp-core.js`.
With Vite:

```js
// vite.config.js
resolve: {
  alias: {
    "nswp-sdk": "/vendor/nswp/sdk/index.js",
    "@nswp/core": "/vendor/nswp/nswp-core.js",
  },
}
```

Then, as early as your page runs, before any third-party script:

```js
import { arrival, configure, portal } from "nswp-sdk";

// 1. Read how the visitor arrived. This also removes the note from the
//    address, so it doesn't linger in history or reach other scripts.
const { context } = arrival.read();
configure({
  defaultAirlock: "https://portal.bitblocks.network/go/",
  // Where someone who opened your address themselves signs in. Their own client's word comes first.
  // Under bitportal.network the kit takes BitLogin at login.bitportal.network, on your own site.
  defaultSigner: "https://bitlogin.network/",
});

// 2. Offer the way back, when there is one. Put it wherever your own menus
//    are: a pause menu is fine.
if (arrival.returnAirlock()) showBackToLobbyButton(() => portal.home());

// 3. Send every link that leaves your site through the visitor's Airlock.
//    It shows them the real address and waits for them to agree.
exitButton.onclick = () => portal.go({ url: "https://gallery.bitblocks.network/" });
```

Name an Airlock here, or your visitors' clients in `trustedClients`. A client
you name neither way isn't believed when it asks for the mouse to be left
free, so a window it lays over your site can lose the mouse to a mouse look of
the kit's ([NSWP-02](../protocol/02-doors.md), "The mouse left free").

That adds about 170 KB to your bundle before compression, most of it the
signature checking.

### How your visitors look to each other

If your site has shared rooms, each visitor has a **look**: a few parts and
colours they chose, or that their key generates (spec §4.2). It is data, not a
3D file, so nothing is downloaded to draw a stranger.

```js
import { decodeLook } from "@nswp/core";
import { arrival } from "nswp-sdk";
import { createDocent } from "nswp-sdk/three";

const arrived = arrival.look();                       // what this visitor chose to wear here, or undefined if they came plain
const read = arrived ? decodeLook(arrived) : null;    // never trust it unread
const figure = createDocent(read?.ok ? read.value.look : theirKey); // a key or any seed generates a look of its own
await figure.ready;                                    // its body is drawn once the Docent's one file has come
```

The standard body is the **Docent** (NSWP-05), drawn from the look's colours, finish, accessory, eye and chest. You
choose how much of it to keep:

- **As it is:** the Docent, in the visitor's own colours.
- **Re-dressed:** the Docent in your palette (`figureStyle: { palette }`), each colour the nearest of yours.
- **Your own thing:** read the look's fields (`color`, `accent`, `light` and the rest) and draw whatever fits your
  world. A game might paint a vehicle in the visitor's `color`.

The old figure of parts (`createFigure`, and `figureStyle`'s `material` and `omit`) is no longer drawn for anyone: a
world made with another engine still gets its shapes until its engine draws the Docent. A visitor wearing a model of
their own is drawn as it, where your world allows that (NSWP-05, "A model of your own").

A world may let a visitor change their look, or wear a model made there (the Forge), through their own signer. It
never writes a look itself:

- `signer.look(parts, model?)` (`nswp-sdk/three`) puts the parts, each on its list, and a model already saved to
  their sign-in address. Their sign-in address builds the note, shows it in words, signs it at their press and
  publishes it. What comes back is checked to be exactly that look, or says why not (`guest`, `parts`, `model`,
  `slow`).
- `publishLook(signer, bytes, { height, thumb })` does the whole of it for a model. It checks the model as every world
  will (`makeLook` in `@nswp/core`, against `LOOK_BUDGET`), and saves it in public with `saveFile`. It keeps their
  current colours and shape, and asks for the look naming the model.
- For now that is one press to save the model, one for its picture, and one to sign. It becomes one press once
  BitLogin's `look` with the model's bytes is live. Where a later step fails, `saved` says which files were already
  saved, and where: they stay in the visitor's files.
- An item made on your page is published the same way, at one press: `publishItem` ([making-an-item.md](making-an-item.md)).

Whatever you do, try to keep the **mark** visible: a five-by-five pattern from
the visitor's key (`markGrid(look.mark)` in `@nswp/core`). It is the one thing
that follows a person from world to world and that someone else can't copy.

The SDK's room code does all of this for you:
`createPresence({ look: () => arrival.look(), identity: () => hereAs(), figureStyle })` (`hereAs` from `nswp-sdk/three`: who they are only while their own signer says so). While the Docent's
file is on its way, or where it can't be had, a plain stand-in holds each person's place: never the old figure.

### Who your visitors are

Most are guests, and that is fine. A visitor is known by name once your
site holds a **pass** for them: their own key's signed word that a throwaway
key speaks for them on your site for a few hours
([NSWP-10](../protocol/10-identity.md)). From BitPortal nobody arrives with
one. A visitor signs in at your site, in a window at their own sign-in
address, and their signer makes the pass: the kit's menu has the row for it,
under "You" ([controls-kit.md](controls-kit.md), "Signing as the visitor").
A client that names no signer may send the pass with the visitor on arrival.
You never see their real key, and you must never ask for it.

```js
import { hereAs } from "nswp-sdk/three";

const who = hereAs();   // { pubkey, name } once checked, or undefined for a guest
if (who) greet(who.name || "friend");
```

A static site can show the name and should gate nothing on it. Don't store
the pass: it is proof that this person visited, and it isn't yours to keep.

### What every world owes a visitor

Your interface is yours, and it leads. But a visitor needs a few things to be
the same everywhere (spec §21.3). Whatever your menus look like, a visitor
must always be able to do each of these in one deliberate action:

- **Go home**, when they arrived with somewhere to return to. That is
  `portal.home()` above.
- **See the address** of the world they are in.
- **Leave VR**, if you have a VR mode, without reaching for the headset's own
  button.
- **Know whether others can see or hear them**, and stop it, if you have
  shared rooms.

Two things a world must never do (spec §6.2, §12.3):

- **Never navigate a visitor away yourself.** `location.href = …` to another
  site skips the page that shows them where they are going. Use `portal.go()`.
- **Never ask for a password, a key or a sign-in on arrival.** A world doesn't
  need one to let someone look around, and a place that asks looks exactly
  like a phishing page.

One thing more, which is your host's to do and not your interface's:
**serve the latest.** Send your page and your scripts with
`Cache-Control: no-cache`, so a browser asks before it uses a copy it kept
([NSWP-09](../protocol/09-what-a-world-owes.md), "They always get the
latest"). Without it a visitor can be in last week's version of your world
and never know. A file with a hash in its name may be kept for good, but
see first what your host sends with "not found": where it sends the same
rule, a visitor who once met a missing file stays without it, reload or not.
What makes a world start sooner is naming its code files in its page, so that
a browser asks for them together: `<link rel="modulepreload" href="…">` for
each, before your module script. With esbuild, `loadedAtStart` and
`preloadCode` of `@nswp/core` do that, as our own worlds' build does.
`nswp check https://your.site/` says which you are sending. Don't clear a
visitor's storage to make an update take: nothing in it is yours. A page
that is already open is the kit's to deal with: it notices the update and
offers the latest, or loads it when the visitor comes back to the tab.

**Keep files for good by name, never by folder.** A rule such as "everything
under `/chunks/` is `immutable`" is sent with "not found" too, and a visitor
who once met a missing file is then without it for as long as the rule says,
also after a reload. Name the files that are in your build. `keptForGood` of
`@nswp/core` gives the paths for Vercel's rules, only of files with a hash in
their name; everything else stays `no-cache`:

```js
const kept = keptForGood("chunks", readdirSync("dist/chunks"))
  .map((source) => ({ source, headers: [{ key: "Cache-Control", value: KEPT_FOR_GOOD }] }));
```

Put them after your `no-cache` rule: of two that fit, Vercel uses the later.

If you would rather not draw the list yourself, the SDK's controls kit draws
it, and can shrink to one small mark in a corner while your own interface has
the screen: [`controls-kit.md`](controls-kit.md), "Sharing the screen with a
world's own interface".

## Worked examples

- [`sites/shared/world.ts`](../sites/shared/world.ts): everything above in one
  file, for seven worlds: arriving, doors, the way home, the controls.
- The world template's `scripts/sign.mjs` and `scripts/check.mjs`: step 2 as a
  script you can adapt.

## What has and hasn't been tried

Step 2's commands and step 3's code were run against a scratch site on
2026-11-17: the key, the signed note, the manifest and the bundled code all
check out. `nswp check` and publishing were not run for that scratch site,
since it has no real address; they are the same commands the eight worlds
under `bitblocks.network` were verified with. No site outside this project
has followed this page yet. If a step is wrong or unclear, that is a bug in
the page.
