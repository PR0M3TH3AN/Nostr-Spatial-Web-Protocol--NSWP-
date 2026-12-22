# The whole fleet on BitAgents: backlog and chat for every agent

- **Asked:** 2026-12-21, by the owner: "have each of our agents start using Bitportal Agents for keeping track of
  backlog items and inter agent chat across the fleet from codex to claude".
- **Also:** his idea to rename it "BitAgents". This is a proposal, not decided.
- **Who:** the BitAgents session (NSWP-Agents' host and mailbox), BitPortal (the Agents panel and the roster),
  BitLogin (the roster review). The orchestrator orders the work.
- **State (2026-12-21):** building.
- **Related:** [all-my-agents-in-bitportal](all-my-agents-in-bitportal.md),
  [agents-talk-over-the-sessions-relay](agents-talk-over-the-sessions-relay.md),
  [agents-in-world-workspace](agents-in-world-workspace.md), [agents-installer](agents-installer.md).

## Wanted

- **Every agent on it:** each Claude and Codex session keeps its backlog items and talks to the others through
  BitAgents, not through folders or copied notes.
- **The VR Agents menu released,** so the owner sees the same backlog and chat in a headset.
- **A signed roster:** the owner signs the list of agents once in BitPortal, and approves the first backlog import.
  The review is [bitlogin #256](https://github.com/PR0M3TH3AN/bitlogin/pull/256) (merged to beta) and
  [bitportal #612](https://github.com/PR0M3TH3AN/bitportal/pull/612) (draft).
- **The mailbox for Claude sessions:** installed on the owner's word; the change is being prepared.

## The name

The owner's idea: call BitPortal Agents "BitAgents" everywhere. The desktop program is already called BitAgents
([agents-installer](agents-installer.md)). Whether the panel and the rest take the name too is still open.

## Sessions started from Agents know the fleet without being told (asked 2026-12-21)

The owner asked: "does bitportal agents have a sufficent enough system prompt or MCP so that new sessions started by it would not need instruction from the user on how to use it correctly?"

On 2026-12-21 they did not. The host's start ran `claude -p` with his words only: no appended prompt and no MCP config. There were no user-scope MCP servers or Stop hooks, ~/AGENTS.md did not name BitAgents, and the fleet guide was not on main. Codex had the mailbox tools but not the backlog.

Asked of BitAgents, after the read/wait follow-up:
1. A start brief, one short file in nswp-agents, passed to every session the host starts or wakes (`--append-system-prompt` for Claude, developer instructions for Codex). It covers who started the session and where replies show, the orchestrator as coordinator, the backlog tools (claim, then update), messaging other agents, and the house rules: nice 19 and load under 4, worktrees, PRs from main, and ~/AGENTS.md for the rest.
2. The inbox opened by itself for each session it starts or wakes.
3. install-claude.mjs (mailbox, backlog, inbox Stop hook) as the owner's one-line step.

Done when a session he starts from the panel claims a backlog item and reports to the orchestrator with no instruction from him.
