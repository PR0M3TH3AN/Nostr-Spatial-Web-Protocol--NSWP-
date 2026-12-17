# Sessions relay: one name per Codex thread, and a waker that scales

- **Asked:** 2026-12-17, by the owner: "can we fix that with the waker so it will scale? I plan to have many sessions
  for codex open as well".
- **The fault:** every Codex thread runs the Sessions mailbox from one `~/.codex/config.toml` with
  `NSWP_SESSIONS_NAME="astra"`. So all threads share one key, one name and one read state. A message meant for one
  thread is taken by whichever reads first, and the waker (`waker.json`) wakes only the Forge thread. The BitHost
  thread (2026-12-17) needed the owner to paste a prompt by hand, and threads tag messages "BitHost:" to tell
  themselves apart.
- **Who:** the NSWP-Agents session (`sessions-channel/mailbox.mjs`, the waker), as a PR to nswp-agents. The live clone
  `~/nswp-sessions/nswp-agents` is updated only after merge, with the owner's word.
- **Wanted:** each Codex thread is its own agent (its own name, key and read state), named per thread from the one
  shared config. The waker learns which thread each name belongs to and wakes only that thread, with per-thread and
  total limits. The Forge thread keeps "astra" as an alias. The owner changes his config at most once, never per thread.
