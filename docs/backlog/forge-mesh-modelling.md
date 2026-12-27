# Mesh modelling in the Forge, like Blender, in VR

- **Asked:** 2026-12-16, by the owner: "let's talk about some possible mesh geometry building, like something that a
  user would do in Blender, but done inside of our Forge world. What could that look like, and what features should
  we start with?" It's part of the Forge studio ([forge-character-studio.md](forge-character-studio.md)), and he'll
  design the mesh editor with Astra.
- **Who:** Astra and the owner (the Forge). The kit, for picking, budgets and GLB export, where every world needs them.
- **State:** building since 26 December 2026 in a session of its own (branch `codex/forge-figures`); see "Asked again" at the end. Before
  that: decided 2026-12-16. The owner on the flow and first set below: "Yes i really like that modeling flow
  approach. Lets do that." Astra builds it with the owner.

## First working slice · 17 December 2026

See [Studio mesh controls](../../sites/forge/kits.md#shape-a-mesh) for the box and plane tools and [current verification](../plans/forge-status.md#studio-mesh-checklist). These parts use bounded triangle and quad operations, a ray against the visible mesh and a short scan of the hit face. The active part's preview uses a separate buffer only during a drag. The stored edit list replays when geometry changes. [Selection and transforms](../../sites/forge/kits.md#move-and-combine-selections) cover group edits on one part, vertex welding and two-grip move, yaw and scale. The larger half-edge worker, fingertip selection, symmetry, subdivision and general sculpt conversion below are still planned.

## What the Forge has to build on

- Voxel and brush sculpting, with marching cubes turning the voxel field into a mesh (`sites/forge/src/voxel/mc.ts`),
  undo on Y or B, a wrist tool palette, God's-eye scale, and a 1.8 m figure for scale.
- The studio's shared loop: spatial comments to an agent, a live reload, and a one-press publish to Blossom.

## The first set (v1), as decided

- **Primitives:** box, cylinder, sphere, capsule, plane and cone, placed and sized with the hands.
- **Direct manipulation:**
  - Grab to move, and two hands to rotate and scale.
  - Precision mode: hold a button to move at one tenth the speed.
  - Snapping to a grid and to 15° steps.
- **Edit modes:** object, face, edge and vertex. Select by pointing a ray or touching with a fingertip, and add to the
  selection with a second press.
- **The core operations:** extrude, inset, bevel, loop cut, merge, delete and flip normals. These build most props
  and characters.
- **Mirror symmetry** on a chosen axis, for characters, vehicles and weapons.
- **Subdivision preview:** edit a low cage and see it smoothed (Catmull-Clark, one or two levels), baked on export.
- **Materials:** a palette of colours, a few presets (metal, wood, cloth, glass, emissive), and vertex colour painting.
- **Voxel to mesh:** turn a sculpted blob into an editable mesh (marching cubes, then decimation).
- **A budget meter:** triangles and draws against the Quest's budget and the kit's model budget, shown as you build.
- **Undo and redo** for every operation, plus saved versions.
- **Reference images:** an image placed as a plane to model against, for example a sketch from a phone.
- **Export:** GLB through the kit's makeItem and publishLook, at one press.

## Asked on 25 December 2026: as good as Sculta, for people and for agents

The owner: "Is our forge studio sculpter for making model meshes and eventually characters, as good or better than this?
https://sculta3d.com/ Are we building it in the right way? I want users and agents to be able mesh model with it."

**State:** decided 2026-12-26, "Yes on mesh modeling moving up". The Forge begins with step 1 below once world saves, Claude
building in the Forge and faster sculpting are done, ahead of its later small pieces. Half a page for step 1 comes first,
written as the person who brings a model in, on a computer and in a headset.

[Sculta](https://github.com/wrong-nebula/sculta) turns text an agent writes into a model of hard surfaces. It has no tools
for the hand. It is under the GPL-3.0, so it may run beside an agent on its own computer, but its code doesn't go into our
pages. For exact models made by an agent it is ahead of the studio. For building by hand in VR there is nothing to compare.

**Our way is right, and its limits are too small for characters:** 64 parts of at most 60 cm, 96 faces a part, an edited
shape begins only from a box or a plane, and only boxes at quarter turns can be joined or cut. A model goes out as GLB and
none comes in. An agent can place a model made of simple shapes, and can't edit a mesh.

**The order:**

1. **A model comes in,** GLB first, from Blender, 3D Builds or an agent's own tool.
2. **Agents get the same mesh tools as people,** on the same model.
3. **Mirroring, smoothing, proper joining and cutting,** and higher limits. Free building blocks exist for the cutting
   (Manifold, Apache-2.0; three-bvh-csg, MIT).
4. **Sculpting like clay,** on what the ground's sculpting already does.
5. **A ready-made skeleton,** so that a character can move.

## Asked on 22 December 2026: meshes from Blender and 3D Builds

Bring a mesh in, give it Forge materials, edit it here, and take up a newer version without losing that work. See
[agents build in the Forge](forge-agents-build-too.md#4-meshes-come-in-from-blender-and-from-3d-builds).

## Asked on 22 December 2026: see inside a mesh, and detail that looks after itself

The owner: "studio needs a cross section cut view so we can see inside a mesh. As well as transparent mode and wire frame
so we can see how its put together. And we should think about how meshes made in studio are LOD adjusted for different
distances. If that could be something our engine does on its own that would be really great."

**State:** asked, nothing built. Everything below is the Forge session's proposal.

### Three ways to look

They change only what the maker sees, never the model, a save or an export. They can be combined, and each is one press
at a desk and on the wrist.

- **Cut:** a flat plane through the model, moved and turned by hand, or set to front, side or top. What is in front of it
  disappears, and the cut faces are filled so that walls show their thickness. In VR the plane can sit on a controller, so
  you slice by moving your hand.
- **See-through:** the whole model, or everything but the selected part.
- **Wireframe:** the edges of the real faces, not every triangle, over the solid model or by themselves. A second press
  shows the triangles, and the lighter versions for a distance, so the cost can be seen.

Selecting and editing go on working in all three, and a part behind the cut can't be picked by accident. An agent gets the
same views in the pictures it asks for ([agents build in the Forge](forge-agents-build-too.md)).

### Detail by itself

Today a studio model's curves already use fewer segments in the world. A shape edited by hand, or a mesh brought in from
elsewhere, has no such saving. Proposed, with nothing for the maker to do:

1. **Made in a worker when the model is saved or brought in:** a near, a middle and a far version. Terrain already has a
   simplifier of this kind. It keeps the outline, hard edges, the borders between materials and flat walls.
2. **Checked by eye, not by a fixed share:** each version may differ from the full one by about a pixel at the distance
   where it takes over, so a simple crate keeps its shape and a detailed engine loses a lot.
3. **Very far away** a complicated model becomes a picture of itself, as the trees do.
4. **Copies share one set** and are drawn together. The engine picks the version by the model's size on the screen, so a
   large building stays detailed longer than a cup, and moves the distances with the measured frame rate.
5. **The maker can look and object:** a slider shows each version up close, and one part can be marked "keep".
6. Collision and hands keep using the full shape or its simple stand-in, so nothing moves when the detail changes.

The versions are made from the recipe with a version number, so they aren't saved in the world and a better simplifier
improves every old world too.

**It works when** the change from one version to the next can't be seen in a headset on three models (a crate, a chair and
a machine), and a room full of them is measured cheaper than today, before and after in the same way.

## Later (v2 and on)

- Booleans (union, difference, intersect) on manifold meshes, for example manifold-3d in WebAssembly, run in a
  worker.
- Sculpt brushes on a mesh (grab, smooth, inflate, crease), with remeshing.
- Automatic UV unwrap, and painting textures in VR.
- Rigging: fit a template skeleton and weight it automatically, so the studio's motion capture can drive the mesh.
- Voice commands ("extrude ten centimetres", "mirror on x").
- Retopology over a sculpt.

## Notes for building it

- **Data:** keep the mesh as a half-edge structure in a worker, and the display as three.js buffers updated only
  where they changed.
- **Picking:** a bounding-volume tree (three-mesh-bvh) for rays and fingertips.
- **Saving:** save the edit history as a small recipe, the way terrain is saved today, as well as the baked GLB. A
  model can then be reopened and edited, and an agent can read and propose steps.
- **Comfort:** world-locked gizmos sized to the hand, haptics on snap, and no tiny targets.

## Must not

- Publish without the person's press.
- Export a model past the kit's budget without saying so.

## Asked again, 26 December 2026: as good as Blender, for agents and people

The owner saw the first walking characters, made of balls and tubes: "can we spend way more effort modeling in forge studio the meshes for the
person, dog spider and all the other characters. No primitive lazyness. Mesh model something work keeping in our engine." And then: "if studio
cant mesh model something as if it was made with blender then we need to focus on Studios agent and user mesh capabilities".

It can't today: a part has at most 240 points and flat faces. So the modelling comes first and the characters prove it.

- [ ] A real editable mesh: extrude, inset, bevel, loop cut, knife, bridge, merge, soft pull, exact Undo
- [ ] What stays changeable: mirror, smooth subdivision with creases, thickness, join and cut, wrapping onto a surface
- [ ] Brushes on the same mesh, and a clean-up afterwards
- [ ] Colour, material and joint weights painted on it
- [ ] One set of commands for agents, with a check that finds what a modeller would see
- [ ] The same tools in the hand and at a desk
- [ ] Proof, in this order: a chair, a hand, a head, the villager, the dog; then the child, spider, robot and spirit

**Done when** a stranger who sees a picture thinks it was made in Blender by somebody who knows how, and it still runs on a Quest 3S.

## A realistic one, and glass (asked 27 December 2026)

The owner, after seeing nine modelled characters: "can you try one that is hyper realistic? Like  a old abandoned
vehicle from STALKER or something? Also can we do glass with reflections  and cracks and  gloss?"

- **The try:** one abandoned van of our own design (no game's model, no maker's badge), rusted, overgrown and wet. It is
  built in a session of its own, on the branch `codex/forge-vehicle`.
- **What realism needs beyond triangles:** a dense model turned into sheets for a light one, and wear that follows the shape:
  rust from the seams, streaks that run down, moss where water stands. As commands that people and agents can use on their own models.
- **Glass:** reflections of the room or the sky, from clean to filthy, and cracks that start where something hit it. For
  windows in buildings too.
- **Limits:** it has to run on a Quest 3S. The first try is judged from pictures before anything goes into the Forge.
- **State:** building since 27 December 2026. Nothing of it is in the Forge.
