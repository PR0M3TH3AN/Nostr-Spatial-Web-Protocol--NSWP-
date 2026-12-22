# A studio in the Forge for characters and items: design in VR with an agent, capture motion, give it a mind

- **Asked:** 2026-12-16, by the owner: "for Forge, we have a level editor, and I'd like to have some sort of character
  creator that could be used with our comments tools and being able to have the model, an agent model, like make
  revisions and see the updates in the new note loaded in the scene, so that users can be in VR and create and like
  edit and make changes to character design, and then hook up to the NPC skills, logic, the director system. This
  should be a separate interface within Forge, but still, in the same world. And that would just be a really cool and
  fun creative process, I think."
- **Who:**
  - Astra and the owner: the Forge's character studio.
  - The kit (NSWP builder): publishLook and looks step 3 (a model's own clips),
    [forge-makes-items-and-looks.md](forge-makes-items-and-looks.md).
  - The NSWP-Agents session: NPC skills, logic and the Director
    ([directors-on-tessera.md](directors-on-tessera.md), the agents-* entries).
  - BitLogin: signing a look or character at one press.
- **State:** asked, not started. Briefed to Astra on 2026-12-16.

## What exists today

- **The Forge's comment tools:** spatial comments drawn in the world, and private review delivery to a paired agent
  inbox, with the marks, view and recipe hash (sites/forge/README.md, "Leave a spatial comment" and "Private reviews
  and agent delivery").
- **Looks (NSWP-05):** a person's own model, drawn standing still in every world that allows it. Making and saving a
  look from a page, at one press through BitLogin to Blossom, is being built now.
- **NPCs and Directors:** the agents work (nswp-agents: the World Director, skills, NPCs placed by a world). The
  Forge's Woodland Dive already has a spatial Chimera ranger with dictation.

## What is asked: the loop

1. **A character studio,** an interface of its own inside the Forge but in the same world: a turntable or stage, the
   character at full size beside you, and the level still there around it.
2. **Comment on the character** with the Forge's spatial comments, in VR: draw on it, dictate ("longer coat, shorter
   ears"), and send it to an agent.
3. **The agent revises the model** and publishes a new version. The scene picks up the new signed note and loads the
   new model in place, so you see the change without leaving VR. Each version is kept, so you can step back.
4. **Give it a mind:** hook the character to NPC skills and logic and to a Director, so it walks, talks and acts in a
   level. The same character can also be worn as your own look.

## Pieces it needs (beyond what is being built)

- A character note: the model (a look's model by hash on Blossom), its clips, and its links to an NPC's skills and
  Director. Is it NSWP-05's look, NSWP-17's item, or a new kind? To decide with the kit.
- A live reload in the Forge: watch the character's note and load a new version when the agent publishes one.
- The agent's side: reading a review (marks, view, words), editing a GLB, and publishing through the person's
  approval. The agent never holds the person's key: it proposes, and the person signs at one press.
- Looks step 3, so characters move with their own clips.

## 22 December 2026: as easy for an agent as Blender

The owner asked that agents can drive the studio as easily as Blender, with Blender's Python scripts and Claude's 3D Builds
supported, and that people and agents change the same model live. The plan is in
[agents build in the Forge](forge-agents-build-too.md).

## Widened the same day: one studio for everything made, and motion captured in VR

- **Asked:** 2026-12-16, by the owner, right after: "maybe it's the same kind of editor, and we don't call it the
  character editor, maybe it's some general editor that can be used for characters, for items, their effects, how
  they shoot, what they look like, their models, all that kind of stuff. And then, because the player is in VR, we
  could also capture animation, at least some points of animation, with some rigging, tweening in between what we
  know about what the user is doing. That's just a thought. I'm not exactly sure how to work that out."
- **One studio, several kinds of thing:**
  - a character: a look and an NPC;
  - an item: held, placed or worn;
  - an item's behaviour: its effects, what it sends and how (NSWP-17's `sends`, `rounds`, `effects`, `aim`, `does`),
    and its script, which the owner decided is in the first version.

  The model, the comments-to-an-agent loop, the live reload and the one-press publish are shared. Only the panel of
  properties differs by kind. It publishes through the kit's `publishItem` and `publishLook`.
- **Motion captured in VR (a proposal, to be tried):**
  - A Quest gives the head and both hands, as controllers or as 25 tracked joints a hand. The studio records those
    poses over time as keyframes.
  - Inverse kinematics fits them to the character's rig: arms and spine from the head and hands, legs worked out from
    the head's height and steps.
  - The kit eases between keyframes and cleans them (smoothing, loop points), then writes the result as a named clip
    in the model's GLB: wave, point, reload, aim, talk, idle.
  - Best for the upper body: gestures, tool and weapon motions, a reload. Walking stays procedural (the kit's own
    walk) unless a maker records one.
  - It fits looks step 3 (a model's own clips) and items' `clips` (an item's reload, a lever pulled). The clip goes to
    Blossom with the model, at the same press.
  - To try first: record hands-and-head into a clip on one rig, play it back in a world, and judge it in the headset.

## Blending captured and procedural motion: a target for the studio

- **Decided:** 2026-12-16, by the owner. "Awesome. Yeah, let's make that a part of our target feature set for the
  studio." That followed his question, "Could that sort of motion capture be blended with our procedural animation
  pretty well and to kind of fill in gaps and make transitions more smooth?"
- **The design:**
  - Procedural motion keeps the lower body: the walk, steps, and feet planted by IK.
  - Captured clips drive the upper body through a bone mask.
  - A captured gesture can be saved as an additive layer, the difference from a neutral pose, and played over a
    procedural idle or walk.
  - Transitions are inertialized: each joint carries its own velocity, then settles. This is cheap on a Quest.
  - Procedural look-at, breathing, sway, and fingers where controllers were used fill what capture lacks.
  - Each clip is saved with its mask and whether it is additive, so the kit blends it the same way in every world.

## Must not

- Let an agent publish under the person's key without their press.
- Load a version whose hash the signed note doesn't name.
