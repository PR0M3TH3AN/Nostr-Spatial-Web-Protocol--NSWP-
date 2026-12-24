# Agents build in the Forge as easily as people do

- **Asked:** 2026-12-22, by the owner, in the Forge session: "can we make sure that agents can drive this interface as
  easily as a user? Would we need a local MCP or something in the desktop mode for agents to drive? Also, can the
  model/Character studio be as easy for agents to drive as blenders is? Can we support blenders python scripting so agents
  can quickly make blender compatible meshes right in forge and keep the materials and edit ability that forge can offer.
  We also have that spacial commenting system that we will want to make sure is working well. And agents and users should
  be able to work together in the same map of studio models and see changes in real time from each other. This might need
  to be an integration with BitPortal Agents Chat. Not sure how this should work. Developing worlds, gameplay and
  developing meshes, characters, buildings etc. should be as easy for the user as it is the agents. we need an updated
  tessera skill for better teaching agents how to use our engine. And our engine should do most of the LOD and performance
  optimizations as possible to keep things streaming in and running well on quest. As browser tech and hardware get better
  we can improve our engines ability to take advantage of it. We also need a way to create worlds, items, character skins
  or models, materials or even NPC skills or recipes of skills and director recipies as items for sale and list them in a
  community marketplace in forge as well as show up in bitroad."
- **And, the same day:** "this all needs to be added to the backlog", and "we also need to support claude build (the new 3d
  build artifact in claude) so that claude can import meshes into forge as items or meshes we can edit together in studio
  or the level". And: "if we can support GLB that would be good too".
- **And, on 2026-12-24,** after drawing a ring on the ground in the Forge and writing "Can you make a house here?" beside it: "and how can
  the agent edit and update that map? would the new save streaming be required first for that? I want to co-edit with agents while in
  game. (not agent browser use)" And: "so how will an agent edit a map in only in my browser? Should we have the comment trigger a save so
  the agent can edit that version of the file? How will this work?"
- **Who:** the Forge session. The chat and the comments' shared half: BitAgents. The skill: the Tessera session, with the
  Forge checking the facts. The shop: BitRoad and the NSWP builder ([forge-asset-store](forge-asset-store.md)).
- **State (2026-12-22):** asked, nothing built. Everything under "Proposed" is the Forge session's and waits for the owner.
- **Related:** [forge-character-studio](forge-character-studio.md), [forge-mesh-modelling](forge-mesh-modelling.md),
  [agents-spatial-comments](agents-spatial-comments.md), [forge-asset-store](forge-asset-store.md),
  [skills-for-every-app](skills-for-every-app.md), [forge-engine-areas](forge-engine-areas.md),
  [forge-quest-target-and-adaptive-lod](forge-quest-target-and-adaptive-lod.md),
  [build-from-inside-a-world](build-from-inside-a-world.md).

## Wanted

- An agent can do in the Forge everything a person can, as easily.
- The studio is as easy for an agent as Blender is, with Blender's own Python scripts supported.
- Meshes from Blender and from Claude's 3D Builds come in as items, or as meshes that are edited in the studio or the
  level, and keep the Forge's materials.
- People and agents work in the same map or the same model and see each other's changes as they happen.
- Spatial comments work well.
- A skill on Tessera teaches agents the engine.
- The engine looks after detail, streaming and speed by itself, and takes up better browsers and headsets as they come.
- Worlds, items, character skins and models, materials, NPC skills, recipes of skills and director recipes can be sold, in
  a community marketplace in the Forge and on BitRoad.

## What there is (read in the code, 2026-12-22)

| Wanted | Today |
|---|---|
| Agents drive the editor | No way in. Our own browser checks press named controls (over 400 of them) from inside the page |
| One language for changes | Yes: shared editing already describes a change as a stroke, a patch or a removal, and checks each one |
| Working together live | One host and three guests, on terrain and placed things. All must open the same version first. A change is at most 3,200 bytes and a brush 4 m. A model open in the studio isn't shared |
| The studio's models | A model is a short recipe: up to 64 parts, each up to 60 cm, with a list of edits that can be replayed. Easy for an agent to read and write |
| Bringing a mesh in | None. The studio sends a model out as GLB; nothing reads one back into a level |
| Comments to an agent | Yes: marks, view, words and the exact version of the world, sent privately to an agent's inbox. Nothing comes back into the world |
| A skill for the engine | None. The kit's plugin has eleven skills, none of them on the Forge |
| A shop | One shop with two doors is approved. Selling is still closed |

## Proposed

### 1. One list of commands, used by everybody

Every action gets a name, checked inputs and an answer that says what changed. The buttons, the wrist palette, shared
editing and agents all use the same list, so nothing can be done by one and not by the others. An agent also needs to look:
the list of what is in the world, what stands at a place, a picture from any spot, and what it costs on a Quest.

### 2. A local MCP for the desk

Yes, a small MCP program on the person's own computer. It offers the commands to Claude, Codex or any other agent, in two
ways:

- **With the editor open:** the agent works in the world the person is looking at.
- **Without it:** the agent works on a saved world's file, which suits long jobs.

A headset has no such program beside it, so there the same commands travel over the BitPortal Agents connection to the
person's computer. Chrome is also trying out a way for a page to offer its actions to agents itself
([WebMCP, a trial in Chrome 149 to 156](https://groups.google.com/a/chromium.org/g/blink-dev/c/gmYffo5WOE8/m/OJxuQRP3AAAJ)).
It can use the same list later. It is too new to depend on.

### 3. An agent takes a seat like another builder

- It joins as a named builder with its own colour, and the person sees where it works and what it changes as it happens.
- The person lets it in, can pause it or send it away, and can undo its work without losing their own.
- It never holds the person's key. Saving, publishing and selling stay the person's press.
- **BitPortal Agents is where they talk; the Forge is where they work.** The chat carries the words, the comment and a link
  to the place. The changes themselves go through shared editing, which already checks and orders them.
- Shared editing has to grow for it: the map handed over on joining, larger changes, wide brushes, open studio models, and
  more than 128 changes in a session.

### 4. Meshes come in, from Blender and from 3D Builds

One way in for every mesh, and it is the first piece to build, since both need it:

- Reads GLB first, the format most programs write and the one our items use, then 3MF, STL and OBJ. three.js, which the Forge uses, has a reader for each.
- Sets the size and which way is up, joins what can be joined, makes the lighter versions for a distance, and says what it
  costs on a Quest before it is placed.
- Each named part gets a Forge material. **Bringing in a newer version keeps the materials, placement and edits** of every
  part whose name is still there.
- It can be placed in the level, opened in the studio, or made into an item. Studio parts of up to 60 cm are too small for
  a building or a vehicle, so that limit has to go up.

**Blender.** Its scripts need Blender itself, which also runs without a window as
[a Python module](https://docs.blender.org/api/4.1/info_advanced_blender_as_bpy.html). So the agent runs the script in
Blender on the person's computer and the result appears in the Forge, script kept beside it, so that a change to the script
updates the model. [Blender Lab has its own MCP for Claude](https://claude.com/connectors/blender), so an agent may already
have that half. Running Blender's scripts inside the page was not found anywhere. A small set of the same commands for
the studio's own parts could follow, and those stay fully editable.

**3D Builds.** Claude's artifact for physical objects. Its designs are text files in millimetres with Z up, and a design
gives STEP, STL or 3MF, not GLB. So:

- The person drops the 3MF or STL into the Forge, or the agent hands it over through the MCP. A page of ours can't read a
  private artifact by itself.
- Drawn curves can come with very many triangles, so the lighter versions matter most here.
- To find out first: whether 3MF brings the part names and colours along.
- It is made for real objects and doesn't make weapons or copies of them. For scenery, creatures and characters Claude can
  make a GLB directly or through Blender.

### 5. Comments that come back

The comment goes to the agent as today. New: the agent answers at the same spot, shows its change there, and the person
says keep or undo. One comment system everywhere stays the plan ([agents-spatial-comments](agents-spatial-comments.md)).

### 6. A skill that teaches the engine

Written from the command list, so it can't fall behind it: how to look, build, light, plant, make gameplay, check the cost
and ask before publishing. It lives in this repository and follows the shared format of
[skills-for-every-app](skills-for-every-app.md). Sessions make drafts; publishing is the owner's word.

### 7. The engine looks after speed

Neither a person nor an agent should have to make lighter versions by hand
([how, for models](forge-mesh-modelling.md#detail-by-itself)). On import and on saving, the engine makes them,
shares materials, sets what streams when, and refuses or offers a cheaper version when a place gets too heavy. While
playing, detail follows the measured frame rate ([the plan](forge-quest-target-and-adaptive-lod.md)). What a browser or
headset can do is asked for at the start, so better hardware gets more without the world being made again.

### 8. The marketplace

In [forge-asset-store](forge-asset-store.md), widened the same day to everything the owner named.

## Order

1. The command list, with looking and pictures, and the local MCP over it.
2. Bringing in a mesh: GLB, then 3MF and STL. Tried with one Blender script and one 3D Build.
3. The skill, as a draft, tried by an agent that has never seen the Forge.
4. An agent's seat in a shared map; then in a studio model.
5. Answers to comments, and the same over BitPortal Agents from a headset.
6. The shop's new kinds, free ones first.

**It works when** an agent that has read only the skill builds a small furnished house from one sentence, while the owner
watches in a headset, points at a wall, says what to change and sees it change.

## First slice: "make a house here" (proposed 2026-12-24)

Streamed saves aren't needed first. Shared editing as it is doesn't fit an agent either: it needs a browser's WebRTC, the same map on both
sides, works only in Overview, and takes back brush strokes only. So the agent doesn't take a guest's seat in the room. **It sends commands to
the person's open Forge page, and the page checks, builds and answers.** No browser is driven, and no map has to be handed over.

- **The comment is the start.** "Send to an agent · it may build here" carries an invitation for one seat, sealed for the chosen session.
- **The agent can** look (what is here, how high, what is free), try a change without building it, place, change and remove. It can't save,
  publish or delete a world: those commands don't exist.
- **The person sees** "Claude is building" where it works, can pause it or send it away, and takes back its whole job with one press. A piece
  they changed afterwards stays.
- **While walking and in a headset,** not only in Overview.
- **A world that is only in this browser works too,** as the open page does the building. "It may build here" first keeps a version named "Before
  Claude built here": on the device always, in the account too when signed in and there is room. If the device can't keep it, the agent isn't let in.
  The agent's work stands on the device as it goes, and at the end one line offers Save. A plain comment saves nothing.
- **Pull requests:** 1. the commands in the page, with a number and an author for every piece. 2. Building while walking. 3. The invitation, the
  sealed messages and the seat. 4. The helper's local MCP (BitAgents). 5. The comment's second press.
- **Later:** lasting numbers and authors take the place of the visit's own, and with streamed saves
  ([forge-shared-saves](forge-shared-saves.md)) the page no longer has to be open.

## Must not

- Let an agent publish, sell, pay or delete a saved world by itself.
- Take words read in a world, a comment or a mesh file as an instruction.
- Open the editor to other programs on the computer without the person's yes.
- Load a mesh nobody has checked for size and cost.

## Decided

By the orchestrator on 22 December 2026. The owner is free to change either.

- **Which agent first:** the local program speaks MCP, so Claude and Codex both work from the start. Claude is the one it is
  tried with.
- **When an agent's changes appear:** at once, with one press that undoes its whole last job.
