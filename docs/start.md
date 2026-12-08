# Start here: making a world for the spatial web

This page is for someone, or some agent, who has never seen any of this. It
says what a world is, how to make one, how it gets found, and where to read
next. It is plain Markdown on purpose: fetch it and follow it.

Every command below was run as written, in a fresh copy of the template, on
2026-11-21, and then a fresh agent with nothing but this page made a world
from it. Where a step sends something to the outside world, it says so
before you reach it.

## What a world is

A **world** is a website: a 3D place in a page, on an https address you
control, that works in an ordinary browser and in a VR headset. A **door**
is a link from one world to another. Nobody runs the network: a world says
who it is with signed [Nostr](https://github.com/nostr-protocol/nips) notes,
and anyone's client (BitPortal is one) can show a door to it.

Three things make an ordinary 3D site a world:

1. **It says whose it is**, in a file at `/.well-known/nswp.json` on its own
   site, naming the key allowed to announce it.
2. **It is announced**: a signed note, kind 37300, published to Nostr relays,
   saying its name, its address and what it offers.
3. **It welcomes travellers**: it reads how a visitor arrived, sends them on
   through their own Airlock (the page that shows where a door really leads),
   and offers the way home.

A world can be anything: a game, an app, a gallery, a place to meet.

## Three ways in

| You have | Start from | Then read |
|---|---|---|
| Nothing yet, and you like JavaScript | **The world template** (Three.js): everything above is done, you change a scene | Its [README](https://github.com/PR0M3TH3AN/nswp-world-template#readme) and [RULES.md](https://github.com/PR0M3TH3AN/nswp-world-template/blob/main/RULES.md) |
| A Godot 4 project | **The Godot addon**: `engines/godot/addons/nswp/` in the protocol's repository, [Nostr-Spatial-Web-Protocol--NSWP-](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-) | [docs/other-engines.md, "Godot"](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/other-engines.md#godot) |
| A site already, in any engine | **The protocol**, and the engine script `engines/nswp-engine.js` in the same repository | [docs/add-your-site.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/add-your-site.md), then [docs/other-engines.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/other-engines.md) |

The rest of this page walks the first way, because it is the shortest. The
other two reach the same three things by other routes. The Godot addon's
steps are in its own document; they need Godot 4 and were not run for this
page.

## The template, step by step

You need [Node.js](https://nodejs.org) 22 or newer and git.

### 1. Copy it and run it

```bash
git clone https://github.com/PR0M3TH3AN/nswp-world-template my-world
```

```bash
cd my-world
```

```bash
npm install
```

```bash
npm run dev
```

It prints an address, such as `http://127.0.0.1:5173/`, and keeps running
until you stop it with Ctrl+C. Open the address: drag to look around, walk
with W, A, S, D, click a door to go through it. Add `?xr=emulate` to try it
with a pretend headset.

**An agent:** start it in the background with its output going to a file,
and read the address from the file (piped through `tail`, the address is lost
when the server is stopped). For example, this runs it for a minute and stops
by itself:

```bash
timeout 60 npm run dev > dev.log 2>&1 &
```

Without a browser you can only see that the address answers; `npm run check`
(below) is what says the world builds.

What you see deployed with no changes at all:
<https://starter.bitblocks.network/>.

### 2. Choose where it will live

Choose the host and the address before anything else: the address goes into
the world's picture and its signed notes, and changing it later means taking
the picture and signing again.

**A world needs an address of its own**, a whole https site such as
`https://my-world.pages.dev/`. A free subdomain from a host will do. On a path
under someone else's address (`https://name.github.io/my-world/`) its site
can't serve its own `/.well-known/nswp.json`, so it can't be verified, and a
client that shows only verified worlds never shows it.

| Host | Works as it is |
|---|---|
| Cloudflare Pages, Netlify, Vercel | Yes. Each reads the header files the build writes (`dist/_headers`, `dist/vercel.json`). |
| GitHub Pages | Only at an address of its own: the site of a repository named `<owner>.github.io`, or any Pages site on a custom domain. A project site at `<owner>.github.io/<repo>/` is a path, and can't be verified. Published from a branch, it needs the empty `.nojekyll` the build writes, or `/.well-known/` isn't served; published by GitHub Actions, the upload step needs `include-hidden-files: true`. It reads neither header file, so the page goes without its content rules and an item's own code can't start there: items are only shapes. |

You don't need to upload anything yet: only to know the address. Until the
world is online, `npm run check` says the address doesn't answer yet, which is
expected.

### 3. Make it yours

Three places hold everything that is yours. The page rebuilds as you save.

| File | What it is |
|---|---|
| `home.json` | The room you start with: colours, furniture, doors. No code |
| `src/scene.ts` and `src/scenes/` | The scene itself, in Three.js |
| `world.json` | The facts about your world |

In `world.json`, set `url` to the address you chose in step 2, `d`
to a short name of your own (lower case, no spaces), and `title` to its name.
What each kind of thing in `home.json` takes, and how a door names where it
leads, is in the template's README,
["The home"](https://github.com/PR0M3TH3AN/nswp-world-template#the-home-homejson).
Edit the files by hand: a tool that rewrites them whole changes every line.

Then check it:

```bash
npm run check
```

It ends with `All checks passed.` when the world builds and its files agree.

### 4. Make its key

```bash
npm run keygen
```

This makes the key that proves the world is yours, and saves it **outside**
the folder (it says where). Back it up: it can't be recovered, and whoever
holds it can speak for the world.

**It is named after `d`:** `~/.config/nswp/<d>.key`. So set `d` (step 3) for
good before you make it. To keep it somewhere else, set `NSWP_KEY_FILE` to a
path outside every repository, and set it again for every command that
signs: `npm run keygen`, `npm run sign` and `npm run sign-item`.

**The key file is a secret.** It never goes in a repository, in the world's
folder, in a message or in a log.

**An agent** may run `keygen`, `sign` and `sign-item` when its person asked
for the world or an item to be made ready: none of them sends anything. It
always stops and asks before `npm run announce -- --yes` and `publish`,
saying what will be sent and where. The template's `RULES.md` and the kit's
plugin say the same.

### 5. Take its picture, sign it, build it

A door that leads to a world shows a 360° picture of it, and a world must
have one. This opens the built world on this machine in Google Chrome and
photographs it, so it needs Google Chrome itself installed (it asks for
Chrome by name; Chromium alone won't do), and stops with a plain message if it
can't start it:

```bash
npm run preview
```

```bash
npm run sign
```

```bash
npm run check
```

`sign` writes the signed announcement into `signed/`. `check` builds the
site into `dist/` and checks it; when the tools say "Next: npm run build",
`npm run check` does that build too, so either is fine.

`previews/` and `signed/` are part of your world: keep them with it. If the
world is in a repository, this is a good moment to commit, with them in it.
The key never goes with them.

### 6. Put it online

`dist/` is a folder of plain files: upload it to the host you chose in step 2,
at the address in `url`. How you upload is each host's own, and putting a site
online is yours to decide, so this page gives no command for it. It must send
`Access-Control-Allow-Origin: *` for `/.well-known/nswp.json`; the build
writes `dist/vercel.json` and `dist/_headers` for Vercel, Netlify and
Cloudflare Pages, and the template's README says what to do elsewhere.

Then check the live site. This only reads: it fetches from the world's own
site and from the relays, and publishes nothing:

```bash
npm run check:live -- https://your-world.example/
```

It ends with `Verified world.` when the site's own file vouches for the key
that announced it. Before the site is up, it ends with `Problems found.` and
says which. Once it is up and before it is announced, it ends with
`Reachable, but not verified.`, since nothing has announced it yet. Both are
expected, not mistakes. Try it on the starter world to see what good looks
like: `npm run check:live -- https://starter.bitblocks.network/`.

### 7. Announce it

This is how lobbies and other worlds find it.

```bash
npm run announce
```

On its own, `announce` **sends nothing**: it shows the world, the key and the
relays it would send to, and stops. Sending is a separate, deliberate step,
`npm run announce -- --yes`, which **publishes to public relays, for good**:
a published note can be replaced by a newer one, never taken back. Nothing in
`announce` checks that the world is online, so be sure first: `check:live`
on its address ends with `Reachable, but not verified.` once it is up. It
says `Verified world.` only after the first announcement. An agent asks its
person before running it, saying what will be sent and where.

A good run prints one line for each note and each relay, the world and its
home on each:

```
  ✔ world → wss://nos.lol
  ✔ layout → wss://nos.lol
  ✘ world → wss://relay.example (blocked: …)
```

A relay that refuses is ordinary: some take no notes from a key they don't
know yet. `announce` succeeds when any relay took them, and what counts is
that `npm run check:live` on your address then says `Verified world.`

After changing `world.json` or `home.json`: sign, check, upload, announce
again.

### 8. See your door

This link checks your one world, whatever the limits (in "How your world is found in Cyberspace", below):

```
https://portal.bitblocks.network/go/#to=<naddr1…>
```

`<naddr1…>` is the address of your world's announcement (kind 37300), which
`npm run check:live` prints under `Verified world.`. You can have it before
announcing too, from the signed note itself (it reads the file and sends nothing):
`node vendor/nswp/nswp-cli.js address signed/world.event.json`. `#to=<your address, URL-encoded>`
works too, or both, as `#to=<naddr1…>&url=<your address, URL-encoded>`. It
looks the announcement up, checks your site's manifest and BitPortal's
operators' lists, shows your world's card and offers Continue. A blocked world
gets "This door is blocked", and while the lists are still being read it waits
and asks again by itself.

Then see it as a visitor would, in Cyberspace:

- the Search arm, straight ahead past the box: with nothing typed, the
  visitor's own worlds, then strangers' worlds, newest first;
- the Feed arm, to the right ("From someone you don't follow");
- doors stand as one walks down the hall, twelve at a time.

The quickest check is to type your world's domain into the search box: it
matches title, summary, description, host name, hashtags and languages.

## How your world is found in Cyberspace

Cyberspace is BitPortal's place for finding worlds
(`https://portal.bitblocks.network/walk/cyberspace/`). **A world gets a door
there without asking anyone** when all of this holds:

- its own site vouches: `/.well-known/nswp.json` names its key and its `d`,
  and doesn't say `"listing": "deny"`;
- BitPortal's operators' block lists, of worlds and of people, have been read
  and name neither the world nor its maker;
- it isn't for adults (an adult `audience`, or a content warning with no
  audience, keeps it out);
- it is within the limits below.

A site's vouch, once checked, is kept on a visitor's device for a day. In the
lobby (`/doors/`), strangers' worlds show only after the visitor presses
"Check their sites".

**A world found only through doors.** `"discovery": "doors"` in the world's
announcement input (`nswp sign-world`; under `"world"` in a template's
`world.json`) keeps it out of search, feeds, Cyberspace's halls, starter sets,
shops and lists by any other key. A door that names it, in any world, still
leads there, and so do lists by its own key, a visitor's Saved Doors and
history, and its exact address: a long campaign's first chapter is found, and
each later one through the door the chapter before puts up. `nswp check` says
which a world is. It is your wish, which compliant clients keep, not secrecy:
the announcement is public, and a world that must keep people out is by
invitation.

**The limits, so silence isn't taken for failure.** They are today's and may
change; BitPortal's [README](https://github.com/PR0M3TH3AN/bitportal#readme) has them. The pool is the newest 500
world announcements. Of worlds no list names: at most 3 a key and 60 in all,
newest first. Sites are asked 12 at a time (a page of the hall) and at most 48
in one visit. So an announced, verified world can be missing when its key has
three newer unlisted worlds, when sixty newer strangers' worlds are ahead of
it, when 500 newer announcements have pushed it out, or when a visit's 48
checks are spent before its page comes near (then it shows on a later visit).

**"Ask for a door"** (the form on `/doors/`, a public GitHub issue) asks to be
put on BitPortal's own list. It isn't needed to be shown.

## How a world is checked

A client never takes a world's word alone. It reads the announcement from
relays, then fetches `/.well-known/nswp.json` from the world's own address,
and calls the world **verified** only if that file names the key that signed
the announcement, for that world. A door shows the real address, in full,
and the visitor's Airlock shows it again before they cross. What a world says
it offers (voice, saves, items and the rest) is its own claim, lit on its
door only where its announcement says so.

## Where each next thing is written

An agent can also load the kit's own skills: `plugins/bitportal-kit/` in the
protocol's repository, a plugin in the [agent plugins](https://agent-plugins.org/)
format. Each skill is a plain `SKILL.md`, so an agent with no plugin loader
reads them as files.

| To know | Read |
|---|---|
| The protocol, part by part | [protocol/README.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/protocol/README.md) |
| What every world owes a visitor | [protocol/09-what-a-world-owes.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/protocol/09-what-a-world-owes.md) |
| What is required, what comes ready-made, what you may replace | [docs/integrating.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/integrating.md) |
| The menu and controls every world shares | [docs/controls-kit.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/controls-kit.md) |
| A world played the same in a headset, at a desk and on a phone | [docs/controls-in-every-mode.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/controls-in-every-mode.md) |
| Making an item visitors carry from world to world | [docs/making-an-item.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/making-an-item.md) |
| A game with the items visitors carry | [docs/a-game-with-items.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/a-game-with-items.md) |
| Running worlds on your own machine, phone and headset | [docs/local-server.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/local-server.md) |
| Keeping a world up to date with the kit | [docs/keeping-up.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/docs/keeping-up.md) |
| Why it is built this way | [spec.md](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/blob/main/spec.md) |

Every link above is also readable as plain text: replace
`github.com/<owner>/<repo>/blob/main/` with
`raw.githubusercontent.com/<owner>/<repo>/main/`.
