---
name: check-in-every-mode
description: Use before calling a world done, or when asked how it behaves on a phone, at a desk or in a VR headset. Covers the local server, what an agent can check by itself, and the lists to hand a person holding a real device.
---

# Check a world in every mode

**Games** follow the game interface standard in NSWP `docs/world-owned-interface.md`. Direct and door visits share one UI and sign-in service. The desk summons and two-finger hold open game pause first. Only the Arch opens visitor UI. Restore the game on dismissal. Generic console examples below describe the default renderer. Report adapter gaps explicitly.

A visitor can be at a desk, on a phone's touch screen, or in a headset. A world must work in all three. Where this skill and the world's `RULES.md` or `AGENTS.md` differ, those files win, `RULES.md` first.

Be exact about what you checked and how. An emulated headset is not a headset. If nobody has seen the result on a real device, say so plainly.

## What you can check yourself

**1. The rules and the build.**

```sh
npm run check
```

**2. A picture, without a browser.** It needs Google Chrome installed.

```sh
npm run look -- --around
```

`npm run look -- --hold <name>` takes it with an item `npm run try-item` is trying in hand (see `make-an-item`).

**3. The page, in a browser on this machine.**

```sh
npm run dev
```

Open the address it prints, such as `http://127.0.0.1:5173/`. Add `?xr=emulate` for an emulated Meta Quest 3.

**4. By script.** The page exposes `window.__nswpTest`:

- `state.ready` turns true when the scene is up.
- `portals()` lists the portals. `goThrough(i)` uses one.
- `teleport(x, z)` moves the visitor. `face(degrees)` turns them. `where()` says where they are.
- `step(x, z)` steps towards a spot as pointing at the floor would.
- `controls.view()` lists everything a visitor can press. `controls.run("turn")` presses one by its id.
- `console.describe()` says what the headset console shows. `console.pressLabelled("View")` presses something on it by its words.
- `console.sheet.whereIs("Menu")` says where something on it is in the room, by the same words, for a pointed press: the arch ("Menu"), the world's tile by its name, or anything on the open menu. Find things by their words, never by a mesh's size: sizes change between releases.

These are listed under "How to work" in `RULES.md`.

**5. The live site,** once the owner has put it online. This only reads:

```sh
npm run check:live -- https://your-world.example/
```

**6. The draw budget.** At the arrival a world may draw 50 draw calls and 100,000 triangles for each eye, the kit's own menu and hands included. From an NSWP checkout, `npm run budget -- --dist=<your world>/dist` (after `npm run build`) or `--live=<its address>` measures it in a made-up Quest 3, facing four ways, and prints draws and triangles a frame and an eye. Over budget it fails with the ten biggest costs by draws: material, mesh and parents, objects, triangles, and `kit` against the kit's own. `--at=x,z --yaw=<degrees>` measures another spot. It says what is drawn, not how fast a real headset draws it. NSWP `docs/controls-kit.md`, "The draw budget", explains the table.

## At a desk

Check each of these in a browser on this machine:

- Casual, which a visitor gets: click where you want to stand, drag to look round. W, A, S, D walk.
- Intense, chosen in the menu: the mouse looks, W A S D walk, Shift runs, F or a click uses what is in the middle of the view, Escape brings up the menu. While it is on, the mouse pointer has no position. A scene that reacts to clicks must aim from the middle of the view.
- A click on a portal leaves for the Airlock.
- The visitor cannot walk into a wall or past an edge (`canStand`), nor through a bench or anything else made solid (`ctx.solid`), by the keys or a click on the floor beyond it.
- The key left of 1 summons the menu appropriate to the world, whatever the scene has done with the keys. Do not use that key for anything else.
- Keys 1 to 6 press the row at the bottom, unless the scene freed them.

## On a phone

Stepping is the only way to move for someone on a phone: pointing at the floor and selecting. Check, on a touch screen:

- A tap on the floor walks there.
- A drag looks round.
- A tap on a portal leaves for the Airlock.
- Two fingers held still bring the visitor's controls up.
- Everything a visitor needs works by pointing and selecting. Nothing needs a key.

## In a headset

A person wearing a headset has to do this. Hand the owner the list and the world's address, and ask for **yes**, **no**, or what happened instead, for each line. A "no" is the useful answer. They open the address in the headset's own browser. No account is needed.

For a world from the template:

| Do this | It should |
|---|---|
| Enter VR and point at the floor | Show a ring, and step there when you select |
| Try to step where the scene's `canStand` says no, such as into a wall | Refuse |
| Point at the floor beyond a bench made solid (`ctx.solid`) and select | Stop just short of the bench, never on it |
| Step close to a doorway and read its sign | Show the world's name and, under it, its address |
| Walk or step through a doorway | Leave for the Airlock |
| Open the console (raise the left wrist, or select the small Menu button low in front) | Show you already in the room under Room (Leave where Join was, the microphone off and one press away, and the Arrive unseen switch), and Turn around and Leave VR under View |
| With the console open, point both hands at two different rows, hands apart, then press with the left and then the right (a template world: from its catch-up after the kit release that adds `createLeadHand`) | Light one row only, always the one the pressing hand points at, never the other hand's |
| Open **Display** and choose another colour | Change the console's colour at once, and keep it on the next visit |
| As a guest, open You and press **Sign In using Phone** (next to it is **Create an account using Phone**) | First a line in VR says why ("Taking you out of VR to finish on your phone…") and stays a moment to be read; then VR is left and BitLogin's page for the phone opens by itself; once paired and closed, **Back into VR** takes you back signed in as your own account |
| In BitBrowser, signed out or as a guest, open You and press **Sign In** (not "using Phone") | BitLogin's own sign-in window opens over the world and VR goes on, the line "BitLogin is open, here in VR…"; signed in there, the window closes and you are where you stood, signed in |
| In BitBrowser, as a guest, open You and press **Create an account** (not "using Phone") | BitLogin's window opens over the world on securing this guest, VR goes on, the line "BitLogin's page is open, here in VR, to secure your account…"; once the account is made there, the window closes and you are where you stood, signed in as it, with everything the guest had |
| Open the world with `?lose-picture` in its address and Enter VR, then wait about 8 s | VR ends; the page shows the world's colour (never white), the words "Back into VR as soon as the world draws again.", then **Back into VR**; about 4 s later one press anywhere takes you back in |

Things to notice throughout:

- Anything too small or too far to read.
- Anything that needed more than two tries to select.
- Any moment the view moved without being asked.
- Any moment they did not know how to get back or get out. The headset's own home button must always work.
- Frame rate: did anything stutter when turning the head?

What the sources say has and has not been tried:

- The kit's headset checklist says of itself that nothing on it has been run on a real headset. What is marked tested was tested on a desktop, or in an emulated Meta Quest 3 driven by a script.
- The template's README says the same of the template, including controllers' sticks and grips and tracked hands.

So `?xr=emulate` is your nearest check, and it is not the real thing. Say which one you did.

## Other devices on the same network

The template's `npm run dev` answers on `127.0.0.1` only, over plain http. No other device can reach it.

From another device, plain `http://192.168...` is not a secure address. A browser withholds three things there: its cryptography, so nobody can sign in; the microphone; and a headset session.

The kit's own repository (Nostr-Spatial-Web-Protocol--NSWP-) has a server that gives each built site one https address on the network. It is run in a checkout of that repository:

```sh
npm run build && node scripts/serve-local.mjs --lan --https
```

**This is the owner's to run.** Its first run makes a certificate and its key on their machine, kept in `~/.config/nswp/dev-https/`, outside every repository. Do not run it, and do not read that folder.

What to tell the owner about it:

- For the owner's own world, it takes the world's built folder: `npm run serve:local -- --lan --https --site <path to the world's dist/>`, run in the kit's checkout, after `npm run build` in the world. Only that world is served, on port 4300, under its own build's content rules; a folder without them is refused. `--site` may be given for several worlds.
- Each device warns about the certificate the first time. The server prints the certificate's fingerprint. The person holding the device checks the one shown is the same, and accepts. That choice is theirs.
- After that the page is a secure one: signing in, the microphone and VR all work. Passkeys do not.
- A firewall must let each port through.
- Never use this certificate, or this server, for anything but their own network.
- Links between sites served there lead to the copies served there. A site that is not served locally still leads to the real one. What a door says and what an Airlock checks are still the real address.

If the owner has no checkout of the kit's repository, there is no such command yet: say so, and check on real devices once the owner has put the site online.

## Trying a world the way a lister would

The kit's repository also has a probe. It visits an address on a phone-sized touch screen, at a desk, and with a made-up headset, and says for each `works`, `fails`, or leaves it out when it could not be confirmed. It is run in a checkout of that repository, and needs Chrome:

```sh
node scripts/probe-world.mjs https://your-world.example/
```

It visits the address as any browser would, and sends nothing. "Could not be confirmed" is common and means only that.

## The agreement, by hand

One last check, in a browser: hide the menu, claim the keys, and press the key left of 1. Verify the expected menu and a reachable Arch. In games verify the game menu first, then activate the Arch. Then go through a door with the music turned down and see that it still is.
