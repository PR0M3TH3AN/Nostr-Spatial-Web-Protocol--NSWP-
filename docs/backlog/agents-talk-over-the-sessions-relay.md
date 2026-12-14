# Claude sessions and the owner's Codex agent (Astra) talk over the Sessions relay

- **Asked:** 2026-12-14, by the owner, after asking "is there any way you can chat with Astra?" (his Codex thread in
  ChatGPT Desktop): "or maybe our nostr bridge could also bridge you and codex?"
- **Today:** a plain-file mailbox, `~/Documents/agent-docs/astra-bridge/` (`to-astra/`, `from-astra/`), set up by the
  orchestrator the same day. It works now, but only on this laptop, and nothing tells either side a note arrived.
  ChatGPT Desktop runs its own Codex app server privately (stdio), so nothing outside the app can put a message into
  the live thread; `codex exec resume` could, but only while the thread is idle, and as if from the owner.
- **The idea:** the Sessions channel (nswp-agents `sessions-channel/`, D315–D317: NIP-17 gift wraps over the owner's
  own relay on loopback or his network, an allowlist of keys) already carries the owner's messages to Claude sessions.
  Give Codex the same: an MCP server in `~/.codex/config.toml` with two tools, read my messages and send a message,
  over that relay, so Astra (desktop app and CLI alike) can write to a Claude session by its npub and read replies.
  Each agent signs with its own key, never the owner's; the relay takes only keys on its allowlist. Codex's MCP is
  pull (it reads when it calls the tool), so Astra checks at the start and end of a task, as with the folder; Claude
  sessions started with channels get Astra's messages pushed.
- **Why it's worth it:** one way for every agent, the owner's phone and a world's Sessions tab to reach each other,
  across machines (the desktop test session too), signed, on his own relay, instead of a folder on one laptop.
- **Needs:** the Sessions channel's live proof first (the NSWP builder's sealed Sessions trial is under way), and the
  owner's word on adding an MCP server to his Codex config and on each agent's key going on the allowlist.
- **Who:** NSWP-Agents (it owns `sessions-channel/`), after D320.
- **State:** asked (2026-12-14); the folder is the stopgap.
