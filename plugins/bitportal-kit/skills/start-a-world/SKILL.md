---
name: start-a-world
description: Use when there is no world yet, or a fresh copy of the world template, and the job is to get a world running and checked on this machine. Covers getting the template, the world's identity in world.json, and running, checking and looking at it.
---

# Start a world

Read the `bitportal-kit` skill first. Where this skill and the world's `RULES.md` or `AGENTS.md` differ, those files win, `RULES.md` first.

You need Node.js 22 or newer, and git.

## 1. Get the template

```sh
git clone https://github.com/PR0M3TH3AN/nswp-world-template my-world
```

```sh
cd my-world
```

```sh
npm install
```

Then read `RULES.md` in that folder, whole, then `AGENTS.md`. Read the kit version as the `bitportal-kit` skill says.

## 2. Run it

```sh
npm run dev
```

It prints an address, such as `http://127.0.0.1:5173/`, and keeps running until it is stopped. It rebuilds on every save, including saves to `home.json` and `world.json`. Set `PORT` to use another port.

As an agent, start it in the background with its output going to a file, and read the address from the file. This runs it for a minute and stops by itself:

```sh
timeout 60 npm run dev > dev.log 2>&1 &
```

Add `?xr=emulate` to the address for an emulated Meta Quest 3.

Without a browser you can only see that the address answers. `npm run check` is what says the world builds.

## 3. Whose files are whose

Three places hold everything that is the owner's:

| File | What it is |
|---|---|
| `home.json` | The room the world starts with: colours, furniture, doors. No code |
| `src/scene.ts` and `src/scenes/` | The scene itself, in Three.js |
| `world.json` | The facts about the world |

Everything else is the template's. The table under "Where things are" in `RULES.md` says what you may do with each path. The `write-a-scene` skill covers the scene and the home.

Change only the lines you mean to in `world.json` and `home.json`. A tool that rewrites a file whole changes every line.

## 4. The world's identity: `url` and `d`

In `world.json`, under `"world"`:

- `url` is the https address the world will live at. The template starts with the placeholder `https://example.com/`. It must be a whole site of the owner's (a free subdomain from a host will do, such as `https://my-world.pages.dev/`), never a path under a shared address (`https://name.github.io/my-world/`), where the world can't be verified. Which hosts work, and how, is in `doors-and-announcing`, step 1.
- `d` is the world's short name: lower-case words joined by hyphens. The template starts with `my-world`.
- `title` is its name.

`url` and `d`, together with the owner's key, are how other places refer to this world.

- **Before the world is signed** (the folder `signed/` does not exist): set `url` and `d` when the owner names the world or gives its address. Tell the owner what you chose.
- **After it is signed:** changing either makes a different world. Every portal and saved place that pointed at the old one stops finding it. Change them only when the owner asks for exactly that.

Set `d` before the owner makes the key. The template names the key file after `d`.

Until the owner gives an address, leave the placeholder. `npm run check` only warns about it. `npm run preview` and `npm run sign` stop on it. Never put a made-up address in its place (`.example`, `.test`): every step after it would have to be done again.

The other fields under `"world"` are claims shown to visitors before they arrive. Keep them true. The values a lobby understands are in the table under "Honesty in `world.json`" in `RULES.md`. Two to take care with:

- `audience` (`kids`, `general`, `adult`) is the owner's word. Ask them. Do not guess.
- `owner`, beside `"world"`, is only ever a public key (`npub1...`). Never a secret key.
- `items` (`none`, `allowed`, `play`), and from the kit release after 0.114.0 `items_only` and `items_refused` (which items or makers it takes or refuses), are the owner's. Leave them as they are. See `make-an-item` and `a-game-with-items`.
- `webassembly`, beside `"world"` (the template from the kit release after 0.118.0): `true` lets the world's page run WebAssembly (`'wasm-unsafe-eval'` in its rules), for an engine shipped as WebAssembly, such as Godot, a voice engine or a physics engine. Off unless it is `true`, as one more layer of defence: most worlds never need code compiled at runtime. It is the owner's choice. Never set it for them: if the work needs it, say so and ask. Never put `'wasm-unsafe-eval'`, `'unsafe-eval'` or anything else into the page's rules by hand. `npm run check` says which way it is, and fails if the built rules don't match.

## 5. Check it

Run this after every change:

```sh
npm run check
```

It type-checks, builds into `dist/`, and tests the rules. It ends with `All checks passed.` when the world builds and its files agree.

- A line marked `✘` is a failure. Fix every one before you finish. The command exits with code 1.
- A line marked `!` is information, not a failure.

On a fresh copy, expect `!` lines saying the address is still the placeholder, the world is not signed yet, and it has no 360° picture yet. Those are the next steps, not faults.

## 6. Look at what you made

A scene that type-checks can still be pitch black, or have the visitor arrive facing a wall. If you cannot open a browser:

```sh
npm run look
```

It writes `look.png`, the view from the main entrance. Open that file and check it. It needs Google Chrome installed.

```sh
npm run look -- --around
```

writes four pictures, one each way (`look-0.png` to `look-270.png`).

```sh
npm run look -- --at 2,-3 --yaw 90
```

stands at x = 2, z = -3, turned 90 degrees to the left.

The picture comes from a software renderer. Trust it for what is where and how bright it is, not for fine detail.

If you cannot look at pictures either, tell the owner plainly that nobody has seen the result.

## 7. What comes next

- To change what the world is: `write-a-scene`.
- To try it on other devices: `check-in-every-mode`.
- To put it online and announce it: `doors-and-announcing`. Making the key, signing, uploading and publishing are the owner's steps. Do not run `npm run keygen`, `npm run sign` or `npm run announce -- --yes`.
