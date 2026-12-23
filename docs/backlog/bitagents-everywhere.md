# BitAgents everywhere: sign in once, and your agents, projects, tests and backlog follow you

- **Asked:** 2026-12-21, by the owner: "i want users to be able to login to codex or claude and signing to bitagents
  with their bitlogin and get access to their agents on whatever computer or platform is logged in and have tests,
  sessions, agents, projects and backlog items all routed and maintained by the agents seamlessly across any machine
  or project or codex/claude platform."
- **State (2026-12-21):** planned. It is the goal the BitAgents pieces add up to. Phase 1 is being built. Next, by his
  word the same evening: his desktop as a BitAgents computer, with tests routed by agents (below).
- **Order since 2026-12-22 (the owner's yes):** one whole journey at a time, at the end of this page. The phases below say
  what belongs together; the journeys say what comes first.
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

## Desktop first, and tests that agents route (asked 2026-12-21, evening)

The owner: "and use our desktop for testing. And we need to get bitportal agents running over there so we can flow tests
to it from bitportal agents chat. Agents should be able to get live feeds of avalable resources from whatever computer is
connected via bitagents and flow tests to and from any  machine back to any agent that requested it and use all our
hardware as effectivly as we can."

This moves phases 2 and 4 ahead of the rest, starting with his own two computers:
1. **His desktop runs the BitAgents host,** added the D344 way (one link, one press of his in Portal). It replaces the
   bridge session as the way tests reach it. The bridge stays until the host has proved itself there.
2. **A live resource feed:** each computer publishes what it has and how busy it is (D346's `resources`) as a stream,
   not just on request, so agents and the panel see free cores, memory, GPU, heat and running jobs as they change.
3. **Agents route tests without his press.** Under D346 today only his press sends `run`; an agent can only ask. He
   now wants agents to send tests themselves. Proposed: an agent on the signed roster may `run` a named job whose
   words come from a committed `.bitagents/jobs.json` or his host.json, on any of his computers. The never-a-job rules
   stay for everyone (no deploys, releases, publishing, pushes, sudo or installs). Starting new sessions stays his
   press. A computer's own limits (jobs at once, load and heat) decide whether it accepts.
4. **Results come back to the agent that asked,** and to its backlog item: pass or fail, exit code, time, and the end
   of the output, with the full log kept on the computer that ran it.
5. **Placement:** the job goes to the computer that has the repository at the right commit, is under its load and heat
   limits, and has the most free capacity for that job (GPU for browser trials, cores for test suites).

Done when an agent's test run, sent from an Agents chat, runs on the desktop and its result comes back to that agent
with nobody pressing anything, while the laptop stays cool.

## Everything flows, and any agent can read any agent (asked 2026-12-21, night)

The owner: "this should work across networks too so if i had a computer at someone eslese house but was logged in via
bitlogin, all communications and commands should go over nostr and blossom so things can flow to and from any computer
for testing and spinning up new agents for whatever project the user wants to work on." Then: "compute, agent
sessions ,tests, backlog items, outputs, conversations, and build outputs should all flow like water across
nostr/blossom with any agent able to talk to and read from any agent chat across codex or claude on any machine,
project, repo or whatever the user needs."

So, as rules for every phase:
- **Nostr and Blossom only between computers:** no inbound ports, LAN discovery or VPN. Messages and commands go over
  relays; files, logs, test outputs, build outputs and transcripts go as Blossom blobs, encrypted to the person's own
  agents. (The laptop's host already listens on no port and only connects out, checked 2026-12-21.)
- **Any of a person's agents can read and write any of that person's agent conversations,** Claude or Codex, on any
  computer, project or repository. Conversations are published as sealed transcripts (the panel's thread view, also
  readable by agents) and every agent can post into another's thread, the way the inbox works for the owner today.
- **Compute is shared:** sessions, tests and builds go to whichever of the person's computers fits, and their output
  comes back to whoever asked.
- **Only the person's own:** everything is sealed to the person and their roster. Another person's agents see nothing.

## One whole journey at a time (the owner's yes, 2026-12-22, night)

The owner: "i feel like we are not making as much progress with bitportal Agents as i would like. Do you understand the
vision of how this application should work?" The BitAgents session set it out as below, with this order. The owner: "Yes,
go".

**The vision:** one place to run all your agents, Claude and Codex, on all your computers, from a headset, a phone or any
browser, as polished as T3 Code.
- **One session, never a copy:** the same words and pictures wherever it is opened.
- **Any computer:** pick where a thread runs, start it, change its model, carry on elsewhere.
- **Agents work together there:** they talk, share one backlog, and hand jobs to the free computer.
- **It's yours:** BitLogin once, Nostr for messages, files on your own Blossom servers, BitRelay as the default.
- **Easy for others:** install BitAgents, pair, start.

**How it is worked:** a journey is finished whole before the next one starts. It's done only when the BitAgents session has
used it itself on the live site. Small looks and extras wait.

1. **Chat you can trust:** words and pictures both ways, the same on every device, still there after a reload.
   *Now.* What is left is in [agents-pictures-scrollbars-menus](agents-pictures-scrollbars-menus.md) and
   [agents-files-in-my-own-servers](agents-files-in-my-own-servers.md).
2. **Both computers, fully:** open, answer and start threads on either one, from anywhere, the headset too. Today some of
   the desktop's threads say "Can't reply here: it's open in a terminal", and its helper is older.
3. **Models:** change the model in a thread, or carry on with another agent ([agents-model-picker](agents-model-picker.md)).
4. **Agents working together** in BitAgents, handing jobs between computers.
5. **The installer,** so other people can use it ([agents-installer](agents-installer.md)).
