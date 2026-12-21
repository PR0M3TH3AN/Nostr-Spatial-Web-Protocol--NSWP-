# BitAgents: a model picker in the thread, and one conversation that can change AI

- **Asked:** 2026-12-21, by the owner: "would there be any benefit of having a model picker in the thread and not
  showing "Codex/Claude" as session filters? If we had a model picker then the nostr event could move from one AI to
  the other, but there might be some issues with caching costs or compaction or something. Not sure how to think about
  that? Maybe our current method is best? I keep thinking about T3 code and they went with model picker per response in
  the chat bar."
- **Who:** BitAgents (host and panel). **State:** planned, after the reply-visibility fix.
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

**T3 Code:** how it works inside isn't known here. A per-message picker that switches program would have the same
cache and state costs described above, whatever it does underneath. NSWP-Agents can check how it handles them before
building.
