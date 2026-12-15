# Editing the Forge from inside a live world

Feasibility study · 14 December 2026 · NSWP `2c8e8fa6` · kit 0.154.0 · [original brief and proof](../backlog/forge-hash-to-world.md)

For the broader editor, see the [authoring specification](forge-authoring.md) and [implementation plan](forge-implementation.md). This study covers the initial collaborative terrain trial.

**Proceed with one small collaborative terrain trial.** A visitor raises a ridge in BitBrowser. While their trigger is still down, an outside editor adds a mound across the valley. The visitor sees both changes, can tell who made each, and can undo the ridge without erasing the mound. A second browser with empty storage opens a signed revision and reconstructs both the recipe and the terrain. Throughout the edit, the visitor stays in the same XR session with the same hands and footing.

That is feasible enough to build on [the existing Forge](../../sites/forge/src/main.ts). The biggest unknowns are how much work lands on the headset when meshes return and whether another person's edit can be applied without moving the visitor. **72 Hz, smooth phone editing, live multi-writer delivery and recovery from a lost host are unproven.** This study proposes experiments. It assigns no event kind, changes no protocol and gives no world access to a signing key.

### Follow one edit through the system

```text
VR, desktop or touch ──┐                           ┌─ journal + signed receipts
                       ├─ signed proposal → host ──┤
outside design tool ───┘                           └─ ordered changes → visitors
                                                                         │
                                     verified save ← accepted revision ──┤
                                                                         ↓
                                      displayed surface ← safe swap ← worker
```

The page should be able to say “Saved revision 14. Showing 13 until you step clear.” Seeing an edit, accepting it and preserving it across devices are three different promises. The first experiment tests each one independently.

## What the proof establishes

| Existing behavior | Consequence for the trial |
| --- | --- |
| [Recipe](../../sites/forge/src/voxel/recipe.ts) and [canonicalizer](../../sites/forge/src/voxel/canonical.ts) normalize `bp.forge/0` and hash its UTF-8 bytes with SHA-256. Stroke IDs are strictly increasing integers. | Keep those bytes stable. A root identifies one ordered recipe, including the assigned IDs. Two orders can yield the same terrain and different roots. A root alone cannot locate or authenticate the author. |
| [Field](../../sites/forge/src/voxel/field.ts), [Marching Cubes](../../sites/forge/src/voxel/mc.ts) and [worker](../../sites/forge/src/voxel/worker.ts) already build sparse chunks with a one-sample border for normals. | Keep the worker and transferable buffers. Meshes are disposable. Cross-device checks compare recipe roots and field digests, with separate visual checks for seams. |
| [Forge](../../sites/forge/src/forge.ts) has one local undo cursor, up to three mesh workers and a latest-job check per chunk. It aims at the pre-stroke recipe. | Preserve stable aiming. Today a preview or worker answer can replace a visible chunk immediately. A failed job with a null mesh can dispose of the old surface. Job freshness alone cannot make a whole edit appear together. |
| `changed()` stores whole recipes in localStorage and catches failed writes silently. Explicit `?root=` verifies a local entry. `?recipe=` reads a same-origin file. The last-used entry follows a different path. | Route every open through the same verification. Distinguish local draft, accepted edit, saved revision and unavailable data. Never substitute seed 1 as a successful recovery. |
| [NSWP-06](../../protocol/06-rooms.md) supplies peer presence. The [Sessions channel](../../packages/core/src/sessions.ts) has its own signer and origin restrictions. [Build notices](../../packages/sdk/src/fresh.ts) can reload a page. | Room membership, an agent's chat message and a build notice each serve a different purpose. None authorizes edits or establishes a single durable revision order. Keep the build fixed during the trial. |

### Evidence from the current code

On 14 December, both Forge test files passed (23 tests), and core and the standalone Forge built. The unchanged [browser trial](../../trials/forge.mjs) ended with exit 143 before reporting. A temporary copy using Chrome with ANGLE Vulkan on Intel HD 520 instead of SwiftShader retained the network seal and all assertions. **37 of 38 passed, exit 1.** The simulated trigger, standing support, headset undo and clean-context recipe and field comparison passed. Desktop undo reported an inconsistent root. This run used the existing solo scene. It says nothing about real stereo comfort or live collaborators.

**Resolve this race first.** A focused rerun preserved the failed assertion and logged the next observation before redo. After undo, one stroke and one redo were reported with the old two-stroke root `8fc1ff13fc9a…`. The next read returned the expected one-stroke root `2323d37351e5…`. No edit was lost in that trace. In `Forge.undo` the cursor changes to the requested state before remeshing finishes. During that wait, `follow` can emit a note with a new count and old root. The trial's `settled` checks the count and released brush only. Publish an immutable displayed snapshot with matching count, revision, root and ready flag. Keep pending state separate. Assert the invariant on every intermediate update as well as testing completion, including a rapid undo followed by redo. A longer sleep would hide the problem.

I used disposable keys and the existing [core event functions](../../packages/core/src/event.ts) in a separate, in-memory Node probe. A simple ordering loop accepted two allowed, disjoint proposals, recognized a retry, flagged a stale overlapping dig and denied an unknown author. A serialized signed event carrying the resulting recipe and root survived verification and reload. Changing its content failed verification. The recipe was 372 bytes and the minimal test event 850 bytes. That event omitted the actual history and policy. A second Node process received only a serialized note through a pipe, verified its signature, rebuilt the two disjoint Adds and matched both the writer's root (`4f57b9cb5219…`) and digest over all candidate chunk fields (`d6d8c632acc9…`). Both processes used the same source and CPU. This checks reconstruction without saved browser state. The signer was a throwaway key and the reader did not establish owner trust. This exercised primitives, not a live relay, production signer, durability or the full design below.

<details>
<summary>Repeat the isolated note test after building core</summary>

The following uses a plain text note as an in-memory test fixture only. It opens no socket and saves no keys. Run the two commands as a pipe. Both processes should print identical hashes. This deliberately tests the existing recipe and event primitives before defining a collaborative format.

```sh
run_forge_note_test() {
  node --import tsx --input-type=module -e '
    import { readFileSync } from "node:fs"
    import { finalizeEvent, verifyEvent } from "./packages/core/dist/event.js"
    import { canonical, sha256Hex } from "./sites/forge/src/voxel/canonical.ts"
    import { normalize, stateRoot } from "./sites/forge/src/voxel/recipe.ts"
    import { candidateChunks, chunkField, keyOf } from "./sites/forge/src/voxel/field.ts"
    const writing = process.argv[1] === "write"
    let recipe
    if (writing) {
      const edits = [4000,-4000].map((x,i) => ({
        id:i+1,op:"add",radiusMm:1500,pointsMm:[[x,4000,4000]]
      }))
      recipe = normalize({seed:1, edits})
      const content = canonical({recipe,root:await stateRoot(recipe)})
      const note = finalizeEvent({kind:1,created_at:1,tags:[],content}, crypto.getRandomValues(new Uint8Array(32)))
      console.log(JSON.stringify(note))
    } else {
      const note = JSON.parse(readFileSync(0,"utf8"))
      if (!verifyEvent(note)) throw Error("Invalid note")
      recipe = normalize(JSON.parse(note.content).recipe)
      if (canonical({recipe,root:await stateRoot(recipe)}) !== note.content) throw Error("Invalid recipe")
    }
    const hashes = {}
    for (const c of candidateChunks(recipe)) {
      hashes[keyOf(c)] = await sha256Hex(new Uint8Array(chunkField(recipe,c).values.buffer))
    }
    console.error(process.argv[1],await stateRoot(recipe),await sha256Hex(canonical(hashes)))
  ' "$1"
}
run_forge_note_test write | run_forge_note_test read
```

</details>

Two reproducible findings matter more than a general claim about collaboration. Run this from the repository root after installing the locked dependencies.

```sh
node --import tsx --input-type=module <<'JS'
import { normalize, stateRoot } from './sites/forge/src/voxel/recipe.ts'
import { fieldAt, chunkField, chunksTouched, strokeTouches, keyOf } from './sites/forge/src/voxel/field.ts'
const dot = (op, x, y = 4000) => ({op, radiusMm: 1500, pointsMm: [[x,y,4000]]})
const recipe = (...ops) => normalize({seed: 1, edits: ops.map((s,i) => ({...s, id:i+1}))})
const a = dot('add',4000), b = dot('add',-4000), d = dot('dig',4000)
for (const r of [recipe(a,d), recipe(d,a), recipe(a,b), recipe(b,a)]) {
  console.log((await stateRoot(r)).slice(0,12), fieldAt(r,4000,4000,4000))
}
const r = recipe(dot('add',10750,7000)), c = {cx:0,cy:0,cz:0}
const before = chunkField(recipe(), c), after = chunkField(r, c)
console.log(strokeTouches(r,r.edits[0],c), chunksTouched(r,r.edits[0]).map(keyOf),
  after.values.filter((v,i) => v !== before.values[i]).length)
JS
```

* **Order changes the ground.** Add then dig gives `793e81a726d0` and +1500 mm (air). Dig then add gives `306063ac2d44` and −1500 mm (solid). The disjoint pair gives `4f57b9cb5219` and `80a969dfa720` in opposite orders. Even disjoint operations need one canonical ordering for a shared root.
* **A boundary can be missed.** For the last stroke, `strokeTouches` includes chunk `0,0,0` but `chunksTouched` returns only `1,0,0` and `1,1,0`. The lower bound lands exactly on the neighbor's outer halo. 258 samples differ in the omitted chunk. Positions and normals were unchanged in this example, so this is evidence of inconsistent invalidation, not a demonstrated visible crack. Before reusing the list for concurrency, compare it against exhaustive `strokeTouches` over the 256 possible chunks, including negative coordinates and exact boundaries on each axis. Use the exhaustive set as a small-world oracle. Verify incremental updates against a fresh build including undo.

## Many authors, one accepted order

Use one owner-designated editor host for each live branch. Apply the same proposal and receipt rules to the local brush and the remote editor. For the first slice that is a small process on the development computer. The headset remains fully responsible for rendering and immediate feedback. The host can be a different process from the room's simulation host. The tradeoff is explicit. While it is unreachable, visitors can keep working on named local drafts, but a branch cannot advance.

| Alternative | Why choose or defer it |
| --- | --- |
| Replace the whole recipe with the newest timestamp | A simultaneous save can silently remove the other author's stroke. Reject. |
| Replicate an operation set and sort by logical time and writer | Can support offline authors later. Late arrivals can reorder already visible cuts. Requires replay, conflict and undo semantics even with a convergent CRDT. Revisit if offline merging is essential. |
| Host orders proposals against a known parent | A single accepted prefix simplifies immediate feedback, retries and recovery. Divergence is visible. Limits availability during a partition. Use this first. |

### From an agent or a hand to a revision

1. The owner pins a world, branch, editor host key and grant policy. Give each editor a separate, expiring permission for a bounded region and operations. Separate proposing, accepting, undoing another author's work and publishing. For a shared branch the owner approves the host and editor keys in advance. Reuse of an identity in another world conveys no rights here. Visitors have read-only access by default. A world cannot request the owner's general signing power. Use throwaway identities in the trial. Recheck grants and revocations at acceptance. Rotation requires an owner-approved new host epoch and a final agreed parent. Freeze on competing heads.
2. Let a designer inspect the current revision, units, bounds, permitted region and a small terrain sample. An outside tool offers **inspect, preview, propose, status**. It receives no camera, microphone, private chat, credentials or hidden player state. A signed proposal binds the world, branch, epoch, author key, unique request ID, base revision and root, expiry, intended operation and dependencies. A human signs one completed stroke with an ephemeral authorized editor identity. Intermediate preview traffic stays local. Only the final quantized path leaves the device. A session's prose can describe a change but cannot execute one.
3. For example, an authorized agent reads revision 12 and proposes one Add at `[-4000,4000,4000]` mm with radius 1500. The visitor concurrently raises `[4000,4000,4000]`. The host assigns the visitor revision 13. The agent's changed region and declared reads are disjoint from 13, so its operation can be revalidated against 13, recorded as rebased and accepted as 14. A dig over the visitor's new ridge instead returns a conflict with the current head, changed area and a preview option. Retain both proposals. Reapplying requires an explicit new request against the new head.
4. Validate size, shape, signature, policy, coordinate and cost limits before scheduling terrain work. Constrain the first run to the fixed default patch, at most 64 committed strokes, 32 points per stroke, radius 0.5–2 m, eight affected chunks per operation and a 64 KiB normalized recipe. Set a smaller transport cap for proposals, for example 8 KiB per envelope and one pending request per author. Reject excess visibly. The parser allows up to 4,096 strokes with 512 points each and a configurable grid. Do not use those limits as the headset work budget. Bound wire bytes before parsing, reject duplicate fields, noncanonical values, unknown versions, no-ops and proposals outside the permitted footprint. Recompute the affected region including the field margin, halo and support dependencies. The first conflict check can conservatively compare chunk sets. For an edit dependent on context outside its brush, include the inspected region or require the exact base. Never trust an author's dirty list. If dependencies are unknown, require the exact base.
5. Serialize host decisions. Deduplicate by world, epoch, author and request ID. Same bytes return the previous result, changed bytes under that ID are refused. A stale ancestor can advance only across independent changes. An unknown parent requires resync. At commit, persist the signed proposal, assigned sequence and stroke ID, parent revision, policy reference, resulting root and signed receipt together before acknowledging. Never use relay arrival time or Nostr timestamps as ordering. The receipt distinguishes queued, accepted, conflicted and refused. The client reports displayed and saved separately.
6. Cancel an unsent stroke locally. After acceptance, **undo mine** targets an accepted operation ID. Append an authorized reversal to the audit log and replay the remaining active strokes with their original assigned IDs. Require review if later edits depended on that operation. Redo reinstates the original order under the same checks. Never implement undo by digging out an Add or rewinding everyone's cursor. Sequence numbers keep increasing even if the old root returns. A root is therefore insufficient as a conflict token.

### Transport, save and reopen

For the local experiment, use a dedicated, private test relay and a separate host journal. Expose only a same-origin TLS connection for the headset through an isolated development proxy, with explicit pairing to the pinned trial host. The outside client connects locally. Limit origins, rates, pending bytes and outstanding work. Do not reuse the Sessions inbox, the shell Bridge, public relays or an arbitrary relay URL supplied in a link. [The current site rules](../../sites/forge/build.mjs) must remain in effect. A local fixture can carry signed Nostr events without allocating a public kind or modifying the production signer.

A shared branch has a known initial revision and one parent per commit. The host sends ordered commits. Each client verifies authority, lineage, original authorship, sequence and the recomputed root before presentation. Ignore exact duplicates. On a gap, request the missing range, then a verified checkpoint and tail if unavailable. Retain the last consistent view meanwhile. Stop and surface an inconsistent receipt or fork. Persist request IDs across reconnects. A failed host restarts from its journal with the same epoch or stays read-only pending owner recovery. Automatic failover is outside the trial.

Offer **Save displayed revision** and show its exact number. When a newer accepted revision is waiting, require an explicit choice to save that newer revision instead. Saving creates an immutable signed Nostr note. In the trial a pinned test publisher attests to the world, branch, parent event ID, sequence, recipe schema, generator version, state root and either the canonical recipe or its content reference. Bind a digest of the ordered receipts and author proofs for history. Keep the event ID outside its own content. A note with an inline recipe can rebuild the terrain alone. Require verified history to resume collaborative editing. Bound the complete serialized event separately, for example 16 KiB in the local trial. Refuse oversized inline saves clearly until the file path exists.

For larger worlds, upload the exact canonical bytes to approved Blossom hosts first, verify by reading back and checking length and SHA-256, then sign a small pointer. Use the visitor's [allowed file hosts](../../packages/core/src/file-hosts.ts) and review the site's fetch rules before enabling that path. A hash supplies integrity, never availability or privacy. Keep private drafts local for now. Make disclosure of authors and public content explicit before any future publication. Replication and export are needed if a host disappears.

Open by pinned publisher and event ID. Check signature, grant chain, branch, version and limits. Bind the publisher attestation to a known policy checkpoint so historical snapshots can be verified without a live host. Decode canonical bytes, normalize again and verify the root before staging. Refuse missing blobs, unsupported generators, invalid signatures and corrupt data without clearing the current world. A recent-head index can assist discovery later. Opening an old valid note gives a named historical view, never an implicit rollback. Use bounded asynchronous storage for drafts and verified checkpoints. Surface quota failures. Do not treat a device save as a shared revision. Mark a shared save confirmed only after a fresh, verified read-back by event ID and reconstruction of its recipe.

Keep a compact revision chain by making a verified checkpoint before any log truncation. Preserve original IDs, a high-water mark for future IDs, unresolved requests, author proofs and the undo window. If history is unavailable, offer a read-only view and explain the limit.

A public format needs separate review of signing consent, event allocation, privacy and retention, plus protocol text, schema, positive and negative vectors and core validation together. The study reserves no fields or names.

## Changing the world around someone

Track three states independently. **Accepted** is the verified log prefix. **Displayed** is the last complete revision safe to stand in here. **Preview** is a temporary brush overlay. Show a short status in the Forge tools whenever they differ. Include the revision and author in a wrist or touch row as well as on a sign. In the desktop trial I saw a foreground mound obscure both signs even though each sign was above its own ground. A visitor can keep looking around and using the menu while work is pending.

1. **Aim and acknowledge.** Pin the pre-stroke recipe and coordinates until release. Show the brush immediately, coalesce previews and draw them separately from solid terrain. Never feed the preview into collision, foot support or the next ray. If a disjoint commit arrives, display it while the hand keeps its original reference. For overlapping changes retain the stroke for review. Cancel cleanly on pointer cancellation, controller disconnect, menu takeover, hidden tab or session end. A second touch must not finish the first finger's work.
2. **Prepare.** In a worker, validate and replay the accepted prefix. Cache normalized snapshots, stroke boxes and a spatial index. The current `hit` can take 480 steps before refinement per hand. `fieldAt` rebuilds boxes while scanning edits. Keep a bounded local lookup for input and footing, then refine against the same authoritative field. Keep whole-recipe normalization, hashing, storage and long scans out of the XR callback. Give each batch a generation, parent, target root and complete affected set. Coalesce only if the new set covers every change since the displayed revision. Discard stale completions including late save and sign updates.
3. **Stage.** Build replacement meshes and matching collision samples beside the active ones. Include removed surfaces explicitly. A valid empty mesh differs from an error. Bound queued work, resident bytes and main-thread uploads. Test pre-upload with the actual renderer since creating a BufferGeometry alone does not establish a GPU budget. On timeout, error, memory pressure or interrupted transfer, retain the old set, release staged buffers and retry from a verified revision. Never evict ground in use.
4. **Protect the visitor.** In the first trial reject edits to a reserved entry area and locally defer an entire batch that alters the current support, swept standing volume, eye clearance or intended step. Check again at swap, including physical lean and crouch. Use the actual occupied volume plus margin, not just the present seven eye samples. Show “Ground change waiting. Step clear.” Keep the old collision and surface until the visitor moves safely. Do not drag their view, counter physical tracking, force an upward respawn or drop the floor. If nowhere is safe, retain the last revision and offer an explicit return to the unchanged entry point. No forced move. Test remote removal while standing still and while moving.
5. **Swap once.** Before either eye draws, replace the complete batch and its queries, sign positions and displayed root together. Dispose old resources after both eyes finish. On a deferred change hold later dependent changes and disable conflicting editing until resynced. Bound the backlog and request a checkpoint if it overflows. A stalled visitor must not simulate on a different floor from other players. Limit this trial to one embodied editor and a read-only verifier. Shared play later needs host-side occupied-area reservations, readiness acknowledgements and a common activation tick before gameplay uses new geometry.

### Kit boundaries

* [Shared world](../../sites/shared/world.ts) still intersects the plane at zero. The proof hides a large plane by inspecting scene children and shifts terrain beneath the visitor. That is tolerable for the isolated sculpt trial with a protected stance. It fails as a shared coordinate system for other bodies, doors and tools. Take up [the ground proposal](../backlog/a-worlds-own-ground.md) with the kit builder. Supply a floor opt-out, consistent ray hit, step ring, walking, landing and clearance against the same displayed surface. A single height per x,z works on hills. Under an overhang it needs a start height or support layer and a first-surface query. Preserve the flat default.
* Reuse existing control rows, the kit's `worldMenu` where appropriate, and wrist access. Add a way to claim a gesture for one brush and release it reliably. Test menu presses with the trigger held. Keep editor actions out of general room chat. Preserve a desktop and touch path with visible Undo and Redo.
* [Freshness handling](../../packages/sdk/src/ui/fresh.ts) already accounts for XR through [the Three adapter](../../packages/sdk/src/three.ts). Keep live operations on a data channel separate from build notifications. Let a world mark an unsaved stroke or pending commit busy on flat screens too. A code upgrade is a separate, resumable action.

## Quest 3S budget and evidence

At 72 Hz a display interval is **13.89 ms**. Worker turnaround can exceed that while tracking stays smooth. Copying every result into a single frame can still stall both eyes. The [December 11 laptop trial](../backlog/forge-hash-to-world.md) reported a 14 ms median and 56 ms p95 chunk time, 2.5 s initial load and a 226 ms p95 desktop preview. The simulated headset used software rendering. None of those numbers estimates Quest FPS.

I counted the following with Node 22 on seed 1. For the base, iterate `candidateChunks`. For each independent one-point Add, iterate `chunksTouched`, run `chunkField` and then `meshChunk` on crossing fields. Sum index bytes, position and normal bytes and one color array the size of positions, as the worker does. Triangle counts are indices divided by three. These are replacement payloads, excluding the rest of the scene, temporary arrays, driver copies, stereo passes and textures.

| Case in mm | Chunks requested | Triangles | Bytes transferred for meshes |
| --- | ---: | ---: | ---: |
| Base hills | 64 | 158,584 | 4,923,444 |
| (4000,4000,4000), radius 1500 | 1 | 2,918 | 90,060 |
| (0,4000,0), radius 1500 | 4 | 10,098 | 314,064 |
| (0,8000,0), radius 1500 | 8 | 10,950 | 343,872 |
| (0,8000,0), radius 4000, stress only | 8 | 19,158 | 598,752 |

<details>
<summary>Reproduce the geometry counts</summary>

```sh
node --import tsx --input-type=module <<'JS'
import { normalize } from './sites/forge/src/voxel/recipe.ts'
import { candidateChunks, chunkField, chunksTouched } from './sites/forge/src/voxel/field.ts'
import { meshChunk } from './sites/forge/src/voxel/mc.ts'
for (const [x,y,z,radiusMm] of [[],[4000,4000,4000,1500],[0,4000,0,1500],[0,8000,0,1500],[0,8000,0,4000]]) {
  const edits = radiusMm ? [{id:1,op:'add',radiusMm,pointsMm:[[x,y,z]]}] : []
  const r = normalize({seed:1,edits})
  const chunks = edits.length ? chunksTouched(r, r.edits[0]) : candidateChunks(r)
  let triangles = 0, bytes = 0
  for (const c of chunks) {
    const f = chunkField(r,c)
    if (!f.crosses) continue
    const m = meshChunk(f,r.grid.cellMm)
    triangles += m.indices.length / 3
    bytes += m.indices.byteLength + m.normals.byteLength + 2 * m.positions.byteLength
  }
  console.log(chunks.length, triangles, bytes)
}
JS
```

</details>

A chunk spans 8 m. Its 35³ signed 16-bit samples cost 85,750 bytes including the halo. Eight fields cost 686,000 bytes before any meshes. Staging needs room for old and new data at once. Cap the first trial at one replacement batch plus one coalesced preview and a bounded replay queue. Defer an oversized stroke with feedback instead of allocating indefinitely.

**Provisional targets to test**, measured after warm-up on the same headset and route. Do not reduce tracking or simulation frequency to meet them.

| Measure | Starting target | If missed |
| --- | --- | --- |
| Presentation | 72 Hz requested and confirmed, under 1% missed intervals, no three consecutive missed periods, p95 callback interval ≤15 ms | Compare idle with edits, headset delivered and stale frames with page cadence. Check both browsers at matching eye sizes. |
| Editor cost on page thread | p95 ≤1 ms per frame for input, staging and swap combined, zero edit-induced tasks ≥50 ms | Split uploads, pool buffers, limit per-frame work and remeasure GPU waits. |
| Feedback and commit | Brush visible on next rendered frame, p95 local preview ≤100 ms, p95 safe eight-chunk receipt-to-swap ≤500 ms | Keep brush responsive, coalesce, compare one and two workers, then three. Measure intentional safety holds separately. |
| Stability | No growing live geometry count after 100 alternating edits and reversals at the same spot. No crashes or lost input in ten minutes. | Record peaks and retained buffers, inspect worker queues, old signs, geometry and storage. |

Use the kit's existing [meter](../../packages/core/src/meter.ts) once. Run `?seed=7&meter=120` in BitBrowser, then in Meta Quest Browser with the same settings. Record build IDs, actual refresh, eye dimensions, worker count, cold/warm status and device conditions. Keep the first five seconds separately from the meter. After warm-up use four 30-second parts for idle head turns, continuous drawing, concurrent edits across borders, then undo and catch-up. Repeat three times and do a ten-minute warm run. Mark press, first preview, release, receipt, validation, worker queue, field, mesh, transfer, upload, swap, first presented frame and save result. Measure per-device intervals on one clock. Freeze the test path and seed for each comparison and keep renderer, eye size and capture settings constant. Correlate devices by request ID. Capture p50/p95/p99, worst stalls, draw calls, triangles and valid GPU samples. Report absent timers and assumed refresh explicitly. If display counters are missing, leave delivered 72 Hz unverified. The built-in trial uses IWER with stereo disabled. Add a stereo test before drawing conclusions about the swap across both eyes.

## Inhabitants and outside editors

THE DESCENT Agent NPC System v0.1 (§§2, 5–6, 8–13 and 17–24) gives Forge a way to author inhabitants without writing a separate brain. At `nswp-agents` revision `fbba51b`, `src/skills/{skill,choose,declared-skill,reader}.ts`, `src/world-director.ts`, `src/directed.ts` and `src/agent/{contracts,cycle}.ts` provide useful pieces. The single-agent cycle is a reference and the proposed lifecycle API, portable directors and full action vocabulary need a compatibility audit before depending on them. Track the [shared runtime proposal](../backlog/agents-for-world-builders.md) and use the shared module when available. Keep implementations and private design documents in their owning projects.

| Layer | Authority and data |
| --- | --- |
| Authoring | A designer, including an authorized outside tool, can later propose a stable placement ID, archetype, body, traits, spawn anchor and pinned skill set. A separate grant covers teaching and rule edits. Resolve publisher, version and digest before activation. No executable packages, arbitrary callbacks or network access from skills. |
| World adapter | Derive walkable regions, blocked passages, light, acoustic links and semantic anchors from the same revision as collision. Invalidate touched navigation and perception caches on swap. A mesh is a view. If a route becomes invalid, stop at the last valid support and replan. |
| Simulation | Locally in solo, one designated simulation host in shared play. Off the XR thread, schedule filtered observations, confidence decay, skill offers and utility decisions. Retain private memory per instance and share observations only through explicit teamwork. Recheck instance, capabilities, revision, occupancy and feasibility before applying any action. Discard late results. Peers interpolate the host's sequenced results. |
| Directors | The World Director reacts to accepted events, teaches or removes approved skills and invokes registered world actions. Deduplicate by revision and event ID on replay. The individual agent director can set slow goals. Neither acquires permission to edit terrain by being present. |
| Persistence | Future versions must bind placements, rules, pinned dependencies and terrain to a new composite root. Preserve existing terrain roots. Store live poses, timers, learned state and observations in separate session checkpoints as needed. Reopening a design must not fire an old encounter twice. |

Once terrain passes, place one local caretaker. A sound wakes an investigation. Block the route with a ridge and observe a replan. Hide the source and verify the NPC loses it, checks only its last observation and returns. Inspect offers, winning score, cooldown, rejected action and triggering rule. Repeat the same skill in an independent fixture. Start with scheduled perception at 5–15 Hz and decisions at 1–5 Hz as hypotheses, staggered and interruptible. Measure 1, 4, 8 and 16 NPCs with an active visitor out of the host camera's view. Local utility must work offline. JEV choices, slow conversational minds, companions and a general skill editor can wait.

## How to test the first slice

**Scope.** One fixed patch, one person in VR, one outside script, one clean reader. The same outside script can simulate a second author in automated tests. Test identities, a private development connection and a small inline signed revision only. No public listing, service deployment, account-key use, general multiplayer, offline automatic merge, code hot-swap, new mesher, buildings or NPC implementation.

1. **First isolate terrain correctness.** Address the undo race above. Add the halo regression and a seeded comparison of incremental versus full regeneration. Make the staged swap survive an empty mesh, failed worker, late job, undo during preparation and storage quota error. Keep the desktop and simulated XR regression suite. Reproduce the existing baseline locally with `npm run test:forge`, `npm run build -w @nswp/core`, `node sites/forge/build.mjs` and `npm run trial -- trials/forge.mjs`. Use [the repository's test scheduling rules](../fleet.md). Serve the baseline separately as in [Quest check 78](../owner-quest-checks.md#78-sculpting-in-the-forge-ten-minutes-served-from-your-own-computer-2026-12-11).
2. **Prove the log without a headset.** Drive two independently signed authors and one empty reader through a loopback stand-in. Reverse deliveries, duplicate, disconnect, restart the host between commit and acknowledgement, change a grant and present forged, expired, oversized and stale requests. Assert one accepted order, clear refusals, no lost drafts, equal roots and full field digests. Corrupt a note and drop a referenced file. Keep the previous world usable.
3. **Connect the existing scene.** Pair explicitly. Show author, revision, pending work, conflict and actual save status inside Forge. Route mouse, touch and controller through one proposal path. In a sealed browser trial compare XR session identity, initial and final pose at rest, input sources, undo scope, visible revision, world bounds and support before and after a commit. Start a fresh browser with just the pinned trust information and signed note. Verify no dependence on localStorage or the originating peer.
4. **Run on device.** Give the tester one local HTTPS address, paired outside test client and reproducible sequence. Keep plain solo Forge available for comparison. The following checks for the proposed slice are future work. Only the solo baseline exists today.

### What the visitor should be able to check

| Action | Pass condition |
| --- | --- |
| Open the local address in BitBrowser on Quest 3S, enter VR, look at both signs, select Add ground, then sweep across the hills. | The brush follows immediately. One release records one stroke. It never triggers walking. Both controllers and the menu still work. |
| Hold a second stroke while the outside client adds a mound across the valley. Release, then undo yours. | The other mound appears during the stroke and stays after undo. Repeat with a release before the remote commit to test both orders. Both authors are identified. No flash, reload, loss of hands, viewpoint jump or seam in either eye. |
| Ask the outside client to dig the same ridge from an old revision and then to change occupied ground. | The stale edit asks for review. Occupied ground stays solid with an explanation. Step clear voluntarily and verify one complete safe change. Stop if uncomfortable. |
| Interrupt the edit connection, draw, restore it, then save and reopen from a clean browser. | Pending work stays visible. No duplicate stroke. On a second device, a signed revision reopens to the same full root and field digest. The original headset stays in place. |
| Repeat on desktop and touch, then run the timed route. | Menus do not sculpt, canceled gestures leave no stuck brush and every device agrees on the accepted recipe. Record physical comfort and delivery separately from the automated result. |

**Decision after the trial.** Proceed to shared occupancy and one inhabitant only after convergence, uninterrupted editing and support pass. If throughput misses the target, lower preview frequency and batch size first, retain the full committed field and rerun. If a remote edit can move the visitor or clients disagree on a revision, keep collaborative mode off and resolve that failure first. Reconcile the revision and undo design with the owner's separate hash-to-world v0.2 design before freezing any public format.
