# Going live in one command

*A plan, 2026-12-21. Nothing here is built. It is for the world template
(`nswp-world-template`), whose README has the steps today.*

## Why

A walk through the template on 2026-12-21 as someone making a first world
found that the room takes minutes and going online takes nine commands in the
right order: `keygen`, `preview`, `sign`, `check`, an upload, `check:live`,
`announce`, `announce -- --yes`, and an address written in `world.json` before
any of them. Out of order they mostly say so, but a few cost a round again:
a new address after the picture means a new picture and a new signature.

The orchestrator's rule for this command: it stops for the address, the key
and the final yes; says what each step does in plain words; carries on from
where it failed; and never prints or stores a key.

## What it is

```bash
npm run go-live
```

Not `npm run publish`: npm also runs a script of that name by itself after
`npm publish`.

It walks seven steps. It does those that need nobody, and stops at those that
are the owner's.

| Step | What it says | Done when | Who |
|---|---|---|---|
| 1. Address | "Where will your world live? It goes into the picture and the signature, so choose it first." Lists the hosts that work | `world.json`'s `url` is a whole https site, not the placeholder and not a made-up name | **Stops**: they type it, see it back, and it is written to `world.json` |
| 2. Key | "A key proves this world is yours. Whoever holds it can speak for it, and nobody can recover it." | There is a key file where `sign` looks | **Stops**: they press Enter to have `keygen` make one, and then say they have backed it up |
| 3. Picture | "Taking the picture that doors to your world show." | `previews/` has the picture `world.json` names, at this address | Runs `preview` |
| 4. Sign | "Signing what your world says of itself. Nothing is sent yet." | `signed/` matches `world.json` and `home.json` | Runs `sign` |
| 5. Check | "Building your world and checking it against the rules." | `check` passes | Runs `check` |
| 6. Upload | "Give your host the `dist/` folder." The line for their host, from its address where that tells | The live site serves this build's own files | **Waits**: they upload, press Enter, and it runs `check:live` |
| 7. Announce | "This tells the world. It is public, and it can't be taken back." Shows the title, address, public key and relays | Each relay has the signed events | **Stops**: they type `yes` |

It ends with the link that shows their door (`…/go/#to=<naddr1…>`), which
`check:live` already prints.

## How it carries on

**It keeps no record of where it was.** Each step has a test of its own (the
"Done when" column), read from the files, the live site and the relays. A run
starts at the first step that isn't done. So:

- a step that failed is the first one tried next time, after its own error and
  one line on what to do about it;
- closing the terminal loses nothing;
- after a later change to the room, the same command finds that the signature
  is old and does only what follows from that;
- a new address makes the picture, the signature and the upload undone by
  itself, and it says so before starting.

One thing can't be read from the files: whether the picture still looks like
the room. When `home.json` or `src/scenes/` is newer than the picture, it asks
"Your room has changed since its picture was taken. Take it again?".

## The key

- `go-live` never opens the key file. It asks only whether the file is there.
  `keygen` and `sign`, which exist today, are the only code that reads or
  writes it, each run as a process of its own.
- It passes no key on a command line or in the environment, and prints only
  the public key, which `sign` prints today.
- It stores nothing: with no record of its own, there is nowhere for a key to
  end up. A test puts a known key in a scratch folder, runs every step, and
  looks for it in all output and in every file outside the key's own.
- `keygen` still never replaces a key that is there.

## What it never does

- Send anything without the word `yes` typed at step 7. No option skips it:
  with no person at the terminal (a script, an assistant), the command prints
  the table with what is done and what is next, and ends. `announce -- --yes`
  stays for people who script their own.
- Sign in to a host or hold a host's token. The upload is the owner's.
- Pick an address, or change one without showing the old and the new.

## Slices

1. **`npm run go-live -- --status`:** the seven tests and the table. Useful on
   its own, to a person and an assistant, and it changes nothing.
2. **The walk:** the stops and the steps, over the commands as they are.
   README: "Put it online" becomes this command, with the steps by hand moved
   to `vendor/guide/online.md`.
3. **The upload, for those who want it:** a command of their own, kept in a
   file git ignores, shown each time and run at Enter.

Each slice is one template PR. No kit release is needed: the scripts travel
with `npm run update`.

## How it is tested

- Each "done" test alone: placeholder, made-up and path addresses; no key; no
  picture; an old signature; a failing check; a site serving an older build;
  one relay of three without the event.
- The walk with a scripted person, in a scratch folder with a throwaway key, a
  local site and local relays: straight through; stopped and run again at
  every step; the address changed after step 6; `no` at step 7 sends nothing.
- Nothing in the tests reaches a real relay (a fallback once did).

## Open

1. **Backing up the key.** Saying "I have backed it up" is a promise nobody can
   check. The alternative is to show the file's path and carry on. The plan
   takes the promise, asked once, when the key is made.
2. **Step 6 across hosts.** "Serves this build's own files" compares
   `/.well-known/nswp.json` and the page's script with `dist/`. A host that
   keeps files for ten minutes (GitHub Pages) needs "not yet; try again in ten
   minutes" rather than a failure.
