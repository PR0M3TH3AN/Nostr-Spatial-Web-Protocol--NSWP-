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
- **State (2026-12-08):** merged in nswp-agents (its PR 2, merged 2026-12-03, D45 to D198), and live on the playground
  at playground.bitblocks.network since that day. Nothing in the kit or the protocol yet.
  Earlier state: the first piece is **built** (D147, 2026-11-30: the format,
  its checker, the NPC-tier runner, a level save, a quest log, on the
  playground's consoles; `docs/plans/agents-lessons.md`). It was built in the playground by the
  agents session, on the owner's word there (2026-11-30): "yes build this
  out before moving to more skills. I think we will want to adjust this
  and the skills together as we go." Decided with it: each visitor's own
  story, kept in the world's save for that visitor; shared only where the
  world's maker says so. The owner: "i seem each world almost like a
  level". Nothing in the kit or the protocol yet.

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

## A world is a level: two saves (the owner, 2026-11-30)

- **The level save** (a world's, for one visitor): who they talked to,
  flags, quest steps here, how its characters feel about them. Decided,
  and what the first piece builds (in the browser for the playground,
  behind a small interface; the kit's saves, NSWP-12, later).
- **What travels between levels:** a quest that starts in one world and
  ends in another. The agents session left this to the kit. The
  orchestrator's recommendations, asked for by the owner the same day,
  and **decided by him: "go with your recs and let the agent session
  know"** (2026-11-30; the agents session was told):
  1. **No new kind of thing.** What a visitor brings is what already
     travels: an item in the Bag (NSWP-17; a world already chooses which
     items it takes) and an achievement from another world (NSWP-16). A
     topic's condition reads "carries this item" or "has this achievement
     from that world".
  2. **Two grades of truth, said plainly.** Today both are the visitor's
     own claim: fine for story and for soft doors, forgeable by anyone
     who edits their own notes, and so is a level save. Anything worth
     something (a reward, a paid unlock, a board) needs the granting world
     to sign it, which is `achievements-granted` and
     `worlds-with-their-own-server`. A conversation's format should let a
     condition say which grade it asks for.
  3. **A world reads what is brought and never writes another world's
     save.** The maker lists whose facts their world takes.
  4. **Shared consequences wait for an authority.** In a room with no
     server, "changed for everyone" is only as true as the peers agree.
     First worlds should keep story consequences personal.
  5. **Keep it in the playground until the format settles.** The owner
     expects to adjust it with the skills; the kit takes it (options on a
     console, a quest log tab, saves) once it has stopped moving and a
     second world wants it.
  6. **A guest's story** stays on the device and goes up when the account
     is secured; it is the same key, so nothing is lost.
  7. **Two experiments once the free runner works** (each priced first if
     paid): the maker baking each line's in-character wording once, so
     every visitor hears it free; and matching a spoken line to the shown
     options with no model, for VR.
