---
name: write-a-scene
description: Use when changing what a world made from the template shows or does, by laying out the home in home.json or by writing a scene in src/scenes/. Covers the scene function, the plumbing you must not edit, the rules that must survive any change, and keeping it fast in a headset.
---

# Write a scene

This is a summary. The authority is `RULES.md` in the world's folder. Read the sections this skill names before you write code. Where the two differ, `RULES.md` wins.

## What you may touch

| Path | What you may do |
|---|---|
| `src/scene.ts`, `src/scenes/` | Change freely. Almost all work belongs here |
| `home.json` | Change freely. Often the whole task |
| `pictures/` | Add files the owner gives you |
| `world.json` | Change what the owner asks, and keep it true. `url` and `d` are the world's identity: see `start-a-world` |
| `src/index.html` | Keep `#stage`. Add no HTML buttons |
| `src/plumbing/` | Avoid. Change only if the task cannot be done otherwise, and say that you did |
| `scripts/` | Avoid |
| `vendor/` | Never edit. `npm run check` fails if it changes |
| `signed/`, `previews/`, `doors/`, `dist/` | Never edit by hand |

`src/main.ts` calls `startWorld()` from the plumbing first. Leave that as it is.

## Two ways to change a world

**1. Lay out the home, with no code.** The starting scene (`src/scenes/home.ts`) draws whatever `home.json` describes.

- `room.template` is `hall` or `open`. `room.color` is the ground's colour. `room.accent` is the colour of its light. The console takes `room.accent` too, and inside BitPortal (or any client that draws the menu over the world) the client's own bar and menu are drawn in it as well: pick an accent that reads on dark glass, though a client lightens one that doesn't.
- Each entry in `items` has a `type`, a `position` (`[x, y, z]` in metres), and optionally a `rotation` in degrees and `args`.
- Types: `portal`, `note`, `frame`, `bench`, `table`, `plinth`, `plant`, `lamp`. A `bench`, `table`, `plinth`, `plant` and `lamp` are solid by themselves, and a `bench` seats two.
- A `frame` names one file in `pictures/`. If there is no picture file yet, leave the frame out. Do not invent an address or a hash.

The room's measurements, the axes, and how each item sits are under "Laying out a home (`home.json`)" in `RULES.md`. Read it before you place anything on a wall.

**2. Write a scene.** A scene is one function in `src/scenes/`, chosen by the one line in `src/scene.ts`:

```ts
export { buildScene } from "./scenes/home.js";
```

Write your own file in `src/scenes/` and point that line at it. `src/scenes/game.ts` is a worked example of a scene that is not a home.

```ts
import * as THREE from "three";
import type { SceneContext, SceneHandle } from "../plumbing/types.js";

export async function buildScene(ctx: SceneContext): Promise<SceneHandle> {
  return {
    update(t, dt) {},                 // every frame; t and dt are in seconds
    canStand(x, z) { return true; },  // false inside walls and past edges
    hideFromPreview: [],              // objects about one visitor
  };
}
```

What `ctx` gives you (`src/plumbing/types.ts`):

- `ctx.scene`, `ctx.camera`, `ctx.renderer`: plain Three.js objects.
- `ctx.rig`: move this to move the visitor. Never move the camera itself.
- `ctx.layout` is `home.json`, parsed. `ctx.config` is `world.json`. `ctx.arrival` is how they arrived, or null.
- `ctx.addPortal()`, `ctx.usePortals()`: the only ways out. See `doors-and-announcing`.
- `ctx.controls`: everything a visitor can press. `ctx.sounds`: the world's sounds. `ctx.grabbable()`: something to pick up in a headset.
- `await ctx.ask({ title, maxLength })` (from the kit release after 0.172.0): words of the visitor's own, a name or a
  question. The kit's keyboard in a headset, a box on the page elsewhere. One line, trimmed, or `null` where they gave
  up, went through a door or took the headset off. Ask at their own press, one at a time, and never make an `<input>`
  of your own: nobody in a headset can see it.

The handle may also return `figureStyle` (how other people are drawn) and `stepping`. From the kit release after 0.115.0, other people are always the Docent: `figureStyle.palette` re-colours it, and `material` and `omit` (the old figure's) are ignored.

## Things a first scene gets wrong

Each of these is under "Writing a scene" in `RULES.md`. Read that section whole.

- **The plumbing adds nothing you can see.** No lights, no floor. A scene that adds neither is black. `createHome()` from `nswp-sdk/home` adds both.
- **Units and arrival.** Metres. Y is up. A visitor arrives at `main-entrance` in `world.json` (by default `[0, 0, 4]`) facing -Z, eyes about 1.6 m up. Put what they should see first at negative Z.
- **Light it more than seems necessary.** A headset's screen is dimmer than a monitor. Then look, with `npm run look`.
- **Walls and edges.** Return `canStand(x, z)`. Keep visitors 0.3 m back from every wall. Do not push the visitor back yourself.
- **Benches.** A kit bench is one line: `ctx.bench([x, 0, z], { facing, length, builder })`. It is drawn into your `builder` (call it before `builder.build`; without a builder it is a mesh of its own), solid, and a seat for one person every 0.6 m of its `length` (1.4 m left out, which seats two; 0.6 to 12 m). `says`, `onSit` and `onStand` are a seat's, below. Never draw a bench with `addBench` and then make it solid and a seat yourself: `ctx.bench` does all three.
- **Glowing walls.** Where the place ends, `ctx.glowWalls({ segments: [{ from: [x, z], to: [x, z] }], color, height, density, motes })` stands a wall of light rising from the floor and fading to nothing, with traces running along it (`runs` for a corridor's two sides). The plumbing keeps it in time and stands it still for a visitor with Motion off: never call its `update` yourself. It is light only, so nothing points at it, presses it or stands on it: make the edge solid with `ctx.solid` or `canStand` if people mustn't cross it. Never stand one in front of a door, a panel or a person. A hall of doors stands its own with `walls: true`.
- **A skinned model of your own** (a figure that moves its bones): call `shareSkeletons(model)` from `nswp-sdk/three` once, before it is first drawn. A model's pieces each get a skeleton of their own from three's loader, and each is worked out and sent to the graphics card every frame; shared, the same bones are sent once. Nothing drawn changes. The Docent already does it.
- **A ray target, collider or stand-in that never draws itself** (`material.visible = false`): wrap it in `skipWhileHidden(mesh)` from `nswp-sdk/three`. Three then passes over it each frame instead of testing and preparing it only to draw nothing; rays still find it, and it draws as before once its material is shown. The kit's own doors, offer tiles, labels and portal windows already do.
- **Still scenery of many separate objects: `keepStill(group)`, never round anything that moves on its own.** People, agents, NPCs, held things, animated models, doors that swing: a group holding any of them must not be kept still, or must call `moved()` after every move. Keep them outside it. For what never moves (a hall, a town, a forest of separate trees), `const hall = keepStill(group)` from `nswp-sdk/three` leaves it out of three's walk of the scene each frame while nothing about it changes (Cyberspace's 359-object hall: its walk 0.8 to 0.4 ms a frame at a phone's speed). Moving the group itself, or what it stands in, is fine, and anything added inside is placed by itself. A move inside without `moved()` is caught within a second, named on the console, and the group is walked every frame again. Nothing drawn changes.
- **Solid things and seats.** Make every table, plinth and model of your own that nobody should walk through solid: `ctx.solid(addTable(b, colour).footprint)` (a table, lamp, plant and plinth each hand back their `footprint`), or `ctx.solid({ at: [x, z], w, d, facing, height })` for your own, in metres, `facing` in degrees (0 toward +z, 90 toward +x). Every way of walking stops at its edge, a person's width off it, and a thrown thing flies over it above its `height`. `canStand` needs no line for it. Say a seat of your own with `ctx.seat({ at: [x, y, z], facing, height, w })`, and people can sit on it: a press on it, or "Sit down" on the bar near it, walks them there and seats them facing out, and everyone in the room sees them seated. "Stand up", or any walk, stands them. Give a seat its own words with `ctx.seat(seat, { says: "Sit in the front row" })`, and hear `onSit` and `onStand` there if something should happen then. Never seat or stand anyone yourself.
- **Stepping must keep working.** Pointing at the floor and selecting is the only way to move on a phone, and in a headset for everyone who moves in steps. The floor is the plane y = 0.
- **Add nothing to the moment of arriving or leaving.** No splash screen, no "click to start", no confirmation before a portal.
- **Everything works by pointing and selecting.** Never make a stick, a grip or a button the only way to do something a visitor needs. In VR listen for `select` only.
- **Buttons come from `ctx.controls`.** `ctx.controls.add({ id, section, label, icon, act })` appears on a flat screen and in a headset. HTML buttons cannot be reached in a headset.
- **Text a visitor must read belongs in the scene**: `textSprite()` from `nswp-sdk/three`. Every label the kit draws (`textSprite`, `speechSprite`, door signs, name cards) comes from one shared atlas: one draw for each page of labels, not one each. Nothing to do for it: place, hide, fade and dispose a label as any sprite. To change its words, `setLabelText(label, words)` draws it again in place. `{ atlas: false }` as the last argument gives a sprite of its own, as before, for a label that must be sorted on its own against something see-through beside it.
- **Sound goes through `ctx.sounds.play(cue)`.** No `<audio>` tags, no audio contexts of your own, nothing from another site. Sound of the world's own (a choir, an organ, a machine) is made in `ctx.audio.context` and connected to `ctx.audio.music` or `ctx.audio.effects`, never to the context's destination, so it is at the visitor's own volume and in the room's echo. Anything drawn to go with a sound of your own (a mouth, a hammer, a light on the beat) goes by the time it is heard, not scheduled: `ctx.audio.context.currentTime - heardLatency(ctx.audio.context)` (`heardLatency` from `nswp-sdk/music`: what the browser says, Bluetooth adding 150 to 250 ms, and the visitor's own "Sound comes late? Nudge" from the Sound tab on top). The kit's choir already does.
- **The words of what is sung**: for a performance of the world's own, `ctx.captions(singer)` shows its words on the visitor's screen and in a headset as they are sung (NSWP-18), following the visitor's own "Words of what is sung". Don't show the words another way where they turned it off.
- **A room that sounds like one**: `"acoustics": { "reverb": { "decay": 4.5 } }` in `world.json` (a hall 2, stone 4 to 6 seconds); `ctx.acoustics(…)` changes it as the visitor walks; `ctx.holdMusicBack(reason)` steps the place's music back for a performance and returns how to bring it up. "Room echo" is the visitor's to turn off.
- **A world that performs** (a choir, an organ, from a work of the Thesaurus Musicae Sacrae): bring each work in with `nswp music add <work>`, then name music in `world.json`, at its top level: `"music": ["<work>"]`, and `"webassembly": true` beside it (the engine is WebAssembly). The build then serves the kit's engine at `/music/kit/` and each work named beside it, checked against its pins; a world that names no music serves none. Each part is made on the visitor's device by the kit's `nswp-sdk/music` (NSWP-18), which takes minutes; so run `nswp music make <work>` once to serve each part made (into `music/<work>/parts/`, each pinned by its hash, and in pieces, so each plays from its opening while the rest comes): visitors then hear the choir's own voices within seconds, and `nswp music check` says when to make them again. Hand the parts to the choir itself (`makeSingerParts(from, choir)` or `makeParts(from, choir)`): it holds each as it came and decodes a few seconds at a time, so a long work never fills a phone's memory; a function of samples holds every part whole. When a scene is left for good, `choir.forget()` (or `dispose()`) lets every part go. To stop a work's fetching when its choir is let go, pass `makeSingerParts` (or `makeParts`, for a work with players) a fourth argument `{ signal }` (an `AbortController`'s) and abort it: nothing more is fetched, made or handed on, the players' parts included, and the call rejects with the signal's reason (catch it). Ask for each work's list of parts when you fetch its performance, `askServedList("/music/<work>/")`, and pass it as `servedList` to `makeSingerParts` or `makeParts`: its first parts are then asked for as soon as it is picked, not after the performance and then the list. For a programme, ask for the next work's parts `leadFor(servedBytes(nextList, "singer"), rate, 60)` seconds before the one playing ends, `rate` being the `fetchedBytes` that `makeSingerParts`' progress says over the seconds since you called it: a slow link then gets them in time. In a room, start each work kept to the room's timeline, `choir.start(ctx.audio.context, ctx.audio.music, from, { keep: () => (Date.now() - startedWall) / 1000 })`: a page whose sound stalls is moved back to where everyone else is, not left behind to the work's end. For a programme, build one choir with every work's cast (`waiting`) and change works with `choir.perform(work)`: the same figures sing each, its parts let go, so hand it the new work's and `start` it again. `nswp music check` refuses a work with a singer of no notes or no words (`"rests": true` for one that rests it all), and holds each served work to the first one's cast (`world.json`'s `"music"`, first named), as a choir built from the first work alone is, and refuses one it has no place for; a world built with every work's cast says `"musicCast": "every"` beside `"music"`, and one that sings the choir alone (its instruments left out) says `"musicCast": "singers"`, holding only the singing parts to the first work's. A choir hidden (`choir.group.visible = false`) costs nothing a frame. Parts made before pieces get them with `nswp music make <work> --pieces`, without making them again. The kit plays the choir and its band at its own levels (each singer lower the more singers there are, each player's part measured and brought up beside them), so they are heard together over the place's other sounds; set one part's own level in dB on top with the stage's `levels` (`{ "organ": -3 }`) or `choir.setPartLevel(part, dB)`, never by making a part again.
- **Music from Wavlake** is the kit's own, not the scene's: a "Wavlake" tab beside Sound where the visitor searches Wavlake's catalog and plays it through their own music (`addWavlakeControls(controls, sounds)`, docs/controls-kit.md, "Music from Wavlake"). It needs `https://stream.wavlake.com` in the page's `media-src`; a world that leaves it out doesn't call it. Never play Wavlake's songs from a scene of your own.
- **A jukebox** (`Jukebox` from `nswp-sdk/music`, NSWP-18, "A jukebox"): everyone in the room hears one programme of the works the world serves and may ask for what plays next. Its channel is `ctx.jukeboxChannel()`: the same object for as long as it is the same room, null out of one (the visitor is their own host). Ask it each frame and give it to `juke.setChannel(channel)` only when it is a different object (that listens to the room afresh). It carries only the jukebox's words: never make a channel of your own over the room. Everyone goes by the host's clock, read over the room (a member whose clock is off still hears the work with everyone); to keep a performer with the room, forward the `keep` each `begin` is handed: `begin: (work, from, keep) => choir.start(ctx, out, from, { keep })` (it is `juke.position(work)`, by the room's clock; leave it out and the performer plays by its own audio clock alone). Its board (`jukeboxBoard(juke, { readFrom })`) lists what was asked for, then what the music would choose if nobody asks, each marked so, and is drawn only as tall as its lines: place it by `userData.size.height` (the most it can show; the mesh's middle is that's middle), so its foot stays where you put it and it grows upward.
- **Distances measured every frame** (a body to each player, a hand to a target): `hypot(dx, dz)` and `hypot3(dx, dy, dz)` from `@nswp/core`, not `Math.hypot`. They give its very same number, to the bit, without the array V8's `Math.hypot` makes on each call, garbage that in a crowd becomes a collector's pause mid-frame.
- **Where the room's live players are** (for NPCs and bodies keeping room from them): `ctx.presence.heads()`, read each frame you need it. It gives `{ id, at, yaw, headset }` for each other member drawn here: `id` is the page's own (`m1`, ...) and never a key or a name; `at` is where their head is in the world; `yaw` where it faces (radians, 0 along -z; forward on the floor is `[-Math.sin(yaw), -Math.cos(yaw)]`); `headset` whether they are in one. Keep NPCs out of a headset visitor's forward view with `yaw`; at a desk the camera isn't a head, so keeping room is enough. The visitor's own head and hidden members are left out, and it is empty out of a room. Don't read the room any other way.
- **Values of the world's own that everyone in the room should see alike** (which hall a group is in, whose turn it is, a door's state): `ctx.say("<world>:<word>", value)` and `ctx.heard(name, (who, value) => …)`, which returns how to stop. `value` is JSON of 4096 bytes at most; only the latest of each name goes, at most one a second, over the room's own connections, never a relay, and nobody keeps it. `who` is the member's session key in this room, never who they are. `heard` is told each member's value held now, then each new one, and `null` when they let it go or leave; it stays through leaving and joining again. `say` returns false outside these limits or with no room joined. Never `juke:` or `room:`, and never a channel of your own over the room. Details: docs/controls-kit.md, "Values of your own, said to the room".
- **Progress is a save**: `worldSaves()` from `nswp-sdk/three`. Never put a key, a password or anything about another person in a save.
- **A scene that differs each visit** still has one preview picture. Say so to the owner, and remove `rooms` from `capabilities`.

## Rules that must survive any change

These are the ten rules under "Rules that must survive any change" in `RULES.md`, in short. Read them there in full.

1. Every way out is a portal: `ctx.addPortal()` or `ctx.usePortals()`. No `location.href = ...`, `location.assign()`, `window.open()` or link to another site.
2. Never ask for credentials. No password fields, no key or `nsec` entry, no `window.nostr`, no sign-in of any kind.
3. No code from other sites. No `<script src="https://...">`, no importing from a URL. Add a dependency with `npm install` so it is bundled.
4. The page starts through the plumbing: `src/main.ts` calls `startWorld()` first.
5. A portal's sign always shows the address.
6. The owner's terminal is the owner's. Never read, store, send or use it from the scene.
7. A refresh is not an arrival. Do not send visitors to the entrance when the page loads.
8. A home keeps the way to its owner's doors. Do not hide **Your doors**. If the owner does not want a home, take `"home"` out of `capabilities`.
9. A door shows only a picture this site ships, from `doors/`.
10. Visitors always get the latest. Do not lengthen what a browser may keep, add no service worker that serves old copies, never clear a visitor's storage.

`npm run check` looks in your code for three of these: leaving without a portal, asking for credentials, loading outside code. It also checks that `src/main.ts` starts through the plumbing and `src/index.html` has `#stage`. The rest are yours to keep by hand.

When the owner asks for something a rule forbids: say no to that part, say why in a sentence, offer what does work, and do the rest of the request. The table under "When the owner asks for something the rules forbid" in `RULES.md` has the common cases.

## Keeping it fast

A standalone headset draws every frame twice, 72 to 90 times a second, on a phone's processor. From "Keeping it fast" in `RULES.md`:

- Keep the whole scene under about 100,000 triangles and 50 draw calls. Merge or instance repeated objects.
- Use at most four real lights. Prefer emissive materials for things that glow.
- No real-time shadows, no post-processing.
- Keep the first download small. Do not add large libraries for small effects.
- Never move the visitor without their input. If a scene does move them, set `comfort.intensity` in `world.json` honestly.

When something failed or stuttered, the menu's Help has "Read the fault log" (what loaded, late frames, parts that stopped), in every world on kit 0.173.0 or later, with nothing to add.

To measure rather than guess, open the world with `?meter` in the headset: it reports frame times and missed frames for a fixed run, as docs/headset-checklist.md, "Measuring the frame rate", says.

`new MeshBuilder()` from `nswp-sdk/home` collects everything that stays still into one mesh. `src/scenes/game.ts` shows it. Labels need nothing: the kit already draws them all from one atlas (docs/controls-kit.md, "Labels share one atlas").

## After every change

```sh
npm run check
```

```sh
npm run look
```

Fix every line marked `✘`. Open `look.png` and check it.

If your change makes a claim in `world.json` untrue, update it ("Honesty in `world.json`" in `RULES.md`).

After any change to `world.json` or `home.json`, the world must be signed again with `npm run sign`: yours when the owner asked for the world to be made ready, else theirs (tell them). It sends nothing. Once a world is signed, `npm run check` fails with "has changed since it was signed" until it is.
