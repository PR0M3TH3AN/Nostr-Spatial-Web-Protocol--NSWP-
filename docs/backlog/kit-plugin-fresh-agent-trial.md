# Proof the kit's plugin works: a fresh agent builds a world from it

- **Asked:** 2026-12-01, by the owner, as part of `kit-plugin-on-tessera`:
  "for an agent to easily use and begin full stack development", and: "ok
  lets document each gap in the back log".
- **Who:** the orchestrator (it is run by an agent, not by the gate). After
  the plugin's first cut exists.
- **State:** asked.

## The gap

Nobody knows whether instructions are enough until someone who knows
nothing else follows them. Every session that builds on the kit today has
read this repository.

## Wanted

- A trial, run once at a release (fleet rule 16) and not per pull request:
  an agent with an empty folder and only the plugin is asked for a small
  world (a room, a door out, one item, one small game).
- It passes when the world passes `nswp check`, opens on the local server,
  and a visitor in the made-up phone, desk and headset can do the one
  thing the game asks.
- What the agent had to guess, and every place it stopped, is written
  down and becomes a change to a skill or a guide. That list is the
  trial's real result.
- It uses throwaway keys and stand-in relays; nothing it makes is signed
  with a real key, published or deployed.

## It must not

Count as passed because the agent said so. The checks are run on what it
built.
