# Waiting on you: a checklist

Everything that waits on the owner, in one place. The orchestrator keeps it current: it ticks items off as you report
them, and adds new ones the day they come up. Nothing secret is written here. Quest checks have their full steps in
[owner-quest-checks.md](owner-quest-checks.md); this list names them and says which come first.

Last updated: 2026-12-22 (kit 0.173.0 is live on every site but the Forge and the playground, which are released on their own;
the BitBrowser update feed offers the Dev 2026-12-21-voice build). Since 2026-12-21 you work through the orchestrator:
answer it there, and it passes your words to the session that owns each item.

Done on 2026-12-22 and taken off: Satisfied's bill ("ok paid satisfied's bill, orders loaded"); the speed test and the
sculpting in the Quest's own browser (Quest check 113); VR starting in BitBrowser ("yes it did start in vr now"); your
layout for the wrist menu, saved and going into kit 0.173.1.

Done since 2026-12-16 and taken off: your short message to the BitPortal thread in Agents (your reply showed under test,
2026-12-21); the private ZIP live retry (2026-12-21: BitBrowser-window.zip, 10.7 MB, came through signed-in Agents in Brave and saved to Downloads, with no new BitLogin prompt); talking to the orchestrator from BitPortal Agents (your "test" reached it at 19:50 UTC on 2026-12-21; nswp-agents #224, host restarted on your yes); the real BitRelay Plus purchase (done; your account is on the lower paid tier, as you said on 2026-12-21); the BitRelay usage watch switched to the new script (2026-12-21); the framed Drive taken out of BitRelay (#99 merged, deploying); your yes to BitLogin #262 (merged 2026-12-21 as b177cd90; its deploy follows); the Forge #1973 deploy (live 2026-12-21, build f464c5e7); BitRelay #97, which
brought the live Agent release into main, and its deploy (live 2026-12-21, c7ddaca1, with the framed Drive for
now: BitRelay is taking that frame out on your word); your yes to a native Files page that holds your files ("Yes
bitrelay can hold them. Go native"); Blossom on BitRelay;
your BitRelay allowance; the kit plugin 0.166.1; and the BitUnlock steps up to listing both plans.

## On the computer (about 15 minutes in all)

- [ ] **1. Sign the BitAgents backlog roster in BitPortal, and approve the first backlog import.** Not ready yet:
  nothing to do until the orchestrator says so. It waits on BitPortal's roster review (bitportal #612, now that BitLogin
  #262 is live), BitAgents' backlog tools (nswp-agents #222) and the import route (bitportal #602 with nswp-agents
  #218). Then it is: Agents, Backlog, Who takes part, tick the base agents, sign.
- [x] **4. On the desktop: the network card's setting.** You ran it on 2026-12-21. It didn't cure the bad downloads (1 in
  35 that day), so don't make it permanent; it ends at the next restart. Every download is checked before it is used.
- [ ] **5. Restart the router,** when the orchestrator says so, probably 2026-12-22. Not before: it would interrupt the
  overnight BitBrowser build and every session.
- [x] **7. The real payment tests: done** (2026-12-21, evening). You bought both test products with real sats, one with an
  ordinary Lightning wallet and one with BitLogin's own. Each was charged once, pressing Buy again charged nothing, and
  neither can be bought any more.

## In the headset (about 30 minutes, in this order)

Update BitBrowser first: **Menu → Updates → Check for updates**. The feed offers the Dev 2026-12-21-voice build. VR starts in
BitBrowser now. You never type an address on the Quest: each check says which door, menu or button to use.

- [ ] **2. New Quest 3S checks,** each once it is out (111, 112, 114 to 118 and 121 are ready now):
  - **Quest check 111. The Forge over water:** the brush, your hands and the menu's guide lines, at Lantern Tarn.
    Live since 2026-12-21. On the wrist: Worlds, then Performance tests, then Lantern Tarn.
  - **Quest check 112. The BitBrowser Dev picker build:** the file picker, staying signed in, the microphone and
    dictation, the keyboard, BitLogin's popup, and saving files. Ready now. New in it: does a voice message with the
    keyboard's microphone still freeze the screen?
  - **Quest check 113. The Forge's Quest target: done in the Quest's own browser** (2026-12-22): 65 to 67 frames a second.
    BitBrowser gave 43.7 the same evening. Once more in both when BitBrowser's next speed build is out; the orchestrator
    says when. **Part B, sculpting, is ready now:** the ground should stay with your hand (Forge ec0fc1ac). Four minutes.
  - **Quest check 114. The Agents menu in VR:** your threads and chat in one headset panel, drafts, long replies
    paged on the wrist, and sending me "VR test". Live now (BitPortal 3042d5e).
  - **Quest check 115. Which keys the headset's keyboard has:** two minutes, once in Meta's browser and once in
    BitBrowser. Ready now.
  - **Quest check 116. Typing over a world with something in your hand:** two minutes, in the Grove. Live since kit 0.173.0.
  - **Quest check 117. Signing in from BitPortal's front page:** three minutes, in BitBrowser. Live now (BitPortal 8f940b73).
  - **Quest check 118. Pressing VR before the menu is open:** two minutes. Live now (Forge 997c48bb).
  - **Quest check 121. The empty room, in both browsers:** two minutes in each, on the same evening. Live now (Forge ec0fc1ac).
- [ ] **3. Older Quest checks, still unanswered:** posting or following in a world signed in by phone, and checks
  105 to 110 (a far door by the trigger, a COMBATRIG contract without the freeze, a blocked world's warning, the arm
  menu staying on its arm, the doors clear again, the Agents tab in BitBrowser).

For each check, tell the orchestrator what you saw, in a sentence or two. The full steps are in
[owner-quest-checks.md](owner-quest-checks.md), under the same numbers.

## Decisions

**Waiting for you** (added 2026-12-22):

- [ ] **J. May BitPulse count the reports it turned away?** One new table in its live database, `turned_away_daily`: the day,
  the app, the kind of report, the answer code and a count. Nothing about who sent it. Kept 28 days. Today a refused report
  looks the same as one that was never sent. Built, not live. Please answer this one in BitPulse's own chat.
- [ ] **K. May BitBrowser send why it last stopped, when somebody presses Send?** A new kind of report with a table of its
  own, kept 90 days, plus up to 30 more in backups. It holds the day (no time), the part that stopped, the reason and the
  place in the browser's own code, the build, the headset and the memory used. No page, name or account. The person reads
  all of it first. Not built.
- [ ] **L. The Forge's next speed test (v5): may it be sent where the browser says not to track,** once somebody has read it and
  pressed Send? You said yes to that for the present one. The new one adds a little work on purpose, to see where the time
  goes.
- [ ] **M. How should the mark look that shows where a thing can be taken?** Three pictures, A, B and C. The orchestrator's
  pick is B ([the design](backlog/what-you-can-touch.md)).
- [ ] **N. A paid world: may the buyer keep a copy, and bring people in to edit it?** The recommendation: the seller chooses, and
  both are off at first ([sealed things](backlog/sealed-things.md)).
- [ ] **O. Links in a renewal reminder:** any link the seller likes, or only the link to the product? The recommendation is the
  second ([standing payments](backlog/standing-payments.md)).

Answered 2026-12-21 and 22:

- [x] **BitUnlock's switch for one invoice, per store:** "Yes, add them", said of its database columns. Live, with the limit on
  unpaid fees. No store was switched over.
- [x] **BitUnlock's smallest bill:** 100 sats ("yes go with your recommendations"). Live.
- [x] **"Ask for it back",** for a BitUnlock fee paid twice: "Yes, add it", for its one table, `fee_returns`. Live since
  2026-12-22. You send the sats back by hand; no program sends any.
- [x] **Selling a sealed file, first step:** "Yes, build it". Pretend sats only, not live.
- [x] **Renewals from the BitLogin wallet:** yes to the design and a trial with pretend sats.

- [x] **A. The Forge's Quest target:** answered 2026-12-21. Run Quest check 113 on the Quest; the Forge session runs
  the same tests on the laptop, and the pair sets the laptop's target. The goal is detail that adjusts itself to 72 fps
  ([the plan](backlog/forge-quest-target-and-adaptive-lod.md)).

Answered 2026-12-21, "Yes to all":

- [x] **B. BitRoad's shop fixes** (15, 16, 17, 18): merged and live on bitroad.network the same evening.
- [x] **C. One shop: the design.** All parts as recommended. BitRoad and the NSWP builder are starting on it. A web address
  for strangers' games will still be asked separately.
- [x] **D. The platform's share:** 8% everywhere, out of the listed price. BitRoad still takes 10% on ordinary sales until its
  change is live.
- [x] **E. Every Claude session hears you from BitPortal Agents.** Yes. It goes in once a small safety fix has passed its tests
  (nswp-agents 240: undoing it brings back your original settings file).
- [x] **F. Paying inside a world with any Lightning wallet:** scan each payment code. BitLogin builds it after its sign-in fix.
- [x] **BitBrowser's new home page:** approved. It comes in the next BitBrowser update.

- [x] **G. The starter room's warm lamps:** A, two beside the benches (2026-12-21). It comes in the kit release after 0.172.0.
- [x] **H. One invoice instead of two:** yes, for your own products first (2026-12-21). BitUnlock then found that your
  real products already sell that way: your BitRelay plans and Satisfied. Only the test products use two. The limit
  on unpaid fees and the switch per store are live since 2026-12-22. Other sellers are a new question.
- [ ] **I. Which Lightning address should receive BitRoad's 8%?** The old one no longer works. Send the orchestrator any
  Lightning address of yours; it will be public. Until then sellers get the whole price and BitRoad earns nothing.

Your idea of calling BitPortal Agents "BitAgents" everywhere is written down as a proposal in
[backlog/fleet-on-bitagents.md](backlog/fleet-on-bitagents.md). The BitAgents session will list what it would change
and what each costs; nothing waits on you for it today.
