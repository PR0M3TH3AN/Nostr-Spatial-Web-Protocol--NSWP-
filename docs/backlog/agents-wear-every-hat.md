# The playground's agents wear every head accessory at once

- **Reported:** 2026-12-04, by the owner: "i am noticing that the docent models seems to be wearing all the hats at
  the same time. Can we fix that bug?"
- **Who:** the agents session (`nswp-agents`: `src/docent/rig.ts` and every place it makes a body).
- **State:** fixed and live on the playground 2026-12-04 (nswp-agents PR 39: the rig shows only the one accessory an
  agent is given, none by default, hidden when far; a test that at most one shows). The orchestrator's look at the
  live playground before and after: the agent by the skills arena with a ring and a cap together, then a bare head.
  Then, on the owner's "Yes, one per kind" in the agents session the same day (nswp-agents PR 40, live): hosts a
  hat, the wave yard's fighters a crest, the pits' fighters fins, bowlers an antenna, the choir's singers a halo.
  Seen live: the host in a hat and nothing else. The owner's check 38.

## What was seen

On the live Agent Playground, an agent standing by the skills arena has a ring, a cap and something above it on one
head (the orchestrator's look, enlarged). An older picture of the agents session's own (`popper-D202`) shows its
yard's fighters with a brim, a spike and fins on one head. So it is not new with the playground's move to kit
0.127.0 that day.

## Why (the NSWP builder, read from the source)

The Docent's file has five head accessories as nodes under `headTop`: `accessory-antenna`, `-halo`, `-hat`,
`-crest`, `-fins`, all visible as the file comes. The kit hides the ones nobody chose in one place
(`makeDocentBody`, `packages/sdk/src/docent.ts`: each node named `^accessory-[a-z]+$` is visible only if it is the
look's, none where there is no look, and hidden at the far level), and every kit Docent goes through it: other
people, the "Your look" preview, the camera, a world's own Docents. Nothing in kit 0.125.0 to 0.127.0 touched it,
and the model file is unchanged. So people's Docents in a kit world are not affected.

The agents' own rig does not go through it. `nswp-agents` loads the model itself and makes each body with
`docentRig(SkeletonUtils.clone(gltf.scene), …)`; `src/docent/rig.ts` sets visibility only on the levels of detail
and never on `accessory-*`. So every body it makes shows all five: the playground's room agents, the arena's stage
(and so the choir being built), the bowling alley, and its own checks.

## Done looks like

Each agent shows exactly the one accessory its look names, or none, and none at the far level, as the kit does;
either by the rig hiding them or by the stage using the kit's `createDocent`. A test that at most one
`accessory-*` node is visible on a body of each kind. Pictures before and after, close enough to see a head. Then
the playground redeployed.

## For later

When the agents' runtime is published for any world (the owner, 2026-12-04: "yes publish as MIT. i want it to work
where ever"), its bodies should be the kit's own Docent, so there is one place that dresses one.
