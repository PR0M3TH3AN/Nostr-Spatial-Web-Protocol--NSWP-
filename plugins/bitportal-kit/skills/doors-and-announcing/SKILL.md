---
name: doors-and-announcing
description: Use when adding a door (a portal) from a world to another place, or when a world is ready to be signed, put online, announced or listed. Every signing and publishing step here is the human's; this skill says where to stop and which command to hand them.
---

# Doors, and announcing a world

Where this skill and the world's `RULES.md` or `AGENTS.md` differ, those files win, `RULES.md` first.

## Doors out of a world

Anything that takes a visitor to another site is a portal. A portal sends them through their own Airlock, which shows the real address and waits for them to agree. Never navigate away yourself, and never hide the second line of a portal's sign: it is the address.

**In `home.json`,** a door is an item:

```json
{"type": "portal", "position": [-3.4, 0, -5], "rotation": 20, "args": ["37300:<key>:<name>"]}
```

- The first value in `args` is an https address, or a world's Nostr coordinate (`37300:<key>:<name>`). An optional second value is the sign's text.
- `position` is the middle of the doorway's threshold. Leave 2 m between doorways.

**In a scene,** use the context:

```ts
ctx.addPortal({ url: "https://another-world.example/" }, { label: "Next door", position: [0, 0, -6] });
ctx.addPortal({ coordinate: "37300:<key>:<name>" }, { label: "Further on", position: [3, 0, -6], rotation: -20 });
```

The options are `label`, `position` (where the doorway stands on the floor), `rotation` in degrees and `color`.

The plumbing does the rest: the sign, clicking, pointing in VR and walking through. A portal works whenever it is visible.

**To find a world's coordinate,** this lists every world announced on the relays, newest first, with its coordinate. It reads from relays and publishes nothing:

```sh
node vendor/nswp/nswp-cli.js worlds
```

### What a door shows

A doorway shows a 360° picture of the world it leads to. The picture is shipped from this site, never loaded from the other world while a visitor is here. Fetch it with:

```sh
npm run doors
```

For a portal your own code adds, name it:

```sh
npm run doors -- 37300:<key>:<name>
```

What it does: asks the relays in `world.json` for each door's announcement, fetches the picture that world announced, checks it against the announced hash, and keeps it in `doors/` with `doors/index.json`. It reads from the network. It signs nothing and publishes nothing.

It contacts the relays and each linked world's own server from this machine, so those servers see this machine's address. Tell the owner which worlds it will fetch from before the first run.

- Never edit `doors/` by hand.
- A door given as a plain https address has no picture to fetch.
- A world that announced no picture keeps a field of light in its doorway. That is not a fault.
- `npm run check` says, with a `!`, when a door in `home.json` has no picture.
- A door to the visitor's main place (the place their client names first in the Travel tab, such as Cyberspace) is drawn by the kit as its own door: taller, warm neon, hyperspace inside. Nothing to set. It keeps its own light, not its picture's.
- **That door is there without placing it** (from the kit release after this one): where the visitor's client names a main place and none of the world's doors leads there, the kit stands one near where they arrive, in sight, on clear floor with nothing standing or hanging in front of it (`mainDoorSpot`; with no clear spot, on the least blocked, and the console warns once: leave clear floor in sight of the arrival), and it goes as the Travel tab's first row does. In a template world it comes with the template release after that kit release. Don't place one by hand for Cyberspace. A world that truly wants none says `mainDoor: false` (ask the owner first: it is the way every visitor finds their way back). In Godot, `NswpVisitor` does the same (`main_door`). Make whatever stands on your floor a solid (`kit.solid(addPlinth(…).footprint)`, and the same for lamps, tables, plants and your own pieces): the kit never stands that door behind a solid, and visitors can't walk through it either.
- Each door's light is its picture's colour once the picture has come. `doorGlow` set to `"accent"` in `world.json` lights every door in the home's own colour instead. It is the owner's choice.

## Announcing a world made from the template

Do these in order. Steps marked **HUMAN** are the owner's: stop, say so, and give them the command.

1. **HUMAN, then you: the host and its address, first.** Ask the owner where the world will live before anything else: the address goes into the picture and the signed notes. It must be a whole https site of its own (a free subdomain will do); on a path under a shared address it can't be verified.
   - Cloudflare Pages, Netlify and Vercel work as they are: each reads the header files the build writes.
   - GitHub Pages works only as the site of a repository named `<owner>.github.io`, or on a custom domain, never as a project site at `<owner>.github.io/<repo>/`. From a branch it needs the empty `.nojekyll` the build writes; with GitHub Actions the upload step needs `include-hidden-files: true`, or `/.well-known/` isn't served. It reads neither header file, so the page goes without its content rules and items are only shapes there.

   Then set `url` to that address, and `d` and `title`, in `world.json` (see `start-a-world`). Set `d` before step 2. Until the world is online, `npm run check` says the address doesn't answer yet.
2. **You, when the owner asked for the world to be made ready (else ask them): make the key.** It sends nothing. It is saved outside the folder, named after `d` (`~/.config/nswp/<d>.key`), so `d` is final first; to keep it elsewhere, `NSWP_KEY_FILE` names its path, set again for every command that signs.
   ```sh
   npm run keygen
   ```
   Do not look for the key file, read it or print it. Tell the owner where it is and to back it up: it cannot be recovered, and whoever holds it can speak for the world.
3. **You: take the world's picture.** A world must have one. It needs Google Chrome installed, and it stops while `url` is still the placeholder.
   ```sh
   npm run preview
   ```
   It writes the picture into `previews/` and rewrites `world.json` to name it. List anything about one visitor in the scene's `hideFromPreview`, so it stays out.

   Those files are what a world's details panel shows (`createDetailsPanel` from `nswp-sdk/three`, docs/world-details.md): fetched only when a visitor opens it, and shown only once each file's hash matches.

   Optional, when the owner has a logo or pictures and clips for the world's store page: for each file, `nswp world-file <file> --host <the world's address>/media/ [--logo] [--alt "what it shows"] [--size WxH for a clip] --files media/`, and put what it prints into `world.json` as `logo` (2D), `logoModel` (3D, a glb) or one of `media` (at most 12, in the order shown). Every picture needs its `alt`. Ceilings: a 2D logo 1024 × 512 and 256 KB, a 3D logo 1 MB, a picture 1920 × 1080 and 1 MB, a clip 1080p and 30 MB (NSWP-01, "Its logo, pictures and clips").
4. **You, when the owner asked for the world to be made ready (else ask them): sign.** It sends nothing.
   ```sh
   npm run sign
   ```
   It writes `signed/world.event.json` and `signed/layout.event.json`. It will not sign with the placeholder address or without the picture.
5. **You: build and check.**
   ```sh
   npm run check
   ```
   On a signed world it also checks that the manifest vouches for the announcement. `previews/` and `signed/` are part of the world: keep them with it. The key never goes with them.
6. **HUMAN: put it online.** `dist/` is a folder of plain files, for the host chosen in step 1, at the address in `url`. There is no command for this: how to upload is each host's own. Do not deploy or upload `dist/` yourself.
   The host must send `Access-Control-Allow-Origin: *` for `/.well-known/nswp.json`, `/previews/` and `/pictures/`. The build writes `dist/vercel.json` (Vercel) and `dist/_headers` (Netlify, Cloudflare Pages).
   On Vercel, the human sends it only the built site, so Vercel builds nothing and bills no build minutes: `cd dist && vercel link && vercel build --prod && vercel deploy --prebuilt --prod`, with the project's Framework Preset "Other" and no build or install command (the template's README, "Hosting notes").
7. **You: check the live site.** This only reads.
   ```sh
   npm run check:live -- https://your-world.example/
   ```
   Before the world is announced, a site that is up shows `Entry URL responds`, `Valid manifest` and `Access-Control-Allow-Origin: *`, and ends with `Reachable, but not verified.` It ends with `Problems found.` when the site is unreachable, its manifest is invalid, or that header is missing.
8. **You: show what would be sent.** This sends nothing.
   ```sh
   npm run announce
   ```
9. **HUMAN: publish.** Tell the owner what will be sent and to which relays (step 8 prints both). It publishes to public relays, for good. Nothing in it checks that the world is online, so step 7 comes first.
   ```sh
   npm run announce -- --yes
   ```
10. **You:** run step 7 again. It ends with `Verified world.` when the site's own file vouches for the key that announced it.

After any later change to `world.json` or `home.json`: sign, check, upload and announce again. That includes its rule for items and its own lists of items (`items_only`, `items_refused`, from the kit release after 0.114.0), which the announcement carries so that a door says "Only some items here" before anyone goes in. After a new picture too, because the picture's hash is part of the announcement.

## Moving a world to a new address

A browser keeps what a world stores by its address, so at a new address a returning visitor would start with nothing. The template carries it over once, in the visitor's own browser.

1. **HUMAN: the new address, and keeping the old one.** The owner chooses the new address, and the host must keep serving the same `dist/` at the old address too. The old address must not redirect at the host: the hand-over runs in the old address's own page. Do not change the host's settings yourself.
2. **You:** set `url` in `world.json` to the new address, and set `moved` to the old one: its `from` is a list of the old addresses, each an https site. Then build and check.
3. **You, then HUMAN:** sign and announce again (steps 5 to 10 above), because the announcement carries the address.

What a visitor sees:
- The first time they open the old address, three quick blank loads, then the world at the new address with their settings, saves and the world's own things.
- After that, the old address only sends them on, with the rest of the address kept.
- Their own music and pictures stay with the old address: the new one says so once, and they choose them again.

## Getting listed

- A lobby's curator can list any site, with their own description, without the site doing anything. The door says who listed it.
- There is no message for asking in the protocol, and no queue. Announcing a world is the request: it puts the world where every curator can read it. BitPortal's lobby also has "Ask for a door", a public GitHub issue to be put on its own list; a world doesn't need it to be shown.
- A rating gets a world treated properly. It does not get it listed.
- **Found in Cyberspace (BitPortal), with nobody asked,** when: its own site vouches (the manifest names its key and `d`, with no `"listing": "deny"`); BitPortal's operators' block lists of worlds and people have been read and name neither the world nor its maker; it isn't for adults (an adult audience, or a content warning with no audience, keeps it out); and it is within BitPortal's limits (today: the newest 500 announcements, at most 3 unlisted worlds a key and 60 in all, sites asked 12 a page and 48 a visit; BitPortal's [README](https://github.com/PR0M3TH3AN/bitportal#readme) has them, and they may change). So an announced, verified world can be missing for a while: that is the limits, not a fault.
- **To see the door,** tell the owner to open `https://portal.bitblocks.network/go/#to=<naddr1…>` (the naddr `npm run check:live` prints under `Verified world.`). It checks the one world whatever the limits, shows its card and offers Continue. Or type the world's domain into Cyberspace's search box.
- Never set `audience` to `kids` or `general` to get a world listed. It is the owner's word, and it must be true.
- **Found only through doors:** `"discovery": "doors"` under `world` in `world.json` (from the kit release that carries it) keeps the world out of search, feeds, Cyberspace's halls, starter sets, shops and lists by other keys; a door naming it, a list by its own key, a visitor's Saved Doors and history, and its exact address still reach it. For a campaign over several sites: the first chapter is found everywhere, each later one only through the door before. It is the owner's to set, and it is their wish, which compliant clients keep, not secrecy: the announcement is public. A world that must keep people out is by invitation. Sign, check and announce again after changing it; `npm run check:live` says which it is.

## A list of worlds

A list is a signed note too (kind 30004), and anyone can publish one. You may write its input file:

```json
{ "d": "my-favourites", "title": "Quiet places", "description": "Worlds worth sitting down in.", "worlds": ["37300:<pubkey>:grove"] }
```

Each world is a coordinate or an `naddr`, in the order the curator wants them shown.

**HUMAN: sign and publish the list.** The owner fills in their own key file's path.

```sh
node vendor/nswp/nswp-cli.js sign-list my-list.json --key-file <path> --out my-list.event.json
```

```sh
node vendor/nswp/nswp-cli.js publish my-list.event.json
```

Signing prints the `naddr` people follow the list by. Publishing again under the same `d` replaces the list.

You may check a signed file. This reads the file and nothing else:

```sh
node vendor/nswp/nswp-cli.js validate my-list.event.json
```

For a curator, this prints every announced world a list does not have yet, and whether each site vouches for it. A world found only through doors is left out, and counted: its maker asked not to be on other people's lists.

```sh
node vendor/nswp/nswp-cli.js worlds --verify --not-on my-list.event.json
```

## Not in this skill

- `sign-world-list` (a world owner's list of who is kept out or let in). Such a list counts only where the world's manifest names the signing key in `keepers`, and the template's build writes no `keepers`. This cut does not cover it.
- `make-item` and `sign-item`: see `make-an-item`.
- A site that was not made from the template: see `add-the-kit-to-an-existing-site`.
