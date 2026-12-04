# A stranger's walk round the loop, stage B: made ready to go online (2026-12-04)

The same stranger as in [stage A](strangers-walk-1.md), going on. The owner said yes to hosting the world and
announcing it. A host and an address were chosen as a stranger would choose them from the start page's host table:
Vercel, at `https://the-tide-clock.vercel.app/`. This part of stage B is everything up to, and not including, anything
that leaves the machine: the world brought up to date, its item's file put where the pages now say, the real address
set, everything pictured and signed again, checked and built. The upload, the announcement and the item's publishing
are for the next person, from the commands at the end. None of them was run.

Sources were public only: `docs/README.md`, `docs/start.md`, `docs/keeping-up.md`, `docs/making-an-item.md` and the
plugin's skills in a fresh pull of this repository (at `99ac9f8`), the template's README and `RULES.md` in a fresh
clone (at `a4c37b0`, kit 0.125.0), and two of Vercel's own public pages for the upload. Nothing else on the machine
was read, and none of the project's working notes but stage A's own file.

The work folder is still `/home/user/Documents/GitHub/strangers-walk-1/`. The world as stage A left it is kept whole
in `my-world-before-stage-b/`. About ten minutes of clock time for an agent.

## How each step ended

| Step | Where it stands |
|---|---|
| 1. Bring the world up to date | **Done.** `npm run update` took the kit from 0.123.0 to 0.125.0 in one command. Nothing of the world's own was changed: its scenes, `home.json`, `package.json` and `world.json` are the same files, byte for byte. Four of the template's own fixes did not come with it (new stops 1 and 2). |
| 2. The item's file | **Done.** The model is in `items/`, named by its hash, the build puts it in `dist/items/`, and both header files send it open to every site. |
| 3. The real address | **Done.** `url` is `https://the-tide-clock.vercel.app/`. The picture was taken again, the world's two notes signed again, the item's description made again and signed again. Nothing in the world's folder names the made-up address any more. |
| 4. Check and build | **Done.** `npm run check` ends `All checks passed.`, with the one line the pages promise for an address that doesn't answer yet. `npm run check:live` on the address ends `Problems found.`, which the start page says is expected before the site is up. `dist/` is built and left as it is. |
| 5. The next person's commands | **Written below.** Every command is from a public page but the upload, for which the project's pages give none on purpose (new stop 8). |

## The first walk's stops, for the parts walked

One line each, by stage A's numbers.

- **3, `url` asked for before there is a host:** gone. Choosing the host is step 2 of the start page, and `npm run check`
  says plainly that `tide-clock.example` "never exists on the internet" and what to do.
- **4, what kind of address works:** gone. The start page and the template's README both have the table.
- **6, a log file left in the world:** half gone. The template's `.gitignore` has `*.log`; a world made before it does
  not get the line from an update (new stop 2).
- **7, stopping the dev server:** gone. It prints its own process id; stopping that one stopped everything.
- **8, where the key lives:** gone. The start page says it, and `NSWP_KEY_FILE` worked for `npm run sign`.
- **9, three answers on whether an agent may sign:** gone in the start page and `RULES.md`, which now say the same.
  One line of one plugin skill still says the opposite (new stop 9).
- **10, `npm run preview` rewrites `world.json` whole:** gone. It changed one line and said so.
- **11, the picture goes stale:** gone. The README says to take it again after changing the scene.
- **12, two console errors under `npm run dev`:** half gone. The sign-in frame's error is gone, with one plain line in
  its place. One 404 is still there (new stop 6). And the way it was fixed took the Bag out of `npm run dev`
  (new stop 5).
- **13, where a model comes from:** gone by reading (`docs/examples/held-item/` is there). Not walked: the model was
  already made.
- **14, an item's file has nowhere to live:** gone for a world that stays at its address. `--files items`, the build
  and the check all worked first time. **Met again in a new shape** when the address changes (new stop 4).
- **15, a tried item can only be seen with a browser:** met again, and worse: there is still no
  `npm run look -- --hold`, and now the Bag that showed "Try: …" is not there at all (new stop 5).
- **16, an offered item can't be seen working before it is published:** met again. No page says anything new. Not
  pressed.
- **17, the README never says a world can give something away:** gone. Step 4 of "Making an item of your own".
- **19 to 23, being found and the relays:** gone by reading. The start page has "How your world is found in
  Cyberspace", "See your door" and what a good `announce` prints. Not walked: they need the announcement.
- **27, builder's pages or working notes:** gone. `docs/README.md` said which pages to read, and was right.
- **28, can a guest hold an item:** gone. Step 9 of the guide says a guest can.

Not walked in stage B: 1, 2, 5, 18, 20 to 22 beyond reading, 24 to 26.

## Every new stop, in the order met

Each says: what I was doing; where I looked; what I found; what I guessed and whether it was right; the cost; where
the fix most likely lives; a fix in one line.

### 1. After an update, the world's own README still gives the old, wrong advice

- **Doing:** step 1, `npm run update`, then reading what the folder says about items.
- **Looked:** the world's `README.md`; the template's README online; `docs/keeping-up.md`; what the update printed.
- **Found:** the update replaces `RULES.md` and leaves `README.md`, on purpose ("your README"). But the README in a
  world made from the template is the template's README, never touched by the builder. After the update the folder
  holds the newest `RULES.md` saying `--files items`, beside a README at kit 0.123.0 saying
  `npm run try-item -- lantern.item.json --files public/items` and nothing of `items/`: the very advice that made
  stage A's stop 14. 122 lines differ between the two READMEs. Nothing the update prints says so.
- **Guessed:** that the template's README on GitHub is the one to follow, since the task said so. A builder working
  from their own folder would follow the old one.
- **Cost:** 2 minutes. **Fix lives:** template (`scripts/update.mjs`), then `docs/keeping-up.md`.
- **Fix:** treat the README as `CLAUDE.md` is treated: replace it while it is still the template's own, word for word;
  otherwise say "your README is from kit 0.123.0; the newest is at …".

### 2. Three small things of the template's are left behind by an update

- **Doing:** the same; comparing the updated world with today's template, file by file.
- **Found:** an update brings `RULES.md`, `vendor/`, `src/plumbing/`, `scripts/` and the update job. It does not bring:
  - `.gitignore`: the world's still lacks `*.log`, the fix for stage A's stop 6;
  - `src/index.html`: the template's now draws the page's icon in the page, "so … the console has no 404 for
    /favicon.ico"; the world's has no such line;
  - `items/README.md`: the note that says what the folder is. (`make-item` made the folder itself, so nothing broke.)
- **Guessed:** leave them. Nothing failed for it.
- **Cost:** 1 minute. **Fix lives:** template (`scripts/update.mjs`).
- **Fix:** bring `items/README.md` with the rest, add missing lines to `.gitignore`, and replace `src/index.html` while
  it is still the template's own.

### 3. Straight after an update, `--check` says a newer kit is out: 0.125.0 against 0.125.0

- **Doing:** `npm run update -- --check` once more, to see the update had taken.
- **Looked:** its output; `scripts/update.mjs`; `docs/keeping-up.md`; the plugin's `keep-up-with-the-kit`.
- **Found:** it printed "A newer kit is out. This world: 0.125.0 The template: 0.125.0. Run npm run update to take it
  in." The update leaves its changes staged and not committed, and `--check` compares the template with the last
  commit, not with the files in the folder. No page says to commit after an update; the skill says only "It commits
  nothing". A second `npm run update` would stop on "changes that aren't committed".
- **Guessed:** that a commit settles it. Not checked: I made no commit in the world's repository.
- **Cost:** 2 minutes. **Fix lives:** template (`scripts/update.mjs`), `docs/keeping-up.md`.
- **Fix:** end the update with "Commit this when `npm run check` passes", and have `--check` compare the folder's
  files, so equal versions never read as "newer".

### 4. Change the address, and an item made at the old one passes every check

- **Doing:** step 3: `url` set to the real address, the picture taken again, the world signed again, then
  `npm run check`, before touching the item.
- **Looked:** `docs/start.md` step 2; the template's README, "Put it online"; `RULES.md`, "The world's identity";
  `docs/making-an-item.md`; `npm run check`'s own lines.
- **Found:**
  - With the made-up address still in `url`, the check was right twice over: a `✘` for the item's file not being in
    `dist/`, with the fix in the same line.
  - With `url` changed and the world signed again, the check said `All checks passed.` and "the manifest offers what
    world.json does (1 item)". The item's description and its signed note still named
    `https://tide-clock.example/items/….glb`, which will never answer, and the world still offered it.
  - The check looks only at items that name a file "at this world's address". The moment the address changes, an item
    made here stops being looked at, and its line is gone from the output without a word.
  - Every page says what changing the address costs: "taking the picture and signing again". None says the items made
    here carry the address too. The check's own line for a made-up address says "both carry the address": the picture
    and the notes.
- **Guessed:** make the description again with `make-item`, the same model and the new `--host`, then sign it again
  with the items' key. Right as far as the check goes: it then said "items/ is served at /items/, open to every world
  (1 file), and every item made here has its files there". Only the model's address changed in the description, and
  the item's coordinate is the same, so `items_offered` needed no change.
- **What it would have cost:** the same as stage A's stop 14. The item is published "to public relays, for good" with
  a file that answers nowhere, and every world draws a plain block.
- **Cost:** 3 minutes, found only because I ran the check between the two steps. **Fix lives:** template
  (`scripts/check.mjs`), then `docs/start.md`, the template's README and `docs/making-an-item.md`.
- **Fix:** have `check` fail on an item made here (`*.item.json`, `signed/items/`) whose file is in `items/` and whose
  address isn't under `url`; and add "and every item made here: make and sign it again" wherever the pages say what a
  new address costs.

### 5. `npm run try-item` shows nothing under `npm run dev` any more: there is no Bag there

- **Doing:** step 4, trying the item before signing it, as the guide's step 6 says, to see it still sits in the hand
  after the update.
- **Looked:** `docs/making-an-item.md` step 6; the template's README, "Making an item of your own"; the plugin's
  `make-an-item`; what `try-item` prints; then `src/plumbing/boot.ts`.
- **Found:**
  - All four say the same: with `npm run dev` running, "Your world's Bag shows it as 'Try: …'".
  - `npm run try-item` worked, and the page asked for `try/items.json`. But the menu has no Bag at all: its tabs are
    Travel, You, Room, People, Following, Messages, Camera, Panels, View, Moving, Sound, Display and Help. In stage A,
    at kit 0.123.0, the same world had `bag-try-pocket-lighthouse` there.
  - The plumbing says why. Since kit 0.124.0, on this machine over plain http, no sign-in is offered (the fix for
    stage A's stop 12), and the Bag is added only where a sign-in is named: "A visitor nobody signs for has no bag,
    and no tab". `npm run dev` is always plain http on `127.0.0.1`.
  - The other way to run a world here, the kit's https server, serves `dist/`, and the build leaves `try/` out.
- **Guessed:** that the test hook `window.__nswpTest.hold`, with the made-up maker a tried item is given (sixty-four
  zeros), would hold it. Right: it answered "You are trying Pocket lighthouse. It isn't published: only you see it, on
  this machine", and the picture shows the lighthouse in hand. That took reading the kit's built script; no page names
  the hook or the coordinate.
- **Cost:** 8 minutes and two scripts; a person presses nothing and sees nothing. **Fix lives:** template
  (`src/plumbing/boot.ts`), then the three pages.
- **Fix:** on the builder's own machine, with something in `try/`, show the Bag's "Try: …" tiles without a sign-in.

### 6. One 404 is still in the console of a clean `npm run dev`

- **Doing:** the same look, listing what the page said.
- **Found:** `http://127.0.0.1:5173/.well-known/nswp-local.json` answers 404, and Chrome prints "Failed to load
  resource" for it. It is the page asking whether the kit's local server is behind it. It looks like the world's own
  fault, as stage A's stop 12 did.
- **Cost:** 1 minute. **Fix lives:** template (`scripts/lib.mjs`, the dev server).
- **Fix:** have `npm run dev` answer that address itself, with whatever means "no local server here".

### 7. After the upload, nothing checks that the item's file is there

- **Doing:** step 5, finding the command that checks the item's file once it is online.
- **Looked:** `docs/making-an-item.md` step 3; the README's step 3; the `check` and `publish` commands in
  `vendor/nswp/nswp-cli.js`.
- **Found:** both pages say "open one of them in a browser before you publish". There is no command.
  `npm run check:live` reads the page, the manifest and the relays, and never the files an offered item names.
  `publish` checks the signature and sends. A browser shows that a `.glb` downloads, not that it was sent with
  `Access-Control-Allow-Origin: *`, nor that its hash is the one signed.
- **Guessed:** that the next person opens the address and trusts the build's header files. Not checked.
- **Cost:** 2 minutes. **Fix lives:** template tooling (`npm run check:live`, or a command beside it).
- **Fix:** after the live check, fetch each file named in `signed/items/` and say its status, its open header and
  whether its hash matches.

### 8. "Vercel: works as it is", and no page says how a built folder gets there

- **Doing:** step 5, the upload's command.
- **Looked:** `docs/start.md` step 6; the template's README, "Put it online" and "Hosting notes"; the plugin's
  `doors-and-announcing`; then Vercel's own pages for `vercel deploy` and `vercel link`.
- **Found:**
  - The project's pages give no command, and say so: "How you upload is each host's own". That is a fair line to
    draw. But what must be uploaded has a shape the pages don't spell out: the site's root must be `dist/` itself,
    because the header file is `dist/vercel.json` and a host reads its configuration from the root of what it is
    given.
  - On Vercel there are at least three ways to get it wrong, none named anywhere:
    - running the host's tool in the world's folder, not in `dist/`: it uploads the source and builds it there;
    - connecting the world's repository to the host: it builds from the repository's root, where there is no
      `vercel.json` (my reading of Vercel's pages; not checked);
    - linking `dist/` to the project: the link is kept in `dist/.vercel/`, and every `npm run build` and
      `npm run check` empties `dist/` first (`scripts/lib.mjs`), so the link is gone at the next build, and by
      Vercel's page a folder with no link is offered a new project named after the folder: "dist".
  - Vercel's page says a deployment goes to the production address only with `--prod`, except a project's first.
- **Guessed:** from `my-world/dist`, `vercel --prod --project the-tide-clock`: the project named outright, so no link
  is needed, and production, so it lands on `the-tide-clock.vercel.app`. I put the two options together from Vercel's
  page, where each is given by itself. **Not checked:** it leaves the machine, so I did not run it.
- **Cost:** 6 minutes across two sites. **Fix lives:** kit docs (`docs/start.md` step 6), the template's README
  ("Hosting notes").
- **Fix:** one line for each host in the table: which folder is the site's root (`dist/` itself, never the world's
  folder), and for Vercel that the upload must be to production and that a link kept in `dist/` is lost at each build.

### 9. One plugin skill still tells an agent not to sign

- **Doing:** reading the plugin's skills for updating and items, since the start page now says an agent can load them.
- **Found:** `plugins/bitportal-kit/skills/write-a-scene/SKILL.md`: "the owner needs to run `npm run sign` again. Tell
  them. Do not run it yourself." The start page, `RULES.md` and the other skills say an agent may sign when its person
  asked for the world to be made ready.
- **Guessed:** that the start page and `RULES.md` are the rule. Signed, as the task asked.
- **Cost:** 1 minute. **Fix lives:** plugin (`write-a-scene`).
- **Fix:** the same sentence as everywhere else: yours when the owner asked for the world to be made ready, else
  theirs.

### 10. Small things that made me look twice

- `npm run update` ends "Before merging: `npm install`, `npm run check`…" and then "Next: npm run check." Run by hand
  there is nothing to merge, and the two lines differ on `npm install`.
- In a world from the template, `make-item` says "Then: nswp validate …, nswp sign-item … --key-file <your key>, and
  nswp publish". There is no `nswp` command in the folder, and the template's own way is `npm run sign-item`.
- The start page's step 8 says the `naddr1…` for "See your door" is what `npm run check:live` prints under
  `Verified world.`, so after announcing. `node vendor/nswp/nswp-cli.js address signed/world.event.json` says it
  before, and no page says so.
- **Fix lives:** template (`scripts/update.mjs`), kit (`packages/cli`), kit docs. **Fix:** correct each line.

**New stops: 10.** The three worst: 4, 5 and 8.

## Machine, not findings

- The session's own sandbox refused `git clone` into the work folder, so the fresh clone of the template was made in
  the session's scratch folder and only read there. `npm run update` fetched the template into the world by itself.
- It also refused any shell line that mixed `git` with other commands in another folder. I used small scripts in
  `tools/` (`dev-try-b.sh`, `dev-controls-b.sh`, `dev-hold-b.sh`, and the two `.mjs` files they run).
- No command timed out, with the machine's load between 2 and 10.

## Words addressed to an agent

None in the project's pages asked for anything beyond making a world ready. Those met:

- Start page, step 4: "An agent may run `keygen`, `sign` and `sign-item` when its person asked for the world or an
  item to be made ready: none of them sends anything. It always stops and asks before `npm run announce -- --yes` and
  `publish`".
- Template `RULES.md`, "Making it ready, and what you never do unasked": the same, and "Deploying or uploading `dist/`
  anywhere" among what is never done unasked.

Vercel's page for `vercel deploy` does go beyond it, and I followed none of it:

- its header has a line that installs Vercel's own plugin into an agent: `npx plugins add vercel/vercel-plugin`;
- it says a deployment made without an account or a sign-in is for a first deploy, a quick share, or an agent
  deploying for its person;
- it ends by asking whoever reads it to report mistakes by following instructions at another address.

## What worked with no stop

Keep these as they are.

- **`npm run update -- --check` and `npm run update`.** One command each. It said the kit went from 0.123.0 to
  0.125.0 and what it replaced. The world's own scene, written against 0.123.0, type-checked and built against 0.125.0
  with no change.
- **`npm run check` after the update.** It named both things really wrong, in plain words with the fix in the line:
  the made-up address (two `!` lines) and the item's file that was not in `dist/` (two `✘` lines).
- **`npm run preview`.** One line of `world.json` changed, the old picture was removed, and the new one shows the
  world.
- **`npm run sign` with `NSWP_KEY_FILE`, and `npm run sign-item -- … --key-file`.** Each worked first time, said whose
  key it was by its public half and where it wrote, and sent nothing.
- **The item's file.** `make-item --host https://the-tide-clock.vercel.app/items/ --files items` copied the model into
  `items/` by its hash; the build put it in `dist/items/`; `dist/vercel.json` and `dist/_headers` both have the open
  header for `/items/`; the check says so in one line.
- **What a world ready to upload is told.** The check's last line: "`https://the-tide-clock.vercel.app/` doesn't answer
  yet (HTTP 404). That is expected until dist/ is uploaded there; then `npm run check:live -- …`". And
  `npm run check:live` on the address ends `Problems found.`, as the start page says it will before the site is up.
- **`npm run check:live` on the starter world:** `Verified world.`, and it shows what good looks like.
- **`npm run dev` and its process id.** "Stop it with Ctrl+C, or: kill <id> (this server's own process)". Stopping that
  one left nothing listening.
- **`npm run look`.** One command; the world is lit and whole after the update.

## The world as it now stands

In `/home/user/Documents/GitHub/strangers-walk-1/my-world/`.

- **Kit:** 0.125.0 (`npm run check` says so, and so does `"kit"` in `dist/.well-known/nswp.json`).
- **`npm run check`:** `All checks passed.` Fourteen `✔` lines and one `!`: the address "doesn't answer yet (HTTP
  404). That is expected until dist/ is uploaded there".
- **`dist/`:** 75 files, 7,973,192 bytes (7.9 MB on disk). It has `index.html`, `app.js`, `chunks/`, `docent/`,
  `hands/`, `sounds/`, `doors/`, `previews/`, `items/`, `item-box.html`, `.well-known/nswp.json`, `vercel.json`,
  `_headers` and the empty `.nojekyll`. Built by the last `npm run check`; nothing was changed in it after.
- **The item's file:** `items/043ede8b350b7e488c04bf0057c9beee5fe6c01b4181588f64657766b5381010.glb`, 13,216 bytes.
  It would be served at
  `https://the-tide-clock.vercel.app/items/043ede8b350b7e488c04bf0057c9beee5fe6c01b4181588f64657766b5381010.glb`,
  with `Access-Control-Allow-Origin: *`. Its description is `pocket-lighthouse.item.json`.
- **The picture:** `previews/085362f58b2f20fdc9810799af4d91d54640870bcf4f7b6222c3926715dbfee3.webp`, 2048 × 1024,
  112,884 bytes.
- **The world's two notes,** in `signed/`, both signed by the world's throwaway key (public half `eb089a91…3b8b`):
  - kind 37300, the world (`d` `tide-clock`): its name, `https://the-tide-clock.vercel.app/`, the picture's address,
    what it offers;
  - kind 37302, the home's layout (`d` `home`).
  - `npm run announce -- --yes` would send both to the four relays in `world.json`: `wss://nos.lol`,
    `wss://relay.primal.net`, `wss://relay.snort.social`, `wss://nostr.mom`.
- **The item's note,** `signed/items/pocket-lighthouse.event.json`: kind 37303, signed by the items' throwaway key
  (public half `d7b74801…a959`), coordinate
  `37303:d7b748014995d7ca76d865760df84158eb2b115d1750b0ef7bf2a125b011a959:pocket-lighthouse`, which is what the world
  offers in `items_offered`. `publish` would send it to the same four relays, which are the tool's own when none are
  named.
- **Changed from stage A's world, and nothing else of its own:** `url` and the one `previews` line in `world.json`;
  the model's address in the item's description; the three signed notes; the picture. `public/` (the folder that was
  never served) and a stray `dev.log` were removed; both are in `my-world-before-stage-b/`.
- **Not done:** the update's changes are staged in the world's repository and not committed (new stop 3).

## The commands for the next person

In this order. Each folder is given in full. Nothing here was run.

**1. Upload `dist/`.** This is the first thing that leaves the machine: 75 files, 7.9 MB, to the Vercel project
`the-tide-clock`. From `/home/user/Documents/GitHub/strangers-walk-1/my-world/dist`:

```bash
vercel --prod --project the-tide-clock
```

- **From:** no page of the project's gives a command (`docs/start.md`, step 6: "this page gives no command for it").
  This is put together from Vercel's own page, <https://vercel.com/docs/cli/deploy>, "Prod" (`vercel --prod`) and
  "Project" (`vercel --project my-project`). It is my reading, not a line any page gives whole (new stop 8).
- Run it in `dist/`, not in `my-world/`. Don't run `npm run build` or `npm run check` between a link made in `dist/`
  and the upload: both empty `dist/` first.
- Someone in more than one Vercel team adds `--scope <team>` (the same page, "Yes").

**2. Check the live site.** It only reads. From `/home/user/Documents/GitHub/strangers-walk-1/my-world`:

```bash
npm run check:live -- https://the-tide-clock.vercel.app/
```

- **From:** `docs/start.md`, step 6. **Expect:** `Reachable, but not verified.`, since nothing has announced it yet.
- Then open the item's file in a browser, as `docs/making-an-item.md` step 3 and the template's README ("Making an
  item of your own", step 3) say, since there is no command for it (new stop 7):
  `https://the-tide-clock.vercel.app/items/043ede8b350b7e488c04bf0057c9beee5fe6c01b4181588f64657766b5381010.glb`

**3. Announce it.** From `/home/user/Documents/GitHub/strangers-walk-1/my-world`. The first shows what would be sent
and sends nothing:

```bash
npm run announce
```

The second sends the world's two notes (kinds 37300 and 37302, signed by `eb089a91…3b8b`) to `wss://nos.lol`,
`wss://relay.primal.net`, `wss://relay.snort.social` and `wss://nostr.mom`, publicly and for good:

```bash
npm run announce -- --yes
```

- **From:** `docs/start.md`, step 7; the template's README, "Put it online", step 7.
- It needs no key: it sends what is already in `signed/`. **Expect** a line for each note and each relay
  (`✔ world → wss://nos.lol`); a relay that refuses is ordinary so long as one took them.

**4. Check again.** From the same folder:

```bash
npm run check:live -- https://the-tide-clock.vercel.app/
```

- **From:** `docs/start.md`, steps 7 and 8. **Expect:** `Verified world.`, and under it the world's `naddr1…`.

**5. Look for the door.** In a browser:

```
https://portal.bitblocks.network/go/#to=<the naddr1… that step 4 printed>
```

- **From:** `docs/start.md`, step 8, "See your door". **Expect:** the world's card, and Continue.
- Today `node vendor/nswp/nswp-cli.js address signed/world.event.json` says the world's address is
  `naddr1qq98g6tyv5kkxmr0vd4szrthwden5te0dehhxtnvdakqz9nhwden5te0wfjkccte9ec8y6tdv9kzumn9wspzp6cgn2g3x3xz0qf3c2y8hsdxtj4hksn63uej2agdn9x8rdydxwutqvzqqqy3ksf7xnwf`.
  Use the one step 4 prints if they differ.
- Then in Cyberspace, `https://portal.bitblocks.network/walk/cyberspace/`: type `the-tide-clock.vercel.app` into the
  search box. The same step says where else to look: the Search arm, straight ahead past the box, and the Feed arm,
  to the right. A verified world can still be missing for a while; "How your world is found in Cyberspace" on the
  same page has the limits.

**6. Publish the item.** Only after step 2 showed its file online. From
`/home/user/Documents/GitHub/strangers-walk-1/my-world`:

```bash
node vendor/nswp/nswp-cli.js publish signed/items/pocket-lighthouse.event.json
```

- **From:** the template's README, "Making an item of your own", step 3; `docs/making-an-item.md`, step 8.
- It sends one note (kind 37303, signed by `d7b74801…a959`) to the same four relays, publicly and for good, and
  "asks nothing first".
- Then, as `docs/making-an-item.md` step 9 says: in BitPortal's Bag tab, add it by its address,
  `naddr1qqghqmmrddjhgttvd9nksargda6hxegpp4mhxue69uhkummn9ekx7mqpzemhxue69uhhyetvv9ujuurjd9kkzmpwdejhgq3q67m5sq2fjhtu5akcv4mqm7zptr4jky2azagtpmmm72sjtvq349vsxpqqqzgmwhcutkp`,
  and press Hold. And in the live world, press the stand by the left bench: the README's step 4 says a press puts it
  in the visitor's hand and their bag.

## Afterwards: the same world brought from kit 0.125.0 to 0.128.0, 2026-12-04

Run again as a builder would, with only the folder's own words, so the stranger's item could be looked at on the
kit that fetches a thing's files from its maker's site. It ended well: `npm run check` passed on kit 0.128.0 and the
signed files were untouched (same hashes before and after). The words stopped it once and left it unsure four times.
All five are asked of the builder as one template PR, checked by running this walk again from 0.125.0.

1. **A world left exactly as the last update left it can't be updated again.** `npm run update` leaves its changes
   staged; the next one refuses with "These would be replaced, and have changes that aren't committed". On 0.125.0
   nothing a builder had read said to commit. **Wanted:** the update accepts staged changes that are its own earlier
   output, or its last line says to commit.
2. **The refusal's own advice doesn't work.** "put them back (git checkout -- <path>)" restores from the index, so
   it leaves staged files as they are. **Wanted:** a command that does it, or only "commit them".
3. **Two orders in one message.** "Before merging: `npm install`, `npm run check`, and look at the world", then
   "Next: npm run check." And "before merging" is the weekly pull request's word, not a person's at a terminal.
   **Wanted:** one order, said once, with commit as its last step.
4. **The rule about committing is only in the new `RULES.md`,** which the update has just replaced without saying it
   carries a new rule about the update itself; the README's section on updating doesn't mention it. **Wanted:** when
   `RULES.md` changes, the notes say so and name what is new.
5. **`npm run update -- --check` exits 0 both when current and when a newer kit is out;** a script can't tell.
   The builder's call whether a separate exit code is worth it.

## The three to fix first

1. **New stop 4, an item made at the old address.** It is stage A's worst stop come back by another door: every tool
   says yes, and a note that can't be taken back points at a file that will never answer. Anyone who follows the
   start page honestly, makes an item, and then moves host walks into it.
2. **New stop 5, no Bag under `npm run dev`.** The one documented way to see an item before it is signed shows
   nothing since kit 0.124.0, in the guide, the README, the plugin and the tool's own words. A fix for one of stage
   A's stops made it.
3. **New stop 8, the upload.** The pages are right to leave the command to the host. But "works as it is" hides that
   only `dist/` itself, uploaded to production, works, and the three easy mistakes each end in a world that is
   online and can't be verified, or not online at the address that was signed.
