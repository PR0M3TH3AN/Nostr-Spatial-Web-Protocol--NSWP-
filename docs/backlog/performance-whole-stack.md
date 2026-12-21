# Performance across the whole stack

- **Asked:** 2026-12-08, by the owner: "i want to take a really close look at our systems from a performance
  perspective. Try to squeeze out as much performance out of our protocol, our game engine and our nostr clients as
  possible. For BitPortal, NPC agents systems stack, BitLogin, BitFeed, BitGate, BitUnlock, BitBrowser etc. The whole
  stack. Im sure there are improvements we can make. Lets make a sub agent for performance improvements. The important
  thing is to not loose any noticeable quality or features. I want this system to run as smoothly and as lightweight as
  we can without missing anything we already have. If we need to  refactor something or an entire component then so be
  it. But we know the shape we want and now we need to get the performance we need. Think very carefully about how this
  NSWP and BitPortal client can scale to many types of worlds, apps, games, users etc."
- **Who:**
  - A performance session of its own, started 2026-12-08. It measures everywhere.
  - It builds in the kit, protocol and engine (NSWP) on its own branches.
  - For a repository another session owns (BitPortal, nswp-agents, BitLogin, BitFeed, BitGate, BitUnlock,
    BitBrowser), it works through the orchestrator, so two sessions never write the same files.
- **The kit's half, and the client's half:** the kit's first, as ever (`kit-first-and-the-backlog`). A world, a game
  or an app gets a gain by being on the kit. BitPortal and the other clients take what is theirs alone.
- **Done looks like:**
  - Measured baselines for each part of the stack, on a phone, a desk and a headset (made up here; the owner's Quest
    3S for what only a real headset shows).
  - A ranked plan: each gain, its cost, and its risk to quality.
  - Then pull requests, each with before and after numbers and before and after pictures where anything is seen or
    heard.
  - Designed for scale: many worlds, apps and games, many visitors, NPCs and agents in one place.
- **What it must not do:**
  - Lose any noticeable quality or any feature (the owner's own condition).
  - Narrow anything for performance's sake without asking him first, saying what it costs a visitor
    (the owner, 2026-12-04; the record is `docs/plans/narrowed-for-privacy.md`).
  - Deploy anything; going live stays the orchestrator's release, and his word where it always was.
- **Already in the backlog and taken in here:** `playground-slow-on-a-phone` (the agents session's five rounds and
  their findings), `cyberspace-stutters-over-time` (fixed live in 0.122.0; its soak is a baseline to keep).
- **State:** briefed 2026-12-08, to the performance session. First report sent the same day (below). One kit fix
  merged (NSWP 1310: a signature checked once). The live Cathedral was measured the same day (below). The relay pool
  is in review, and a ranked plan is next.

## The harness (2026-12-08)

`trials/perf.mjs` measures any built site the same way: load, frames, the page's own script time per frame, WebGL's
own draw calls and uploads, memory (the JS heap and the processes' resident memory), relay sockets and queries. On a
desk, a phone-sized Chrome slowed four times, and a made-up Quest 3. A change can be tried in the page before it is
written (`--try`), measured with and without it in turn (`--ab`), or a part's cost read by its absence (`--refuse`).
Frame times are this shared laptop's, so they compare one way against another; draw calls, bytes and memory carry
across.

## How small a frame difference can be seen (2026-12-21)

Measured on the desktop runner with the made-up headset at cpu=4 and 4 runs a build (runner job 60c, BitPortal PR 573). One build was run against itself, in the order X Y Y X X Y Y X. One arm came out **0.35 ms slower** a frame (onAnimationFrame median), with the same pattern a real regression would show: updateMatrixWorld +75 µs, render +229 µs, and functions the change never touched slower too. That was larger than 573's own gap in A B B A order (+0.19 ms), so 573 was cleared. Runs within one build varied by about 1 ms. Early runs were slower while the box cooled from earlier work.

So, for every performance PR and every finding sent to a world:

- **Judge a small change by its counts** (draws, programs, textures, buffers, uploads) **and by the function it touches** (its own µs a frame in the profile). A whole-frame median can't see it.
- **A whole-frame gap under about 0.5 ms decides nothing** at this setup unless an **A/A control** (the same build against itself, in the same alternating order) run beside it shows a clearly smaller gap.
- **Alternate as ABBA** (A B B A A B B A), never A B A B: in a plain alternation the second of each pair is always the warmer.
- Give every run's machine load, and the 15-minute load as well as the 1-minute one.

## The release bar for the Cathedral's memory (agreed 2026-12-08, written 2026-12-09)

No kit release may make the Cathedral hold more than **1,240.5 MB** in the browser's page process with its choir
singing. That is the worst the live hall held on kit 0.139.0, in a made-up headset; whatever a Quest kept then, it
keeps now.

- **The figure:** `rendererPeakMB` from `trials/perf.mjs`, the most of the page process's resident memory samples:
  one as the measuring window ends, after a garbage collection, and one at the end of each soak minute.
- **How to measure it:** on the release's own build, sealed as the harness always is:

      npm run build -- cathedral
      npm run trial -- trials/perf.mjs --site=cathedral --devices=headset --runs=1 --soak=7 --no-warmup
      npm run trial -- trials/perf.mjs --site=cathedral --devices=phone --runs=1 --soak=7 --no-warmup

  A 7-minute soak lets a work end and the next begin, so it is measured across a change of work. One device a
  command, so each stays under the lock's 10 minutes (`--settle` keeps the wait for the page to settle to 30 s).
- **What passes:** `rendererPeakMB` at or under 1,240.5 on every device, with `heard` above 0 (the choir was
  singing; a run that heard nothing doesn't count, whatever it says).
- **When:** before each kit release that changes the Cathedral, its music, or the kit's sound or choir code.
- **Where it stands:** kit 0.140.0 carries #1327 (a choir holds each part as it came and decodes a few seconds at a
  time): 896 MB in the headset and 871 MB on the phone over 7-minute soaks, flat across a change of work. Main without
  it had peaked at 2.71 GB.

## First findings (2026-12-08)

- **The Cathedral's choir holds about 2.3 GB of memory and fetches 60 MB as a visitor arrives.** Each of its four
  works has its own choir of twelve singers in the hall, and all 48 singers' parts are fetched and made at once, with
  nothing pressed. Without the choir the hall's page holds 631 MB; with it, 2,950 MB. A phone or a headset's browser
  may close a tab that large. Proposed to the sessions that own the Cathedral and its music: make only the work playing
  and the next, and keep one choir, so nothing heard changes.
- **The Cathedral's frame** costs about six times the Grove's in script (a desk: 6.1 ms against 0.9; the slowed
  phone: 18.6 against 3.2). A third of it is working out where every part of every singer is, the hidden choirs too.
- **A signature was checked once for every relay that sent the same note** (about 3.7 ms each on this laptop, more on
  a phone). Fixed in the kit (NSWP 1310): reading a hall of 300 worlds from four relays went from 4 s to under 1.2 s,
  and reading it again from 3 to 5 s to under 0.05 s. BitGate and BitFeed have the same pattern.
- **A new relay connection for every question.** Cyberspace opened 142 to 197 connections in its first quarter
  minute, most for one item each. A kept connection per relay, and items asked together, would cut that about tenfold.
- **A door's picture walked past as its bytes came was thrown away** (Worlds, 2026-12-11). The door hall dropped the
  fetch once no doorway wanted it, even after the server had answered, and the next door with that picture fetched it
  again (door 11's dropped after its answer, door 19's fetched 10 s later; door-hall's headset view asked 12 times for
  its 10 pictures). Fixed in the kit: once answered, a fetch is finished, checked and kept for the next doorway; a
  slow one is still given up on.
- **Sounds and scripts fetched before they are needed:** about 1.7 MB of sound in the Grove and in Cyberspace before
  any press. (Struck, 2026-12-08: "Cyberspace's two pages each load the same scripts". The BitPortal session measured
  the live site in a real Chrome. The shell and the room share one set of chunks; the room's second request for each
  is a revalidation of about 80 bytes. The harness had counted each in full, because a route turns the browser's
  cache off. It now counts each file once and reports repeats apart. What is left is a second parse in the room, and
  whether /chunks/ may be marked immutable: both the owner's, through the orchestrator.)
- **Headsets draw each thing twice** (once an eye): 2.4 to 4.2 times a desk's draw calls. Drawing both eyes at once
  needs three.js's newer renderer: a large change, for the plan.
- **The menu built anew for every door, as a visitor walks a hall** (found 2026-12-11 by BitPortal's Cyberspace soak,
  whose "listeners stay level" check failed at a desk, on a phone and in a headset: 800 to 1,000 click listeners a
  minute made and thrown away). A hall's change refreshed the door list, which took every row out and put each back,
  and each of those changes drew the kit's HTML menu again, every tab a new button with a listener of its own, even
  inside a client's shell where that menu isn't shown: about 2×N menu draws for N doors at every change. Fixed in the
  kit (perf-menu-churn): a refresh changes only the rows that changed, in one go; the HTML menu builds nothing while
  it is put away or is the chat's pane alone; one listener on the row of tabs. BitPortal re-runs cyberspace-soak once
  the kit is vendored.

## The Cathedral, measured (2026-12-08)

The orchestrator asked: "I need to know whether today's live site is already too heavy for a Quest."

- **The live hall** (cathedral.bitblocks.network, kit 0.139.0, the Doxology only).
  - How it was measured: sealed, read only, nothing pressed. Chrome resolved no host but the site and this machine,
    relays were stand-ins, and only GET and HEAD were sent. Middle of three runs, with the spread.
  - The browser's page process holds 1.2 GB on every device: desk 1,211 MB [1,210..1,212], phone 1,202 MB,
    headset 1,226 MB. The JS heap is only 30 MB of that.
  - Each visit fetches 48 requests, 12.1 MB, of which 8.3 MB is the Doxology's 12 parts.
  - Script per frame: desk 4.3 ms [3.9..4.6]; phone (slowed 4×) 10.8 ms [7.9..24.6]; headset 4.6 ms.
  - The headset was not in VR, since entering is a press. In VR, the Cathedral earlier cost 11.2 ms a frame here,
    against a Quest's 13.9 ms at 72 Hz. The made-up headset adds to that number itself (it reads the GL state each
    frame).
- **For comparison:**
  - The Grove holds 566 to 568 MB.
  - The Cathedral with its music refused holds 631 MB. So the Doxology's twelve singers add about 580 MB, most
    likely their sound decoded in memory.
  - Today's main, with four works whose 48 parts are all fetched and made at once, holds 1,957 to 2,950 MB.
    It is not released.
- **What this says:**
  - The live hall is half or less of what main would ship, but it is the heaviest world we serve.
  - Whether a Quest's browser keeps a 1.2 GB tab can't be measured here; the owner's Quest 3S is the answer.
- **Where it goes:** the worlds session is to keep one set of singers, and fetch and decode only the work playing and
  the next (the orchestrator's decision). The harness measures its pull request before and after.
- **Why the frame costs so much:**
  - The hall has 4,697 objects, 432 skinned meshes and 2,736 bones, 2,052 of them in hidden choirs.
  - three.js works out every object's place each frame, hidden ones too. That is 38% of the desk's script time and
    33% of the phone's (CPU profile).
  - Leaving a hidden choir's places alone while it is hidden is tried in `trials/perf-try/`. The kit's choir does it
    itself since the builder's branch `choir-perform` (2026-12-08): hidden, it is posed by nothing and three.js walks
    none of its bones (`matrixWorldAutoUpdate` alone stops only the group's own). The Cathedral already takes its
    hidden choirs out of the scene, so its frame numbers don't move with it.
- **Run again:**

      npm run trial -- trials/perf.mjs --live=https://cathedral.bitblocks.network --press-nothing --devices=desk,phone,headset --runs=3 --seconds=8
      npm run build -- cathedral && npm run trial -- trials/perf.mjs --site=cathedral --devices=desk,phone,headset --runs=3 --seconds=8
      npm run trial -- trials/perf.mjs --site=cathedral --devices=desk --runs=2 --seconds=4 '--refuse=^/music/(christmas|hymns)'
      NSWP_MINIFY=0 npm run build -- cathedral && npm run trial -- trials/perf.mjs --site=cathedral --profile=5 --runs=1

