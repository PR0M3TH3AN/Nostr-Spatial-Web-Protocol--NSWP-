# Block-list test world

A harmless world made from the [world template](https://github.com/PR0M3TH3AN/nswp-world-template), as any builder
makes one, signed with a **test key**. It is here only so that a portal's operator can block it and see it gone
([docs/backlog/worlds-by-block-list.md](../../docs/backlog/worlds-by-block-list.md), "The 'bad' world test"). It is
safe to ignore: a plain room, a note saying what it is for, no adult content, items left as the template has them, and
nothing paid or by invitation.

**It must never be added to `sites/sites.json`, BitPortal's starter set, or any of our lists.**
`packages/core/test/demos-kept-out.test.ts` fails if `sites/sites.json` ever names it.

This folder keeps only what was changed in a fresh copy of the template, as `sites/template-demo/` does:

- `world.json`: its `d` (`block-list-test-world`), title, summary and description. Everything else is the template's.
- `home.json`: its title, and the note in the room.
- After the steps below, `signed/world.event.json` and `previews/`, copied back.

**The test key** is `npub1yckkcknsfsdk55a0wm0yzqv424ld92x2mj8cf3uqx80qetrvnd9sa22xnz` (hex `262d6c5a704c1b6a53af76de410195557ed2a8cadc8f84c78031de0cac6c9b4b`), which the owner made with `save-key --new` (step 1, done). A template
world has no `publisher` field: its site names whichever key signed `signed/world.event.json`, and that is this key.

**The address** is `https://block-list-test-world.vercel.app/`, a Vercel project of its own, made and deployed at the
owner's word ("Yes, deploy it", 2026-12-03).

## Making it

Every key, address, signature and publication below is the owner's word. No session makes the key, deploys or
publishes.

1. **The owner** makes the test key, in his own terminal, from this repository. **Done:** it is `npub1yckkcknsfsdk55a0wm0yzqv424ld92x2mj8cf3uqx80qetrvnd9sa22xnz`.

   ```bash
   node scripts/save-key.mjs --new
   ```

   It shows only the new key's npub.
2. **Anyone:** a fresh copy of the template at the commit this was made from, with these files put in. Any machine
   with Node 22:

   ```bash
   git clone https://github.com/PR0M3TH3AN/nswp-world-template block-test-world
   cd block-test-world
   git checkout 689b287
   cp ../Nostr-Spatial-Web-Protocol--NSWP-/demos/block-test-world/world.json ../Nostr-Spatial-Web-Protocol--NSWP-/demos/block-test-world/home.json .
   npm install
   ```

   Change the paths to where this repository is. Nothing else in the copy changes.
3. **The owner** names its address: a new Vercel project, served at its `.vercel.app` address (for example
   `https://block-list-test-world.vercel.app/`). Set `url` in the copy's `world.json` to it. Then, in the copy (it needs
   Google Chrome):

   ```bash
   npm run preview
   ```

   It takes the world's 360° picture into `previews/` and names it in `world.json`.
4. **The orchestrator**, at the owner's word, signs the world with the test key and checks it. From this repository,
   with the copy beside it:

   ```bash
   mkdir -p ../block-test-world/signed
   node -e 'process.stdout.write(JSON.stringify(require(process.argv[1]).world))' ../block-test-world/world.json > ../block-test-world/signed/world-input.json
   node scripts/sign-as.mjs npub1yckkcknsfsdk55a0wm0yzqv424ld92x2mj8cf3uqx80qetrvnd9sa22xnz sign-world ../block-test-world/signed/world-input.json --out ../block-test-world/signed/world.event.json
   rm ../block-test-world/signed/world-input.json
   ```

   Then, in the copy, the template's own check and build. Say the check's exit:

   ```bash
   npm run check
   ```

   ```bash
   npm run build
   ```

   The check ends with "All checks passed." and says the manifest vouches for the announcement. `dist/.well-known/nswp.json`
   names the test key as the publisher, so the portal's site check vouches for the world.
5. **The owner** deploys the copy's `dist/` to that Vercel project.
6. **The owner** publishes the announcement, from this repository:

   ```bash
   node packages/cli/dist/nswp.mjs publish ../block-test-world/signed/world.event.json
   ```

7. **Anyone:** copy the copy's `world.json`, `signed/` and `previews/` back into this folder, and commit them.

Then the test itself: after the release carrying the portal by block list, the world is seen in the portal. It is
blocked with BitGate's `bitgate lists add worlds-blocked 37300:262d6c5a704c1b6a53af76de410195557ed2a8cadc8f84c78031de0cac6c9b4b:block-list-test-world` (BitGate's
docs/operator-lists.md, "Trying it on a test world"), signed by the operator key, and seen gone. `remove` undoes it.

## The home layout is left unsigned, on purpose

The template's own `npm run sign` signs two things: the world's announcement and its home layout (`home.json`). Its
`npm run announce` publishes both. Here only the announcement is signed, through `sign-as`, which signs only through
the kit's own commands, and the kit has no command for a layout. That is enough for this test: a portal's listing and
its block list read only the announcement, and the template's check and build need only that.

**Don't copy this as how to make a real world.** A real world is signed with `npm run sign` and announced with
`npm run announce`, so its home layout is signed and published too. See the template's README and
`plugins/bitportal-kit/skills/doors-and-announcing`.

## Tried

On 2026-12-03, steps 2 to 4 were walked in a scratch copy at 689b287, with a throwaway key in a temporary home and a
made-up `.vercel.app` address. Nothing was deployed or published. `npm run preview` took the picture. `sign-as` signed
the world. The template's `npm run check` exited 0 ("All checks passed.", the manifest vouching for the announcement),
and `npm run build` wrote a manifest naming only the throwaway key.

**For real, 2026-12-03,** by the orchestrator at the owner's word:

- steps 2 to 4 were walked in a fresh copy at 689b287 with this folder's files. `npm run preview` took
  `previews/2be0a07a….webp`. `sign-as` signed the world with the test key (pubkey `262d6c5a…`). The template's
  `npm run check` and `npm run build` both exited 0;
- step 5: the built `dist/` was deployed to the new Vercel project `block-list-test-world`. Its page, manifest and
  item box answer 200. The live manifest is byte-identical to the built one and names only the test key, and the
  page shows no errors;
- step 7: `world.json`, `signed/world.event.json` and `previews/` were copied back here.

Step 6, publishing the announcement, is the owner's.
