# Waiting on you: a checklist

Everything that waits on the owner, in one place. The orchestrator keeps it current: it ticks items off as you report
them, and adds new ones the day they come up. Nothing secret is written here. Quest checks have their full steps in
[owner-quest-checks.md](owner-quest-checks.md); this list names them and says which come first.

Last updated: 2026-12-21, evening (kit 0.171.0 releasing today; the BitBrowser update feed offers the Dev
2026-12-21 picker build). Since 2026-12-21 you work through the orchestrator: answer it there, and it passes your
words to the session that owns each item.

Done since 2026-12-16 and taken off: the private ZIP live retry (2026-12-21: BitBrowser-window.zip, 10.7 MB, came through signed-in Agents in Brave and saved to Downloads, with no new BitLogin prompt); talking to the orchestrator from BitPortal Agents (your "test" reached it at 19:50 UTC on 2026-12-21; nswp-agents #224, host restarted on your yes); the real BitRelay Plus purchase (done; your account is on the lower paid tier, as you said on 2026-12-21); the BitRelay usage watch switched to the new script (2026-12-21); the framed Drive taken out of BitRelay (#99 merged, deploying); your yes to BitLogin #262 (merged 2026-12-21 as b177cd90; its deploy follows); the Forge #1973 deploy (live 2026-12-21, build f464c5e7); BitRelay #97, which
brought the live Agent release into main, and its deploy (live 2026-12-21, c7ddaca1, with the framed Drive for
now: BitRelay is taking that frame out on your word); your yes to a native Files page that holds your files ("Yes
bitrelay can hold them. Go native"); Blossom on BitRelay;
your BitRelay allowance; the kit plugin 0.166.1; and the BitUnlock steps up to listing both plans.

## On the computer (about 15 minutes in all)

- [ ] **1. Sign the BitAgents backlog roster in BitPortal, and approve the first backlog import.** Not ready yet:
  nothing to do until the orchestrator says so. It waits on BitPortal's roster review (bitportal #612, now that BitLogin
  #262 is live), BitAgents' backlog tools (nswp-agents #222) and the import route (bitportal #602 with nswp-agents
  #218). Then it is: Agents, Backlog, Who takes part, tick the base agents, sign.
- [ ] **4. On the desktop: one command for its network card** (a minute; needs your password there). Downloads on that
  machine sometimes arrive damaged, on 2026-12-11 and again today, and its network card is the main suspect. This makes
  Linux check each packet itself instead of trusting the card: `sudo ethtool -K eno1 rx off`. It lasts until the next
  restart, and `sudo ethtool -K eno1 rx on` puts it back. If the damaged downloads stop, we make it permanent.

## In the headset (about 30 minutes, in this order)

Update BitBrowser first: the update feed offers the Dev 2026-12-21 picker build.

- [ ] **2. New Quest 3S checks,** each once it is out (111, 112 and 114 are ready now):
  - **Quest check 111. The Forge over water:** the brush, your hands and the menu's guide lines, at Lantern Tarn.
    Live since 2026-12-21 (build 1597b58f, kit 0.171.0, is the one live now).
  - **Quest check 112. The BitBrowser Dev picker build:** the file picker, staying signed in, the microphone and
    dictation, the keyboard, BitLogin's popup, and saving files. Ready now.
  - **Quest check 113. The Forge's Quest target:** only part C, about 4 minutes, is ready. At Lantern Tarn zoomed all the
    way out with the performance monitor on, make three normal strokes and three with the 24 m brush, with a screenshot
    after each set. **Please leave parts A and B:** they need a Forge build and a BitBrowser build that aren't
    out yet, so that we can read the results from your headset's log.
  - **Quest check 114. The Agents menu in VR:** your threads and chat in one headset panel, drafts, long replies
    paged on the wrist, and sending me "VR test". Live now (BitPortal 3042d5e).
- [ ] **3. Older Quest checks, still unanswered:** posting or following in a world signed in by phone, and checks
  105 to 110 (a far door by the trigger, a COMBATRIG contract without the freeze, a blocked world's warning, the arm
  menu staying on its arm, the doors clear again, the Agents tab in BitBrowser).

For each check, tell the orchestrator what you saw, in a sentence or two. The full steps are in
[owner-quest-checks.md](owner-quest-checks.md), under the same numbers.

## Decisions

- [x] **A. The Forge's Quest target:** answered 2026-12-21. Run Quest check 113 on the Quest; the Forge session runs
  the same tests on the laptop, and the pair sets the laptop's target. The goal is detail that adjusts itself to 72 fps
  ([the plan](backlog/forge-quest-target-and-adaptive-lod.md)).

- [ ] **B. BitRoad's shop fixes (BitRoad pull requests 15, 16, 17 and 18):** merging them puts them live on bitroad.network.
  You have before and after pictures. Yes to all four, or name the ones to leave.
  - 15: a product opens at the top of its page, not partway down.
  - 16: someone who arrives by a product link can browse and search the whole shop, not only that product.
  - 17: the product page shows the picture, name, price and Buy first, and the store's name in place of a piece of its key.
  - 18: every picture of a product, shown whole, and shop cards whose text no longer runs off the edge.
- [ ] **C. One shop: the design.** Yes to all of these, or name the ones you'd change. The orchestrator recommends all:
  - BitRoad gives every item and paid world made for BitPortal its own page, so nobody lists a thing twice.
  - One proof of purchase, BitUnlock's receipt, works in both shops.
  - A store can have its own door in Cyberspace. The seller is asked once, while setting up the store. All stores start
    in one shared shop world.
  - Inside a world, you pay in BitLogin's panel, as now.
  - A web game plays on an arcade screen in a world. Games by strangers go on sale only once they run from a web address
    of their own; that new address will be asked separately.
- [ ] **D. One shop: the platform's share.** BitRoad's ordinary sales take 10%, its BitUnlock sales nothing, and BitPortal's
  selling plan says 8%. The orchestrator recommends 8% everywhere, since makers are already told that figure. Settle it
  before the first real seller joins. It comes out of the listed price; a buyer never pays it on top.

- [ ] **E. Let every Claude session hear you from BitPortal Agents.** Today a session gets your reply only if it was told
  to open its inbox. This adds two entries to your Claude settings (`~/.claude/settings.json`), run when a session starts
  and each time it stops, so every session in the Claude app opens its inbox by itself and your message wakes it. Only
  messages signed with your key count. Your other settings stay as they are, a copy of the old file is kept, and one
  command takes it out. It covers Claude app sessions in every project on the laptop, not only BitBlocks. Tried on a
  throwaway session, not yet inside the Claude app. The orchestrator recommends yes, and makes the change on your word.

- [ ] **F. Paying inside a world with any Lightning wallet** (no hurry; needed before selling opens). Today a first-time buyer
  without an ecash wallet is told to go and fill one. Two ways to fix it:
  - **1 (recommended):** show the payment codes, to scan with any wallet. Nobody else holds the buyer's money. Every
    purchase has at least two codes, the seller's and the fee's; someone who stops after the first can finish later.
  - **2:** one code for everything. Easier, but a third party (a mint) holds the money for a moment, and BitLogin would have
    to choose which.

Your idea of calling BitPortal Agents "BitAgents" everywhere is written down as a proposal in
[backlog/fleet-on-bitagents.md](backlog/fleet-on-bitagents.md). The BitAgents session will list what it would change
and what each costs; nothing waits on you for it today.
