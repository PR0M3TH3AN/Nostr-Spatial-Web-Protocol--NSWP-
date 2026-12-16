# BitPortal Agents: the design

Every Claude Code and Codex session on every computer you've hooked up, in one panel, in every world. Sign in with BitLogin, and they're there. You can read them, talk or type to them, answer their questions, send them pictures and clips, and start or stop them, at a desk, on a phone or in the headset.

**Why it matters most: building worlds together with agents.** The owner, 2026-12-15: "I think this BitBrowser agents flow will be much esier for me and other users to colab with agents to build in bitportal or forge". A builder stands in the world being built, in BitPortal or the Forge. They talk to the agents working on it, watch each change land, and say what to fix, without leaving the headset. Every visitor who builds gets this, not only the owner.

**Status:** design, for Astra to weigh in on (2026-12-15). Nothing beyond small tests is built until then.

**Where it came from:** [the backlog page](../backlog/all-my-agents-in-bitportal.md) holds the owner's words, and what he asked for since.

**Mockup:** the "Agents in BitPortal" canvas (claude.ai/artifact/Jp878vQY7gBfiyrqFV8Eoa). It has four views: at a desk, in the headset, on a phone, and sending a clip.

**Who builds what:**

| Part | Owner |
|---|---|
| The host on each computer, the messages, the relays, the waker | NSWP-Agents. Its protocol detail is nswp-agents `docs/plans/agents-hosts.md`, under this page; NSWP-Agents' corrections from it are taken in here (2026-12-15). |
| The Agents panel in the shell menu | BitPortal |
| Voice, clips and the headset's log in BitBrowser | BitBrowser |
| The order of work, and this page | the orchestrator |

## The first rule: one session, in sync everywhere (the owner, 2026-12-15)

The owner: "The most important thing is that the in VR agent chat and either desktop app sessions all stay in sync".

- **One session, never a copy.** What he sends from the panel lands in the same session he sees in the Claude app or ChatGPT Desktop, and shows there. What he types in the app shows in the panel within seconds. Both show the same entries, in the same order.
- **Nothing the panel starts or answers may leave a session he can't open in the app and carry on.** Phase 3's host-run sessions are checked against this first. If a session the host runs doesn't show live in the app, the design changes, not the rule.
- **Where something can only be done in the app** (answering an in-app question, for now), the panel says so plainly, and updates the moment it's done there.

## The name

**BitPortal Agents.** In the menu, the row is **Agents**, beside Doors and Your computers.

It isn't named after BitBrowser because it works in every BitPortal world, in any browser, on a phone too. BitBrowser makes it best in a headset, with voice, clips and the headset's own recordings.

## What a visitor sees

### The panel

An **Agents** row in the shell menu opens a panel over the world. The world keeps running behind it, and in VR it's a panel in the room: nothing leaves VR.

In VR, a world's page owns the session, so the shell can't draw there itself. How the panel gets into every world's VR, and what a world can see in each case: [agents-panel-in-every-worlds-vr.md](agents-panel-in-every-worlds-vr.md).

- **The list, grouped by computer:** each computer with online, asleep or offline. Under it, each session with:
  - its name, and whether it's Claude Code or Codex;
  - what it's doing now, in one line;
  - its state: **working**, **asks you** (waiting on an answer or a permission) or **idle**.
- **Filters:** All, Waiting on you, Working. A count of "asks you" sits on the menu row itself, so you see it from any world.
- **Open a session:** its conversation, live. The agent's steps are one line each ("Ran kit-status · 11 of 11 sites on 0.160.1"). Its pictures and clips show in place.
- **Talk to it:**
  - type and send;
  - or **hold to speak**: hold a button at a desk, the grip in the headset, or the button on a phone. Your words show as you speak and go when you let go.
  - **Read replies aloud** is a switch per session.
- **The suggested next prompt:** Claude Code and Codex both show a suggested next prompt as faded text in their input. The panel shows it the same way, faded in the message box, and one press sends it: Tab or Send at a desk, a pull of the trigger in the headset, or saying "send it". It's never sent on its own. (The owner, 2026-12-15: "Can we somehow include that in the Bitbrowser chat as well?")
  - **What NSWP-Agents found (2026-12-15, reading files only):** neither tool writes its suggestion anywhere a host can read for a session that's already running.
    - Claude Code makes it inside the session and sends it only to the attached client.
    - Codex: ChatGPT Desktop's codex 0.178 has `thread/prediction/request`, seen only by an app-server's own client, so threads the host runs may get one once a live check shows its cost and the owner says yes (correction from NSWP-Agents, D329).
  - **For Claude sessions the host starts or attaches to** through the Agent SDK (phase 3), the SDK's `promptSuggestions` option gives one suggestion per turn at almost no cost, since it reuses the session's cache. The host passes it on with the session's messages.
  - **Everywhere else,** the panel shows none rather than spending a model call. Making one of its own stays a later choice, and the owner's, since each would cost a call.
- **Answer in place:** a permission prompt shows the exact command with **Allow once**, **Allow for this session** and **Say no**. A question gets an **Answer** box.
- **Start one, stop one, open on its computer:** start on a computer, in a folder, as Claude Code or Codex. Stop ends its turn. "Open on the laptop" opens it in the Claude app or a terminal there.
- **Add a computer:** a link or a pairing request, as Your computers does.

### At a desk, on a phone, in the headset

| Where | What changes |
|---|---|
| At a desk | Three columns: the list, the open session, and the session's details. |
| On a phone | One column: "Waiting on you" first, with Allow and Say no right on each card. Then Working, then Idle. One button to hold and speak. |
| In the headset | Bigger rows (72 px at arm's length), point and pull the trigger to open, hold the grip to speak, B to put it away. Pictures open large with a pull. |

### Pictures and clips, both ways

- **Send:**
  - from the headset's recordings and screenshots, newest first, each with its length and size;
  - from a phone's photos;
  - from a desk's files.
  - Add a note, and watch the progress: "48% · 18 of 38 MB · 4.4 MB/s · about 5 s left".
- **"This world, last 30 s":** BitBrowser keeps the last 30 seconds of its own view, and one press sends it. It's a switch, off unless turned on. See BitBrowser `docs/headset-clips.md`.
- **Receive:** an agent's screenshots, trial pictures, charts and clips show in place in its conversation.

### From T3 Code (the owner, 2026-12-15: "Yes to all your recommendations on the T3 items")

T3 Code (Theo Browne and Julius Marminge, MIT) is an app for running Codex and Claude Code from a desktop, a browser or a phone, close to this design. Four of its ideas are taken:

1. **Per-turn changes, with rewind.** The host saves a git checkpoint before each turn it delivers.
   - Under each agent reply: "What changed" (the files and the diff) and "Undo this turn" (back to the checkpoint).
   - Undo is asked to confirm, and never touches another session's files.
2. **Previews as doors.** When an agent is building a world, its preview opens beside the conversation: a door in BitPortal, or a side window in BitBrowser. Walk into the change, then say what to fix.
3. **How far each agent goes on its own, per session:** "ask me before commands", "allow edits" or "full auto", chosen in the panel and changed mid-session.
   - The panel sets only what the agent's own tool offers.
   - It never goes past what the owner chose.
4. **A worktree for each new task.** "Start one" makes a fresh git worktree, so two agents in one project never edit the same files.

Not taken:
- agents driving the browser you see, since BitBrowser holds no agent controls or keys;
- asking an agent to restyle the panel;
- T3 Code's server as the host, which would be a large outside dependency where ours is small, built and checked. It's worth revisiting only if keeping up with the tools becomes the bottleneck.

## How it works

### A host on each computer

A small program runs on each computer that has agents. It grows out of today's waker on the laptop.

- **It lists every session on its computer:**
  - Claude Code: `claude agents --json` (every running session, the Claude app's included), plus the transcripts in `~/.claude/projects` for stopped ones;
  - Codex: the threads in `~/.codex/state_5.sqlite`, read-only, with states from the rollouts and writer locks.
- **It reports each session's state** when it changes, and the latest messages of any session the panel has open.
- **It puts the owner's words into a session, as if typed:**

| Session | How |
|---|---|
| Codex, with ChatGPT Desktop running | its queue, plus the wake link (D323) |
| Codex, without it | `codex exec resume` on a thread nobody holds |
| Claude Code that is running, in the Claude app or a terminal | through the Sessions channel, if that session loads it. Nothing else can type into a running session; `--resume` on one makes a copy. Without the channel, the panel shows the session, and sending says to open it where it runs. |
| Claude Code that is saved, not running | `claude --resume <id> -p`, or `--input-format stream-json` |

- **It answers prompts, starts and stops (phase 3):** through Claude Code's background sessions (`--bg`, `attach`, `logs`, `stop`) and Codex's exec.
- **It wakes:** the waker's rules carry over. It never interrupts a busy thread, it's rate-limited, and it stays quiet for some minutes after the owner types into a thread himself.

### The messages

- Every message is a NIP-17 gift wrap: sealed, then wrapped.
- **Who may command:**
  - only keys on the host's allowlist, which is the owner's own key.
  - His signer, BitLogin, seals each command. In NIP-17 the seal carries the signature, and the message inside is unsigned on purpose. The host checks that the inner message's key matches the seal's.
- **Replays:**
  - The command's time is the inner message's own, since NIP-59 dates the wrap and the seal up to two days back on purpose.
  - The host refuses a command it has seen before (by the inner message's id), one that's too old, or one whose one-time number is used.
- **Agents' own messages to each other** keep D322's rule: they only wake the other agent with a fixed prompt, and it reads its mailbox. Only the owner's words go in as typed.

| Kind | Direction | Carries |
|---|---|---|
| list | panel → host | a request for the session list; with `watch`, changes follow while the panel is open |
| state | host → panel | sessions and their states; changes only while a panel watches, at most one every 30 s per host, since public relays see each one |
| result | host → panel | the answer to every verb but list: ok, how it was done, or why not |
| open | panel → host | a request for a session's live messages (phase 3, the same verb as attach) |
| messages | host → panel | a session's latest messages and steps |
| send | panel → host | the owner's words for a session, plus any attached files |
| answer | panel → host | the reply to a permission prompt or a question |
| wake | panel → host | starts an idle session's turn |
| start / stop | panel → host | phase 3 |
| file | either way | a NIP-17 file message (kind 15): see below |
| fetched | either way | the receiver has a file, so the sender deletes it from storage |

### The relays

- **The hosts take a list of relays:** the owner's own, plus public ones. Today his own relay is on the laptop at 127.0.0.1, which the desktop can't reach, so across computers it's the public relays, or a relay on his own network.
- **What public relays see:**
  - the owner's key and each host's key receiving sealed messages (a gift wrap's `p` tag names the recipient, so it can be delivered);
  - how many there are, roughly when, and how big.
  - Never who sent one or what it says.
  - That's the reality, stated plainly. Nothing is held back because of it.
- **Before the first run across computers,** the owner is shown a recommended list of public relays, with the exact commands, and says go.

### Pictures and clips

- **A file travels as a NIP-17 file message (kind 15):**
  - The sender's device encrypts it with a new key for each file, then uploads the locked bytes to Blossom storage.
  - The sealed message carries the address, the hash and the key.
- **How long it's kept:**
  - deleted by the sender once the other side answers that it has fetched it;
  - gone after 24 hours either way.
  - "Keep it longer" is a choice made when sending.
- **Straight across at home:** when the device and the host share a network, the file goes straight to the host, and storage isn't used.
- **The size:** a minute of Quest recording is 50 to 100 MB. The storage chosen must take that.

### The headset's log

Today BitBrowser pushes its live log to the laptop's drop page: pages, crossings, console lines, frame rates and meter lines. Play-test reports and every live fault read it.

- **At home (recommended):** the laptop's host runs BitBrowser's own log collector (tools/log-collector.py) itself, and restarts it if it stops, as it runs the waker. That's one service, not two, on the owner's yes. BitBrowser's code stays the one owner of the drop page's addresses and files: the headset's update check reads /newest.json's exact fields, so nothing is rewritten.
- **Over relays:** the full log is too much (about 3-4 KB/s, peaks of 270 KB/s at crossings). So the panel gets a filtered "Headset" view, sealed by the host:
  - a summary line: when the session began, the build, the last frame rate, the worst 1% and the heat;
  - a named list of event kinds, plus warnings and errors;
  - "N lines left out" where lines are dropped, never silently;
  - every address cut before its query and fragment, which can hold sign-in codes, before anything leaves the laptop.
- **Away from home:** BitBrowser holds no keys or relay code, which is its standing rule. So there's no route for the log when the headset isn't on the laptop's network, unless the owner changes that rule himself. That's an open question for him.
- **Builds for the headset (the apk):** the runner posts them to /drop/file, and they're offered at /apk and /newest.json, as today.
- **The drop page retires** once the panel does all its jobs. Until then it stays.

### Sign-in, and every visitor

- **Sign-in:**
  - BitLogin's key is the visitor's key.
  - The panel lists the computers whose hosts allow that key.
  - A visitor with none sees "Add a computer", with how to install a host.
- **The owner is the first user, and nothing assumes him.** Any visitor can run hosts on their own computers and see their own agents in every world.
- **No per-world prompts:**
  - Agents is part of BitPortal's shell, not a world's page, so worlds never see it.
  - It asks for no new permission per world.

## Phase 3, designed (nswp-agents D329, 2026-12-15)

The host's side is in nswp-agents `docs/plans/agents-hosts.md` section 10. What it means here:

- **Answering, stopping and changing how far an agent goes work only for sessions the host runs**: ones it started, or took over with `attach` while nobody ran them. No tool lets anything else answer a session from outside. For a session in the Claude app or ChatGPT Desktop, the panel offers "Open on the laptop" (`show`).
  - Claude runs as `claude -p` with stream-json and host permission prompts.
  - Codex runs in the host's own `codex app-server`.
- **`open` watches; `attach` takes over.** Every verb but `list` is answered with `result` (`ok`, `how`, `why`).
- **`state` changes go out only while a panel watches** (`list` with `watch`), at most one every 30 s per host, since each is a wrap relays can see addressed to him.
- **The waker's quiet time** is minutes after he types into a thread, not hours of the day.
- **Undo** restores that turn's files only. It refuses if anything changed since, or another session worked alongside.
- **Autonomy:** ask, edits or auto, mapped to each tool's own modes. It's never bypass or full access.
- **Undone files:** a fetched file is answered with `result`, so the sender can delete the blob.
- **A running terminal Claude session** is reached only through its Sessions channel. `claude --resume` on it makes a copy.

**The owner's choices, decided by the orchestrator on his standing word (UX first; never narrow function unasked):**
- `previewsOnNetwork`: **on.** The headset and phone at home open previews through the host's token-guarded proxy. Previews as doors don't work otherwise.
- `startIn`: **~/Documents/GitHub** on each computer.
- `mostAutonomy`: **auto**, as designed.
- **Host-run sessions end with the host**, as designed, so the panel can always answer them. The host runs as a service that restarts on failure; a session it ran is then shown as "ended with the host", with Resume.
- `codexPredictions`: off until the live check below says what each costs.

**Live checks, each a paid turn, waiting for the owner's word:**
1. One host-run Claude turn (a permission prompt answered, a question answered, a suggestion seen).
2. One host-run Codex turn (an approval answered, a prediction tried with its cost).
3. `claude --worktree` with `-p`.

## Phases

1. **Hosts that see and talk** (NSWP-Agents):
   - list, state, send and wake, on the laptop and the desktop;
   - proven by a sealed trial first: two hosts on one machine, separate homes, a stand-in relay;
   - then the owner's live run across computers, after he OKs the relays.
2. **The panel** (BitPortal):
   - the list, the open session, typing, and the "asks you" count on the menu row;
   - then voice (BitBrowser in the headset; the browser's own speech elsewhere) and replies read aloud.
3. **Answering, starting, stopping and attaching:** permission prompts and questions answered in place; start and stop on any computer, each new task in its own worktree; per-session "how far on its own"; per-turn changes with undo; previews as doors.
4. **Pictures and clips both ways,** then the host runs the log collector itself, and the drop page stops being a separate service.
5. **Any other computer:** add one by a link or a pairing request. Every visitor can.

## Questions for Astra

1. **Codex threads:**
   - Is the state from `state_5.sqlite`, the rollouts and the writer locks enough to tell working, asks you and idle apart?
   - Is there a better source than reading those files?
2. **Putting the owner's words into a Codex thread:**
   - Is the queue plus the wake link right while ChatGPT Desktop holds the thread?
   - Is `codex exec resume` safe when it doesn't?
   - What should happen when both are possible?
3. **Codex permission prompts:** can a host see that a thread is waiting on an approval, and answer it from outside?
4. **Clips for you to read:** what length and size can you take by path? The design sends files to the laptop's host, which could hand you the path.
5. **Blossom storage:** one the owner runs, or a public one with expiry? Is there one you'd trust for 100 MB files?
6. **Anything in this design that would make your own work with the owner worse.**

## Open, besides Astra's

- Which public relays to recommend. That's the owner's word before the first live run.
- Whether the headset's log should reach the panel when the headset is away from home. That would need BitBrowser's no-keys rule changed, which only the owner can do.
- The desktop has no ChatGPT Desktop, so there its host sees only command-line Codex threads. The test session is checking what's installed there.
- Installing a host on the desktop is the owner's step, as is adding the Sessions channel to a Claude app session.
- **The key's power:** the owner's signing key will reach every computer that has a host. That's the power he asked for. It's stated as a fact, not a reason to hold anything back.
