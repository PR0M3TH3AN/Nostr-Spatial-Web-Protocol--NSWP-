# Close the loop once: a stranger builds a world, is found, sells or shows something, and is paid

- **Asked:** 2026-12-03. The owner asked: "do you think i am assembling a
  valuable stack of capability and functions here?" The orchestrator's
  answer was yes, with the value still mostly unproven, and that the next
  jump is not another capability but one whole loop a stranger can do
  without him. The owner: "lets focus on closing that loop once the
  faults are fixed."
- **Who:** the orchestrator (the walk, the list of what stops it, the
  order); then whichever session owns each thing that stops it.
- **State (2026-12-08):** building; the last part is shut. Builds, publishes and is found are done (stage B,
  2026-12-04, NSWP 1106: The Tide Clock hosted, announced, and found in Cyberspace's Feed); all 28 stops of walk 1 are
  closed and live (kit 0.126.0). Shows something: the stranger's item is drawn in hand in its own world since kit
  0.128.0 (`a-strangers-item-in-other-worlds`). The cleared-tab sign-out is live (BitLogin 83). Selling and being paid
  are still shut.
  Earlier state: **begun 2026-12-04.** The four live faults are fixed and live (kit 0.121.0 to 0.123.0,
  bitlogin.network on the wallet-door fix); the cleared-tab sign-out (BitLogin 83) is built and waits
  for the owner's word. **Stranger's walk 1, stage A, is done:** `docs/plans/strangers-walk-1.md`
  (NSWP 1072). A fresh agent, told nothing by us, started from the two public addresses, built a
  world and a free item from public pages only, and stopped where anything would leave the machine.
  28 stops, no hint needed. Its stops are handed out (below). Stage B (a host for the stranger's
  world, and its announcement on live relays under a throwaway key) waits for the owner's yes or no.

## The loop

Someone who is not us, with only what is public:

1. **Builds a world** from the template, with the kit's plugin and its
   docs, and nothing explained to them by us.
2. **Publishes it:** their own key, their own address, their site
   vouching for it.
3. **Is found:** it stands in a hall of Cyberspace and in a search, by
   itself, for a visitor who follows nobody.
4. **Shows or sells something of their own:** an item they made, held and
   seen by another visitor; then a paid one.
5. **Is paid,** and can see that they were.

It has not been done once from end to end.

## The live faults first (the owner's word)

A blocked world still showing; Cyberspace hitching after a few minutes;
far doors opening; and what the wallet-door fix left to finish (a cleared
tab signs out). A loop that leads a stranger into those is not closed.

## How it is taken up

- **A stranger's walk, by a fresh session first:** a new session with no
  memory of ours, a throwaway key and only the public docs builds a world
  and takes it as far round the loop as it can. Every place it stops,
  guesses or has to be told is written down with what it cost. That list
  is the work, in order.
- **Then a person who is not us.** One, then a handful. What they say is
  written in their words.
- **The loop without money first.** Steps 1 to 4 with a free item need no
  lawyer and nothing switched on: they can be closed as soon as the
  faults are fixed. Step 4's paid item and step 5 run first in the
  sandbox with pretend sats; real sats wait for the owner's word and the
  lawyer, as the selling plan says.
- **New asks wait behind it** unless they are a live fault or the owner
  says otherwise. Each is still written here the day it is asked.

## What is already known to stand in the way (to be checked by the walk)

- Nothing has been tried by anyone outside. The template, its README and
  the plugin's skills have only been followed by sessions that already
  knew the answer.
- Selling is switched off everywhere, and the maker's side
  (`nswp make-item --price`) is merged and not yet released.
- A stranger's world is shown only where its site vouches, its pictures
  are held until asked for, and after the fix it waits for the block
  lists to be read: right, and each is a place a new maker may think
  their world is broken.
- Much is unseen in a real headset (`docs/owner-quest-checks.md`).

## Walk 1: how far it got, and who has its stops (2026-12-04)

- **Builds a world:** done on the walker's machine. **Publishes:** stopped at hosting. **Is found:** not
  reachable without publishing, and the public pages give three answers on whether a stranger is shown.
  **Shows something:** a free item made, tried, held and offered, as far as goes without publishing.
  **Sells, is paid:** shut (selling is switched off).
- **The three to fix first:** stop 14 (an item's file has nowhere to be served from, and every tool says
  yes); stops 3 and 4 (the address is asked for before there is one, and no builder page says a world needs
  an address of its own); stops 19 to 22 (being found in Cyberspace is in no builder page).
- **The NSWP builder,** in this order: 14; 3 and 4; the small template ones (5, 6, 7, 10, 11, 12, 17, 25);
  the small kit-docs ones (8, 9, 13, 23, 24, 26, 27, 28); 19 to 22 once BitPortal's facts are in; then 15
  and 16. Ahead of the template's press order and the glow.
- **BitPortal:** 2 (Cyberspace's page read without a browser), 18 (`/doors/` and `/publish/` say a template
  world announces itself), and the facts for 20 to 22.
- **Settled by the orchestrator (rule 11), stop 9:** an agent may run `keygen`, `sign` and `sign-item` when
  its person asked for a world or item to be made ready, since none sends anything; it always stops and
  asks before `announce -- --yes` and `publish`, saying what is sent and where.
- **How a stranger's world is shown, by BitPortal's reading of its own main (c3d6616, 2026-12-04):** with
  nobody asked, once its site vouches (`/.well-known/nswp.json` names its key and `d`, no `"listing": "deny"`),
  the operators' block lists are read and name neither it nor its maker, it isn't for adults, and it is within
  the limits: the newest 500 announcements; of worlds no list names, 3 a key and 60 in all; sites asked 12 at a
  time and 48 a visit. "Ask for a door" asks for BitPortal's own list and isn't needed to be shown. A maker
  checks their own world at `/go/#to=<naddr or encoded address>`, which doesn't use the limits; then the Search
  arm, the Feed arm, or their domain typed into the box. The builder writes this as the one paragraph for stops
  19 to 22. **Read from code, not yet seen:** no stranger's world has been published and looked for; that is
  stage B.
- **Closed so far:** stop 14, the template's half (template 200, merged 2026-12-04): an item's files live in
  `items/`, the build serves them at `/items/` open to every site, and `npm run check` fails on an item made
  here whose file isn't in `dist/`. The orchestrator ran the stranger's own item through it: exit 1 from
  `public/items`, exit 0 from `items/`. Its kit-docs half is to follow. Also merged the same day, from before
  the walk: the template's press order is the kit's (template 199). Stops 3 and 4, the template's half (template
  201, merged 2026-12-04): choosing the host and its address is the first step; a world needs a whole https site
  of its own; the build writes `.nojekyll` for GitHub Pages; `check` says a made-up address (`.example`, `.test`)
  never exists, no longer tells it "will show as verified", and says whether the address answers yet (never a
  failure; `--offline` asks nothing). Tried by the orchestrator on four addresses. The kit-docs halves of 3, 4
  and 14 are to follow as one docs PR. Stops 5, 6, 7, 10, 11, 17 and 25 (template 202, merged 2026-12-04):
  `access` explained; `*.log` ignored; `npm run dev` prints its own process id; `preview` changes one line of
  `world.json` and leaves the rest as written (tried by the orchestrator on the stranger's own file); the README
  says to take the picture again after the scene changes, how a world gives an item away, and tips ("not yet").
- **Stop 12 is the kit's, and wider than the stop:** with no sign-in address named (`"signer": ""` too) a page
  falls back to a signer beside its default Airlock, `portal.bitblocks.network/signer/`, which is 404 live and
  refuses framing (the builder, 2026-12-04). Wanted, narrowly: no address named and no client that brought the
  visitor, nothing is framed; nothing else about who may be offered as a sign-in changes in that PR, and who can
  cause which frame is written down before and after. After the docs halves, then stop 12 in the template.
- **Found on the way, not a stop:** in a headset BitPortal's room still draws the small view on the "Your look"
  card beside the Docent, and keeps a second view alive for it: its page never tells the kit how the visitor
  plays (`controls.setMoving`), traced by the builder 2026-12-04. Live today, in BitPortal only; with BitPortal
  as a one-line PR. A kit ask written down from it: a page that forgets it should be told. **Merged 2026-12-04,
  not live** (BitPortal 347; `trials/your-look.mjs` 24 of 24 in the orchestrator's run, the headset check among
  them).
- **Kit 0.124.0, live 2026-12-04,** carries the template's changes above to the Starter Home, and BitPortal's
  line fix, Home row and headset card fix (345 to 347). The stops' guide pages are still to come.
- **Kit 0.125.0, live 2026-12-04,** carries stop 12 (template 204: on a plain local address no sign-in frame is
  loaded, and the console says why once) and a page icon for every template world (template 205: the 404 for
  `/favicon.ico` the walk saw beside stop 12) to the Starter Home. Next from the builder: the guide halves of
  stops 14, 3 and 4, then the being-found paragraph.
- **Closed whole, guides and all (merged 2026-12-04, not live until the next release):** stops 14, 3 and 4
  (NSWP 1096: the item guide, the start page's "Choose where it will live" with its host table, the plugin's
  skills); stops 19 to 22 (NSWP 1097, template 208: one paragraph on how a world is found in Cyberspace, the
  same in the start page, NSWP-08, the template and the plugin, written from BitPortal's facts; a last step
  "See your door"; `nswp check` prints the link under "Verified world.", tried by the orchestrator on the
  live starter world); stop 9's rule in the template's RULES.md (template 208); and the template's room by the
  kit's one gate (template 207). Then, the same day: the small kit-docs stops 8, 9, 13, 23, 24, 26, 27 and 28
  (NSWP 1099: the key's name and `NSWP_KEY_FILE`; one rule for an agent on keys in the start page and the plugin;
  an example model and the script that makes it, which the orchestrator ran and compared byte for byte; what a
  good `announce` prints; "Not open yet" on selling; the plugin's README; `docs/README.md` telling guides from
  working notes; three wrong lines put right), and BitPortal's 2 and 18 (BitPortal 354, tried on a preview at
  the host: Cyberspace's own page and title, readable without a browser; the line on `/doors/` and
  `/publish/`). Then stops 15 and 16 (template 209: `npm run look -- --hold <name>` takes a picture with a tried
  item in hand, which the orchestrator ran on the example lantern and looked at; a tried item stands in for an
  offered one on the builder's own machine; and the Bag is there under `npm run dev` while something is tried,
  a fault of stop 12's own fix). **All 28 are closed and live (kit 0.126.0, 2026-12-04).** Stop 1 was the last: on the owner's "yes add the make a
  world button", `bitblocks.network`'s front page has "Make a world", to `portal.bitblocks.network/start/` (bitblocks
  PR 3, seen on the live page). The account of the link
  faults the walk's stop 12 led to is `docs/plans/what-a-page-believes-of-a-link.md`.
- **Stage B: the owner's yes, 2026-12-04** ("Yes please continue as you recommend", to the orchestrator's
  recommendation to host the stranger's world on a free address and announce it to the live relays). The host
  and address, chosen as the start page's table has it: Vercel, `https://the-tide-clock.vercel.app/`, a new
  project under the owner's account. A fresh agent, as the same stranger, brings the world up to date with
  today's template and makes it ready from public pages only; the upload, the announcement and the item's
  publishing are the orchestrator's hands, by the commands the public pages give. Its findings are to land as
  `docs/plans/strangers-walk-1-stage-b.md`. One thing a stranger with a new account at that host would not meet:
  under the owner's account a new project is behind his sign-in at every address, its public one too. Asked, he
  answered "Yes open what you need." (2026-12-04): that one project was switched to the host's standard setting,
  its public address open and its previews still protected; no other project was touched.
- **Stage B, done 2026-12-04, by the public pages' own commands:**
  - **Made ready** by a fresh agent as the same stranger (`docs/plans/strangers-walk-1-stage-b.md`, NSWP 1106): the
    world brought from kit 0.123.0 to 0.125.0 with one command, its item's file put in `items/`, its real address
    set, its picture and notes made again. Ten new stops written down.
  - **Published:** `dist/` uploaded to `https://the-tide-clock.vercel.app/` and `npm run announce -- --yes` run by
    the orchestrator, on the owner's yes: both notes taken by all four relays; `check:live` then said "Verified
    world."
  - **Found:** the orchestrator's read-only look at the live portal as a fresh guest: the world's own door
    (`/go/#to=<naddr>`) shows "The Tide Clock, Verified for this site" with Continue; in Cyberspace it is in the
    Feed's strangers 26 seconds in, once the block lists are read (found 15: the fourteen starter worlds and it).
  - **Shows something of its own:** the item's note published (all four relays); in the live world a press on
    the offer puts it in hand, and it is drawn as an empty outline (`a-strangers-item-in-other-worlds`).
  - **So the loop stands at:** builds, done; publishes, done; is found, done as far as a look can say (no person
    who is not us has looked); shows something, half (held, not drawn); sells and is paid, shut.
- **Stop 1, closed 2026-12-04:** `bitblocks.network` has its "Make a world" link (the owner's "yes add the make a
  world button").
- **Found on the way, not a stop:** entering Cyberspace from the room while the block lists are unread, the
  waiting line is said under "Your room" (BitPortal's `main.ts` says it before the place is set). Live
  today; with BitPortal as its own small PR. **Merged 2026-12-04, not live** (BitPortal 345): the line is said
  1.2 s after arriving, since a said line goes up to the shell at once and the new title up to 400 ms later (the
  orchestrator's first reading of the cause, the order of two statements, was wrong); its trial now holds the
  block lists unanswered until inside, so it is met on purpose (32 of 32 in the orchestrator's run at load 30).

## Real payments

**Asked 2026-12-21, by the owner:** "please do real sats for real tests", after "spend whatever you need up to 1000 sats
to test whatever. Let me know if you need more sats". Automatic tests keep using pretend sats, but no payment feature is
called done until one real purchase has gone through it: any Lightning wallet, BitLogin's wallet, one stopped after the
first code and finished later, and BitRoad's shop once a test product can be kept from strangers. The owner pays by
hand; no session moves sats. BitUnlock's session writes the one plan, with BitLogin's and BitRoad's.

## It must not

Be closed by us doing a step for the stranger, or be called closed
because each step works alone.
