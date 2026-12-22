# The backlog

Every feature the owner asks for is written here the day it is asked, in
their own words, before anyone builds it. A session's memory is summarized
and forgotten; this folder is not. (The owner, 2026-11-21: "I want to make
sure these get added to some sort of backlog of features and not lost in a
session compaction process.")

One file for one thing that can be finished by itself. Each says:

- **Asked:** the date and the owner's exact words.
- **Who:** the session whose project it is. Where it has two halves, both.
- **The kit's half, and the client's half.** The owner, 2026-11-21: "The most
  important part is the kit we ship to all users and builders. And our
  framework. So that its consistent for everyone." So anything a world
  would also need is built in the kit first, and BitPortal only uses it.
  A file says which half is which, so two builders don't each guess.
- **Done looks like,** and what it must not do.
- **State:** `asked` (written down, nobody briefed), `briefed`, `building`,
  `merged` (on `main`, with the commit), `live` (on the public sites, with
  the kit's version). Nothing is `live` because it is merged.

The orchestrator keeps these. A builder changes a file's state in the pull
request that does the work. The page of what is in motion (the board,
`docs/fleet.md`) points here; this is the record.

## Up next

What is being worked on now and what comes next, in order, kept by the orchestrator and changed the day it moves.
The owner's backlog page reads this list. Each line: the item, who has it, and where it stands.

Today's order (2026-12-21), after Codex's weekend work. The owner's word of 2026-12-11 still holds: the HUD and
sign-in (phone login above all) solid before much effort goes into new worlds. Heavy checks run on the owner's desktop.

1. `fleet-on-bitagents`: BitAgents across the fleet. Chat and backlog for every Claude and Codex agent, the VR Agents
   menu release (`agents-in-world-workspace`), and the signed roster (bitlogin #256, bitportal #612). The BitAgents
   session.
2. Picking up Codex's unfinished work: the kit 0.171.0 release; the Forge deploy; the BitBrowser picker source to
   main; BitLogin #262 (the owner's yes); BitRelay's release branch `codex/agents-release-1218` into main.
3. The Forge, now with its own Claude session (`forge-own-claude-session`).
4. `bitrelay-files-tab`: BitRelay's own Files and Drive, with no BitLogin frame. The BitRelay session.
5. `landing-sound-matches-jump`: the landing sound the same as the jump. The NSWP builder, branch
   `landing-sounds-like-jumping`.
6. `bitbrowser-ad-blocking`: ad blocking in BitBrowser. The BitBrowser session.

## The order unbriefed items are taken in

Proposed by the orchestrator on 2026-11-22 after the owner asked whether
backlog items get picked up once the right session is free (they had
been jumping the queue behind newer asks). Each time a session frees up,
it takes the next item here that fits its project. The owner can reorder
it at any time; nothing in it is a decision about what an item does.

**Above everything but a live fault, by the owner's word on 2026-12-03:**
`close-the-loop`: once the live faults of that day are fixed, the next
work is one whole loop a stranger can do without us (build a world, be
found, show or sell something, be paid), taken up by a stranger's walk
and the list of what stops it. New asks are written down and wait behind
it unless he says otherwise.

**First, by the owner's word on 2026-11-23:** `menus-are-the-clients`, the
menus drawn by the client and not by each world, with the kit's menu as the
fallback. A written design first, then the kit and BitPortal's shell. It
goes ahead of everything below except a live fault; work already in hand
(own models step 2, the seat) is finished or parked at a safe point first.
Its design also covers `menu-tabs-wallet-files-order-pin` (the owner, the
same day).

**With it, the same day:** `bitlogin-panels-feel-native`: measured now by
the BitLogin session, fixed before the menu's Wallet and Files tabs (step 4).

**For the builder once the menu's step 1 is done** (while BitPortal's
session does step 2): `godot-headset-controls`, the same controls in a
headset in a Godot world as in every other.
Then `headset-menu-like-the-flat-one`, a design with pictures first.
Before both, since it is small and is the menu's own: the playback
controls of `own-music-everywhere`.
After both (the owner, 2026-11-24: "Yes, after the menu"): the trial of
`splat-worlds`, one room made of splats in a copy of the template. Only
the trial; nothing in the kit before the owner has tried it.

**After the menu, asked the same day:** `guest-accounts` (a design first),
then `items-for-guests`, which it largely replaces. In full: `items-for-guests`, items a visitor
can use without signing in, where the world and the item's maker allow it.

**Second, the same day:** `one-command-release`, everything of a release
up to the deploy in one command.

1. `room-computers-sign-in-words` (BitPortal): merged 2026-11-22.
2. `spawn-points` (kit, BitPortal session): merged 2026-11-22 (kit 0.81.0, template 129, BitPortal 194); not live.
3. `game-worlds-kit-gaps`: the presence source (after COMBATRIG's report),
   then the seated or vehicle mode (design merged 2026-11-22,
   `docs/plans/seated-mode.md`; the NSWP builder is building the fade first).
4. `rooms-start-or-join`: rooms you can see and join, with counts and a
   default.
5. `avatars-own-models`: your own model as your look.
6. `world-maps`.
7. One piece for things a world gives: `items-given-and-won`,
   `achievements-granted`, `hidden-items-easter-eggs`,
   `scores-across-worlds`, `scores-checked`.
8. `shared-physics` (a written design first).
9. `bag-icon-on-items`: merged 2026-11-22 (NSWP 331); not live.
10. Then: `door-and-airlock-skins` (after `item-file-hosts`, whose rule it
    uses), `items-scarce`, `starter-world-as-a-3d-website`,
   `rooms-stun-servers`, `tests-that-depend-on-the-clock`,
   `local-security-checks`.

**Last, and not a priority** (the owner, 2026-11-23): the agent platform,
`ai-keys-and-agents` and its nine pieces, `agents-0-contracts` to
`agents-8-a-companion-across-worlds`, in that order.
**The last phase of the agents, after all nine** (the owner, 2026-11-24:
"lets plan on the AI sub with bitunlock being the last phase of AI agents.
Seemless AI subscription."): `ai-credits-subscription`, a subscription for
agents' AI use, sold and counted by BitUnlock.

**After BitLogin's family release and the kit's half of it** (the owner,
2026-11-25: "Yes, do that"): `worlds-open-in-their-home-client`, our worlds
opening inside the portal at load, so signing in is never a popup.

New asks from the owner still go in the day they are asked; where one is
urgent (a live fault), it goes first.

## Open

| File | What | Who | State |
|---|---|---|---|
| [menu-words-with-glass](menu-words-with-glass.md) | The menu's words seen in the first frame its glass is: a stalled page showed empty glass for up to 2 s | the NSWP builder (kit menu styles) | built, 2026-12-16 |
| [doors-clear-again](doors-clear-again.md) | Every door's 360 picture clear and still again, without the water (but the Cyberspace door); soft pictures only stand-ins | the NSWP builder (kit defaults); BitPortal (its PR 568) | kit half built, 2026-12-16; Quest check 109 |
| [doors-01-spacing](doors-01-spacing.md) | A least distance between two doors | BitPortal (kit half and client half) | live (kit 0.73.0) |
| [doors-02-what-a-world-offers](doors-02-what-a-world-offers.md) | Lit and dark icons on a door for what its world offers, explained in the game on hover | BitPortal (kit half and client half) | live (kit 0.73.0; Godot and a headset look left) |
| [one-command-release](one-command-release.md) | Everything of a release up to the deploy, in one command; the deploy stays the owner's word | BitPortal session (NSWP scripts) | building |
| [prebuilt-deploys](prebuilt-deploys.md) | Every deploy is prebuilt: we build the sites, and Vercel is sent only the built output (the owner's rule, 2026-12-15) | NSWP builder; BitPortal for its own deploy script | building (NSWP 1688) |
| [menus-are-the-clients](menus-are-the-clients.md) | The menus are the client's (BitPortal's), the same in every world; a world may add a tab; the kit's menu is the fallback | design first; then the NSWP builder and BitPortal | built; BitPortal's own menu over every world is ready to switch on (BitPortal PR 237), held for the owner's word |
| [bitlogin-panels-feel-native](bitlogin-panels-feel-native.md) | BitLogin's panels (Wallet, Files and the rest) are slow; they need to feel native | BitLogin (its pages), then BitPortal (the shell keeps the panel alive) | live: native Files, Wallet and account menus through bitlogin #259 and #260 (main, 2026-12-21) |
| [menu-tabs-wallet-files-order-pin](menu-tabs-wallet-files-order-pin.md) | Wallet and Files as their own tabs; tabs the visitor can reorder; one pinned at the far left | with the client's menu design | design drafted (`docs/plans/the-clients-menu.md`); questions with the owner and the orchestrator |
| [doors-03-details-and-travel](doors-03-details-and-travel.md) | A door's details in the menus, like an item's, with "Travel here" | BitPortal (kit half and client half) | building (kit, BitPortal's room and the template merged; the engine script's Travel tab left) |
| [door-and-airlock-skins](door-and-airlock-skins.md) | Doors and Airlock chambers that wear a world's own look, published like an item, with the same information | not briefed (kit first) | asked |
| [paid-but-told-nothing-was-charged](paid-but-told-nothing-was-charged.md) | A buyer who paid is told so, never "nothing was charged"; before sales open | NSWP builder (kit); BitLogin its half | building, for 0.173.0 |
| [paid-front-room](paid-front-room.md) | The first thing in a world that asks to buy | NSWP builder | live (kit 0.73.0; no world paid) |
| [scores-across-worlds](scores-across-worlds.md) | A leaderboard shared by several worlds | not briefed | asked |
| [scores-checked](scores-checked.md) | Scores somebody has checked, not only claimed | not briefed | asked |
| [achievements-granted](achievements-granted.md) | Achievements a world grants, and ones across worlds | not briefed | asked |
| [items-given-and-won](items-given-and-won.md) | An item given by a world, or won | not briefed | asked |
| [hidden-items-easter-eggs](hidden-items-easter-eggs.md) | Hidden items to find across worlds, with proof of who found one | not briefed (the owner asked to think about it) | asked |
| [rooms-start-or-join](rooms-start-or-join.md) | Start a room or join one; open rooms listed with how full they are; join the best one by default; public, invite only or private; up to large servers | not briefed | asked |
| [shared-physics](shared-physics.md) | Physics that everyone in a room sees the same, and what happens when the one in charge leaves | not briefed (the owner asked to talk it through) | asked |
| [spawn-points](spawn-points.md) | Enough places to arrive at that nobody arrives inside someone | BitPortal | live (kit 0.82.0) |
| [room-computers-sign-in-words](room-computers-sign-in-words.md) | The room's computers still say "Sign in on the front page" | BitPortal | live |
| [your-computers-in-every-world](your-computers-in-every-world.md) | "Your computers" and its terminal in the client's menu over every world, not only BitPortal's room, in a headset too | BitPortal; BitBrowser | briefed |
| [avatars-own-models](avatars-own-models.md) | Your own model, size and animations as your look, in every world that allows it | BitPortal session (design: `docs/plans/own-models.md`; the owner's answers 2026-11-22) | building, parked (steps 1 and 2 merged; what was owed first is done) |
| [world-maps](world-maps.md) | Maps of the connected worlds, made by travelling, private unless shared, drawn as a graph | not briefed | asked |
| [lists-dated-in-the-future](lists-dated-in-the-future.md) | A list of worlds signed with a fast clock can pin itself | NSWP builder | live since kit 0.78.1 (NSWP 293) |
| [gate-shut-for-a-moment](gate-shut-for-a-moment.md) | Someone just invited can be told a world is shut, for a moment, before they are let in | NSWP builder | asked |
| [headset-casual-and-intense](headset-casual-and-intense.md) | Casual or intense: asked once at a desk; in a headset intense by default with a note the first time (2026-12-11); kept in synced settings; a phone always casual | BitPortal (kit and room) | building (intense lost at every door: being fixed; offered once on entering VR) |
| [rooms-stun-servers](rooms-stun-servers.md) | Every room asks Cloudflare's and Google's STUN servers, who see each joiner's address | not briefed | asked |
| [item-file-hosts](item-file-hosts.md) | An item's files are fetched from any host its maker chose, which can learn the address of everyone in the room | BitPortal session (the rule decided 2026-11-22) | building |
| [fullscreen-button-and-escape](fullscreen-button-and-escape.md) | A full-screen button at the top; Escape opens the menu first | NSWP builder | live (kit 0.78.0) |
| [jump-sound-two-steps](jump-sound-two-steps.md) | The jump sounds like two footsteps, a little louder | NSWP builder | live (kit 0.78.0) |
| [bag-icon-on-items](bag-icon-on-items.md) | Items in your bag show a bag in their corner; the rest are greyed out | NSWP builder | live |
| [own-music-everywhere](own-music-everywhere.md) | Your own music keeps playing across worlds, gets proper playback controls, and can play from your BitLogin files | BitPortal (step 2), NSWP builder (controls), BitLogin (files, step 4) | asked; the controls: merged (a490259) |
| [wavlake-radio](wavlake-radio.md) | Wavlake in the music tab: search and play any song or album from Wavlake's catalog, at a desk, on a phone and in a headset | the NSWP builder (the kit's music tab); BitPortal (through doors) | building |
| [cyberspace-follow-each-others-searches](cyberspace-follow-each-others-searches.md) | Cyberspace: people in a room see each other's searches and follow each other into their halls and through new doors | BitPortal; the NSWP builder for the kit's shared hall | briefed |
| [music-in-sync](music-in-sync.md) | The Cathedral's players, and music in general, in sync: the parts, the figures and two devices together | Performance (measure); Worlds; the NSWP builder | fixes in review; a sound-delay nudge for Bluetooth next |
| [choir-faces-while-singing](choir-faces-while-singing.md) | The Cathedral's choir: each singer's face follows its own singing (a new fault) | Worlds | briefed |
| [music-check-refuses-silent-singers](music-check-refuses-silent-singers.md) | `nswp music check` fails a served singer with no notes or syllables, so the carols' faceless choir can't come back unseen | the NSWP builder | asked |
| [arm-menu-holds-still](arm-menu-holds-still.md) | In a headset, the menu on the arm holds still from the frame it opens, so a quick press on a tab lands (it slid up to 10 cm as it unfolded) | the NSWP builder | merged; Quest check 83 |
| [arm-menu-pressing-hand](arm-menu-pressing-hand.md) | In a headset, the menu on the arm stays with its arm: a hand pressing or pointing at it never takes it to its own wrist (BitPortal saw it jump there and stay open) | the NSWP builder | live since kit 0.167.0; Quest check 108 |
| [room-key-says-room](room-key-says-room.md) | The room's key on the bar says "Join room" / "Leave room": inside a world, "Leave" alone read as leaving the world | the NSWP builder | built, in its PR |
| [tab-row-cut-mid-word](tab-row-cut-mid-word.md) | The menu's tab row never ends on half a tab: at 375 wide "Pe…" by the › arrow read as broken, not scrollable | the NSWP builder | built, 2026-12-16 |
| [note-stands-where-flat-has-it](note-stands-where-flat-has-it.md) | headset-menu-same's note.y: the trial gave the drawing a said line's whole text, not the words shown; the headset now leaves More its own line where the flat strip wraps it | the NSWP builder | built, 2026-12-16 |
| [juke-newcomer-asks-only-the-host](juke-newcomer-asks-only-the-host.md) | A jukebox newcomer asked each earlier member's time in turn as their answers came in random order (19 to 38 pings for six, 18 needed); the host now answers at once | the NSWP builder | merged (NSWP 1877); a host leaving as someone joins: built |
| [headset-menu-on-the-arm](headset-menu-on-the-arm.md) | In a headset, the menu lives on the forearm: palm up shows the arch, the other hand opens the full menu with its bar there; no button opens it; worlds own every face button. A world's own tile beside the arch on every device; today's flat HUD, unchanged in place, reached by one step where a world has the screen | the NSWP builder; the template; BitPortal; BitBrowser | live since kit 0.149.0 (2026-12-09), not yet in a Godot world; owner's Quest check 77 |
| [godot-headset-controls](godot-headset-controls.md) | A Godot world has no way to move in a headset: the same controls as every other world | NSWP builder | live (kit 0.85.0 to 0.98.0: NSWP 419, 423, 440, 628, 632); not yet seen in a headset (Quest checks 3, 4, 12, 23) |
| [panel-leaves-the-pointer-with-the-world](panel-leaves-the-pointer-with-the-world.md) | BitLogin's panel comes up over a world that still holds the pointer and the keys; Escape frees it and also ends full screen | NSWP builder (the kit); BitPortal (the check in the real shell) | live since kit 0.88.0, its race mended in 0.89.0 and 0.91.0's menu; full screen by hand is the owner's |
| [wallet-robust](wallet-robust.md) | "Your wallet couldn't be opened" with sats in it; and what robust has to mean for the wallet | Bitlogin | live: the wallet opens without a refresh after a release (d3b2b37), an account can't be registered over (a40e4ed); restoring from a seed built on BitLogin's beta, sent back after review, not live |
| [rooms-that-fill-and-always-connect](rooms-that-fill-and-always-connect.md) | Two people in a room always connect (a TURN fallback), it says when not, and rooms fill one at a time | the NSWP builder; a relay server, the owner's word | building (2), (4), (3); TURN priced, set up on the owner's word |
| [worlds-with-their-own-server](worlds-with-their-own-server.md) | A world may name its own server (game state, voice) for more players than peer to peer allows, or one true copy; Nostr keeps finding and identity | a design first, with the owner; then the kit, protocol, a reference server | asked (the owner, 2026-11-25): work towards it |
| [sign-in-where-it-is-asked](sign-in-where-it-is-asked.md) | A "Sign in" press wherever a menu says to sign in, not "it is under You" | the NSWP builder; BitPortal | built in the kit (`signInHere`), not merged; BitPortal's own lines are its own |
| [state-carried-through-doors](state-carried-through-doors.md) | Ammo in the clip, health, what is in hand, handed to the next world at the door, faster than Nostr; Nostr kept as the durable copy | a design first (the builder, the orchestrator); then the kit, BitPortal, the items' box | asked (the owner, 2026-11-25) |
| [agent-skills-one-system](agent-skills-one-system.md) | Agent skills as one system, with docs and tooling a coding agent can follow, shared on Tessera | the playground; then the kit | asked (the owner, 2026-11-25): one system first |
| [a-robot](a-robot.md) | A bipedal humanoid robot, concepts first | the 3D artist; later the playground and the kit | four concepts with the owner (2026-11-25) |
| [a-3d-artist](a-3d-artist.md) | A 3D artist session: concept art in an in-house style he picks from examples, hand-modelled meshes by Blender Python with collision, Tron-like VR textures, his approval by pictures before anything is placed | a new session, coordinated by the orchestrator | its first prompt written (2026-11-25); not started |
| [things-to-pick-up-and-an-inventory](things-to-pick-up-and-an-inventory.md) | Things lying in a world that can be picked up, and an inventory to choose between several | a design with the owner first; then the kit, BitPortal | asked (the owner, 2026-11-25) |
| [seats-and-solid-things](seats-and-solid-things.md) | A seat has one side to sit from; benches, lamps and plants are solid; legs bend to sit | the playground first; then the kit's pieces | the playground's half built and watched by the owner (2026-11-25); the kit's half asked again by the owner 2026-12-04 ("benches throughout each world … sitable … collision"): a design note first, then built |
| [the-mark-everywhere](the-mark-everywhere.md) | The menu button is the quiet corner's mark everywhere, with no words, still in the world's colours; and the same mark as the app's icon | the NSWP builder; then BitPortal, BitBrowser | live (kit 0.91.0, 2026-11-25): the button, its hover hint, the sites' icons; BitPortal's icon and the headset look left |
| [relays-chosen-well](relays-chosen-well.md) | Relays chosen, sent to, looked through and repaired the same way everywhere (NIP-65, NIP-66, NIP-11); a note isn't sent until enough relays took it, and "none" isn't said on one relay's word | the NSWP builder; then BitLogin, BitUnlock, BitGate | the mends live (kit 0.90.0, 2026-11-25), and the "still looking" line (0.91.0); the written design for one relay code everywhere not started |
| [phone-no-bar-in-the-arcade-and-an-empty-bag](phone-no-bar-in-the-arcade-and-an-empty-bag.md) | On a phone the Arcade has no bar (its quiet form, as built), and the Bag lists nothing for the signed-in owner | the NSWP builder; BitPortal | live (kit 0.90.0, 2026-11-25): the bar on a phone, and the bag found on any of his relays; a real phone not yet tried |
| [menu-one-size-and-motion](menu-one-size-and-motion.md) | The menu keeps one size on every tab, so the tab strip never moves; what is in it comes in with a short motion; it opens and closes as fine lines that fill in | NSWP builder (the kit's menu, then the headset's); BitPortal by vendoring | one size live (kit 0.88.0, mended in 0.89.0 and 0.90.0); the motion built and its look approved by the owner (2026-11-25), for kit 0.92.0 |
| [everything-in-vr](everything-in-vr.md) | Every tab and function of the flat screen in a headset too: files, purchases, sending and receiving bitcoin | the builder; BitLogin; BitPortal; BitBrowser | chosen: 2D (safer) or VR (riskier), the visitor's choice; BitBrowser's trusted panel in parallel; no purse |
| [bitlogin-from-a-headset](bitlogin-from-a-headset.md) | In a headset, BitLogin needed rarely, and then one press out to its real panel and one press back into VR; BitBrowser to show it in VR as its own | the NSWP builder; BitPortal; BitBrowser (TODO) | asked (the owner, 2026-11-25) |
| [bitlogin-account-at-its-own-site](bitlogin-account-at-its-own-site.md) | Your BitLogin account (wallet, files, purchases) reached at bitlogin.network itself, where "Try it" is today | BitLogin | asked 2026-12-03; briefed, a plan first |
| [forge-per-maker-keys](forge-per-maker-keys.md) | Forge worlds are signed by their makers' own keys; the Forge's manifest vouches only for what it hosts; the official mark comes only from curated lists | Astra (the Forge), BitPortal | decided 2026-12-15 |
| [forge-worlds-are-bitportal-worlds](forge-worlds-are-bitportal-worlds.md) | A world made in the Forge looks and works like any BitPortal world (HUD, walking, VR); the editor keeps its own UI; a full kit world (items, agents, skins as its maker allows); its agent talks like the playground bartender | Astra (the Forge); the kit for the dialogue | asked 2026-12-15 |
| [forge-game-ui-editor](forge-game-ui-editor.md) | A game UI editor in the Forge, switched on by the maker: health, stamina and "other" bars, a scrollable toolbar, an inventory, and menus (crafting, map); modular, shared and mixed like skills; the kit draws them | Astra (design), then the kit | asked 2026-12-15, after the Forge worlds fix |
| [forge-hash-to-world](forge-hash-to-world.md) | The Forge: a world stored as a signed recipe and addressed by its hash, sculpted in VR or at a desk, its meshes built on the visitor's device | Astra (since 2026-12-14; Worlds built the proof) | asked 2026-12-10; the proof built 2026-12-11, local only; 2026-12-14 the owner made it Astra's main job: edited from inside and outside at once, saved as a Nostr note, on the Quest 3S in BitBrowser; 2026-12-15 Astra runs it, live as "The Forge · Alpha" (its own key and deploys; NSWP's release no longer deploys it) |
| [bitlogin-site-my-account](bitlogin-site-my-account.md) | BitLogin's site says what is live, and its account page is "My account" (was "Try it", then "Your account") | BitLogin; the builder for the kit's row | live since 2026-12-11 (BitLogin 169 in release e328f0d) |
| [bitlogin-window-in-vr-where-windows-work](bitlogin-window-in-vr-where-windows-work.md) | In BitBrowser in a headset, BitLogin's ordinary sign-in window (passkey or password) over the world in place of the phone page | BitLogin; the kit (`identity.ts`, `windowsShownInVr`) | live since 2026-12-11 (BitLogin release e328f0d) |
| [sign-in-inside-a-headset](sign-in-inside-a-headset.md) | Signing in without leaving a headset: a guest needs none; or a short code approved on your phone | BitLogin; the kit (`outOfVr`, device keys) | Way 1 live (BitLogin 6983e66); in-world pairing paused; device keys' core to be built |
| [headset-menu-like-the-flat-one](headset-menu-like-the-flat-one.md) | In a headset, the flat screen's menu: larger, floating, the bar below tilted towards you, things coming forward under the pointer | NSWP builder | live since kit 0.98.0 (NSWP 614 to 632); not yet seen in a headset (Quest check 12) |
| [hands-in-a-headset](hands-in-a-headset.md) | In a headset, hands drawn last and over the menu; then a well-made controller with a see-through blue hand as the kit's default; and a world's own look for hands, with the kit's as the fallback | NSWP builder (the kit and the Godot add-on); a design before the second and third parts | hands drawn over the menu live (kit 0.88.0), never seen in a real headset; the controller-in-hand look asked, after the menu |
| [bodies-that-move-themselves](bodies-that-move-themselves.md) | Animation made by a small model on the device, driven by what an agent (or a person) decides: the body does the walking | a minimal trial with numbers first (`nswp-agents`), then a design; for the kit, behind `avatars-own-models` | done in the playground: walker by rules, second body, arm swing, reaching; the learned path closed on the owner's look (2026-11-25) |
| [local-decider](local-decider.md) | A decider that runs on the visitor's own device, kept in BitPortal's shell and asked by every world: beside rules and a service, and the fall-back when credit runs out | a test first (`nswp-agents`), then a design | step 1 run (2026-11-24): its line not met with the one model that has a browser build; the idea's shape holds |
| [books-and-shelves](books-and-shelves.md) | Books bound to Nostr long-form notes, read page by page with the same pages for everyone; shelves with a fixed number of places; a world's keeper placing things that stay | design first (kit) | asked |
| [ads-on-billboards](ads-on-billboards.md) | Billboards: paid ads in worlds that want them, through the owner's AdZap, paying the world's owner per click | design first (kit, AdZap, BitPortal) | asked; a future possibility |
| [bitunlock-revenue-splits](bitunlock-revenue-splits.md) | Revenue splits through BitUnlock, for paid worlds, items and skins | BitUnlock, BitLogin, the kit, BitPortal | decided 2026-12-03 (`docs/plans/selling-in-its-final-form.md`, section 13): ecash by default, BitPortal the seller, makers payees; stages 1 and 2 briefed; AdZap after |
| [said-lines-and-a-screen-reader](said-lines-and-a-screen-reader.md) | Whether a screen reader reads a said line twice when the menu moves it into or out of its sheet | to be tried with a screen reader; then the NSWP builder | not known; nothing to build until tried |
| [own-menu-late-when-framed](own-menu-late-when-framed.md) | A world's own menu is about a quarter of a second late whenever a page frames it and says nothing: the whole wait for a client's answer is paid (measured by BitPortal: 634 ms against 389) | NSWP builder: a written proposal first, then built | live (kit 0.87.0) |
| [menu-opens-on-a-tab](menu-opens-on-a-tab.md) | The word that brings the client's menu up should be able to name the tab to come up on (a world's row that opened its own menu on a tab now only brings the menu up) | NSWP builder (kit, the words) | live (the word in kit 0.88.0; a tab asked for early in 0.90.0) |
| [view-clear-of-the-menu](view-clear-of-the-menu.md) | A world should be able to keep its view clear of the client's menu: the client says how much of the view its menu covers | NSWP builder, with step 3 of the client's menu | asked by BitPortal's step 2; to be written into the plan, no code yet |
| [splat-worlds](splat-worlds.md) | Worlds made with, or entirely of, Gaussian splats (captured places), drawn in the kit's own scene with Spark; a floor model under them to stand on | a small trial first (NSWP builder), then the kit and the template | the trial is agreed (the owner, 2026-11-24), after the builder's menu work; its two downloads agreed the same day; not built |
| [guest-accounts](guest-accounts.md) | One identity across BitPortal: a guest is a generated account made automatically, and a guest or an account is known in every world without being asked | BitLogin (live, a76ff51); BitPortal; the kit | building: BitLogin's half live; the guest is the same guest in every world (the owner, again 2026-11-25) |
| [ai-keys-and-agents](ai-keys-and-agents.md) | AI provider keys kept in BitLogin (intelligence, voice, System 1, other), and AI agents in the worlds made by signed notes, paid for by each visitor's own key | design first (BitLogin, the kit, BitPortal) | asked |
| [worlds-declare-for-agents](worlds-declare-for-agents.md) | An agent that works in any world from what the world declares: things with names, places, states and what can be done with them; walkable space as data; perhaps a line on the door | `nswp-agents` (its playground first); then a design for the protocol and the kit | asked; the playground half is being built; nothing of the protocol changed; the lessons so far are in `docs/plans/agents-lessons.md` |
| [agent-skills-published](agent-skills-published.md) | Every ability a skill an agent learns and uses where the place allows it and the right things are there; skills as data that anyone can publish, perhaps through the owner's Tessera | `nswp-agents` (the shape: built in its playground); then a design (the kit, Tessera, BitLogin) | the shape is shown; publishing asked for and not designed |
| [agent-game-trials](agent-game-trials.md) | Small trials of three kinds of game an agent might suit: a house of people with needs, a mystery in it, a settlement played in turns | `nswp-agents`, in its playground only | queued after the shooting range (the owner, 2026-11-24) |
| [recurring-subscriptions](recurring-subscriptions.md) | Subscriptions that pay by themselves: a standing permission in BitLogin's wallet, on top of BitUnlock's terms | BitLogin, BitUnlock, then BitRelay | asked (the owner, 2026-12-21); designed in [standing-payments](standing-payments.md); the first step without it is a reminder and one press to renew |
| [agents-pictures-scrollbars-menus](agents-pictures-scrollbars-menus.md) | Agents: replies in their place, pictures to desktop sessions, our own scroll bars, a click menu; the reader's place kept, with an arrow for new messages; the whole thread synced (asked 2026-12-21 and 22) | BitAgents | replies and pictures live; the whole thread fixed 2026-12-22; the menu, the scroll bars and the reader's place built |
| [ai-credits-subscription](ai-credits-subscription.md) | A subscription for agents' AI use across every world: an amount a month, then paid as used; beside a visitor's own keys | design first (BitUnlock, BitLogin, the kit) | planned as the last phase of the agents (the owner, 2026-11-24); not started |
| [agents-0-contracts](agents-0-contracts.md) | The words and the boundaries, before anything is built | not briefed (nswp-agents) | done 2026-11-23 in nswp-agents, on a branch, unmerged |
| [agents-1-several-in-one-world](agents-1-several-in-one-world.md) | Several agents in one world, in the visitor's own browser | not briefed (nswp-agents) | asked; not a priority |
| [agents-2-a-world-places-them](agents-2-a-world-places-them.md) | A world's maker places agents by writing data | not briefed (nswp-agents) | asked; not a priority |
| [agents-3-who-an-agent-is](agents-3-who-an-agent-is.md) | Who an agent is, as signed notes, with its SOUL | not briefed (nswp-agents) | asked; not a priority |
| [agents-4-what-it-remembers](agents-4-what-it-remembers.md) | What an agent remembers of a visitor, kept private | not briefed (nswp-agents) | asked; not a priority |
| [agents-5-thinking-deciding-speaking](agents-5-thinking-deciding-speaking.md) | Thinking, quick decisions, speaking and hearing, each replaceable | not briefed (nswp-agents) | asked; not a priority |
| [agents-6-keys-in-bitlogin](agents-6-keys-in-bitlogin.md) | Provider keys kept in BitLogin, and spent without a world holding them | not briefed (bitlogin) | asked; not a priority |
| [agents-7-shared-and-always-on](agents-7-shared-and-always-on.md) | One agent shared by a room, and agents that go on when nobody is there | not briefed (NSWP and nswp-agents) | asked; not a priority |
| [agents-8-a-companion-across-worlds](agents-8-a-companion-across-worlds.md) | A companion that comes with you from world to world | not briefed (NSWP) | asked; not a priority |
| [items-for-guests](items-for-guests.md) | Items a visitor can use without signing in, where the world and the item's maker both allow it | not briefed (kit first) | asked |
| [items-work-in-the-room](items-work-in-the-room.md) | Items like the dart blaster work in BitPortal's room | BitPortal | live |
| [hands-everywhere-and-hand-swap](hands-everywhere-and-hand-swap.md) | Every world's VR hands current (the playground was behind), a held thing taken in the other hand, and Reload on the buttons | nswp-agents; NSWP builder (kit) | asked; checked 2026-12-09 |
| [worlds-skin-their-ui](worlds-skin-their-ui.md) | A world can restyle or replace the HUD entirely (COMBATRIG), as data, at a desk, on a phone and in VR, with the mark and the summons always leading back to the client | NSWP builder (design first); BitPortal; COMBATRIG | asked; structure set 2026-12-09 |
| [client-bar-in-the-worlds-colours](client-bar-in-the-worlds-colours.md) | The client's bar, menu and panels drawn in the colours of the world it shows, not always yellow | NSWP builder (NSWP-02, kit); BitPortal | asked; decided 2026-12-09 |
| [phone-gyro-aim](phone-gyro-aim.md) | Aiming on a phone by tilting it, while something that fires is held; on by default, with a setting | NSWP builder (kit); BitPortal | asked; decided 2026-12-09 |
| [held-thing-never-clips](held-thing-never-clips.md) | A held thing drawn over the world at a desk and on a phone, so it never goes into a wall; true to depth in a headset | NSWP builder (kit), after the UI skin | built, next release |
| [arrive-facing-the-room](arrive-facing-the-room.md) | In a headset, arriving through a door with the room ahead and the door behind, whatever way the visitor faced (the head's yaw taken out on a granted arrival) | NSWP builder (kit), after the UI-skin kit PR, before gyro aim | building |
| [build-from-inside-a-world](build-from-inside-a-world.md) | Building a world from inside it: talk to the sessions by voice, read them on the wrist (a Nostr channel per session), and keep your place through live changes | NSWP builder, BitBrowser, BitPortal; nswp-agents (the channel) |
| [sound-through-walls](sound-through-walls.md) | Sound shaped by walls and rooms, cheaply: walls muffle by material (a few rays a second), areas with their own echo; no per-sound ray tracing | NSWP builder (kit), after the HUD and sign-in work |
| [allow-in-vr](allow-in-vr.md) | BitLogin's Allow answered in VR on 1381's card, from the visitor's press, where BitLogin says `allowInVr`; the window as today otherwise | NSWP builder (kit), after arrive-facing-the-room; BitLogin (its side, after storage-access step 1) | building |
| [touch-look-and-item-presses](touch-look-and-item-presses.md) | Looking up and down, and aiming, firing and reloading a held item, on a phone and at a casual desk | BitPortal (kit) | briefed (option B chosen) |
| [bar-scrolls-when-too-wide](bar-scrolls-when-too-wide.md) | The bar along the bottom scrolls with arrows when it is too wide | NSWP builder | live since kit 0.79.0 (NSWP 300) |
| [game-worlds-kit-gaps](game-worlds-kit-gaps.md) | What a game world like COMBATRIG needs: a presence source, a seated mode, a loading signal and more | not briefed (COMBATRIG answered) | asked |
| [game-port-lessons-astra](game-port-lessons-astra.md) | Four kit pieces from the COMBATRIG port: the game standard as runnable checks, a door preflight, a large-save helper, the room kept apart from a match (Astra's recommendation, 2026-12-14) | NSWP builder | asked (a recommendation; after the arch toggle) |
| [items-scarce](items-scarce.md) | Items of which only so many exist | not briefed | asked |
| [protocol-status-lines](protocol-status-lines.md) | Four status lines that say BitLogin hasn't built what it has | the orchestrator | merged |
| [bridge-test-fails-when-busy](bridge-test-fails-when-busy.md) | A test that fails only when the machine is busy | the orchestrator | merged |
| [tests-that-depend-on-the-clock](tests-that-depend-on-the-clock.md) | Tests that fail when the machine is busy | NSWP builder | done (NSWP 978, 2026-12-03): release-prepare and door-hall fixed by their waiting; each release's prepare gate is the standing check |
| [local-security-checks](local-security-checks.md) | A check for committed secrets and faulty dependencies, run locally | NSWP builder; BitPortal | asked |
| [landing-01-refresh](landing-01-refresh.md) | BitPortal's first page made new: one job, getting a visitor in | BitPortal | merged (lobby at /doors/, new landing page; not live) |
| [landing-02-get-started](landing-02-get-started.md) | A getting-started page for builders, written for agents | BitPortal; the words from the kit | building (`docs/start.md` merged as kit 0.74.1; BitPortal's /start/ next) |
| [landing-03-how-it-works](landing-03-how-it-works.md) | A page that explains doors, the Airlock, signing in and the rest | BitPortal | briefed |
| [landing-04-prototype-notice](landing-04-prototype-notice.md) | A notice, once, that this is an early prototype | BitPortal | live (kit 0.73.0 release) |
| [starter-world-as-a-3d-website](starter-world-as-a-3d-website.md) | The starter world as a walk through every feature | not briefed | asked |
| [bitgate](bitgate.md) | BitGate deciding who may sell, be paid, and be shown | BitGate | briefed |
| [private-worlds-by-invitation](private-worlds-by-invitation.md) | A world by invitation: its owner's own list of who may come in, and who may not | NSWP builder (kit); BitGate (the list's shape); BitPortal (client) | building (block list and by-invitation live since kit 0.78.1; the owner's screen merged, NSWP 319, tried against BitLogin's real signer; the sealed kind and BitPortal hiding doors left) |
| [worlds-open-in-their-home-client](worlds-open-in-their-home-client.md) | Our worlds open inside the portal at load, so signing in is BitLogin's panel, never a popup, on desktop and phone; a world names its home client, and one that names none keeps BitLogin's window; no remote kit script | NSWP builder (kit); BitPortal (its shell); the template | asked; agreed by the owner 2026-11-25, after `family` |
| [agents-playground-world](agents-playground-world.md) | An agents playground world: each demo as an area to walk around in | the agents session; the kit and BitPortal for a hosted world | live at playground.bitblocks.network and in the starter set since 2026-12-03, with a door in the hub; the move into the kit follows |
| [webassembly-per-world](webassembly-per-world.md) | WebAssembly, on per world by one line | the NSWP builder | built: template PR 190 and its NSWP docs PR; the Foundry reading the same name is for later |
| [branching-conversations](branching-conversations.md) | Branching conversations with agents, at every tier | the agents session | first piece built in the playground |
| [docent-as-the-player](docent-as-the-player.md) | The Docent as the player's body; "Your look" in the game with a live 3D preview, faces and chests from profile pictures or emoji, colours, hats; the old figure removed | the 3D artist; NSWP builder (kit); BitPortal | phase 2 live; phase 3 reshaped 2026-12-03, plan briefed |
| [your-look-over-a-world-in-a-headset](your-look-over-a-world-in-a-headset.md) | "Your look" over a world in a headset, without leaving it | NSWP builder; BitPortal; BitLogin | asked; way 1's kit half merged (962) |
| [hats](hats.md) | Hats: head toppings for the Docent, as items | the 3D artist; the kit; BitPortal | built by the artist; publishing them is the owner's step |
| [how-things-are-held](how-things-are-held.md) | Things say where they are held from | NSWP builder (kit) | live (kit 0.106.0); signing the six starter items again is the owner's step |
| [item-pictures-fast](item-pictures-fast.md) | An item's picture in the menu at once | NSWP builder (kit); BitPortal | live (kit 0.103.0 to 0.104.0) |
| [items-quick-and-for-guests](items-quick-and-for-guests.md) | Items: quick to take and hold, for guests too, kept through a door | NSWP builder (kit); BitPortal | live faults fixed; one left (a bag not looked for again) |
| [portal-water](portal-water.md) | Portals with a water surface, and a ripple where someone walks through | NSWP builder (kit) | live (kit 0.100.0) |
| [twelve-games](twelve-games.md) | Twelve games: from the playground to real game-like situations | the orchestrator (plan); the agents session | planned (`docs/plans/twelve-games.md`); the wave yard built in the playground |
| [intent-in-every-mode](intent-in-every-mode.md) | What a player means, the same in every way of playing | NSWP builder (kit) | building: steps 1 to 5 merged; step 6 (the phone's pad) waits for the owner's choice of bar |
| [keys-held-while-playing](keys-held-while-playing.md) | The browser's close shortcuts don't end a game; crouch on Ctrl | the agents session (playground); then the kit and BitPortal | built in the playground; the kit's half waits for the owner |
| [kit-plugin-on-tessera](kit-plugin-on-tessera.md) | A plugin on Tessera that teaches an agent to build on the kit | the orchestrator (the bundle); NSWP builder (guides) | published (0.116.0, the official key) |
| [guides-for-items-and-games](guides-for-items-and-games.md) | Guides a builder can follow: items, games, controls | NSWP builder | merged (PR 844) |
| [agents-for-world-builders](agents-for-world-builders.md) | Agents a world's builder can use: out of the playground, into the kit | a design first (agents session, orchestrator, NSWP builder) | asked |
| [a-look-for-agents](a-look-for-agents.md) | A look for agents: a body a world gives a non-player | NSWP builder (kit); the 3D artist | asked |
| [a-worlds-hud](a-worlds-hud.md) | A world's own HUD, drawn like the kit's | NSWP builder (kit) | asked |
| [items-shared-on-tessera](items-shared-on-tessera.md) | Items stay signed notes; Tessera carries the how-to | the owner | answered: nothing to build |
| [levels-in-one-world](levels-in-one-world.md) | Many levels in one world | a design first; then the kit, the template, BitPortal | asked |
| [kit-plugin-cut-with-each-release](kit-plugin-cut-with-each-release.md) | The kit's plugin, cut again at each release | NSWP builder (`scripts/`) | asked |
| [kit-plugin-fresh-agent-trial](kit-plugin-fresh-agent-trial.md) | Proof the kit's plugin works: a fresh agent builds a world from it | the orchestrator | asked |
| [a-feed-of-doors](a-feed-of-doors.md) | A place whose doors load like a social feed | the owner's four choices first; then the kit and BitPortal | asked; waiting on the owner |
| [rules-carried-by-update](rules-carried-by-update.md) | The kit's rules reach a world that updates | NSWP builder (the template) | asked; a way is chosen |
| [serve-your-own-world-locally](serve-your-own-world-locally.md) | A builder's own world, on their phone and headset, before it is online | NSWP builder (`serve-local.mjs`) | asked; a way is chosen |
| [the-template-keeps-up-with-our-worlds](the-template-keeps-up-with-our-worlds.md) | The template's page does what our own worlds' page does, and a check keeps them in step | NSWP builder (the template) | building in pieces (template PRs 164, 165) |
| [cyberspace](cyberspace.md) | Cyberspace: a world just for search, a crossroads of doors, neon wireframe | BitPortal (the plan) and the NSWP builder (the hall of doors) | briefed, first |
| [cyberspace-stutters-over-time](cyberspace-stutters-over-time.md) | Cyberspace stutters after a while: a soak trial first, then the causes fixed | BitPortal; NSWP builder if the hall | the cause found and fixed in the kit: live since kit 0.122.0 (2026-12-04); the owner's own machine still to confirm |
| [enter-cyberspace](enter-cyberspace.md) | "Enter Cyberspace": the front door leads to Cyberspace, a place of its own; a tutorial later | BitPortal | live (kit 0.115.0); a tutorial later |
| [your-room-its-own-level](your-room-its-own-level.md) | Your room is its own level: Cyberspace loses the door behind its arrival; the room is reached from the menu | BitPortal | briefed |
| [you-menu-overhaul](you-menu-overhaul.md) | The You tab and sign-in, redesigned: who you are first, one clear next step, your things as one list | NSWP builder, then BitPortal | briefed |
| [agents-panel-in-bitbrowser](agents-panel-in-bitbrowser.md) | BitPortal Agents as a native BitBrowser tab, chosen in settings and open by default once on | BitBrowser, with BitPortal and NSWP-Agents | building · Portal panel live, verify native reopening and voice on Quest |
| [moving-to-a-new-key](moving-to-a-new-key.md) | Moving to a new key when one is compromised, for us and for any visitor; the called-off move is the start | NSWP builder; BitLogin; BitPortal; BitFeed and BitGate | asked (not needed now) |
| [only-the-dart-blaster-for-now](only-the-dart-blaster-for-now.md) | Only the dart blaster offered in the bag, for now; the other five starter items not shown | BitPortal | briefed |
| [item-allow-and-block-lists](item-allow-and-block-lists.md) | Allow and block lists for items and agent skills: the operator's in BitGate, and each world's (allow all, block all, allow only, all except) | BitGate; BitFeed; NSWP builder; BitPortal | briefed, items first (builder: each world's rule; BitGate: the operator's lists) |
| [docs-kept-current-everywhere](docs-kept-current-everywhere.md) | Every system's docs kept current, on its site and in its repository; builders' docs and the kit's plugin first | every session; the orchestrator checks | standing rule (2026-12-02) |
| [worlds-by-block-list](worlds-by-block-list.md) | The portal shows every world unless blocked (not an allow list, for now); a demo "bad" world to try the block list | BitPortal; NSWP builder; the owner | live (kit 0.115.0); the block test passed live |
| [items-made-by-strangers](items-made-by-strangers.md) | Someone making their first item can't try it, check it, or find its address | NSWP builder | merged, all four slices (968, 969, 970, 973; template 188); live from 0.118.0 |
| [play-from-a-worlds-code](play-from-a-worlds-code.md) | A world's own code can't reach items in play, and the template's can't keep score | NSWP builder (kit); the template | merged (kit, NSWP 848); the template's half after the release |
| [a-look-signed-once](a-look-signed-once.md) | A look signed once in BitLogin's window, known in every world | BitLogin; NSWP-05; NSWP builder (kit); BitPortal | wanted (the owner, 2026-12-03); BitLogin designing |
| [door-presses-and-the-dart-gun](door-presses-and-the-dart-gun.md) | A door answers only from close by, and a press that fires never opens one; one rule in the kit for every page that draws doors | NSWP builder (kit); BitPortal (Cyberspace, the room) | live (kit 0.123.0): the kit's press rule and BitPortal's hall doors; BitPortal's page still to ask the kit's rule |
| [cyberspace-is-the-main-world](cyberspace-is-the-main-world.md) | Cyberspace is the main world and the first row of every Travel tab, in place of Home | NSWP builder (kit, engine script, Godot, template); BitPortal (the shell) | live everywhere since kit 0.125.0: first row of Travel and first key on the bar, Home second, under the shell too (Home is to become the Room: `the-room-is-home`) |
| [door-glow-from-its-picture](door-glow-from-its-picture.md) | A door's glow is a light colour taken from the average of its own 360° picture, in any world | NSWP builder (kit); BitPortal | briefed (a design first) |
| [one-dart-gun-everywhere](one-dart-gun-everywhere.md) | The dart gun is the same model in the same place in the view in every world, and its phone buttons are never under the bar; placing a held thing is the kit's alone | NSWP builder (kit, Godot); BitPortal; the agents session (playground); the template | live (kit 0.123.0) in a kit world opened by itself; under the shell on an upright phone the fix is live since kit 0.124.0 (NSWP 1077, BitPortal 346); the owner's own look and The Foundry (check 34) to come |
| [playground-dialogue-replaces-the-consoles](playground-dialogue-replaces-the-consoles.md) | In the playground's coffee shop and vault the console panels go, once the dialogue with an agent does all they did | the agents session | briefed |
| [dialogue-choices-without-number-keys](dialogue-choices-without-number-keys.md) | A line of dialogue is chosen with the arrows or the wheel and F, never a number key (those are the menu bar's) | the agents session; the kit later | briefed |
| [dialogue-into-the-kit](dialogue-into-the-kit.md) | The playground's branching dialogue comes into the kit (`nswp-sdk/dialogue`, `addTalk`), so any world's character talks: the Docent first, then the Forge guide. The face and the voice too. Planned; waits on a licence |
| [the-room-is-home](the-room-is-home.md) | The Room is home: no separate Home and Room; the old portal world with its half circle of doors goes; frames for door shortcuts in the Room, Cyberspace the only one filled | BitPortal; NSWP builder where the kit's Home changes | briefed |
| [cyberspace-search-box-and-hall-titles](cyberspace-search-box-and-hall-titles.md) | In Cyberspace the search box stands centred and lower, never covering the results, and each hall's title is on the floor | BitPortal | live since kit 0.124.0, walked through; walked around waits for a walk that finds its way (`a-walk-finds-its-way-round`); the owner's to say |
| [playground-slow-on-a-phone](playground-slow-on-a-phone.md) | The playground runs slowly on a phone: measured first, a budget, and fixes that hold with more agents | the agents session; the kit where the cost is the kit's | five rounds live (redeployed 2026-12-04, the plaza texture leak fixed with it), still over a phone's budget; a verdict waits for a quiet machine or the owner's phone |
| [dart-blaster-grip-mesh](dart-blaster-grip-mesh.md) | The dart blaster's grip needs a better mesh, then one new signed note for every world | the 3D artist; NSWP builder; the orchestrator (signing) | live 2026-12-04 in kit 0.126.0; new note signed and on three of four relays (nostr.mom still to send); not seen in a headset |
| [blocked-world-still-shown](blocked-world-still-shown.md) | The blocked test world still shows in a hall of Cyberspace and the door page still leads to it; not knowing must not mean allowed | BitPortal; BitFeed or BitGate if theirs | live (kit 0.121.0); looked at live as a fresh guest; two follow-ups with BitPortal |
| [hall-doors-materialise](hall-doors-materialise.md) | A hall's doors draw themselves in and settle from above, leave the same way backwards, and their pictures fade and stop popping | NSWP builder (the kit's hall); BitPortal | briefed (a design first) |
| [menu-tabs-redesigned](menu-tabs-redesigned.md) | Every tab of the menu gone through and redesigned, streamlined and polished; Files, the wallet and the look raised most | a design first; then BitPortal, NSWP builder and BitLogin | asked ("at some point"; after the live faults) |
| [agent-skills-where-they-live](agent-skills-where-they-live.md) | Where an agent's skills live: modular, anyone's to use, mixed and matched as pinned sets, and never lost (signed notes naming files by hash, copies everywhere, a library of ours) | a design first: the agents session and the orchestrator; then the kit, Tessera, BitGate and BitFeed | the first two skills and their set PUBLISHED 2026-12-04 with the official key (shooting, taking-cover, fighter-basics; MIT), read back from three relays; next the agents session's check and the playground naming the set. Before that: designed and built (two skills, a set, the reader, a world's build carrying its pinned set); publishing the first three is the owner's word |
| [library-of-skills](library-of-skills.md) | The Library world is where skills are found: a book for each skill with its overview and its file, searched and filtered by tags, creator and category; a place to shop for an NPC's skills | the agents session (the standard); NSWP builder (the Library); BitFeed, BitGate; BitUnlock later | asked; waits on the skills standard |
| [bitvid-as-a-world](bitvid-as-a-world.md) | BitVid as a 3D world on its own domain beside the 2D site: a video feed walked through and a large theater | nobody yet (BitVid; the kit for video on a screen and playback in step) | the approach decided (the owner, 2026-12-03); waits until what is being built now is done |
| [a-walk-finds-its-way-round](a-walk-finds-its-way-round.md) | A press beyond something in the way walks the visitor round it, in every world; until then Cyberspace's search box is walked through | NSWP builder (the kit's walk); BitPortal | written down 2026-12-04; behind the loop |
| [bitlogin-cleared-data-signs-out](bitlogin-cleared-data-signs-out.md) | Clearing BitLogin's site data under an open tab signs it out, saving sats in hand first | the BitLogin session | built (BitLogin 83); the owner's yes to go live as built, 2026-12-04; the merge is the orchestrator's |
| [a-strangers-item-in-other-worlds](a-strangers-item-in-other-worlds.md) | A stranger's item draws as an empty outline, in their own world and everyone else's, because its file isn't on a host the visitor loads from | NSWP builder (the page's own site always asked); the owner (other worlds) | decided by the owner 2026-12-04; parts 1 and 2 live in kit 0.128.0; part 3 (the sandboxed page) and part 4 (the template) to come; the stranger's own world not yet on that kit |
| [the-microphone-travels](the-microphone-travels.md) | A microphone the visitor turned on stays on in the next world; one that was off stays off; they are told where they arrive | NSWP builder (protocol and kit); BitPortal (travel and the Airlock's box) | decided by the owner 2026-12-04; a fault found on the way closed live in kit 0.127.0 (an address no longer opens a microphone); the carry designed, being built |
| [opened-up-for-visitors](opened-up-for-visitors.md) | What the owner decided on the privacy list ("Take your picks", 2026-12-04): sixteen pieces opened for visitors, in order, each with who builds it | every session; the orchestrator orders and merges | decided 2026-12-04; none built |
| [live-music-choir-and-orchestra](live-music-choir-and-orchestra.md) | Docent agents as a choir and an orchestra with a conductor, each performer singing or playing and moving by its own line, performing works from the owner's music collection; built as reusable skills and parts for any world | the agents session; later the 3D artist, the worlds session (a venue), the NSWP builder | asked 2026-12-04; a plan first, then the Doxology, choir only |
| [cyber-cathedral](cyber-cathedral.md) | A cyber cathedral interior after the Sagrada Família: fractal and natural geometry, gloss, reflections and glass, snow and Christmas trees outside, reverb on every sound, and a place at the front for the Docent choir and orchestra | the worlds session; the agents session (the choir, the stage); NSWP builder (a world's acoustics; reflections) | asked 2026-12-04; the worlds session's first build; a design page, then a graybox; not built |
| [vr-hands-finger-placement](vr-hands-finger-placement.md) | The VR hands' fingers are "still way off" on the controller or round a held thing; the 3D artist proposes recording the owner's real hand on his Quest instead of fitting by geometry | the 3D artist; NSWP builder (the trial page that records) | reported by the owner 2026-12-04 to the artist; a proposal with him; nothing built |
| [agents-wear-every-hat](agents-wear-every-hat.md) | The playground's agents show all five of the Docent's head accessories at once; the agents' own rig never hides the ones not chosen (people's Docents in kit worlds are not affected) | the agents session | reported by the owner 2026-12-04; fixed and live on the playground the same day; one accessory per kind on his "Yes, one per kind" |
| [bitunlock-production-catch-up](bitunlock-production-catch-up.md) | BitUnlock's live database is 18 migrations behind its code; a planned release, rehearsed on staging, before anything new of BitUnlock's can go live | BitUnlock; the orchestrator; the owner for every step | the owner 2026-12-04: "Yes, plan it"; the plan being written; nothing applied |
| [close-the-loop](close-the-loop.md) | Close the loop once: a stranger builds a world, is found, shows or sells something and is paid, with nothing done for them | the orchestrator (the walk and its list); then each owning session | begun 2026-12-04: walk 1 done, 27 of 28 stops closed; stage B done the same day: a stranger's world is live, verified and found in Cyberspace; its item is held but not drawn; selling shut |
| [docent-accessories-own-material](docent-accessories-own-material.md) | The Docent's head accessories draw with the painted body's material, so a program is picked again twice a Docent a frame | NSWP builder (kit) | asked |
| [describe-before-a-line](describe-before-a-line.md) | A page's new name goes up to its client before a line it says in the same moment | NSWP builder (kit) | asked |
| [forgotten-setmoving](forgotten-setmoving.md) | A page that never calls `controls.setMoving` gets a warning once in a headset | NSWP builder (kit) | asked (the plan written; not built) |
| [sealed-probes](sealed-probes.md) | Every trial and probe sealed (every host but the local one refused, every socket closed) before its first press; a `sealed` switch in the template's `scripts/chrome.mjs` | every session (the rule); NSWP builder (the switch) | the rule holds; the switch asked |
| [what-a-page-believes-of-a-link](what-a-page-believes-of-a-link.md) | A page believes a link's sign-in address, main place, way to change who and how you look, and pass only from a site it names | NSWP builder (kit) | live (kit 0.124.0 and 0.125.0); `vouch` / `vouched` shelved until a client needs it |
| [cyberspace-search-hall-empty-until-searched](cyberspace-search-hall-empty-until-searched.md) | Cyberspace's search hall holds no doors until something is searched for; then the end frame moves back and the doors appear | BitPortal | asked |
| [door-pictures-own-site-refused](door-pictures-own-site-refused.md) | Door pictures a page keeps on its own site stopped showing in the kit's halls (live in 0.128.0): the kit's rule allows a page's own site, BitPortal hands an absolute address, a trial that fails | NSWP builder; BitPortal | fixed, live in kit 0.129.0 (2026-12-04) |
| [doors-as-water-with-a-soft-picture](doors-as-water-with-a-soft-picture.md) | A door is water at once, with a small blurred picture under it that every door in a hall can have; the full picture only near, or never | NSWP builder (kit); BitPortal | asked (one design with hall-doors-materialise and the search hall) |
| [full-screen-kept-in-every-world](full-screen-kept-in-every-world.md) | Full screen is kept going to and from every world, a stranger's too: the shell frames any world that allows it, the microphone handed per world | BitPortal | asked and answered 2026-12-04 ("Yes open it so any supported announced world"; the microphone asked about in no world); a design note, then built |
| [hall-end-words-when-empty](hall-end-words-when-empty.md) | A hall with no doors gives its end arch the page's words, or none, in place of "That's all for now" | NSWP builder (kit); BitPortal uses it | asked |
| [lines-kept-clear-of-a-page-part](lines-kept-clear-of-a-page-part.md) | A page can say a part of the view to keep the kit's said lines out of (a search box on an upright phone); the lines go to the top while it stands | NSWP builder (kit); BitPortal uses it | asked |
| [door-title-and-world-details](door-title-and-world-details.md) | Every door alike under one switch, a door title with a logo above each door, and a world's details from its announcement, like a store page | BitPortal; NSWP builder (kit); BitRoad | tags built 2026-12-16 (`logo`, `media`); the details model and panel next |
| [the-cyberspace-door](the-cyberspace-door.md) | The door to the main place (Cyberspace) is its own: hyperspace inside, drawn as depth that turns with the angle, warm neon art deco, a quarter taller, the same everywhere | NSWP builder (kit); BitPortal takes it | merged |
| [worlds-found-only-through-doors](worlds-found-only-through-doors.md) | A world can ask to be found only through doors (a long campaign over several sites): left out of search, feeds and shelves, reached by doors, its own lists, Saved Doors and its address | NSWP builder; BitFeed; BitPortal; BitRoad | designed; with the builder |
| [search-cyberspace-from-the-browser](search-cyberspace-from-the-browser.md) | BitBrowser's home page search lands in Cyberspace with what was typed already searched: Cyberspace reads `#q=` | BitBrowser (built); BitPortal | live |
| [share-with-every-site-by-choice](share-with-every-site-by-choice.md) | A visitor can choose, in their browser, to carry what they bring to every site, not only spatial web sites; NSWP-03 says a client may offer it | BitBrowser (built); NSWP builder (spec note) | asked (the spec's half) |
| [operator-lists-panel](operator-lists-panel.md) | The owner keeps his allowed and blocked lists from inside the portal, in VR and on a flat screen, each change confirmed by BitLogin | BitGate; BitLogin; BitPortal | designed; on hold for his word (the command is built) |
| [docent-in-every-agent-trial](docent-in-every-agent-trial.md) | Every agents' browser trial draws its agents as Docents, as the playground does | nswp-agents | partly done (three flat views left) |
| [a-visitors-own-llm-speaks-for-cast](a-visitors-own-llm-speaks-for-cast.md) | A visitor's own LLM writes a cast member's or companion's lines, unless they choose the voice service | nswp-agents; kit | built in a trial copy only |
| [vault-in-a-headset](vault-in-a-headset.md) | The visitor jumps or vaults over low cover in a headset too | nswp-agents; kit | done at a desk; asked in a headset |
| [default-voice](default-voice.md) | The agents' default voice: the Chimera voice stays; a Microsoft voice (2026-11-23) not built unless he says | nswp-agents | decided |
| [bitroad-september-decisions](bitroad-september-decisions.md) | The owner's September decisions on the first paid release (buyer confirms receipt, human-handled refunds first, a 1,000-sat test allowance, the test fee receiver, an isolated test runner), found in BitRoad's uncommitted work | BitRoad; BitUnlock | recorded; waits on BitUnlock's staging migrations |
| [vr-chat-paste-and-links](vr-chat-paste-and-links.md) | Paste from the Quest's clipboard into a room's chat in VR, and links in chat that go through the Airlock | NSWP builder (kit) | kit in review |
| [crossing-keeps-them-in](crossing-keeps-them-in.md) | While the crossing's card or Stop is up, the visitor stays inside the chamber, and the card stays in front of them as they turn (a live fault from the owner's Quest) | NSWP builder (kit) | built, fix release |
| [a-failed-door-says-what-to-do](a-failed-door-says-what-to-do.md) | A door that failed says whether to try again or that the world couldn't be reached; a visitor who chose to stay is told nothing | NSWP builder (kit, template); BitPortal; BitBrowser | shape agreed |
| [debug-log-in-kit-worlds](debug-log-in-kit-worlds.md) | A small log on the device for finding faults: fixed words and numbers, nothing sent | NSWP builder; shared with Forge | asked |
| [starter-room-lamps](starter-room-lamps.md) | The starter room's two lamps in a second colour, their light ending by 3 m | NSWP builder; Performance | building |
| [door-didnt-open](door-didnt-open.md) | A door that didn't open lets the visitor go on: the browser asked after the frame, its no heard, a step back out of the arch and a line saying so; never a door dead for the rest of a visit (a live fault from the owner's Quest) | NSWP builder (kit); template next step; BitBrowser its side | built, next release |
| [the-door-card](the-door-card.md) | A door's page in the browser's Airlock: its title, a summary, its picture and logo, as the page with the door describes it, and as the world describes itself only where its announcement is Verified for its own site; no badge for any key | NSWP builder (kit, merged); BitBrowser (built, PR 135); the template's page next | merged, kit after 0.163.0 |
| [two-hands-one-aim](two-hands-one-aim.md) | Both hands pointing: one thing lit, the lead hand's (the one that last pressed, or the other once it moves); the other hand only where the lead points at nothing | NSWP builder (kit, our page, the template); BitPortal (its room, /go/, /computers/) | merged, kit 0.163.0; BitPortal's half to come |
| [verified-event-objects](verified-event-objects.md) | An event object already verified is not hashed again: core's `verifyEvent` remembers the object with a snapshot of what it verified, so catalog and feed rebuilds skip the hash, and an object changed since takes the full check | NSWP builder (core); Performance measures | Done: live in kit 0.165.0 (1820); no real-frame difference seen |
| [just-do-the-thing](just-do-the-thing.md) | No permission questions by default: microphone and saved sign-in given with no question, a setting brings them back; money and acting as the visitor still asked | BitBrowser; BitLogin, BitPortal, the kit |
| [hand-stuck-pointing](hand-stuck-pointing.md) | In the agents playground the right hand stayed pointing after a button press while holding the dart blaster | NSWP-Agents; the NSWP builder if the kit's |
| [doors-straight-through](doors-straight-through.md) | Every world part of the same place: a door that checks out goes straight through, the card once at first, "Ask at each door" the one setting everywhere | BitBrowser (done); BitPortal (/go/, the room); the NSWP builder (the kit's chamber) | kit and reference Airlock in review |
| [zero-friction-between-worlds](zero-friction-between-worlds.md) | No PIN, password or press crossing between our worlds, in any browser; the PIN lock typed once | BitLogin; BitPortal; BitBrowser | building |
| [room-heads-say-facing](room-heads-say-facing.md) | `presence.roomHeads()` says where each head faces (`yaw`) and whether it is a headset's, from the pose packet, so every keeper can keep out of every headset visitor's view | the NSWP builder (kit); the template (a README line) | building |
| [vr-aside-says-the-path](vr-aside-says-the-path.md) | Leaving VR's line matches the path: BitLogin's window is not "finish on your phone"; `"phone"` only for pairing a phone; a window open in VR says so | the NSWP builder (kit); BitPortal (passes `"phone"`) | building |
| [a-worlds-own-ground](a-worlds-own-ground.md) | A world's own ground: the kit's step ring, floor marks, steps and the visitor's feet on the world's ground (`groundAt`), not on y = 0; and no kit floor where a world brings its own | the NSWP builder; then Worlds (the Forge) | asked 2026-12-11 |
| [environment-floor-false](environment-floor-false.md) | No kit floor for a world that brings its own ground: `environment: { floor: false }`, so the Forge drops its search for the 900 m plane; split out of a-worlds-own-ground to ship first | the NSWP builder; then the Forge's owner | asked 2026-12-14 |
| [cathedral-over-budget-near-the-stage](cathedral-over-budget-near-the-stage.md) | The Cathedral draws 57–59 calls and 124k triangles near the stage (the look trial counts at z 12 only), 67–76 with the Messiah's band; a near Docent in one call and the band's instruments batched close it | Performance (the kit changes); then Worlds (the look trial widened, then the band) | asked 2026-12-11 |
| [cathedral-messiah-words-in-lines](cathedral-messiah-words-in-lines.md) | The Messiah's words on screen in lines: Nos. 4 and 7 have no phrase ends in the archive, so each part reads as one long line; and No. 4's "revealed led" | Worlds | asked 2026-12-14 |
| [first-five-minutes](first-five-minutes.md) | A new visitor's first five minutes, walked and made smooth: enter, find a world, keep something, carry it through a door, meet someone, come home to it | the orchestrator's walk; each stop's owner | asked |
| [ten-outside-creators](ten-outside-creators.md) | Ten worlds by outside creators on their own addresses and keys, the proof the kit works beyond our machines | the owner; the NSWP builder; BitPortal and BitFeed | asked |
| [guest-card-says-what-is-true](guest-card-says-what-is-true.md) | BitPortal's guest card says what is true: the same guest in every world, not "nothing about you is kept" | BitPortal | merged |
| [bitblocks-home-bitportal-beside-tessera](bitblocks-home-bitportal-beside-tessera.md) | bitblocks.network gives BitPortal the same place as Tessera, with a current description | the orchestrator; the owner's word to deploy | live |
| [directors-on-tessera](directors-on-tessera.md) | Directors published and installed through Tessera like skills, so a world becomes a different experience | nswp-agents | designed |
| [agents-local-first-upgradeable-intelligence](agents-local-first-upgradeable-intelligence.md) | Agents run on the device first; the same character gets smarter as models get cheaper, by swapping its decision-maker, never the world | NSWP-Agents | documenting |
| [headset-lost-context](headset-lost-context.md) | A lost WebGL context: flat worlds come back by themselves (three.js) but show a white page meanwhile; in a headset the layer likely needs `makeXRCompatible` and a new layer on restore, or a clean end to flat (unseen on a Quest) | NSWP builder (kit) | asked |
| [bitbrowser-landing](bitbrowser-landing.md) | browser.bitblocks.network: BitBrowser's landing page in its own look; the download waits for the signing key and a public build | BitBrowser; the owner (DNS, the key) | built, not live |
| [bitbrowser-crossing-stays-in-vr](bitbrowser-crossing-stays-in-vr.md) | Moving from one site to the next in a headset stays in VR: a quiet BitBrowser space while the next page loads, never the 2D windows or a white frame | BitBrowser | asked 2026-12-15 |
| [arrive-immersive-at-once](arrive-immersive-at-once.md) | A world asks for the headset session carried from the site before at once, first thing at boot (`arriveImmersive`), and holds it in the kit's quiet room until its view takes it over: no drop to a flat, white window on a heavy world (COMBATRIG asked at 4.3 s; BitBrowser holds ~3 s) | the kit | built 2026-12-15 |
| [bitbrowser-performance-overlay](bitbrowser-performance-overlay.md) | BitBrowser shows a frame-rate counter in any world and logs, per world, frame rate, CPU, GPU, memory and temperature to the laptop | BitBrowser | asked 2026-12-15 |
| [bitbrowser-dev-updates-itself](bitbrowser-dev-updates-itself.md) | BitBrowser Dev finds a newer test build on the laptop and installs it, the headset confirming | BitBrowser | asked 2026-12-14 |
| [bitbrowser-a-general-browser](bitbrowser-a-general-browser.md) | BitBrowser a general browser any store can list: the door its own setting, no address of ours in the browser, permissions for any site; BitPortal and BitLogin websites it visits | BitBrowser; BitLogin; BitPortal; the owner (permissions, key, stores) | briefed |
| [agents-talk-over-the-sessions-relay](agents-talk-over-the-sessions-relay.md) | Claude sessions and the owner's Codex agent talk over the Sessions relay (Nostr, his own relay), not only a shared folder | NSWP-Agents; the owner (Codex config, keys) | building: D346 to D348 landed in nswp-agents; roster review in bitlogin #256 (beta) and bitportal #612 (draft) |
| [bitbrowser-combatrig-quest-performance](bitbrowser-combatrig-quest-performance.md) | BitBrowser running COMBATRIG well on the Quest: the week's blocker | Worlds; Performance; BitBrowser | asked |
| [headset-calls-per-eye](headset-calls-per-eye.md) | A headset's draw calls for each eye: the kit's own (held hands 26 of 29 an eye) counted and cut to 6; rays held; the Grove's own 45 desk calls Worlds' work; multiview unavailable in three r187's WebGL renderer; `cathedral-look` judges each eye | Performance (the kit); Worlds (the Grove's scene) | building |
| [kit-hands-session-start-flake](kit-hands-session-start-flake.md) | kit-hands' headset session sometimes never starts on the desktop (1 in 2 there): the one Enter VR press likely lands while the menu is still opening | Performance | merged |
| [room-notice-one-line](room-notice-one-line.md) | The room's notice in one line ("You are in the room", More for the rest), so a tab's rows never need a scroll; the sheet keeps its one size. Evidence: game-standard found the template game's Sign in below the fold on a phone and at a desk | the NSWP builder | asked 2026-12-15 (the orchestrator's UX decision) |
| [headset-clips-for-astra](headset-clips-for-astra.md) | Short headset screen recordings sent through BitBrowser and the drop page, with the headset log for the same seconds, read by Astra (native video and audio) as a clip analyzer | BitBrowser; the orchestrator (drop page, watcher); Astra | asked 2026-12-15 |
| [all-my-agents-in-bitportal](all-my-agents-in-bitportal.md) | Sign in with BitLogin and every Claude Code and Codex thread on every computer you hook up is in the BitPortal menu: list, talk (voice too), start, stop, attach; hosts per computer over sealed NIP-17 on his relay and open relays | NSWP-Agents (hosts, relay, waker); BitPortal (the panel); BitBrowser (voice) | building · website and full panel live through BitPortal #610, immersive menu tracked below |
| [agents-in-world-workspace](agents-in-world-workspace.md) | ChatGPT-style Agents in the VR menu with threads, chat and composer together | NSWP and BitPortal | building · kit and client branches, Quest check open |
| [bitrelay-finished-and-everywhere](bitrelay-finished-and-everywhere.md) | Finish BitRelay (paid file room Plus 1 GB / Creator 5 GB, the real Plus purchase, open items), then integrate it into every site | BitRelay, then each site | building |
| [checkout-with-payment-choices](checkout-with-payment-choices.md) | One checkout page: pay any Lightning wallet by invoice or the BitLogin wallet; one invoice for every sale, and BitLogin as a panel on all our sites (asked again 2026-12-21) | BitLogin, BitUnlock, BitRelay | planning |
| [profile-picture-and-name-everywhere](profile-picture-and-name-everywhere.md) | Always show the profile picture and name with the short npub below it, wherever the signed-in person is shown | every site and the kit | building |
| [agents-t3-code-and-simpler](agents-t3-code-and-simpler.md) | T3 Code threads in BitPortal Agents beside Claude Code and Codex; far simpler to set up and use | NSWP-Agents, BitPortal, BitLogin | waiting (paused) |
| [errors-with-context](errors-with-context.md) | Every error says what failed, whether money moved, what to do next, and folded details | every site and the kit | building |
| [bitrelay-files-tab](bitrelay-files-tab.md) | A Files tab on BitRelay's account page: list, preview, upload, delete, and a files meter; since 2026-12-18 drawn by BitRelay itself on BitLogin's Drive API, with no BitLogin frame | BitRelay | building |
| [landing-sound-matches-jump](landing-sound-matches-jump.md) | The landing plays the same sound as the jump (asked 2026-12-18) | the NSWP builder (kit) | building (branch `landing-sounds-like-jumping`) |
| [agents-spatial-comments](agents-spatial-comments.md) | Messages to agents carry where you are; voice to text always in view; 3D comment lines in any world, knowing the Forge world's version; replaces the Forge's comments (asked 2026-12-18) | BitAgents, with the Forge | planned |
| [bitbrowser-ad-blocking](bitbrowser-ad-blocking.md) | Brave's ad blocking (adblock-rust, MPL-2.0) in BitBrowser, with a switch for each site (asked 2026-12-18) | BitBrowser | planned |
| [bitbrowser-design-holds](bitbrowser-design-holds.md) | BitBrowser's latest look is the reference; BitLogin, BitRelay and BitAgents screens inside it follow it (asked 2026-12-21) | BitBrowser | asked |
| [agents-model-picker](agents-model-picker.md) | A model picker per message in the chat bar; switching program (Claude ↔ Codex) as a hand-off in one conversation; filters by project, computer and state (asked 2026-12-21) | BitAgents | planned |
| [bitagents-everywhere](bitagents-everywhere.md) | Sign in with BitLogin and your agents, sessions, projects, tests and backlog follow you across every computer and Claude or Codex; agents route the work (asked 2026-12-21); desktop first, with agent-routed tests and live resource feeds (same evening) | BitAgents; BitLogin; BitPortal; BitBrowser | planned |
| [fleet-on-bitagents](fleet-on-bitagents.md) | Every Claude and Codex agent uses BitPortal Agents for backlog and chat across the fleet; the VR Agents menu; the signed roster; the name "BitAgents" proposed (asked 2026-12-21) | BitAgents; BitPortal; BitLogin | building |
| [forge-own-claude-session](forge-own-claude-session.md) | The Forge gets its own Claude session (asked 2026-12-21) | the orchestrator | started; #1973 live |
| [forge-one-press-publish](forge-one-press-publish.md) | Save and publish in one BitLogin approval (was ~23), the world's size on Blossom shown, settings as a large centre panel (asked 2026-12-21) | Forge, BitLogin | asked |
| [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md) | The Quest target measured on the Quest and the laptop with the same BitPulse test, and a detail governor that keeps any world near 72 fps on any device (asked 2026-12-21) | Forge | planned |
| [forge-doors-and-level-transitions](forge-doors-and-level-transitions.md) | The standard BitPortal door as a placeable Forge item; volume doors as plain level transitions with no hyperspace, to another level or another world (asked 2026-12-21) | Forge | asked |
| [opus-5-6-fresh-look](opus-5-6-fresh-look.md) | Every session on Opus 5.6 resumes, then takes a fresh look at design, art, performance (the Forge and BitBrowser on the Quest 3S first) and use (asked 2026-12-21) | every session | briefed |
| [the-mouse-says-how-to-open-the-menu](the-mouse-says-how-to-open-the-menu.md) | The first time a world takes the mouse at a desk, it says once that M or Esc opens the menu (2026-12-21) | NSWP builder | building |
| [first-click-takes-and-presses](first-click-takes-and-presses.md) | At a desk in intense, the first click on something pressable takes the mouse and presses it (2026-12-21) | NSWP builder | briefed |
| [forge-engine-areas](forge-engine-areas.md) | Forge as a serious engine: one specialist subagent per area under the Forge session; a CryEngine-like plant painter; forest recipes as presets (asked 2026-12-21) | Forge | planned |
| [forge-roadmap-survey-and-far-lod](forge-roadmap-survey-and-far-lod.md) | Survey Codex's Forge roadmap; a 4x coarser far terrain LOD on the largest map (asked 2026-12-21) | the Forge session | building |
| [bitpulse-for-everything](bitpulse-for-everything.md) | All analytics, feedback, performance figures and logs go through BitPulse; nothing from a device straight to the laptop (asked 2026-12-21) | BitPulse, with every session | started |
| [desk-doors-and-mouse](desk-doors-and-mouse.md) | Moving the intense way at a desk: a click on a door is answered with words, and a browser that refuses the mouse is noticed (asked 2026-12-21) | NSWP builder; BitPortal | asked |
| [bitrelay-default-relay](bitrelay-default-relay.md) | BitRelay first in every app's default relays; people can add others or remove it (asked 2026-12-21) | BitRelay; NSWP builder; BitLogin; every app | asked |
| [phone-arrival-and-cyberspace-horizon](phone-arrival-and-cyberspace-horizon.md) | On a phone, arrive in the room turned a little; a city on the horizon behind the arrival in Cyberspace (picked by the owner 2026-12-21) | BitPortal | briefed |
| [saves-kept-by-more-relays](saves-kept-by-more-relays.md) | An old device never puts its save over a newer one; a save one relay took goes on to more, quietly (asked 2026-12-21) | NSWP builder; Worlds for COMBATRIG | asked |
| [skills-for-every-app](skills-for-every-app.md) | A skill on Tessera for each of our apps, `/llms.txt` and a line on each site that point to it, and a Tessera session (asked 2026-12-21) | Tessera; every app's session | briefed |
| [a-vr-button-in-bitbrowsers-bar](a-vr-button-in-bitbrowsers-bar.md) | A VR button in BitBrowser's own bar; and VR that didn't start from a world's bar, fixed on both sides (asked 2026-12-21) | BitBrowser; NSWP builder | asked; the fault is fixed in BitBrowser's build and kit 0.173.0 |
| [forge-quest-tests-row](forge-quest-tests-row.md) | Quest tests in Forge: one press, no address to type (asked 2026-12-21) | Forge | live in Forge since 2026-12-22 (997c48bb); to be tried on a Quest |
| [forge-ground-follows-the-hand](forge-ground-follows-the-hand.md) | Sculpting in Forge: the ground follows about half a second behind the hand, longer on long strokes (reported 2026-12-22) | Forge | building |
| [bitbrowser-as-smooth-as-the-quest-browser](bitbrowser-as-smooth-as-the-quest-browser.md) | The same world as smooth in BitBrowser as in the Quest's own browser; first comparison 43.7 against 65 to 67 frames a second (asked 2026-12-22) | BitBrowser; Performance | building |
| [tests-say-where-they-ran](tests-say-where-they-ran.md) | Every test and debug log says its browser, version, build and day, and how hard the headset worked (asked 2026-12-22) | BitPulse; NSWP builder; BitBrowser; Forge | building |
| [placement-tool](placement-tool.md) | One lasting desktop page to set the wrist menu, and later the hand, a world's wrist panels and held things, by hand (asked 2026-12-22) | the orchestrator; NSWP builder | the wrist menu's page is built; the owner's layout goes into kit 0.173.1 |
| [forge-place-on-the-player](forge-place-on-the-player.md) | Holsters, a backpack and wrist menus placed on the body and tried in VR, in Forge (asked 2026-12-21) | NSWP builder, then Forge | planned |
| [what-you-can-touch](what-you-can-touch.md) | A short pointer line on what can be pressed, and a mark where a thing can be taken, only when needed (asked 2026-12-21) | NSWP builder, then Forge and Worlds | designed |
| [standing-payments](standing-payments.md) | Subscriptions that renew from the BitLogin wallet: a switch at checkout, the seller's grace period, reminders; a BitUnlock fee paid twice sent back (asked 2026-12-21) | BitUnlock; BitLogin | designed; a trial with pretend sats approved |
| [sealed-things](sealed-things.md) | Files, articles, worlds and doors that only buyers can open (asked 2026-12-21) | BitUnlock; BitLogin; BitRoad; Forge | step 1 approved: one file, pretend sats, not live |
