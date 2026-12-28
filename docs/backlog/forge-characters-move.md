# The Forge: characters that move by themselves

- **Asked:** 2026-12-26, by the owner: "I also want a new codex session working on integration of the procedural animation for characters
  made with studio in forge. Or imported ones. […] These will work with our director system and our NPC and skills system to produce dynamic
  animations for a wide variate of characters. Probably needs a new large panel and tool in the forge editor." With it came the owner's
  plan "BitPortal Characters: Procedural Animation" (version 0.3). And right after: "i want to be able to have an agent or user model and rig
  and design its procedural animation all in forge/forge studio".
- **State:** begun on 26 December 2026, on `codex/forge-characters`. Nothing of it is live.
- **Who:** a session of its own. The multiplayer side belongs to BitHost.
- **Related:** [forge-character-studio](forge-character-studio.md), [bodies-that-move-themselves](bodies-that-move-themselves.md),
  [avatars-own-models](avatars-own-models.md), [forge-mesh-modelling](forge-mesh-modelling.md), [library-of-skills](library-of-skills.md).

## The idea

You make a dog in the Studio, and it walks: up a slope, down the stairs, around you. Nobody draws an animation for it. The world says where
a character goes and what it wants, and its body works out the steps, the look and the reach on the ground it stands on.

## Decided

- **One walker, our own.** The arithmetic of the walkers we have becomes one shared part of the kit, loaded only by a world with a character.
- **Three ways in:** a Studio model whose parts hang on bones, an imported model with a skeleton, and the Docent.
- **A wide variety from the start:** small, tall and stout on two legs, four legs, many legs, and things that hover.
- **All of it in the Studio, by a person or an agent:** model, bones and movement are three steps on the same character, with no other
  program. Whatever a person presses is also a command an agent can give, with one Undo for a whole job and pictures and figures by which the
  agent can check its own work.
- **The world moves the body, the animation only shows it.** A pose never opens a door or takes a thing.
- **World format 37** is kept for it. A world without characters stays the same to the byte.

## The steps

1. The shared part, bones proposed by themselves for a Studio model, and six characters of our own in a test place. **Being built.**
2. The large panel and its tool: choose a way of moving from living pictures, then sliders. The plan is looked at from the user's side first.
3. Placing characters in a world, saved with it.
4. Skills and the Director: "The innkeeper waves when somebody comes in."
5. Movements of one's own (a wag, a bow, a limp), put together from blocks with a few dials, at a desk, in a headset and by an agent. They
   belong to the first release, and the shared part takes them from the start.
6. Other people see the same movement, with BitHost.

Later, and not begun: the owner's plan for a world that lives on while you are elsewhere (patrols, supplies, factions, linked levels).

**The condition:** 72 pictures a second on a Quest 3S, at most 2 ms a picture for all characters together, no sliding feet and no placeholder shapes.
