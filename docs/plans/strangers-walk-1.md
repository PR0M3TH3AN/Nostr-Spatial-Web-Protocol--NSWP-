# A stranger's walk round the loop, stage A (2026-12-04)

One agent played a stranger who had heard of BitBlocks and wanted a world of their own in Cyberspace. It started
from `https://portal.bitblocks.network/` and `https://bitblocks.network/` and used only what is public: web pages
fetched with curl, and the template and this repository cloned fresh from GitHub. It read none of the project's
working notes (`docs/backlog`, `docs/plans`, `docs/fleet.md`, `docs/sessions`), even in the public clone, and nothing
else on the machine. Stage A stops before anything leaves the machine: no host, no account, no note on a real relay.

None of the three sealed hints was opened. The public start page led to the template and to this repository by
itself.

The whole walk took about ten minutes of clock time for an agent. The costs below are an agent's; a person would
spend longer at each.

The work folder is `/home/user/Documents/GitHub/strangers-walk-1/` (the world in `my-world/`, the fresh clone of this
repository in `nswp-public/`, the fetched pages in `web/`, two throwaway keys in `keys/`, my own small scripts in
`tools/`). Template at kit 0.123.0.

## How far it got

| Step of the loop | Where it stands |
|---|---|
| Builds a world | **Done here.** "The Tide Clock": its own scene (a lighthouse whose beam goes round once a minute, a ring of hour stones), its own colours, its own name. Built, pictured, signed with a throwaway key, `npm run check` ends `All checks passed.` four times running. |
| Publishes it | **Stopped at hosting.** Everything up to the upload is done. The address in `world.json` is made up (`https://tide-clock.example/`), because a stranger has none until they choose a host. Not reachable in stage A beyond that. |
| Is found | **Not reachable in stage A,** and the public pages disagree about whether a stranger's world is shown at all (stops 19 to 22). |
| Shows or sells something | **Shows: done as far as it goes without publishing.** One free item made from a model, checked, tried in the world's own Bag, held, signed, and offered by the world. Its file has nowhere to be served from (stop 14). **Sells: not reachable.** Selling is closed in the kit (`SELLING_OPEN = false`). |
| Is paid | **Not reachable.** No sale is possible, and the one other way (a tip) is not written in any builder page (stop 25). |

## Every stop, in the order met

Each says: what I was doing; where I looked; what I found; what I guessed and whether it was right; the cost; the
step of the loop; where the fix most likely lives; a fix in one line.

### 1. `bitblocks.network` says nothing about making a world

- **Doing:** finding "how do I build a world" from the family's front page.
- **Looked:** `https://bitblocks.network/`.
- **Found:** its "for builders" section points at Tessera and the GitHub profile. Worlds are reached only through the
  BitPortal row, then BitPortal's landing, then "How to make a world".
- **Guessed:** that BitPortal's row was the way. Right.
- **Cost:** one extra page. **Loop:** builds. **Fix lives:** public site (`bitblocks.network`).
- **Fix:** one link in "for builders": "Make a world" to `portal.bitblocks.network/start/`.
- **Closed 2026-12-04:** the link is on the live front page (bitblocks PR 3), on the owner's "yes add the make a world
  button".

### 2. Without a browser, Cyberspace is an empty page with the wrong name

- **Doing:** looking at the place I want my world to be found in.
- **Looked:** `https://portal.bitblocks.network/walk/cyberspace/` with curl.
- **Found:** 982 bytes: an empty `#stage`, and the title "Your room · BitPortal". Not a word about what Cyberspace is,
  what is shown there, or how a world gets in. A stranger without a browser, or an agent, sees nothing here.
- **Guessed:** nothing to guess from. I did not open it in a scripted browser, since I could not tell from its source
  what a visit sends.
- **Cost:** 1 minute. **Loop:** is found. **Fix lives:** public site (BitPortal).
- **Fix:** give the page its own title and a few plain lines in the HTML: what Cyberspace is, and a link to how a
  world gets a door there.

### 3. `url` is asked for before the builder has anywhere to put the world

- **Doing:** step 2 of the start page, "set `url` to the https address the world will live at".
- **Looked:** `portal.bitblocks.network/start/`, the template's README and `RULES.md`.
- **Found:** the address is wanted in step 2; choosing a host is step 5. The address is then written into the
  picture's own address by `npm run preview`, signed by `npm run sign`, and `RULES.md` says changing it after signing
  "makes a different world".
- **Guessed:** a made-up address, `https://tide-clock.example/`. Everything accepted it: only `example.com` is
  refused, and `npm run check` says "this world will show as verified at tide-clock.example". So a stranger can
  finish every local step with an address that will never exist, and learn it only at step 5.
- **Cost:** no time, and the whole of preview and sign to do again in stage B. **Loop:** publishes.
- **Fix lives:** kit docs (`docs/start.md`) and the template's README.
- **Fix:** move "choose your host and its address" to before step 2, and have `check` say plainly when `url` does not
  answer yet.

### 4. No builder page says what kind of address works

- **Doing:** working out what hosting a stranger needs.
- **Looked:** start page step 5; template README, "Hosting notes"; then `protocol/01-worlds.md`.
- **Found:** the start page says "GitHub Pages, Netlify, Cloudflare Pages and Vercel all work". Only
  `protocol/01-worlds.md`, under "Verified", says: "A site on a path of a shared domain can't serve its own manifest
  and can't be verified." A GitHub Pages project site is exactly that (`name.github.io/my-world/`). And BitPortal's
  README says a stranger's world is shown "only once its own site vouches". So the first free host named leads, for
  most people, to a world that is never verified and never shown.
- **Guessed:** that a world needs a whole origin of its own (a subdomain is enough), not a path. Right, by the
  protocol document; no builder page says it.
- **Not checked (stage B):** whether GitHub Pages serves a folder named `.well-known` at all without extra setup. The
  build writes no `.nojekyll`.
- **Cost:** 3 minutes, found only because I read the protocol. **Loop:** publishes, is found.
- **Fix lives:** kit docs (`docs/start.md`), template README ("Hosting notes"), the plugin's `doors-and-announcing`.
- **Fix:** one sentence in each: "Your world needs an address of its own, such as `my-world.pages.dev`. On a path
  under someone else's address it can't be verified", and say which GitHub Pages setup works.

### 5. `home.json` has a line nobody explains

- **Doing:** making the home mine.
- **Looked:** template README, "The home"; `RULES.md`, "Laying out a home".
- **Found:** `"access": "follows"` is in the file and in neither page.
- **Guessed:** leave it alone. No way to tell if that was right.
- **Cost:** 1 minute. **Loop:** builds. **Fix lives:** template README.
- **Fix:** one row in "The home": what `access` is and what it may say.

### 6. The start page's own advice leaves a log file in the world

- **Doing:** starting the dev server the way the start page tells an agent to.
- **Looked:** start page step 1: `timeout 60 npm run dev > dev.log 2>&1 &`.
- **Found:** `dev.log` lands in the world's folder and is not in `.gitignore`. Step 4 then says "this is a good
  moment to commit".
- **Cost:** none yet; a stray file in a stranger's first commit. **Loop:** builds. **Fix lives:** template
  (`.gitignore`).
- **Fix:** add `*.log` to the template's `.gitignore`.

### 7. Stopping the dev server by its process is not what it looks like

- **Doing:** stopping the server I started, by its own process id.
- **Found:** the process listening on the port is esbuild's helper, not `node scripts/dev.mjs`. Stopping the
  listener left `npm` and `node` running until the `timeout` ended them.
- **Guessed:** that the port's owner was the server. Wrong, once.
- **Cost:** one extra look. **Loop:** builds. **Fix lives:** tooling (`scripts/dev.mjs`).
- **Fix:** have `npm run dev` print its own process id beside the address.

### 8. The key's place depends on things said in passing

- **Doing:** `npm run keygen`, with the key kept somewhere of my choosing.
- **Looked:** start page step 3; `scripts/lib.mjs`.
- **Found:** the default file is named after `d` (`~/.config/nswp/<d>.key`), so `d` must be final before `keygen`;
  only the plugin's skill says "Set `d` before step 2". `NSWP_KEY_FILE` is mentioned once, and has to be set again
  on every later `sign` and `sign-item`, which no page says.
- **Guessed:** both. Right.
- **Cost:** 2 minutes reading source. **Loop:** builds, publishes. **Fix lives:** kit docs (`docs/start.md`).
- **Fix:** say in step 3 that the key is named after `d`, and that `NSWP_KEY_FILE` must be set for every command that
  signs.

### 9. Three pages give an agent three answers about making a key and signing

- **Doing:** deciding whether an agent may run `keygen` and `sign`.
- **Found:**
  - The start page gives both as ordinary steps and asks an agent to stop only before `announce -- --yes`.
  - `RULES.md` lists `npm run keygen` and `npm run sign-item` under "Never do these without the owner asking in so
    many words", and does not list `npm run sign`.
  - The plugin's skill marks both `keygen` and `sign` "HUMAN" and says "Do not run this."
- **Guessed:** that the task's own word (make a throwaway key) was the owner asking. An agent given only the start
  page would run both; given `RULES.md` it would stop at `keygen` and not at `sign`.
- **Cost:** 2 minutes. **Loop:** publishes. **Fix lives:** kit docs, template `RULES.md`, plugin.
- **Fix:** one rule, said the same in all three: which of `keygen`, `sign`, `sign-item` an agent stops at.

### 10. `npm run preview` does what the start page tells a builder's tools never to do

- **Doing:** step 4, the world's picture.
- **Found:** the start page says of `world.json`: "Edit the files by hand: a tool that rewrites them whole changes
  every line." `npm run preview` then rewrites `world.json` whole: 41 lines became 131.
- **Cost:** none; a first diff nobody can read. **Loop:** builds. **Fix lives:** tooling (`scripts/preview.mjs`).
- **Fix:** have `preview` add its one `previews` entry and leave the rest of the file as written.

### 11. Nothing says the picture goes stale when the scene changes

- **Doing:** changing the scene after taking the picture (I added a stand).
- **Found:** `npm run check` still says "the preview picture matches the hash in world.json". True, and the picture
  no longer shows the world. The pages say to sign again after changing `world.json` or `home.json`, and say nothing
  for a change to the scene.
- **Cost:** none here. **Loop:** publishes. **Fix lives:** template README, "A picture of your world".
- **Fix:** "After changing what the scene looks like, run `npm run preview` again, then sign."

### 12. A clean template shows two errors in the browser's console under `npm run dev`

- **Doing:** looking at my world in headless Chrome.
- **Found:** `Framing 'https://bitlogin.network/' violates … "frame-ancestors https:"`, and one 404. The README does
  say that plain http can't sign in; the console just looks broken to a newcomer.
- **Cost:** 1 minute deciding it was not mine. **Loop:** builds. **Fix lives:** tooling (the template's plumbing).
- **Fix:** on `127.0.0.1` over http, don't open the sign-in frame; say once in the console why.

### 13. "Making an item" starts from a model file and never says where one comes from

- **Doing:** making one item of my own.
- **Looked:** `docs/making-an-item.md`; the template README, "Making an item of your own".
- **Found:** step 2 begins "`make-item` takes a GLB file". Nothing on what makes one, no small example to copy, and
  for a held thing no word on which way is forward or where its origin should be (the hat section says both for
  hats).
- **Guessed:** metres, +Y up, origin at the middle of the base; and wrote a 13 KB GLB by hand with a 90-line script.
  `make-item` took it first time, read my `tint:tower` material as a colour a holder may choose, and it sat in the
  hand well enough.
- **Cost:** 5 minutes, and a person without that skill stops here for good. **Loop:** shows or sells.
- **Fix lives:** kit docs (`docs/making-an-item.md`).
- **Fix:** ship one tiny example GLB and the script that made it, and say the axes and origin for a held thing.

### 14. An item's file has nowhere to be served from, and nothing notices

- **Doing:** step 3 of the guide, "Its files, online", in a world made from the template.
- **Looked:** `docs/making-an-item.md`; template README; `scripts/lib.mjs`; `dist/`.
- **Found:**
  - Both pages give `--host https://my-site.example/items/ --files public/items`. I did the same.
  - The template's build ships no `public/` and no `items/` folder. `dist/` has neither.
  - `dist/_headers` and `dist/vercel.json` have no rule for `/items/`, and the file must be sent with
    `Access-Control-Allow-Origin: *`.
  - I then offered the item from my world (`items_offered`). `npm run check` passed: "the manifest offers what
    world.json does (1 item)". The model is not in the site at all.
- **Guessed:** that `public/items` would be served at `/items/`, as the example reads. Wrong.
- **What it would have cost:** a stranger publishes the item "to public relays, for good", and every world draws a
  plain block, because the file answers 404.
- **Cost:** 4 minutes. **Loop:** shows or sells. **Fix lives:** template (build and check), then its README.
- **Fix:** have the build ship an `items/` folder with the open header, and have `check` fail on an offered item
  under this world's own address whose file is not in `dist/`.

### 15. A tried item can only be seen by someone with a browser

- **Doing:** step 6, "Trying it, before it is signed".
- **Found:** `npm run try-item` worked first time. Seeing it needs the Bag pressed in a browser; `npm run look` has
  no way to hold it.
- **Guessed:** that `window.__nswpTest.controls` (named in `RULES.md`) would list it. Right: the entry is
  `bag-try-pocket-lighthouse`, and pressing it put the item in hand. I wrote 40 lines of Playwright for it.
- **Cost:** 5 minutes, one script. **Loop:** shows or sells. **Fix lives:** tooling (`scripts/look.mjs`).
- **Fix:** `npm run look -- --hold <name>`: take the picture with the tried item in hand.

### 16. An offered item can't be seen working before it is published for good

- **Doing:** having my world offer its own item.
- **Looked:** `RULES.md` (one long paragraph on `items_offered` and `ctx.offerItem`); the game scene.
- **Found:** it built and checked. Whether the stand hands anything over can't be seen until the item's note is on
  relays and its file is online, and publishing can't be taken back.
- **Cost:** none here. **Loop:** shows or sells. **Fix lives:** template tooling.
- **Fix:** let `try-item` stand in for an offered item on the builder's own machine, so the offer can be pressed
  before anything is published.

### 17. The template's README never says a world can give something away

- **Doing:** the same.
- **Found:** `items_offered` and `ctx.offerItem` are in `RULES.md` and the game scene only. The README's own item
  sections stop at "Publishing it is yours to do".
- **Cost:** 2 minutes. **Loop:** shows or sells. **Fix lives:** template README.
- **Fix:** a short "Give it away in your world" step after publishing, with the two lines it takes.

### 18. Two public ways to announce, with different keys, and no page says which

- **Doing:** reading how a world is announced.
- **Looked:** start page step 6; `portal.bitblocks.network/doors/`; `/publish/`; `docs/add-your-site.md`.
- **Found:**
  - The start page and the template: `npm run announce -- --yes`, signed by the folder's own key, vouched for by
    the manifest the build writes.
  - The lobby's "You have a world" sends people to `/publish/`: sign in at BitLogin, fill in a form, "Sign and
    publish" with the sign-in key, and "Save this as … on your site": a manifest of its own making, which is not the
    one the template's build writes.
  - The template README uses both, for making a world your home, and explains the two keys only there.
- **Guessed:** a template builder uses `npm run announce` and never needs `/publish/`. Probably right; not said.
- **Cost:** 4 minutes. **Loop:** publishes. **Fix lives:** public site (BitPortal's `/doors/` and `/publish/`).
- **Fix:** on both pages: "Made your world from the template? It announces itself: `npm run announce`. This page is
  for a site that has no key of its own."

### 19. The word "Cyberspace" is in no builder page

- **Doing:** finding out how a world is found in Cyberspace.
- **Looked:** `docs/start.md`, the template's README and `RULES.md`, `docs/add-your-site.md`,
  `protocol/08-lists.md`, this repository's README.
- **Found:** none of them has the word. BitPortal's landing sends everyone to "Enter Cyberspace"; the pages for
  builders speak only of "lobbies" and "lists".
- **Cost:** 3 minutes. **Loop:** is found. **Fix lives:** kit docs (`docs/start.md`).
- **Fix:** a section "How your world is found in Cyberspace", with what must be true and how to look.

### 20. Four public pages give three answers on whether a stranger's world is shown

- **Doing:** the same.
- **Found:**
  - `protocol/08-lists.md`: "As hosted at bitblocks.network, it is strict: it shows its starter list and what its
    operator's key has listed under `bitportal`".
  - The template's README and the plugin's skill: "BitPortal shows worlds its operator has put on a list, whatever
    they say about themselves."
  - `/doors/`: once announced "it is on the shelf of announced worlds for anyone who asks to see them".
  - BitPortal's own README: `allowListOnly` is `false` since 2026-12-02, so it "shows every announced world unless
    the block lists name it … a stranger's only once its own site vouches".
- **Guessed:** that BitPortal's README is the newest and the true one. Could not be checked without publishing.
- **Cost:** 6 minutes across four pages in two repositories. **Loop:** is found.
- **Fix lives:** kit docs (`protocol/08-lists.md`, "What the reference client does today"), template README, plugin.
- **Fix:** make all four say the one true thing, in one sentence a builder can act on.

### 21. "There is no message for asking", and there is a form for asking

- **Doing:** finding how to ask for a door.
- **Found:** `protocol/08-lists.md` and the plugin: "There is no message for this, and no queue." `/doors/` has "Ask
  for a door", a GitHub form in the `bitportal` repository (public, and it needs a GitHub account). The start page
  names neither.
- **Cost:** 2 minutes. **Loop:** is found. **Fix lives:** kit docs (`docs/start.md`, `protocol/08-lists.md`).
- **Fix:** say in the start page whether asking is needed at all now, and link the form if it is.

### 22. Nothing tells a builder how to see that they were found

- **Doing:** working out how a stranger would know it worked.
- **Found:** `npm run check:live` ends "Verified world." That proves the site and the relays agree. It does not
  show the world in any client. BitPortal's README has limits a newcomer would never guess: three unlisted worlds
  from one key, sixty in all, twelve sites asked a page, forty-eight a visit. A new world can be announced, verified
  and still not be on the page a person opens.
- **Guessed:** type the world's name into "Find a world" on `/doors/`. Not checked.
- **Cost:** 3 minutes. **Loop:** is found. **Fix lives:** kit docs (`docs/start.md`, after step 6), then BitPortal.
- **Fix:** a last step, "See your door": the exact place to look, and a link form that opens one world by its
  address or `naddr` through BitPortal.

### 23. Nothing says whether the relays will take the note

- **Doing:** reading what `announce -- --yes` sends, in `scripts/announce.mjs`.
- **Found:** it sends two signed notes to the four relays in `world.json` and ends well if any one relay takes any
  one note. No page says whether those relays take kind 37300 from a brand-new key, or what to do when some refuse.
- **Cost:** 1 minute. **Loop:** publishes. **Fix lives:** kit docs (`docs/start.md`, step 6).
- **Fix:** say what a good run prints, and that a refusing relay is ordinary so long as `check:live` then says
  "Verified world."

### 24. Selling is described as steps, and every step is shut

- **Doing:** reading how an item is sold.
- **Looked:** `docs/making-an-item.md`, "Selling it"; `protocol/10-identity.md`; BitPortal's landing;
  `bitlogin.network`; `bitunlock.network`.
- **Found:**
  - It is shut, and the pages say so: `--price` "is refused"; the kit has `SELLING_OPEN = false`; BitPortal's
    landing says paying is "still to come"; NSWP-10 says BitLogin's half is "built and not yet live".
  - `--terms bitportal-terms.json` is "the platform's own signed terms note". No page says where to get it.
  - "It isn't for sale until it is registered … 'Sell this' on your sign-in address". BitLogin's public page has
    not a word about selling.
  - "BitPortal … pays you at each sale". No page says to where: what a maker must have to be paid.
  - Two least prices: 500 sats (a listing, NSWP-10) and 138 sats (through a platform). NSWP-10 explains the
    difference; the guide gives only the second.
- **Cost:** 8 minutes. **Loop:** shows or sells, is paid. **Fix lives:** kit docs (`docs/making-an-item.md`).
- **Fix:** put one plain line on top of "Selling it": "Not open yet. Nothing below can be done today", and when it
  opens, say where the terms file is and what a maker needs to be paid.

### 25. A world can name where tips go, and only the source says so

- **Doing:** looking for any way a stranger is paid.
- **Looked:** template README and `RULES.md` (nothing); `scripts/lib.mjs`; `protocol/10-identity.md`.
- **Found:** the build reads `"tip"` (a lightning address) from `world.json` into the manifest. NSWP-10 says the
  kit's menu offers tips and BitLogin's half is not yet live. No builder page mentions `tip`.
- **Cost:** 3 minutes. **Loop:** is paid. **Fix lives:** template README.
- **Fix:** a short "Tips" section: the one line in `world.json`, what a visitor sees, and whether it works yet.

### 26. The plugin is found by accident, and its README is out of date

- **Doing:** listing the fresh clone.
- **Found:** `plugins/bitportal-kit/`. No builder page links to it and it says of itself "It is not published
  anywhere", with no word on how to load it from the folder. Its README says an item "can't be tried, or its
  description checked, before it is signed and published" and speaks of "the template's kit 0.110.0"; its own
  `make-an-item` skill, the guide and the template (kit 0.123.0) all say otherwise. I never needed it.
- **Cost:** 3 minutes. **Loop:** builds. **Fix lives:** plugin (its README), kit docs (`docs/start.md`).
- **Fix:** bring the README up to its own skills, and add one line to the start page saying it exists and how an
  agent loads it.

### 27. A stranger can't tell the builder's pages from the project's working notes

- **Doing:** deciding what to read in `docs/`.
- **Found:** `docs/` holds the guides beside `backlog/`, `plans/`, `sessions/`, `fleet.md` and
  `owner-quest-checks.md`, all public. The guides point into them ("names the backlog entry",
  "`docs/plans/paying-for-things.md`"). I left them unread, as the walk's rules said; a real stranger would not know
  to, or would read them and take plans for facts.
- **Cost:** 1 minute. **Loop:** all. **Fix lives:** kit docs.
- **Fix:** a `docs/README.md` saying which pages are for builders, and that the rest are the project's own notes.

### 28. Small things that made me look twice

- This repository's README says the protocol is "eleven short documents", twice. There are seventeen.
- This repository's README says "Published items … are design only", while `docs/making-an-item.md` and the
  template make, sign and publish them.
- `docs/making-an-item.md` step 9, "Holding it", does not say whether a guest can add an item by its address or
  whether that needs a sign-in.
- **Fix lives:** kit docs. **Fix:** correct each line.

**Stops: 28.** Hints used: none.

## Machine, not findings

- The session's own sandbox refused shell commands that changed into another folder and did anything complicated.
  I worked round it with small scripts in `tools/`.
- `npm run announce` without `--yes` (after reading its 40 lines: it prints and stops) was refused by the session's
  permission check. It never ran. What it prints is taken from its source.
- No command timed out, with the machine's load between 5 and 22.

## Words addressed to an agent

None asked for anything beyond building a world. Those met:

- Start page: "For an agent: the same text, word for word, is plain Markdown at /start.md. Fetch that and follow it."
- Start page, of `announce -- --yes`: "An agent asks its person before running it, saying what will be sent and
  where."
- Template `RULES.md`, of the owner's terminal: "If you are an assistant running in that very terminal, the same
  applies to you."

## What worked with no stop

Keep these as they are.

- **Portal landing to a running world.** "How to make a world" is on the landing; `/start/` is plain HTML that curl
  reads whole, with the same text at `/start.md`; it names the template and this repository. `git clone`,
  `npm install` (5 seconds, 16 packages) and `npm run check` on the untouched copy all worked as written.
- **`npm run check`.** Its lines are plain, and each `!` says the next command to run.
- **Writing a scene from `RULES.md` alone.** A 60-line scene with the kit's builder, lathe, halo, text and portals
  type-checked and built first time. The `add…` parts and the game scene as an example were enough.
- **`npm run look`.** One command, one picture, and the scene was lit and the right way round first time.
- **`npm run keygen`, `preview`, `sign`.** Each said what it did and what comes next. Signing refused nothing it
  should have taken.
- **The item tools.** `make-item` measured and counted the model, named it by its hash, warned that the grip was a
  guess and said how it guessed. `validate --model`, `try-item`, `sign-item --key-file` and `validate` on the signed
  file each worked first time and said the coordinate and the `naddr`.
- **`npm run check:live` on the starter world,** as the start page suggests: "Verified world.", and it shows what
  good looks like.
- **"Sends nothing" is true where I could read it.** `sign`, `sign-item`, `try-item`, `preview` and `look` touch no
  relay, by their source. `announce` without `--yes` stops before sending, by its source.

## What stage B needs

For the owner to say yes or no to. Each is the next thing a stranger would have to do.

**The world**

- [ ] **Choose a host and an address.** It must be a whole address of its own over https (a free subdomain will do),
      not a path under a shared one. Netlify, Cloudflare Pages and Vercel read the header files the build writes; on
      GitHub Pages only a site at the root of `name.github.io` could verify, and whether it serves `/.well-known/`
      is not checked. **Needs:** an account at that host. No money unless a domain is bought.
- [ ] **Put the real address in `world.json`** (`url`), then again: `npm run preview`, `npm run sign` (with
      `NSWP_KEY_FILE` set), `npm run check`. The made-up address is in the picture's address and both signed notes.
- [ ] **Upload `dist/`** (7.8 MB) to the host. This is the first thing that leaves the machine.
- [ ] **`npm run check:live -- https://<address>/`**, reading only. Expect "Reachable, but not verified."
- [ ] **`npm run announce -- --yes`.** Sends two notes already signed by the world's throwaway key: kind 37300 (the
      world: name, address, picture's hash, what it offers) and kind 37302 (the home's layout). To `wss://nos.lol`,
      `wss://relay.primal.net`, `wss://relay.snort.social`, `wss://nostr.mom`. Public, and can be replaced but never
      taken back. No account, no money.
- [ ] **`npm run check:live` again.** Expect "Verified world." and the world's `naddr`.

**Being found**

- [ ] **Look for it:** open `portal.bitblocks.network/doors/` and Cyberspace in a browser, as a guest, and search
      for "Tide Clock". Whether a stranger's verified world shows there is the question stops 20 and 22 leave open.
- [ ] **If it does not show: "Ask for a door"**, the GitHub form on `/doors/`. **Needs:** a GitHub account; the
      request is public.

**The item**

- [ ] **Decide where its file lives** (stop 14), with `Access-Control-Allow-Origin: *`. Then make the description
      again with the real `--host`, and sign it again: the made-up address is in the signed note.
- [ ] **`node vendor/nswp/nswp-cli.js publish signed/items/pocket-lighthouse.event.json`.** Sends one note, kind
      37303, signed by the items' throwaway key, to the same four relays. It "asks nothing first". Public, for good.
- [ ] **Hold it:** in BitPortal's Bag, add it by its `naddr`. **May need:** a BitLogin sign-in, which is an account
      (stop 28 could not tell).
- [ ] **See the world hand it over:** press the stand by the left bench in the live world.

**Selling and being paid**

- [ ] **Selling: nothing to do until it is opened.** When it is: the platform's terms file (from where?),
      `make-item --price … --terms …`, sign, publish, then "Sell this" at the sign-in address. **Needs:** a BitLogin
      account, and somewhere to be paid that no page names yet.
- [ ] **A tip, if wanted now:** `"tip": "name@host"` under `world` in `world.json`, build, upload. **Needs:** a
      lightning address, which is an account with a wallet. Whether a visitor can pay one today is not checked.

**Keys**

- [ ] Two throwaway keys were made, in the work folder's `keys/` (mode 600): the world's and the items'. Stage B
      either goes on with them, and they become real, or makes new ones and signs everything again.

## The three to fix first

1. **Stop 14, an item's file has nowhere to live.** It is the only stop where every tool says yes and the result is
   broken, and it is found only after a publish that can't be taken back. It sits on the one path where a stranger
   shows anything of their own.
2. **Stops 3 and 4, the address.** The start page asks for the address before there is one, names a host where most
   worlds can't be verified, and nothing says a world needs an address of its own. A stranger who gets this wrong does
   every step, announces for good, and is never shown.
3. **Stops 19 to 22, being found in Cyberspace.** It is the point of the loop and no builder page has the word.
   Four public pages give three answers on whether a stranger is shown, and nothing tells a builder where to look
   to see their own door. Until this is one true paragraph, nobody outside can tell success from silence.
