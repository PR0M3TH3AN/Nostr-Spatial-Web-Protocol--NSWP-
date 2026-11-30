# Branching conversations with agents, at every tier

- **Asked:** 2026-11-30, in the agents session. The owner: "could we also
  think about branching narrative conversations? Like NPCs in oblivion or
  Fallout. Would these be skills also or is that a different system? Or
  maybe a skill with associated branching text message options based on
  events in game? It would need to work at the NPC level and cast member
  level and companion level just with more quality and sophistication as
  we move up the tier scale." And to the orchestrator the same day: "Id
  like for you to weigh in before we make any decisions."
- **Who:** the agents session (`nswp-agents`) for a first piece in the
  playground. The kit and the protocol later, not briefed.
- **State:** being thought about. Nothing decided, nothing built.

## The agents session's proposal

A system of its own, built the way skills are: topics are offered when
their conditions hold (world state, an event the character saw, a flag
from earlier talk, how it feels about you, what you hold, the time), and
one is chosen. Consequences go only through what exists and is checked:
an order, a scripted scene (D141), a change of world state, an item, a
flag. Short reactions ("barks") hang off the moments that drive faces and
beeps (D142).

The same conversation at each tier: an NPC speaks the author's lines word
for word and the visitor picks from options; a Cast member says each
line's intent in its own words and takes anything typed or said, matched
to the nearest option; a Companion adds memory and raises topics itself.
"The conversation's structure is the contract, and the AI is only the
voice." Out of credit, a Cast member falls back to the NPC version.

## The orchestrator's view (for the owner to decide on)

Agreed with all of that. What it leaves open, most important first:

1. **Whose story is it, in a room with other people?** Oblivion has one
   player. Here many visitors stand at the same bartender. Proposed: a
   conversation and its flags are each visitor's own by default (your
   options on your console, your quest your own), lines spoken aloud are
   heard nearby, and anything that changes the world for everyone is an
   explicit choice of the world's maker that goes through the world's
   checked state. Shared consequences need someone to hold the truth,
   which is `worlds-with-their-own-server`.
2. **Where a visitor's story is kept.** Flags, standing with a character
   and quest progress are the world's save for that visitor (the kit's
   saves, sealed to them), so it follows them across devices. A
   Companion's memory is a different thing (`agents-4`). A guest's is kept
   on the device until the account is secured, unless guests are let save.
3. **Bake the better voice once.** A Cast member's rewording of an
   authored line doesn't depend on the visitor: the maker can have each
   line said in character once, with their own key, and ship it with the
   world. Every visitor then hears the better lines free, and a model is
   paid only for what someone types or says freely.
4. **Say it or press it, in VR, free.** Options on a console are pressed
   by trigger or pinch (D144). At the NPC tier a spoken line can be
   matched to the shown options by plain word matching, with no model, so
   a headset wearer talks without paying.
5. **A quest log comes with it.** Flags with a line for the visitor
   ("Find the gold box") are a journal; put it in the format from the
   start, and a tab for it in the menu later (the kit).
6. **The format is data an author or a coding agent writes and a checker
   reads,** as worlds and scenes are; designed so a conversation written
   in a tool authors already use could be brought in later. No kit or
   protocol names until more than one world uses it (rule 11).
7. **A stranger's words.** An author's lines and a model's are drawn as
   text and never run; a conversation can never press the visitor's menu
   or ask their sign-in address for anything; something sold in a
   conversation goes through the ordinary buying path. The model chooses
   among declared options and never writes an effect.
