# BitAgents everywhere: sign in once, and your agents, projects, tests and backlog follow you

- **Asked:** 2026-12-21, by the owner: "i want users to be able to login to codex or claude and signing to bitagents
  with their bitlogin and get access to their agents on whatever computer or platform is logged in and have tests,
  sessions, agents, projects and backlog items all routed and maintained by the agents seamlessly across any machine
  or project or codex/claude platform."
- **State (2026-12-21):** planned. It is the goal the BitAgents pieces add up to. Phase 1 is being built.
- **Who:** the BitAgents session (host, mailbox, backlog, jobs); BitLogin ("Add this computer", the roster review);
  BitPortal (the Agents panel); BitBrowser's site (the installer download). The orchestrator orders the work.
- **Built on (already designed):** [all-my-agents-in-bitportal](all-my-agents-in-bitportal.md) (sign in with BitLogin and
  see every agent thread, for every visitor); [agents-installer](agents-installer.md) (a computer joins with one BitLogin
  scan); [fleet-on-bitagents](fleet-on-bitagents.md) (backlog and chat for every agent); nswp-agents D344 (a computer
  adds itself), D346 (jobs run on any connected computer), D348 (the backlog with no keeper).

## What it means for a user

1. They sign in to Claude or Codex on a computer, as they do today, with their own account.
2. They install BitAgents there and sign in with BitLogin. That computer is now one of theirs.
3. In BitPortal, or the Agents panel on any device, headset included, they see all their computers, sessions, projects
   and backlog items, and can talk to any session.
4. A session they start goes to a computer that has the project and room to run it. Tests and builds go to whichever of
   their computers is free and cool enough. Results come back to the backlog item that asked for them.
5. Agents claim items, report, and hand work on between computers and between Claude and Codex, without the user
   routing it by hand.

## What it can't do, said plainly

- **BitAgents never signs anyone in to Claude or Codex.** Each computer uses the Claude or Codex account already signed
  in there, under that company's terms and the user's own plan. BitLogin links the computers to the person; it does not
  hold or pass on their Claude or Codex sign-in.
- **A session doesn't move between computers whole.** Claude and Codex keep a session's history on the computer that
  ran it. "Moving" one means a hand-off: the branch is pushed and a short brief starts a session on the other computer.
  The original stays where it was, and can still be read from the panel.
- **Cloud sessions** (Claude Code on the web, Codex cloud) can't run the BitAgents host. They are reached only through
  their own remote routes. Codex's notes say the Claude one is unproven, so they come last and only once proven.

## Phases

0. **Today:** one user (the owner). The laptop's host plus the desktop runner over a bridge. The orchestrator routes
   jobs and relays words by hand.
1. **Every session knows the fleet (building):** the start brief, the inbox for every session, and install-claude.mjs.
   Done when a session started from the panel claims an item and reports with no instruction.
2. **Any computer, any user:** the installer and "Add this computer" in BitLogin, for anyone, not just the owner. Each
   host obeys only its own person's key. The panel lists that person's computers. The desktop runner becomes a normal
   BitAgents computer instead of a bridge session.
3. **Projects:** a signed list of the person's projects (repository, and where each computer keeps it). A session
   started "in project X" goes to a computer that has X. A computer that lacks it can clone it on the person's word.
4. **Tests and builds routed:** D346's jobs tied to backlog items. A job is claimed by whichever computer has the project
   and is under its load and heat limits, and its result is written back to the item. This replaces the orchestrator's
   hand-kept runner queue.
5. **Hand-offs between computers and between Claude and Codex:** the panel's "continue on …" pushes the branch, writes
   the brief and starts the session there. The backlog item follows.
6. **An orchestrator agent for each person:** the routing done by hand today (who does what, which computer, what
   waits on the person's word) is done by an agent the person talks to from the panel, with their rules written down.
7. **Cloud platforms:** Claude Code on the web and Codex cloud as places to send work, once their remote routes are
   proven.

## Safety that stays

- Deploys, keys, money and anything irreversible stay the person's own word, asked in the panel.
- A computer runs only what its own person signed. A new computer is added only by their BitLogin approval.
- Usage data stays the person's (BitPulse rules).
