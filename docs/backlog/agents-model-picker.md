# BitAgents: a model picker in the thread, and one conversation that can change AI

- **Asked:** 2026-12-21, by the owner: "would there be any benefit of having a model picker in the thread and not
  showing "Codex/Claude" as session filters? If we had a model picker then the nostr event could move from one AI to
  the other, but there might be some issues with caching costs or compaction or something. Not sure how to think about
  that? Maybe our current method is best? I keep thinking about T3 code and they went with model picker per response in
  the chat bar."
- **Who:** BitAgents (host and panel). **State:** the button that changes between Claude and Codex inside one chat is written and read
  (BitPortal 819, 2026-12-25), not live: short runs on the desktop and a look at its pictures come first. The rest of the plan
  is below. In a trial with the real programs Claude's half worked. Codex had no allowance left that day, so its half isn't shown
  yet; the button then says so in plain words, and the chat with Claude is as it was.
- **Asked again:** 2026-12-25, by the owner: "Is switching from Claud to codex supported yet in agents?" and "Will i t have all
  the Same context."
- **Decided 2026-12-25:** first a small step: the window to go on opens with the other AI chosen, the same computer and project,
  the recent messages filled in, and says what stays behind. Then a button at the box that changes the AI inside the same
  chat: nothing starts before Send, the same folder, never two AIs in one folder, never looser permissions, a brief plus the
  last messages, the whole earlier chat readable, and a way back.
- **Related:** [agents-t3-code-and-simpler](agents-t3-code-and-simpler.md), [bitagents-everywhere](bitagents-everywhere.md).

## How to think about it (the orchestrator's recommendation, 2026-12-21)

A thread today is one session of one program, Claude Code or Codex, on one computer. That program holds the working
state: the files it touched, its tools and permissions, its own history and its compaction. Each model provider's
prompt cache is also per model, so the next turn after a switch pays full price for the whole history once.

So there are two kinds of switch, and they should feel the same but work differently:
1. **Another model from the same program** (Opus, Sonnet or Haiku in Claude Code; Codex's models): a picker in the
   chat bar, per message. The session goes on with all its state. The cost is one uncached turn after each switch,
   which is fine now and then. The model used shows as a small badge on each reply.
2. **Another program** (Claude ↔ Codex): a hand-off, not a raw move. The panel's "Continue in…" starts a session in
   the other program with a short brief: the task, where it stands, the branch, and a link to the full earlier
   transcript (a Blossom blob it can read when it needs to). The thread stays one conversation on screen, with a line
   where it changed AI. Re-sending the whole raw history instead would cost a long uncached prompt every time, and
   would soon force the new program to compact it anyway.

**Filters:** replace the Claude/Codex tabs with what people look for: project, computer, and state (working, waiting
on me, done). The program and model become badges and a filter in a menu.

## How T3 Code does it, and our plan (BitAgents, 2026-12-21; agreed by the orchestrator)

Read from T3 Code's source (pingdotgg/t3code at 182a4c10), read only.

**T3 Code:**
- **The picker** is in the composer, and the choice belongs to the thread: the next turn runs on it. It has one tab
  per provider, plus favourites and reasoning effort.
- **Same program, another model:** the same native session goes on. Codex gets `model` on the next `turn/start`;
  Claude gets `setModel` on the live query. They know the prompt cache is per model, and skip idle compaction after a
  switch.
- **Codex ↔ Claude** is a hand-off: a fresh session gets a text replay of the thread. That's at most 16,000 tokens,
  with the oldest items dropped. Switching back to a program that already has the thread sends only what it missed.
  Tool state, cache and native compaction don't carry across.
- **On screen:** an "A → B" note at a model switch, and a "Context handoff" divider at a program switch. There's no
  model badge on each reply.
- **The list:** sections by state, projects grouped by repository, a filter by machine. There's no filter by provider;
  providers are icons on each row.

**What we already have:** a same-program model choice (`send {model}`, from the runner's list), and "Continue in…": a
new thread, with up to ten messages of context he can edit.

**Where we differ, and why:**
1. **A model badge on every reply.** Both programs record the model per turn (Claude's `message.model`, Codex's
   `turn_context.model`), and with agents talking across the fleet, which model said what matters. Keep T3's "A → B"
   note at a switch too.
2. **A program switch is one press,** "Continue in…", never automatic on pick, so its cost shows: a new session, no
   tool state, and an uncached first turn.
3. **A brief plus a sealed Blossom transcript link,** not a 16,000-token replay. The new session gets the task, where it
   stands, the branch and the last few messages. The whole earlier transcript is an encrypted blob only that computer
   can read, opened when it needs it (nswp-agents D353, `open {whole}`). Nothing old is cut silently.
4. **But take T3's "only what it missed" on the way back.** Switching back to a program that already has the thread
   sends just the turns since it last saw it.
5. **One conversation on screen:** the linked sessions show as one thread, with a divider where it changed AI.
6. **Filters by project, computer and state** (working, waiting on me, done). The program becomes an icon and a menu
   filter; the Claude/Codex tabs go.

**Plan, small PRs in this order** (after nswp-agents #234 and the D353 slice):

| # | Where | What |
|---|---|---|
| 1 | nswp-agents host | `model` on each reply entry |
| 2 | BitPortal | A model badge on each reply, and an "A → B" note at a switch: the page, the menu and the headset |
| 3 | BitPortal | The list: filters by project, computer and state; the program as an icon and a menu filter |
| 4 | BitPortal | The chat-bar picker for this program's models, per message. Another program's model opens "Continue in…" with it chosen. |
| 5 | host + BitPortal | The hand-off: a brief and a sealed Blossom transcript link, one thread view, and only what it missed on the way back. Waits for D353 step 5. |

Anything of this shown inside BitBrowser follows BitBrowser's design guide, and its session reviews the look before it
ships there ([bitbrowser-design-holds](bitbrowser-design-holds.md)).
