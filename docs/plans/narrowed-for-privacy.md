# Where a world does less for a visitor to protect their privacy, today

Asked by the owner's standing instruction of 2026-12-04 (docs/fleet.md, rule 18): each session was asked to list
every place where function is narrowed for privacy's sake, what a visitor misses because of it, and who decided
it. Every session has now answered (2026-12-04). Nothing here is changed until the owner decides it; his answers
are written at the end as they come.

## Already decided by the owner

- **An item's files come from its maker's own site,** in any world where the item is allowed; no host of ours
  takes copies (2026-12-04; `docs/backlog/a-strangers-item-in-other-worlds.md`). The 2026-11-22 rule (only from
  hosts the visitor uses, `docs/backlog/item-file-hosts.md`) becomes a visitor's own stricter choice. The design
  is `docs/plans/item-files-from-their-makers.md`; its seven questions are with him.
- **Book pictures load from their own addresses** (2026-11-23: "if users want more privacy then they should use a
  VPN"; backlog `books-and-shelves`).

## The same thing, reported from two places

The kit makes a rule and BitPortal's own page keeps it too, so these are one decision each:

| The thing | The kit | BitPortal |
| --- | --- | --- |
| A stranger's door picture held until "See where it leads" | 1 | 1 |
| A world's own site and picture not asked until its door is opened; pictures only from a copy | 4, 5 | 2 |
| Strangers' worlds and "Check their sites" | 2, 3 | 3, 4, 5 |
| Nobody seen until "Join the room" | 6 | 7 |
| The microphone doesn't travel unless allowed | 7 | 9 |
| Item files only from hosts the visitor uses | 0 | (c) |

## For the owner to decide: the kit, the template and the protocol (the NSWP builder; 22)

Read from kit main db385f9f and template main cfccf4c ("T:" marks the template). Each entry gives what is held,
capped or off; where it lives; what a visitor misses; and who decided it, and when. Entries 1, 2 and 6 were checked
against the source by hand; the rest come from a read of the code and protocol.

### Items and files

0. **Item files and people's own avatar models come only from the viewer's own file hosts and the Grove.**
   - Where: SDK `file-hosts.ts`; NSWP-17, "Where a file is fetched from".
   - "Load people's files from anywhere" is off until pressed, stays in one world, and only off travels (core
     `settings.ts` 104-109, 218).
   - A visitor sees a stranger's item as a box.
   - Decided by the orchestrator on 2026-11-22 (25eac75b, 9b3088a8), never put to the owner. **The owner overruled it
     for items on 2026-12-04**; the design is NSWP 1114. Avatar models are question 4 there.

### Doors and pictures

1. **A stranger's door picture in a hall is held until "See where it leads"** is pressed, one door at a time (SDK
   `door-hall.ts` 13-15, 384, 521; `follow-hall.ts` 229-230).
   - A visitor sees a blank doorway.
   - Decided by the owner on 2026-12-02 ("I agree to all. Yes", backlog `a-feed-of-doors`, choice 4), built in 127306df.
2. **A hall door's "Check this site" is held:** the card says "Not checked" until the press, and the answer is kept a
   day (`follow-hall.ts` 15-17, 232-237).
   - A visitor doesn't see "Verified" by itself.
   - 5d9c957d, 2026-12-02, the builder's (the comment: "their address goes to that site only when they ask").
3. **"Worlds nobody has listed" wait to be asked** (NSWP-08, 109-123): BitPortal's lobby "Check their sites"
   (`docs/start.md` 281-283). Cyberspace already asks by itself (12 at a time, 48 a visit).
   - A visitor sees strangers' worlds only after the press.
   - 17f2b881, 2026-11-18.
4. **"Looking is private":** no world's own site (manifest, page, picture) is asked just because it is on a list; that
   waits until its door is opened or the Airlock is reached, and previews come from a mirror (NSWP-08 100-103; NSWP-04
   41-45; spec §5.7).
   - A visitor sees no live check or preview until a door is opened.
   - a6de93b5, 2026-11-18.
   - Opened a little on 2026-12-24: in a headset, a door's check may begin as the visitor stands at that door, under the
     conditions NSWP-08 now names.
5. **A world's door pictures are copied when it is built, never fetched live** (kit `sites/shared/world.ts` 751-753,
   `scripts/build-sites.mjs` 255-258; T: `scripts/doors.mjs` 15-17, `boot.ts` 288-291, README 96-104).
   - A door shows nothing new until the owner rebuilds, and a door never fetched shows a field of light.
   - Template 5f8b5c1, 2026-11-19.

### Rooms, presence, voice

6. **Nobody is in a room until they press Join**, whose words warn that it shows their IP address to the others
   (NSWP-06 6-7, 225; `room-controls.ts` 179-180; `engine-people.ts` 249).
   - A visitor sees and hears nobody until then.
   - Since rooms were built.
7. **A microphone travels to the next world only where the visitor told their own client it may**, and never without
   joined (NSWP-02 254-258; NSWP-03 `mic`).
   - A visitor arrives muted.
   - e0fa61c9, 2026-11-18.
8. **Only the open room travels:** a private room never does, and an invitation is asked about again (NSWP-02
   244-246; NSWP-03 147-150; `room-controls.ts` 52, 1152).
   - A visitor rejoins a private room by hand.
   - Mostly privacy.
9. **The reference client sends no pass on arrival:** "a world's site learns nothing about a visitor until they sign
   in there" (NSWP-10 357-365, 441-447).
   - A visitor is a guest in each world's room until signed in there once.
   - d85b9f82, v0.30.1, 2026-11-20.
10. **A plain guest is a new key, name and look every visit**, so blocks can't follow them (NSWP-10 390; NSWP-02
    303-305).
    - A guest isn't known again.
11. **Size never travels on a link,** only in the client's first word (core `settings.ts` 140, 259; NSWP-11 261).
    - A world reached by a bare link gets the standard Docent.
    - ccd53854, 2026-11-30.
12. *(Proposed, not built:)* presence status naming a world only to a chosen audience (spec §8.5).

### People, following, ratings

13. **Who you follow isn't read until the world is given `follows`**, which also lets it change who they follow. One
    gate covers four things:
    - followed people's ratings on door signs (NSWP-13 79-81, `door-ratings.ts` 24);
    - followed people first on score boards and achievements (NSWP-15 131-133, `world.ts` 655-667, T: `boot.ts` 380,
      1304);
    - the Following tab (NSWP-14 150-151, 164-165);
    - the card's Follow state (`room-controls.ts` 570-572).

    The list is public anyway, and reading is bundled with writing. 674f074d (v0.40.0), 18ed0f3b (v0.47.0),
    2026-11-20.
14. **A world never asks a relay about a visitor:** no NIP-05 check, web address, follows or profile on a card; only
    what their pass carries (NSWP-10 251-257, 284-287, 305-309).
    - A card is thin.
    - 28c693b9, v0.22.0, 2026-11-19.
15. **Scores and achievements are asked by world, never by person** (NSWP-15 98, 113-118; NSWP-16 95, 106;
    `scores.ts` 130; `achievements.ts` 170; `person-lines.ts` 9).
    - A card never shows what someone did elsewhere.
    - 6d231c54, 2026-11-20.
16. **A guest is shown no ratings** (`door-ratings.ts` 11, 64; `world.ts` 1520). Partly identity.

### Settings that travel

17. **A world's own console in a headset can't change pictures, models or chat, either way:** a world's report
    carries only comfort settings, and its own size only as off (core `menu.ts` 608-621; `menu-above.ts` 365; NSWP-02
    873-899).
    - dcf2f7a5, 2026-11-23.
18. **A client never widens pictures or models on a world's word** (`visitor-switches.ts` 1-11; NSWP-02 887-890).
    - 5f63ff3d, 2026-11-23.

Pictures, models and chat themselves default on, and travel both ways: not a narrowing.

### Looks

19. **A look is sent only if chosen at the Airlock, every trip**, and an arrival without one clears the kept one
    (NSWP-05 143-146; NSWP-03 56-57, 70-72; spec §4.3).
    - A visitor who skips the choice is seen plain.
20. **A world can never change a look or send one on a link**, so changing it means going to their client (NSWP-05
    154-158).
    - 1ddfb279, v0.19.0, 2026-11-19.

### Messages and feed

21. **"My public feed" loads the visitor's own posts only when its window is opened** (`ui/feed.ts` 13-15; `hud.ts`
    1154; NSWP-10 1615-1619). Partly performance.

### A precedent, not a narrowing

On 2026-11-23 the owner had book pictures load from their own addresses: "if users want more privacy then they should
use a VPN" (backlog `books-and-shelves` 77-87). Billboards' off switch is left to him (`ads-on-billboards` 49-53).

### Not counted, and why

- **Consent to publish or act as the visitor:** scores and achievements posted only on a press; posting, follows,
  messages and items asked for by name in the signer's window.
- **Safety against forged links and phishing:** blocks from a link added only after the visitor confirms; a pass only
  to a verified site.
- **Content consent and spam:** placeholders for worlds with a content warning; strangers' invitations without a
  portal; messages from strangers as requests.
- **Spam and load:** the 3/60 unlisted worlds and 48 checks a visit.
- **Safety:** WebAssembly off by default (T: README 546).
- **Legal:** shares off until a lawyer answers.
- **A bug fix:** Bag pictures not fetched while measuring.
- **Owner and identity rules:** guests doing less, `namedOnly`, invitations.

## For the owner to decide: BitPortal (nine)

BitPortal's own page, main 48d14b5. Each says what a visitor misses, why, and who decided.

1. **Strangers' 360° pictures are held until "See where it leads".**
   - Where: `src/walk/main.ts` 2490 (`pictureNow = … && !stranger`); `src/shared/preview.ts` 63 (`unreviewed`).
   - A visitor misses: a stranger's door in Cyberspace stands without its picture until pressed.
   - Why: privacy (the picture's host would see the visitor), and safety (an unreviewed picture isn't shown unasked).
   - Decided: the preview rule, kept for strangers by design B, approved by the orchestrator 2026-12-02.
2. **A picture BitPortal doesn't copy waits until the door is opened,** even for a world the visitor chose.
   - Where: `preview.ts` 67 (`on-open`); the lobby (`src/lobby/main.ts` 4-7); the room (`walk/main.ts` 10-12).
   - A visitor misses: a listed or saved world whose picture isn't in BitPortal's copy shows a placeholder until its
     door is opened.
   - Why: privacy only; stricter than NSWP §5.7, which would allow other storage.
   - Decided: `preview.ts`'s header ("BitPortal is stricter"); no date or person is named.
3. **The lobby shows strangers' worlds only after "Check their sites",** 12 a press.
   - Where: `src/lobby/main.ts` 378, with 76-84.
   - A visitor misses: on `/doors/`, no stranger's world until the press.
   - Why: privacy (no stranger's site is asked unasked) and load.
   - Decided: design B, 2026-12-02.
4. **Cyberspace asks strangers' sites only as the visitor walks into a hall,** never from the panel, the room or a
   page load.
   - Where: `src/walk/cyberspace.ts` 516; the room's wall shows only strangers already known to vouch
     (`walk/main.ts` 1066-1067).
   - A visitor misses: strangers' doors appear page by page as they walk, and none on the room's wall until one
     has been checked elsewhere.
   - Why: privacy and load.
   - Decided: design B, 2026-12-02.
5. **The caps on asking strangers' sites: 12 at once, 48 a visit.**
   - Where: `src/shared/verify.ts` 71 and 77.
   - A visitor misses: past 48 checks a hall ends with "That's all for now"; further strangers aren't shown that
     visit.
   - Why: privacy and load. Not only privacy: it keeps a hall from asking 500 sites.
   - Decided: design B, 2026-12-02. BitPortal's AGENTS.md says not to raise them without the owner.
6. **Search runs on the device only: nothing typed is sent to a relay.**
   - Where: `src/shared/cyberspace.ts` (the local `search` over the newest 500, `POOL_MOST`, line 20);
     `trials/cyberspace.mjs` checks "nothing typed reached a relay".
   - A visitor misses: a world older than the newest 500 announcements, or not by a known author, is never found by
     search, even by its exact name.
   - Why: privacy (the words typed) and speed.
   - Decided: the Cyberspace plan (`docs/plans/cyberspace.md`, "What stays on the device").
7. **Others are seen only after "Join the room".**
   - Where: `walk/main.ts` 13.
   - A visitor misses: in BitPortal's room nobody else is seen, and they aren't seen, until they press it.
   - Why: privacy.
   - Decided: the room's first design; no date is named.
8. **Walking into Cyberspace leaves the room's company.**
   - Where: `walk/main.ts` 2507-2509 (`presence.leave()`, said as "You've left the room's company while you're in
     Cyberspace").
   - A visitor misses: nobody is seen in Cyberspace, and those they were with lose them.
   - Why: privacy only ("where they walk in Cyberspace … is told to nobody").
   - Decided: the Cyberspace plan; no date is named.
9. **The microphone doesn't travel between worlds unless ticked.**
   - Where: `src/shared/travel.ts` 27 (default false); the Airlock's box at `src/go/airlock.ts` 846.
   - A visitor misses: arriving in a world after joining a room, they are muted until they turn it on. ("Stay in
     the room there" is ticked by default, `airlock.ts` 843: presence travels and the mic doesn't.)
   - Why: privacy.
   - Decided: the Airlock's own rule; no date is named.

Not the owner's under rule 18, said for completeness: (a) a world with a content warning shows its picture only
when asked (`preview.ts` 62: safety and consent); (b) a site's vouch is kept a day (`verify.ts` 18: load; nothing
is lost by it); (c) item files only from hosts the visitor uses (the kit's item store, used unchanged; already
being changed at the owner's word). Left out because they cost a visitor nothing: fetches with no cookies or
referrer; friends' lists asked by world, never by person; the pictures, models and items switches, on by default;
the 3-a-key and 60-in-all limits on unlisted worlds (against spam).

## For the owner to decide: BitLogin

From a read-only survey of BitLogin's `beta` code and docs, with its own check of the central lines
(`packages/widget/src/embedded/signer.ts`, `policy.ts`, `vrWay.ts`, `vercel.json`). "P" is privacy only; "P+S"
also keeps a key, sats or the sign-in safe. "No decider named" means the docs record a date and no person.

**What a world learns, and when (the four the orchestrator asked about):**

- **(a) Before sign-in, a world learns nothing of who the visitor is.** Until Allow, `state` gives only
  `{unlocked:false, offers}`; there is no silent connection (§SW15: "not to be built: a list of sites that are
  connected without asking"). Decided 2026-11-19, the owner ("one press for a new site stays"). P+S: the same
  Allow lets a site sign as them. Two exceptions, both the owner's: after one "Allow every X site", every site of
  that family gets key, name, picture and about with no prompt (`site-family.md`); and in a known family (today
  bitblocks.network) a world asking for a guest is handed a fresh guest key with nothing pressed (2026-11-25, "Yes
  to both").
- **(b) One identity, the same key in every world; consent once per site, or once per family.** Kept 30 days for a
  site BitLogin knows and 7 days for one it doesn't (`policy.ts` `grantSec`, `unknownGrantSec`); unticking
  "remember" makes it this visit only, at most 12 h; with the optional lock on, every site is this visit only.
  Decided 2026-11-19, the owner; the 7 days confirmed in take-back TB9.6. Mostly S (they bound how long a site
  can sign as them). **Against "no per-world prompts": one press per new site outside a family, and pressing
  again after 7 or 30 days.**
- **(c) While locked,** `state` says `unlocked:false` plus offers, no key or name; every other request gets a plain
  refusal, the same answer as declined, timed out, over limit or malformed ("a refusal never says why", §SW5,
  2026-11-19, no decider named). Hiding locked from declined is P; the refusal itself is S.
- **(d) What a world is never given:** the key (S); the wallet's balance, mint or tokens (P+S); files and where
  they live (P+S); the list of accounts on the device (P); purchases made at other sites (P); the login name
  (P+S). The signer frame fetches no pictures (P). An application, as opposed to a world, gets no picture or about
  (P).

**Privacy only (P): the ones he can loosen without touching safety**

1. **Applications aren't handed the profile** (picture, about): an app can't show the person's picture
   (`cryptoWorker.ts` ~1090, `protocol.ts` 229; 2026-11-19, no decider named). Half-applied today: apps do get
   `name`.
2. **A banner only on the room pass,** never in `state`, never for a guest: a world can't show a banner until a
   pass is made (`profile.ts`; 2026-11-30, for the Docent).
3. **The account list is never shown to a site,** and switching accounts at BitLogin doesn't carry to sites: the
   visitor allows again as the new account (`account-switching.md` §13; 2026-11-19, no decider named).
4. **The panel and a client exchange nothing about the visitor:** `close` gives only `{allowed}`; `gone` gives a
   why, "not who, not which key, not when" (2026-11-21 and 2026-11-23, for BitPortal's shell).
5. **Receipts: a world is told only about its own listings,** never what was bought elsewhere. The visitor's "tell
   worlds" setting is on by default; off means asked before showing (`shop-ui.js` `tellsWorlds`; 2026-11-21,
   "with the owner's say").
6. **In VR, purchases made elsewhere are hidden from a world** (`vrWay.ts` 43,
   `VR_SHOWS_BOUGHT_ELSEWHERE = false`; 2026-11-30, recorded as "the owner's to turn on").
7. **The messages permission is a separate press per site,** never for a family, kept only 7 days even at a known
   site (`signer.ts` ~690; the owner, 2026-11-20: "Yes, build it"; 7 days).
8. **Nothing published says where the visitor has been:** saves carry no world tag and their name is hidden; site
   marks are removed from follow lists; the message relay list has no mark (`saves.ts`, `follows.ts`; 2026-11-20,
   with the owner's say). Ordinary notes and scores do carry the world.
9. **A look is never signed for a guest** (`look-signed-once.md`; design only, 2026-12-03, the orchestrator; not
   built).
10. **No referrer, anywhere** (`vercel.json`, `element.ts` 527; 2026-11-19, no decider named). Costs a world
    nothing it would see.
11. **Outbound fetches to mints, lightning addresses, Blossom and sellers carry no cookies and no referrer**
    (`pay/unlock.ts`, `pay/lightning.ts`, `drive/blossom.ts`; no record). Invisible to visitors.
12. **The take-back check runs once a day, not on every load,** so relays learn less about when the visitor is
    online (`take-back.md` ~156; the owner, 2026-11-19, TB9). Its cost: a take-back done on another device may
    reach this browser up to a day late.
13. **Relays can't link the vault and the everyday identity:** separate connections, a randomized delay,
    fixed-size padding, no per-id vault filters (`spec.md` §23, `padding.ts`, `vault/sync.ts`; spec review, no
    dated decider). Not visible to worlds; costs some speed at sign-in.
14. **The profile is fetched by BitLogin, never by the world, then cleaned** (https only, name at most 48, about
    at most 280); if relays are slow (2.5 s) the world gets the key alone (`profile.ts`, `connect.js` ~241;
    2026-11-19, NSWP with the owner). Partly S: the cleaning blocks forged picture addresses.

**Also protecting a key, sats or the sign-in (P+S), listed so he sees them; rule 18 doesn't narrow these**

15. The room pass: one site, 4 h (NSWP allows 12), two a minute and ten an hour (the owner, 2026-11-19). Stops
    replay at another world.
16. Wallet, pay and tip: the site learns only that it was paid; every payment needs a press; no allowance
    (2026-11-21).
17. A wallet connection is bound to its site, never handed to another (2026-11-21).
18. A file saved or picked: the site gets the name, and an address only if the file is public; each needs a press
    (2026-11-21).
19. A hidden panel answers no, signs nothing, stops wallet checks, and lets its worker go after 5 min
    (2026-11-23).
20. The VR way is off until the visitor chooses it at pairing (pairing itself paused for safety, the owner,
    2026-11-25).
21. Follows and bag permissions: a separate press per site, never for a family (follows, the owner 2026-11-20;
    items, the owner 2026-12-02). A guest's bag changes only at the portal's own address since 2026-12-02 (the
    owner).
22. The family grant made harder: never the default, never on shared-hosting names or bare addresses; "Just this
    one" holds the offer back 30 days (the owner, 2026-11-19; first-site offer reversed 2026-11-25, "These logins
    should carry").
23. The optional lock: every site this visit only, nothing kept (the owner, 2026-11-19).
24. A guest: kept in this browser only, never published, no wallet, Files or purchases until "Secure this
    account" (the owner, 2026-11-25).
25. "Reveal private key" works only within 5 min of a sign-in or unlock (no record).

**Found on the way, not changed:** apps get `name` though the rule says apps aren't told who someone is (entry 1);
`vercel.json`'s content rule for `/signer/` allows `https:` where `sign-in-window.md` says `'self' wss:` only (the
code is wider than the page; reading a world's `nswp.json` needs https); `sign-in-window.md` 13-16 still calls the
lock not built. Designed, not built: per-site profiles; a wallet broker mode; entitlement privacy modes. Per-world
keys are recorded as "not requested".

## For the owner to decide: BitFeed (one; it reaches no visitor today)

- **An ad request carries only the page's topics, never who is looking** (`deriveAdContext`,
  `packages/adzap/src/index.ts` ~101-128; `docs/ecosystem.md`, "The §63 privacy boundary"). It sends the topics of
  the items on the page, the top 5 by count (`maxTopics`, settable), and never the viewer's identity or what they
  like. A visitor doesn't get ads matched to their own interests, only to what the page is about. Nobody is
  affected today: AdZap is in no release, not in the demo and not used by BitPortal. Sending the profile would
  need new code.
- Not a narrowing: the preference profile goes in the context and not in a published recipe; BitFeed fetches
  nothing itself; private mute entries are used whenever the app passes them; batch sizes are relays' limits;
  `holdWhileUnread` is the owner's own decision.

## For the owner to decide: BitGate (one)
- **Who reported or muted is hidden by default** (`exposeEvidence`; `packages/core/src/evaluator.js:489`, `redactEvidence` in `packages/core/src/evidence.js:166`; presets in `packages/core/src/presets.js`). When a decision hides or warns, an app gets only counts ("3 trusted reports: 2 spam, 1 nudity"), not the reporters' or muters' keys, on the social `feed` and `profile` and commerce `browse`, `detail`, `checkout` profiles; `playback`, `seller-dashboard` and BitVid compat show them. So an app on those presets can say "hidden: 3 reports" and not "hidden because alice and bob reported it". Reports and mutes are public Nostr events anyway. BitUnlock's vendored copy has the same default. One line per profile to turn on. Its docs' reason: "public surfaces get counts, appeal surfaces get identities".
- Not a narrowing on visitors: other people's private mutes (encrypted to their owner); the shadow-log rule (what operators record); v1 lists have no hidden entries.

## For the owner to decide: nswp-agents (three; all in the owner's lab pages, none in the playground world)
- **A tick-box before a conversation goes to a model or voice service.** OpenRouter refuses to start without it ("Allow remote conversation sharing before enabling OpenRouter", `src/openrouter.ts:300`); the same for JEV (`play.ts`) and ElevenLabs voice and speech-to-text (`voice-selection.ts`, `speak.ts`). Unticked, those agents and voices don't run. `play.ts` already passes `consent: true` in two places.
- **Earlier sessions' conversation reaches a model only by a separate opt-in** (`src/history.ts`, `openrouter.ts` `historyTurns`). Off, an agent doesn't remember earlier sessions.
- **The default character's prompt** (`src/core.ts:185-191`): "Remember what matters to them, but only when they agree" and "Respect the visitor's privacy, consent and the world's rules": can make the model hold back from remembering or asking.
- Not counted (they protect keys): the journal masks keys and tokens; keys held in memory and never stored. In the playground world's own code: nothing held back for privacy.

## For the owner to decide: BitUnlock (three)
- **Sellers see only a shortened buyer key** (first 8 and last 8 characters) in the tenant portal's order list and the operator console (`src/storage/tenant-reporting-store.ts` `buyerPreview`; `admin-reporting-store.ts`). A seller can't tell exactly who bought, look them up or message them. Per-buyer reporting is an open TODO ("privacy-reviewed buyer reporting").
- **Meal art (a Satisfied product) never sends the buyer's photo to the art provider**; the art is made from the text description of the dish (`src/execution/validate-input.ts`, "a privacy property the input schema enforces"). The picture follows the written description, not the photo.
- **Purchase receipts have one public tag (a `d` tag) and their relay copy is wrapped**: nobody but the buyer can see on relays who owns what, so there is no public proof of ownership.
- Not counted (guard money or keys): no keys or ids in logs, refusing private hosts, write-only secrets, prompts never returned. Promised, not built: limited keeping of buyer and product links and expired quotes.

## The owner's answers

Each is written here with his words and the date, and the work that follows is in
`docs/backlog/opened-up-for-visitors.md`.

- **The microphone travels (kit 7, BitPortal 9), 2026-12-04:** "if the user turned microphone on, it should carry
  between worlds. Try to think about the user experience. Not just close it down to the most narrow possible option."
  Open it: `docs/backlog/the-microphone-travels.md`. The orchestrator had recommended keeping it; after his second
  sentence it went back over its other "keep" recommendations and changed five.
- **Every other row, 2026-12-04:** "Take your picks", to the orchestrator's revised picks on the 26 rows then open
  (the seven item-files questions, answered in `docs/plans/item-files-from-their-makers.md` section 11, and these 19).

| The row | Entries | Decided |
| --- | --- | --- |
| Arrive in a world's room, or press Join | kit 6, BitPortal 7 | **Open:** arrive in the room and be seen at once, microphone off until turned on, with one switch for a visitor who wants to arrive unseen |
| People in Cyberspace | BitPortal 8 | **Open, as its own design for crowds:** people see each other there |
| Strangers' door pictures | kit 1, BitPortal 1 | **Open:** shown as you walk for every stranger's world that is shown at all; a world with a content warning stays behind a press |
| Listed and saved worlds' door pictures | kit 4, 5, BitPortal 2 | **Open:** fetched from the world's own site where BitPortal has no copy |
| Checking strangers' sites unasked | kit 2, 3, BitPortal 3, 4 | **Open:** on the doors page and on a hall door's card, as Cyberspace's halls already do |
| The caps on those checks | BitPortal 5 | **Raised:** 12 at once stays (speed); 48 a visit goes up to a few hundred |
| Search asks relays | BitPortal 6 | **Open:** the device first, then relays |
| Who you follow is read on sign-in | kit 13 | **Open:** reading needs no permission; changing still asks |
| A person's card | kit 14, 15 | **Open, when a card is opened:** their public profile, and what they did in other worlds |
| Your look goes with you | kit 19 | **Open:** sent to every world without choosing at the Airlock each trip |
| One press for a new site, asked again after 7 or 30 days | BitLogin (a), (b), kit 9 | **The press stays** (it is the sign-in); **the asking again goes:** a site stays allowed until taken back |
| Applications get the picture and about | BitLogin 1 | **Open** |
| What you bought elsewhere | BitLogin 5, 6 | **Open both:** shown in VR, and told to the world you are in |
| The take-back check | BitLogin 12 | **Open:** on every load, not once a day |
| A seller sees who bought | BitUnlock 1 | **Open, to the seller only:** the whole key |
| Receipts readable only by the buyer | BitUnlock 3 | **Kept;** a buyer shows a receipt to a world when they choose |
| Who reported or muted | BitGate | **Kept:** counts on public pages, names where someone appeals |
| The agent lab pages' tick-boxes | nswp-agents | **Open on the owner's own lab pages;** asked again before any of it is in a public world |
| The small ones | kit 8, 11, 16, BitLogin 2 | **Open four:** a private room travels with you; guests see ratings; your size and your banner go wherever your look goes |
| The small ones, the rest | kit 10, 17, 18, 20, BitLogin 3, 8, 13, BitFeed, BitUnlock 2 | **Kept:** a plain guest is new each visit; a world can't change your own picture, model, chat or look settings; switching accounts asks each site again; nothing published says where you have been; relays can't link the vault to the everyday key; ad requests carry page topics only (not live); meal art uses the dish's words |

Not put as rows, and so unchanged until asked: kit 12 (presence status, not built), kit 21 (the feed loading when
opened, partly speed), BitLogin (c), (d) and 4, 7, 9, 10, 11, 14, and everything listed as also guarding a key, sats or
the sign-in.
