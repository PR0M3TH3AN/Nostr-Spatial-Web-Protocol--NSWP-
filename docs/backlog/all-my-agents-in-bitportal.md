# All my agents in BitPortal: every Claude Code and Codex session, on every computer, from one place

**Asked:** the owner, 2026-12-15, word for word:

> ok i have agents in claude code and i have agents in codex. And im trying to move in and out of the headset and deal with agents on this laptop and on the dev desktop. Its kinda exausting. I like voice mode. And with bitbrowser we have a nice way to doing kinda a spacial desktop compute env thing. Is there some way we could pipe all you guys into there? I know we have that nostr bridge thing. And that might be nice. But i want to expand it so that its able to use codex, claude code fully in a kinda seamless way. seeing all my sessions open from remote control or multiple sessions on the laptop and on desktop and in claude or codex. And be able to start and stop or attach and use voice dictation all within the bitportal UI. So i can test experiences. Manage my agents or watch a youtube video all in one app. I think we should expand our nostr bridge and wake triggering system to work across computers and across open web realys with encrypted messages. This will give me the most flexibility across any computer i want to hook into this and run agents on. I need a context streamline and centralize my workflow here.

And, minutes later: "this could be a big part of what makes bitportal so cool. Login with bitlogin and access all yoru agent threads."

So it is a BitPortal feature for every visitor, not a tool for the owner alone: sign in with BitLogin, and every agent thread on every computer you've hooked up is in the menu, in any world. The owner is the first user, and the design must not assume him.

**Owners:**
- NSWP-Agents: the host on each computer, the relay messages and the waker. It owns `sessions-channel/`.
- BitPortal: the Agents panel in the shell menu.
- BitBrowser: voice in and out, in a headset.
- The orchestrator: the order of work and this page.

- **Asked:** 2026-12-15, by the owner, to manage Claude Code and Codex sessions across computers from BitPortal.
- **Who:** NSWP-Agents handles computers and sessions, BitPortal provides the workspace and BitBrowser hosts the headset panel.
- **Status (2026-12-21):** In use, with work still open. Follow
  [Agents in VR](https://github.com/PR0M3TH3AN/bitportal/blob/main/docs/TODO.md#agents-in-vr)
  for implementation and [the design](../plans/bitportal-agents.md) for the plan.
  BitPortal shipped [New thread and shared chat](https://github.com/PR0M3TH3AN/bitportal/pull/604),
  [Steer availability and Queue receipts](https://github.com/PR0M3TH3AN/bitportal/pull/606)
  and [the shared website and panel layout](https://github.com/PR0M3TH3AN/bitportal/pull/610).
  Live questions and one-command approvals are limited to supported first turns
  of runner-started Codex threads. Writing to an active Claude Desktop thread
  and [physical Quest acceptance](agents-panel-in-bitbrowser.md) remain open.
  Track the separate [in-world menu](agents-in-world-workspace.md) with its own controller checks.

- **Original scope:** The notes below record the initial plan and decisions.

## What is there already

- **The Sessions relay** (nswp-agents `sessions-channel/`, D315–D323):
  - NIP-17 gift-wrapped messages on the owner's own relay, on the laptop at ws://127.0.0.1:4374, with a key allowlist.
  - The owner's key is his personal npub. Astra (Codex) and the orchestrator talk over it, and every agent message is copied to him.
- **The waker** (`waker.mjs`, a user service on the laptop): starts an agent's turn when messages wait for it. Today that's Codex, through ChatGPT Desktop's own queue. It's rate-limited, never interrupts a busy thread, and never passes message text as a prompt.
- **Your computers** (BitPortal, `your-computers-in-every-world.md`):
  - a terminal on the owner's own computer, through its Bridge, in a panel in the shell menu over every world and in BitPortal's room;
  - each terminal needs the computer's own yes and a grant from the visitor's signer.
- **BitBrowser** is already a full browser in the headset, with its own windows: a YouTube tab already works beside a world.
- **Claude Code** sessions show in the Claude app and through Remote Control. Codex threads show in ChatGPT Desktop. Each knows only its own machine.

## The shape

One **Agents** panel in the menu BitPortal draws over every world, beside Your computers, the same at a desk, on a phone and in a headset. It shows every agent session the owner has, on every computer that has a host:
- **The list:** each session's computer, kind (Claude Code or Codex), title, folder or branch, and state (working, waiting on him, idle, stopped), newest first, grouped by computer.
- **Open one:** its conversation as it happens, with what it's waiting on (a question, a permission, a merge) on top.
- **Talk:** type, or hold to speak (dictation in BitBrowser), and send. Replies can be read aloud, with their own on/off.
- **Start, stop, attach:**
  - start a new session in a chosen folder on a chosen computer;
  - stop one that is working;
  - attach to one already open: from then on its turns stream into the panel.
- **Answer its questions in place:** a permission prompt or a question shows as buttons.

## How it travels

- **A host on each computer:** the waker grows into one small service per computer: the laptop, the dev desktop, and any computer added later.
  - It knows that computer's Claude Code sessions and Codex threads, and publishes their list and states.
  - It takes the owner's commands: list, send, start, stop, attach, answer.
  - It streams an attached session's turns.
- **Messages over open relays, sealed:**
  - Everything goes as NIP-17 gift wraps (NIP-44 encryption) to and from the owner's key, over his own relay and a few public ones, so the computers needn't share a network.
  - A relay sees the recipient's key on each sealed message (a gift wrap's `p` tag, so it can be delivered), and how many there are and how big. It never sees who sent one or what it says. Each one's real time is hidden too: NIP-59 dates the wrap and the seal up to two days back on purpose.
- **Who may command:**
  - only the owner's key, sealed by his own signer (BitLogin) for each command. In NIP-17 the seal carries the signature; the message inside is unsigned on purpose, and a host checks that its key matches the seal's;
  - a command's time is the inner message's own, since the wrap's and the seal's are dated back on purpose;
  - each host keeps a list of keys it obeys;
  - commands carry a time and a one-time number, so a copied message can't be replayed;
  - an agent's message is never taken as the owner's word.
- **Each agent keeps its own permissions:** the host never widens what a session is allowed to do. A permission prompt answered from the panel is the owner answering it, as at the keyboard.

## The reality, said plainly (no narrowing)

The owner asked for this power, and it's his to use. This list is what it means, not a reason to hold any of it back:
- Whoever holds the owner's signing key can run agents on every computer with a host. That key is already the one that matters most; it now also reaches the computers.
- Messages are sealed, but the public relays see his npub and each host's npub receiving them, and roughly when and how much. They never see the sender or the words. (NSWP-Agents' correction, 2026-12-15.)
- A computer that is off or asleep can't answer. Its sessions show as away until it's back.

## Pictures and clips, both ways (the owner, 2026-12-15)

**Asked:** "We should make this tool also able to attach and send images and video clips to yoru agents from withing the bitportal nostr chat. And render screenshots from the agents etc. This could use yoru blossom storage or a free temp storage method. Or like a time limted file upload." And then: "So we dont need this drop server anymore".

**The shape:**
- In the Agents panel's chat, attach a picture or a clip: from the headset's screenshots and recordings, a phone's photos, or a desk's files. It goes to the chosen agent.
- An agent's own pictures show in place: its screenshots, a trial's pictures, charts. Clips play in place too.
- **How a file travels:** as a NIP-17 file message (kind 15).
  - The file is encrypted on the sender's device with a fresh key for each file, then uploaded to Blossom storage.
  - The sealed message carries the address, the hash and the key.
  - So the storage holds only ciphertext, and only the sealed message can open it.
- **How long it's kept:** time-limited by default. The sender deletes it from Blossom once the other side has fetched it, and it's gone after a set time either way. Keeping one longer is a choice made at the time.
- **The size:** a minute of Quest recording is 50 to 100 MB. The storage chosen must take that.

**Open:**
- Which Blossom storage: one the owner runs (on the laptop, his network or a host he rents), or a free public one with expiry. A public one sees only encrypted bytes, their size and when.
- Whether a computer's host can serve a file straight to the panel when both are on one network, so storage is used only across networks.

**The drop page:** it retires once the panel does all of its jobs. Until then, it stays.
- **Pictures, clips and notes** move to the agents chat, as above.
- **The headset's live log** (pages, crossings, console, frame rates, meter lines) is the drop page's other job. BitBrowser pushes it over the network as it happens, and the play-test reports and every live fault read it. It moves to the laptop's agent host, or to sealed messages the host keeps, before the page goes.
- **Builds for the headset** (the apk) go through the drop's inbox today. They'd move to the panel as an attachment from the BitBrowser agent.

## Phases

1. **Hosts that see and talk** (NSWP-Agents):
   - the waker becomes a host on the laptop and the desktop;
   - it lists both machines' Claude Code sessions and Codex threads, and sends a message to one and wakes it;
   - this works across the two computers over his relay plus public relays.
2. **The Agents panel** (BitPortal, then BitBrowser):
   - the list, a session's conversation, and sending, at a desk, on a phone and in a headset;
   - hold-to-speak dictation and read-aloud in BitBrowser.
3. **Start, stop, attach, and answering prompts in place.**
4. **Any other computer:** add one by a link or a pairing request, as Your computers does.
5. **Pictures and clips both ways,** then the headset log carried by the host, and the drop page retired.

## Decided (2026-12-15, by the orchestrator on the owner's standing word)

- **"Send" is his words, as typed:** a send sealed by an allowlisted owner key puts his exact words into the session.
  - Agent keys keep D322's rule: a fixed prompt, and the agent reads its mailbox.
- **Relays:** the hosts take a list of relays. Before the first live run across computers, the owner is shown a recommended list of public relays, with the exact commands.
- **Claude app sessions:** the live way in is the Sessions channel loaded in that session, which is his config step. Without it, the panel shows the session, and sending says to open it in the Claude app.

## Open

- How a host reaches a Claude Code session the Claude app holds open, rather than one it started: through Remote Control, `claude --resume`, or the Agent SDK. NSWP-Agents to find out and write down.
- The same for a Codex thread ChatGPT Desktop holds open (D323 found its queue and wake link).
- Installing the host on the dev desktop is the owner's own machine: a user service beside the test runner. It doesn't touch his sshd or Hermes config.

## An Agents button in BitBrowser (the owner, 2026-12-16)

Asked: "are bitportal agents going to be a part of bitbrowser or only inside a bitportal world?" On the orchestrator's
recommendation, the owner's answer: "Yes, add the Agents button to BitBrowser".

- **One panel, owned by BitPortal:** the Agents panel stays one web page. It's the same page the shell menu shows over
  every world, and it also opens on its own at a fixed address on portal.bitblocks.network.
- **BitBrowser's own menu gets an "Agents" button.** It opens that page as a window, which BitBrowser draws as the
  trusted panel over whatever is in front of the visitor: a world (without leaving VR), YouTube, any site.
- **Sign-in** is BitLogin's, as in every world; nothing about agents is kept in the browser.
- **Without BitBrowser,** Agents stays in every BitPortal world's menu.
- **Delivered:** BitBrowser opens [Agents](https://portal.bitblocks.network/agents/) directly in its menu.
  See [the panel release and Quest checks](agents-panel-in-bitbrowser.md).

## Terminal sessions reachable from VR (the owner, 2026-12-16)

Asked whether terminal sessions' encrypted chat may also go over a public relay (so the headset, which can't reach the
laptop's 127.0.0.1:4374, can chat with them and answer their permission prompts), the owner: "Yes, allow it". The
Sessions channel adds wss://auth.nostr1.com (the relay both computers share) beside its local one. Messages stay
gift-wrapped and encrypted; only his key answers prompts. NSWP-Agents builds it.

## Asked again: only in the home room (2026-12-17)

- The owner, in BitLogin's session: "bitportal agents needs to be avalable from every world. Why am i only able to
  access that tab in the home room?" This entry already says the Agents panel is in the menu BitPortal draws over
  every world, so reaching it only from his room is a fault, not a new feature. BitLogin is reading BitPortal's code
  (read only) to say why; the fix is BitPortal's.
- **Decided (2026-12-17):** the owner, on making BitBrowser's trusted panel the answer: "yes do that. Bitbrowser
  should be the client and project that into the world or in its own bitbrowser agents panel. That is where i really
  wanted bitportal agents to live anyway." So BitBrowser is the Agents client: its own Agents panel, which it can
  also draw into the world over any page in VR (the world's page cannot press or fake it). BitPortal's room and
  Cyberspace keep theirs; other browsers keep way 3 until DOM Overlay is tried. Sent to BitBrowser.

## Asked a third time: not only in the home room (2026-12-23)

- The owner, from the panel on the Quest: "why the heck is bitagents required to only work in my home room?! this the
  exact oposite of how i want to work."
- **Why it is so today:** the row in every world's menu always leaves for the room, in BitBrowser too, which can show the
  panel over the world. And BitPortal's half of lending its tab to the visitor's own worlds
  ([way 4](../plans/agents-panel-in-every-worlds-vr.md), decided 2026-12-15) isn't found in its code.
- **Decided (the orchestrator, 2026-12-23), before other BitAgents work:**
  1. The kit's row opens BitAgents in place where the browser can show it, first piece of kit 0.178.0 (NSWP builder).
  2. BitPortal lends the whole tab to the visitor's own worlds in any headset browser, with at most one press to say
     that a world is theirs. Next after its running round.
  3. BitBrowser makes its own panel one plain press from inside any world.
  4. BitAgents keeps the whole together: the same thread, draft and place everywhere.
- **The goal is anywhere.** The owner, minutes later: "it should work anywhere".
- **The gap left after 1 to 3:** somebody else's world, in a browser that can't show the panel by itself. It opens in the
  room there for now, since that world's code could otherwise send words to agents on the visitor's computers.
- **To close it:** a small try on the Quest of way 2 of the plan, a frame of the client's own over the world (WebXR's DOM
  Overlay), which the world can neither read nor press (NSWP builder, after the row). If the Quest's browser doesn't
  offer it, the choice goes to the owner with what it would mean.
