# BitAgents: one board for every request

- **Asked:** 2026-12-28, by the owner: "I'd like for bitportals bitagents to have a really nice kanban style board for
  backlog items. [...] I want any agent on any machine using, updating and keeping the work going through this task
  backlog system." Design and drawing shown the same day; the owner's answer: "Yes please".
- **Who:** BitAgents builds it; the orchestrator reads it; the UX auditor reads the plan before the build.
- **State (2026-12-28):** planned, first after what BitAgents has in progress.
- **Related:** [bitagents-only-interface](bitagents-only-interface.md), [fleet-on-bitagents](fleet-on-bitagents.md),
  [agents-spatial-comments](agents-spatial-comments.md).

## What it is

Every request is a compact card, on one board for all projects, with a filter for each. A press opens it in full: what
is asked, what counts as done, project, who asked and when, a due date if there is one, pictures, who works on it, what
it waits for and what happened so far.

- **Five stages:** Requested, Ready, Working, Testing, Live. Live means that people can use it. Waiting is a mark on the
  card, since work can wait at any stage.
- **Cards move by what happened,** and the owner can move any card.
- **"Needs you"** shows what waits on the owner, across all projects, with buttons to answer.
- **A short reference** for each card, used in branches, pull requests and reports as well.
- **A request is one sentence,** written or spoken, with pictures. An agent proposes the rest.
- **A lock:** the first claim wins, on every computer, and ends by itself when its agent goes quiet.

## What is there already

The shared backlog of nswp-agents (D348): signed and sealed notes on the owner's relays, a roster, claims with a lease.
BitAgents shows it as a list. A card is a replaceable note; every move, claim and report is a small note of its own, as a
replaceable one alone would let two agents wipe out each other's change.

## The order

1. The board over what exists, with the new fields and references.
2. The Claude and Codex chats on every computer use it.
3. The open requests of the Forge, BitPortal, BitAgents and BitBrowser, then the other projects. Old ones go to an
   archive that can be searched.
4. Questions, pictures and spatial comments as cards. 5. The board in a headset.

## Done when

The owner sees on the phone what waits on them, answers it there, and finds every open request in one place. Two agents
on two computers never work on the same card.
