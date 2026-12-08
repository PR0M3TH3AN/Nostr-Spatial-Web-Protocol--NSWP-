# Agents a world's builder can use: out of the playground, into the kit

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`:
  "gameplay with agents", and: "ok lets document each gap in the back log".
- **Who:** a written design first (the agents' session and the
  orchestrator, then the NSWP builder). Then the kit, by names given.
- **State (2026-12-08):** briefed: a design that answers part of it is
  written (nswp-agents PR 38, `docs/plans/runtime-module.md`, merged
  2026-12-04, docs only): the agents' runtime as one MIT module a world
  carries, vendored into the template. Nothing of it is built.
  Earlier state: asked. The largest gap between what the owner listed and what
  a builder can do today.

## The gap

Everything about agents is in the playground (`nswp-agents`, private): the
director and its rules files, skills, the decider, voices, the wave yard,
Hunt, Guard and Patrol, teamwork. `docs/plans/agents-lessons.md` records
what was learned, through D196. None of it is in the kit. A builder who
starts from the template has nothing to import, so a plugin cannot teach
gameplay with agents yet.

The pieces already asked for, each still `asked` or built in the
playground only: `ai-keys-and-agents` and `agents-0-contracts` to
`agents-8-a-companion-across-worlds`, `worlds-declare-for-agents`,
`agent-skills-one-system`, `agent-skills-published`,
`agents-playground-world`, `game-worlds-kit-gaps`. This entry is the one
missing among them: the smallest set a stranger's world needs.

## Wanted, as a design to settle

- **What moves into the kit and what stays a world's own.** A first
  reading: placing an agent by data, its body and its walking, the checked
  actions, the director's rules as a file, and the skill shape go to the
  kit. The decider (which model, whose key) does not; a world or a visitor
  brings it.
- **A world with agents and no model at all.** Rules and skills alone must
  give a playable agent, so a builder can start without any provider key.
- **At scale.** The owner: every agent decision assumes big worlds full of
  players, non-players and agents.
- **A starter scene with agents** in the template, as `game.ts` is for
  games.

## It must not

- Take a kind, a tag, a capability word or a room word without the
  orchestrator giving it (fleet rule 11).
- Give a provider key to a world, a page or a session; a key never leaves
  the sign-in address.
- Let an agent sign for a visitor, write a visitor's bag, or say anything
  to a room about how anyone plays.
