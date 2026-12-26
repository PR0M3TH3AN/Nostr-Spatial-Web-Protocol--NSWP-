---
name: add-the-kit-to-an-existing-site
description: Use when a website that already exists (a game, a gallery, any site with a 3D view, in Three.js or another engine) should become a world on the spatial web, without starting from the world template. Covers the three steps, the agreement every world keeps, and what has not been tried.
---

# Add the kit to a site that already exists

**Games** follow the game interface standard in NSWP `docs/world-owned-interface.md`. Direct and door visits share one UI and sign-in service. The desk summons and two-finger hold open game pause first. Only the Arch opens visitor UI. Restore the game on dismissal. Generic console examples below describe the default renderer. Report adapter gaps explicitly.

The site does not have to support VR. None of its code has to change for the first two steps. If the site is new, use `start-a-world` instead: the template does all of this already.

Be honest with the owner about how far this has been tried. The kit's own guide says step 2's commands and step 3's code were run against a scratch site, that `check` and publishing were not run for that site, and that **no site outside the kit's own project has followed it yet**.

## Three steps, and each works without the next

1. **Be listed.** A lobby's curator can list any site without the site doing anything. The door is marked "listed by" whoever listed it. Nothing here is yours to do.
2. **Announce yourself.** One static file and one signed note. The door then shows as **verified**.
3. **Welcome travellers.** A few lines of code. Arriving feels like arriving, and there is a way back.

## Before you start

The `nswp` tool and the SDK are not on a package registry yet. Take both from the world template: copy its `vendor/nswp/` folder into the project. It holds `nswp-cli.js` (the tool, run as `node vendor/nswp/nswp-cli.js`), and `nswp-core.js` and `sdk/index.js` (the library and the SDK, for step 3).

Do not load either from an address at run time. Copy them in, so they are bundled.

## Step 2: announce

**Make a key: yours when the owner asked for the site to be made ready, else theirs.** It sends nothing. Use a path the owner names, outside every repository, and never read the file. It prints the public key, 64 letters and digits, which the manifest needs.

```sh
node vendor/nswp/nswp-cli.js keygen <key-file>
```

**You: describe the world** in a file, `world.json`. Unlike the template's `world.json`, this one is flat: the fields are at the top, not under `"world"`.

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

- `d` is the world's name under the owner's key. Pick it once: changing it later makes a different world. `url` is where a visitor lands, and must be `https`.
- `modes`: `inline-3d` for a 3D view on an ordinary screen, `immersive-vr` if it has a VR mode. `comfort`, `inputs` and `perf` (`mobile`, `standalone` or `desktop`) must be honest.

**You: add the picture a door shows.** A world must have one, and `sign-world` will not sign without it. A place that can be stood in gives a 360° `pano`: equirectangular, at most 4096 x 2048 and 2 MB, taken from where a visitor arrives at eye height, with `capturePanorama` from `nswp-sdk/three` or with the site's own renderer. A place that is only an ordinary web page gives a `flat`: at most 1920 x 1080 and 500 KB.

Name the file by its SHA-256 (`sha256sum picture.webp`), serve it with `Access-Control-Allow-Origin: *`, and add it to `world.json`. For a `flat`:

```json
"previews": [{
  "url": "https://game.example/previews/<sha256 of the file>.webp",
  "type": "flat", "sha256": "<sha256 of the file>", "width": 1280, "height": 720
}]
```

**You: write the manifest**, to be served at `/.well-known/nswp.json`:

```json
{
  "schema": "nswp/manifest/0.3",
  "listing": "allow",
  "publishers": { "<the public key>": { "worlds": ["my-game"] } },
  "worlds": {
    "my-game": {
      "entry": { "url": "https://game.example/", "modes": ["inline-3d"] },
      "airlock": "https://portal.bitblocks.network/go/"
    }
  },
  "relays": ["wss://relay.bitblocks.network", "wss://nos.lol", "wss://relay.primal.net"]
}
```

It must be served with the header `Access-Control-Allow-Origin: *`, or a lobby's page cannot read it. A manifest may also say which kit the site was built with, as `"kit"`: the value is `KIT_VERSION` from `@nswp/core`.

**HUMAN: put the manifest online first.** Deploying is the owner's step. Publishing cannot be taken back, so the manifest goes up before anything is published.

**Sign: yours when the owner asked for the site to be made ready, else theirs.** It sends nothing. Use the key file the owner named.

```sh
node vendor/nswp/nswp-cli.js sign-world world.json --key-file <key-file> --out announcement.json
```

**You: check the signed file.** This reads the file and nothing else.

```sh
node vendor/nswp/nswp-cli.js validate announcement.json
```

**HUMAN: publish.** Public, and for good.

```sh
node vendor/nswp/nswp-cli.js publish announcement.json
```

It sends to the usual relays, BitRelay first, or to those named with `--relays`. Read its last lines: they say how many relays took it and which didn't. On one relay alone the site is hard to find, so it is published again.

**You: check.** It reads the manifest, finds the announcement on the relays, and ends with `Verified world.` when the two agree. It also says how old the site's kit is.

```sh
node vendor/nswp/nswp-cli.js check https://game.example/
```

After any change to `world.json`, the owner signs and publishes again. The new note replaces the old.

## Step 3: welcome travellers (a JavaScript site)

Point the bundler at the copied files, so `nswp-sdk` means `vendor/nswp/sdk/index.js` and `@nswp/core` means `vendor/nswp/nswp-core.js`. Then, as early as the page runs, before any third-party script:

```js
import { arrival, configure, portal } from "nswp-sdk";

const { context } = arrival.read();   // also removes the note from the address
configure({
  defaultAirlock: "https://portal.bitblocks.network/go/",
  // Under bitportal.network the kit takes BitLogin at login.bitportal.network (signerForPage).
  defaultSigner: "https://bitlogin.network/",
  // The first row of the Travel tab for a visitor no client brought: on the Airlock's site.
  defaultMain: { title: "Cyberspace", url: "https://portal.bitblocks.network/walk/cyberspace/" },
});
if (arrival.returnAirlock()) showBackToLobbyButton(() => portal.home());
exitButton.onclick = () => portal.go({ url: "https://gallery.bitblocks.network/" });
```

`showBackToLobbyButton` and `exitButton` stand for the site's own interface.

A site with a VR mode also asks for a headset session carried from the site before at once, in those same first lines, before its scene is built. A browser that carries one (BitBrowser) holds the visitor in the headset only a moment for the page to ask:

```js
import { arriveImmersive } from "./vendor/nswp/sdk/arrive.js";   // light: no three.js (with it: from "nswp-sdk/three")

arriveImmersive({ title: "My world", accent: "#ffb65c" });   // dark room and "Arriving at My world" until the view takes over
```

With the kit's `addViewControls` nothing more is needed: it takes the held session over. It is in the copied `vendor/nswp/` from the template that vendors kit 0.159.0 or later. A site with its own way into VR takes it with `takeArrival()` (from the same file), a promise of the session or null, and passes it to its renderer (`renderer.xr.setSession(session)`) rather than asking again, then calls `sayInputSources(session, heard)` (from the same file) so the controllers it already has reach the world. `heard` is optional: the sources the session said it added while `setSession` ran (listen for `inputsourceschange` just before it, stop just after), which three heard itself and would otherwise connect twice.

A world built in one go holds that room still for as long. Between heavy pieces of its start, `await pauseForStars()` (from the same file, in the kit release after 0.183.0) lets it draw a frame. With no carried session it is settled at once. A message or a key can come in between, so let nothing lead to a part that isn't made yet.

It asks, too, when the arrival says the visitor left a headset session (`#nswp=` with `immersive`), with no grant at all; a browser that wants a grant refuses, and nothing more comes of it. A site whose own arrival says so in a fragment of its own (not `#nswp=`) passes `arriveImmersive({ immersive: true })` when it does, for the same ask at once. A browser may grant before any of the site's modules have loaded, and that grant is lost. To hear it, load the kit's early listener first in the page's `<head>`, before any module: `<script src="./vendor/nswp/sdk/early.js"></script>`. That is a file of the site's own, so a `script-src 'self'` policy runs it. It comes in the copied `vendor/nswp/` from the template that vendors kit 0.159.1 or later. Where the page may run a script written in it, the same one line can go inline instead (the kit's `docs/controls-kit.md`, "However early the grant").

A site that needs more from the headset session than the kit asks for (`local-floor` and `hand-tracking`), such as `"layers"` for projection layers and multiview, names them before the session is asked for: `arriveImmersive({ title, features: ["layers"] })`, or `sessionFeatures("layers")` from the same module. Every session the kit asks for then carries them, always optional. Don't wrap `navigator.xr.requestSession` for this. It comes with the template that vendors the kit release after 0.163.0.

The kit's menu has a **BitAgents** tab right after Travel (a row under Travel up to kit 0.183.0) wherever it has the sign-in row, with nothing to add in the site. The visitor's agents are their own client's to show. In a browser that shows a page's window in the headset (BitBrowser) its button opens their client's BitAgents over the world, from the kit release after 0.177.0. Elsewhere it says **"Go to your agents"**, and leaves for their room and back. A site that keeps where the visitor stands with `createStay` puts them back there when they return: `const stood = arrival.read().context && !stay.cameBack ? null : stay.before;`. Without it, they come back at the entrance. In another engine the menu sends an `agents` event: call `NSWP.agents(state)` (in Godot, `Nswp.agents()`).

## The agreement every world keeps

- **Never navigate a visitor away yourself.** `location.href = ...` to another site skips the page that shows where they are going. Use `portal.go()`. Pass it `stayed` and let them go on when it's called: the door didn't open (a browser that takes doors itself said no, or never answered), so stop waiting, put them a step back out of your doorway (`stepOutOfDoor` from `nswp-sdk/three`) and say so (`DOOR_STAYED.words`). A door that stays dead for the rest of a visit is the worse failure. A link pressed in the room's chat is a door someone else chose: give `controls.chat.onFollow(url => portal.go({ url }, { ask: true, ... }))` so the visitor's Airlock shows its card; until you do, links in chat are only words.
- **Never ask for a password, a key or a sign-in.** A world never shows a sign-in and never holds a key.
- **In one deliberate action each,** a visitor can always: go home, when they arrived with somewhere to return to (`portal.home()`); see the address of the world they are in; leave VR, if there is a VR mode; and know whether others can see or hear them, and stop it, if there are shared rooms.
- **Serve the latest.** The host sends the page and its scripts with `Cache-Control: no-cache`. `check` says which is being sent. Never clear a visitor's storage to make an update take.
- **The visitor's own controls** come up with the gesture that is theirs in every world (the key left of 1, or two fingers held still). Use it for nothing else.

The full list of eleven is "The agreement: required" in `docs/integrating.md` in the NSWP repository. A Three.js site can mount the kit's own controls (`createControls`, `mountHud`, `createConsole`), which draw the visitor's things for it: "Using it" in `docs/controls-kit.md`. This cut does not teach that.

## Another engine

A site whose engine exports to a web page uses one script from the NSWP repository, `engines/nswp-engine.js`. It puts `NSWP` on the page. Every function takes text and returns text or a yes or no.

- `NSWP.start(options)`: call once. `options` is JSON; `airlock` names the Airlock for a visitor who arrived without one, and `main` (`{ "title", "url" }`, on that Airlock's site) the main place offered to them.
- `NSWP.arrival()`: how they arrived, as JSON. `NSWP.go(destination, state)`: through a door. `NSWP.home(state)`: to their own start.
- `NSWP.menu(options)`: call once. Puts the kit's menu over the canvas and starts the sounds. `NSWP.events()`: what the visitor did in the menu, asked every frame.
- `NSWP.doorGlow(entry)`: a door's light in its far world's colour, from that world's soft picture as your own site serves it. The engine is told only the colour, in a `glow` event. In Godot, set an `NswpGate`'s `picture_url` and `picture_sha256`.
- `NSWP.KIT` is the kit's version: put it in the manifest as `"kit"`.

This skill names the calls only. Their arguments and events are in `docs/other-engines.md` in the NSWP repository. Read that file from a checkout before you write engine code, and do not guess a call that is not there.

What the sources say is and is not done:

- **Godot 4:** there is an addon (`engines/godot/addons/nswp/`) with `Nswp`, `NswpGate`, `NswpVisitor`, `NswpPortal`, `NswpItems` and `NswpPeople` (other people, drawn as the Docent: copy all of the addon's `web/` beside the export, as its README says, so the Docent's files come from the site itself). It was run exported for the Web, in Chrome on a flat screen, with a mouse and keyboard. Not tried: a real phone, Firefox, Safari, a real headset.
- **Unity, Unreal, others:** not done.
