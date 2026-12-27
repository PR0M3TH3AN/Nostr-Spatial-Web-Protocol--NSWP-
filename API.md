# Studio mesh desk · round two

Shared contract for the controls session. Import from
`sites/forge/src/mesh/index.ts`. Millimetres, Y up, degrees, RGB hex integers.
Keep a MeshDesk per edited part, separate from the unchanged Studio model.
No persistence or format 39 yet. Work on the cage. Display the result of
`evaluate(state)` alongside it. Never send the result back as the next edit.

```ts
const desk = new MeshDesk()
desk.run([["box", [0,0,0], [80,36,85], [4,1,3]], ["name","palm"]])
const draft = desk.preview([["select",{group:"palm", facing:[0,0,1]}], ["extrude",[0,0,15]]])
// Drop draft to cancel. Repeat preview from the same committed version on drag.
// On release call run with the final list. One undo for the entire list.
```

* `run(commands)` checks and commits atomically, returns one text receipt per step.
  `undo()` and `redo()` return a boolean. Failed scripts leave history intact.
* `state` is the current version. `preview(commands)` returns a temporary version.
  Treat both as read only. `points` and `faces` are indexed by stable, zero-based
  IDs. Deleted entries are null. A face has `v` in winding order, `color`, and
  `material`. `selection` has `kind` (face, edge, point) and `ids`. Edge IDs
  are `edge(a,b)` with `ends(id)` for the pair. Do not use triangle IDs as face IDs.
* `evaluate(state)` returns the modified mesh. `summary(state)` and
  `check(state)` inspect counts and geometry. Build connectivity once with
  `topology(state)`. Reuse against that version only.
* 20,000 cage point slots, up to 1,024 commands per script. XYZ triples are
  finite. Names are 1–64 characters. Use commands as JSON arrays.

## Commands in this slice

| Tuple after opening bracket | Use |
|---|---|
| "box", centre, size, divisions? | Start or add a welded grid box. Divisions default to [1,1,1]. Selects its faces. |
| "select", query | Replace selection. For example {group:"palm", facing:[0,1,0], within:[[0,18,0],40]}. |
| "name", name | Save or replace a selection. Caps retain face IDs as they travel. |
| "move", delta | Translate selected elements. |
| "turn", axis, degrees, pivot? | Rotate around the selection centre or pivot. |
| "scale", factors, pivot? | XYZ scaling about the centre or pivot. |
| "normal", mm | Offset along averaged point normals. |
| "pull", centre, radius, delta | Smooth falloff on selected points. |
| "extrude", delta, factors?, rotation? | Grow a connected region. Rotation is [axis,degrees]. Repeat to follow a path. |
| "inset", fraction | Shrink each selected face towards its centre, leaving a rim. |
| "cut", fraction | Split a quad ring at a fraction of the starting edge. |
| "crease", strength | Edge sharpness from 0 to 1. |
| "paint", rgb, material | Set face finish. |
| "delete" | Remove faces. |
| "flip" | Reverse winding. |
| "modifier", ["mirror", axis] or ["smooth", levels] | Append to ordered stack. Axis 0,1,2. Smooth uses Catmull–Clark. |
| "apply" | Bake stack into editable faces. |

Query defaults to faces. Use `kind`, `ids`, `group`, `facing` (direction),
`within` (centre and radius), `material`, `border`, `side` (+1 or -1 for X),
`loop` or `ring` (seed edge ID). Filters intersect. Positions use element centres.

## More operations and limits

* `["snap", spacing]` rounds to grid. `["relax", strength]` moves towards
  neighbours, strength 0–1. `["bevel", width, segments, profile?]` rounds
  independent three-valent caps, width below half every incident edge,
  1–16 segments, profile exponent 0.25–2 (1 circular on a square corner).
* `["merge"]` welds selection to centroid. `["dissolve"]` removes one
  shared edge. `["fill"]` caps selected border loops with polygons.
  `["bridge", offset?]` joins two equal selected border loops, offset
  0 through loop length minus one, starting from the first selected edge of each.
* `["replace", index, modifierOrNull]` edits or removes a stack entry.
  Up to eight entries. Mirror expects a half with centre points exactly
  on the chosen zero plane. Original groups refer to the original half.
  Smooth 1–3 iterations. Budget applies to evaluated versions too.
* XYZ and distances limited to ±100,000 mm. Sizes, radii, widths and
  spacing at least .001 mm. Scale .001–100. Angles ±100,000°. Divisions
  1–256 per axis. Inset and cut .001–.999. Cut starts at one edge, measured
  from its smaller ID. Facing accepts within 45°. Use 0–0xffffff for paint.
* Slot limits include deleted entries until undo. 20,000 points, 40,000
  faces, 128 groups and 64 undo entries. Selection kind follows a group
  or chain if omitted. Empty queries are allowed. Face operations need faces.
* `new MeshModel(original).open(partId)` opens a Box or Plane in model
  coordinates with today's edits replayed. Keep other parts in Parts.
  `discard(partId)` removes the overlay. The original model stays untouched.
* `check` returns arrays of IDs for border edges, nonManifold edges, winding
  disagreements, unused points, poles (interior valence other than four),
  thin faces and folded faces. Inspect poles near bends. Use the separate crossings check for intersections.

* `["shape", axis, stations]` deforms the selection along X, Y or Z
  (0, 1 or 2). Give 2–128 increasing [fraction, delta, factors] stations
  spanning 0 to 1. Offsets and transverse scale interpolate linearly.
* `["tint", centre, radius, factors]` brushes selected points towards
  RGB multipliers in [0,4] with smooth falloff. Read the point map
  `tint` with a default [1,1,1] and multiply the face colour.
* Query `bounds:[minXYZ,maxXYZ]` includes the limits. `grow:1` through
  `grow:32` extends a named face group by adjacent layers before filtering.

## Picking

Instantiate `const picks = new PickIndex(desk.state)` away from the page
thread. Reuse until geometry changes. Call `picks.ray(origin,direction,mode,reach)`
or `picks.touch(position,radius,mode)` in cage space. Mode is "face" (default),
"point", "edge" or "loop". A ray is two-sided with default reach 100,000 mm.
A miss returns undefined. A hit gives `{at,distance,face,selection}`. Pass
`["select",hit.selection]` straight back. Point and edge modes snap to the
nearest corner or true edge of the hit face, never to a triangle diagonal.

## Off the page thread

Bundle `mesh/worker.ts` separately as an opt-in module worker. It is not in
the site build. Send `{id,request}` and expect `{id,result}` or `{id,error}`.
Keep one preview outstanding and coalesce further drag values. Ignore old IDs.
The same requests work synchronously on `new MeshSession(desk).request(request)`.

* `["run",commands]`, `["preview",commands]`, `["show"]` return
  `{log,cage,result,buffers}`. Cage and result are summaries, the latter
  after modifiers. Only run commits. Use show after cancelling.
* `["undo"]` and `["redo"]` return success. Follow with show.
* `["state"]`, `["check"]`, `["query",query]` return summary, issues and
  selection respectively. `["prepare"]` builds the cage pick index. Send
  once after each geometry change so the next pick doesn't pay for it.
  `["ray",origin,direction,mode,reach?]` and `["touch",position,radius,mode]`
  use that index or make it on demand.
* `surface(mesh)` returns the same draw buffers. Float32 position in metres
  and normal, linear RGB bytes, Uint16 material per corner indexing materials,
  Uint32 triangle index, pointIds per corner and faceIds per triangle.
  IDs here are on the evaluated mesh. Pick on the working cage instead.

## Cutting, joining and direction

* `["slide",guide,fraction]` moves a selected edge loop along its quad
  strip towards the far end of one neighbouring edge. Guide is that edge's
  ID, with exactly one endpoint on the loop. Fraction 0–.999.
* `["knife",edgeA,tA,edgeB,tB]` splits one selected face between
  two different boundary edges. Fractions .001–.999 from the lower
  endpoint ID. Adjacent faces receive the same points.
* `["individual",distance]` extrudes each selected face along its normal.
  `["path",deltas]` repeats a region extrusion for 1–128 XYZ offsets.
* `["split"]` detaches a face patch, keeping its faces selected.
* `["grid",width,offset?]` fills one even border with interpolated quads.
  Width is the number of edges on the first side, 1 through half the
  perimeter count minus one. Offset moves the first corner by 0 through
  count minus one edges along the new winding, starting at the destination
  of the first selected half-edge.
* `["recalculate"]` orients every sheet consistently, outwards when closed.
* For an optional display copy, import `reduce` from `mesh/reduce.ts`.
  `await reduce(evaluate(state),targetTriangles)` returns a triangle mesh,
  relative error and buffers preserving the original shading. The target
  (4–200,000) is a request. Check the returned count. Keep editing on the cage.

## Brushes and checks

Use `["brush",{tool:"grab",at:[35,24,-100],direction:[-6,-6,0],radius:34,pressure:0.95,mirror:true}]`
on selected points or on the corners of the selection. Pressure is 0–1.
Direction is the displacement in mm for grab, the outward surface direction
for clay, flatten, crease and pinch. Supply a nonzero direction for smooth
and inflate too. Smooth uses vertex neighbours, inflate uses surface normals.
X mirror is optional. Both stamps use the same snapshot. These brushes keep
the existing topology. Add loops or apply subdivision to work more finely.

`crossings(mesh)` or worker `["crossings"]` returns intersecting face ID pairs
and a truncation flag. The worker checks the evaluated mesh. The test looks
for strict triangle crossings, skips shared points, tangencies and coplanar
overlaps, and stops at 1,000 pairs or 12 million broad-phase comparisons.
Separate pieces of furniture can intentionally overlap at a joint.

## Three scripts to try

Run each JSON list on a fresh desk. A list is one undo step. To keep steps
separate, send a list of one each time. Inspect the result with
`summary(desk.state)` and `check(evaluate(desk.state))`.

### Taper a chair leg

The top stays put. Grow the lower cap twice, then soften the wood.

```json
[
  ["box",[0,380,0],[48,40,48]],
  ["paint",8733994,"Walnut"],
  ["select",{"facing":[0,-1,0]}],
  ["name","foot"],
  ["extrude",[6,-210,4],[0.8,1,0.8]],
  ["extrude",[8,-150,8],[0.82,1,0.82]],
  ["crease",1],
  ["modifier",["smooth",2]]
]
```

### Shape a mirrored seat

Only one half is stored. Press the working side down before smoothing.

```json
[
  ["box",[110,430,0],[220,44,400],[4,2,6]],
  ["paint",4421988,"Leather"],
  ["select",{"facing":[0,1,0]}],
  ["pull",[0,452,0],170,[0,-18,0]],
  ["tint",[0,445,0],170,[1.5,1.2,1.1]],
  ["modifier",["mirror",0]],
  ["modifier",["smooth",1]]
]
```

### Grow the thumb side of a palm

This short study keeps a handle on the tip. Return to that same group
after the colour pass. The complete hand and chair lists are generated by
`hand()` and `chair()` in `mesh/studies.ts`. Ready to replay as one script each
are the [chair commands](figure-review/chair.commands.json) and
[hand commands](figure-review/hand.commands.json).

```json
[
  ["box",[0,0,0],[90,32,110],[4,1,4]],
  ["paint",13140578,"Skin"],
  ["select",{"facing":[-1,0,0],"within":[[-45,0,-14],13]}],
  ["name","left thumb"],
  ["extrude",[-20,-7,6],[1,0.94,0.95],[[0,1,0],24]],
  ["extrude",[-10,-8,16],[0.9,0.86,0.9],[[0,1,0],22]],
  ["select",{"group":"left thumb","grow":1}],
  ["tint",[-75,-15,23],25,[1.12,0.93,0.9]],
  ["select",{"group":"left thumb"}],
  ["extrude",[-4,-2,11],[0.7,0.76,0.8]],
  ["modifier",["smooth",2]]
]
```

## Look from any side

From the repository root, run
`node --import tsx figure-review/render.ts hand review camera 0 -16 66 -8 -8 3 282 wire`.
Replace hand with chair or a local JSON command file. The arguments after
camera are target triangle count (0 for full), yaw, pitch, target XYZ in mm,
vertical span in mm, and optional wire or black. Positive pitch looks down.
The PNG goes in figure-review. The renderer is offline and uses no browser.

## Fast working lines

Worker request `["wire"]` returns buffers.position in metres indexed by
point slot and buffers.index pairs for actual cage edges. For a moving
value, `["drag",commands]` returns buffers.pointIds and flat XYZ
buffers.position to overwrite those slots on a copy of the committed
wire. Start again from the committed wire for every reply. Supported
commands are select, move, turn, scale, pull, normal, snap, relax, brush,
shape, snapTo and slide. Use preview for changes to connectivity or finishes.
A drag never rebuilds the evaluated surface or changes history.

* `{around:pointId}` selects the outer edges of the faces sharing a point.
  Use it alone or intersect it with an edge group.
* `["snapTo",pointId]` moves the selection centre to another point.
  Pass `hit.at` instead of an ID to snap to the picked surface. Supports drag.
* `["open",part]` starts a fresh worker desk from one Box or Plane in
  an already checked Studio model. This replaces the worker's current
  history. Keep one worker or desk per active part and preserve the original.

## Round two · edit a character

`recipe("head" | "villager" | "dog", tier)` from `figure-recipe.ts` returns
the JSON-compatible geometry commands. Tier 0 is near, 1 middle, 2 far.
Run the list on an empty desk. For a single history entry use one run.
To step through construction run one command at a time. The driver
`figure-index.ts` is only needed to produce a drawable character.
Forward is **+Z**, up +Y, character left +X. The walker uses metres.
The modelling tools and the weight brush below use **millimetres**.

### New geometry commands

| Tuple | What the controls should do |
|---|---|
| `["loft",axis,n,stations,power?]` | Join 2–256 elliptical sections with n quads per strip and close both ends. n is 3–96. Selects all new faces. |
| `["part",name,commands]` | Run an isolated local recipe, evaluate its modifiers, append the editable result and select it. Names become name/group. The entire result also takes name. One level of parts. Maximum 1,024 steps counting part contents, 128 groups, 64 characters per final name. |
| `["sew",endA,endB]` | Remove two distinct caps and bridge them at the least total squared span over cyclic alignments. Equal loops make quads. Unequal loops also make triangles. |
| `["sew",trunk,branchA,branchB,k]` | Fork a trunk onto two parallel matching branches. Join the nearest k inner edges on each branch, then bridge the remaining rim to the trunk. k is 1 to branch count minus 2. |
| `["wrap",target,gap,reach]` | Project selected points onto the nearest face of a named target face group within reach. Shared target points stay pinned. Gap in mm follows the displacement toward the source. Negative crosses the target. Reach .001–100000. |
| `["boolean",mode,left,right]` | Replace two disjoint named sets of closed outward faces with their join, cut (left minus right) or intersect. Mode is a string. Selects the output. A disjoint intersection is empty. |

A loft station is `[x,y,z,radiusA,radiusB,twistDegrees?,tiltDegrees?]`.
Both radii must be positive and at least .001 mm. The two angles default
to zero. On axes 0, 1, 2 the radius pairs are YZ, XZ, XY. Axis 1's second
basis direction is −Z. Use a monotonic sequence on fixed axes. For a sweep,
choose `"rail"` to follow the tangent. Avoid coincident centres and sudden
reversals. Twist rotates the frame around the tangent. Tilt then turns about
the first radius. Power .25–2, default 1. Lower powers square the section.
Any scalar without a narrower bound is finite within ±100000.

A sew end is `[group,"first" | "last"]`. Name the whole loft while it is
selected. The cap is the first or last face in that group. It is consumed.
The other names keep surviving IDs. Each cap can have up to 256 points.
The new strip inherits the first cap's finish. Name it separately before
starting another operation. The older `bridge` works on already open loops.
Use `slide` with one neighbouring edge as guide and `relax` only on the
intended selection. Relaxing a whole finger can erase its joints.

```ts
desk.run([
  ["loft",1,8,[[0,0,0,18,17],[0,12,0,19,17]]], ["name","rim"],
  ["loft",1,6,[[0,18,0,20,18],[0,30,0,21,18]]], ["name","tip"],
  ["sew",["rim","last"],["tip","first"]], ["name","transition"]
])
```

Booleans are destructive **within one undoable operation**. They use
plane partition, join split points along edges and check output edge
incidence. Max 4,096 input triangles per operand, 512 plane levels and
4 million partition and edge-search work units. Faces split into planar
pieces with source face names, finish and interpolated point colour.
Point and edge groups and creases on replaced geometry are lost. Rebind
afterward. A thin or numerically ambiguous cut can fail and roll back.
Use preview on release of a coarse placement. This is not a live modifier.
Avoid self-intersecting inputs and inspect the result before accepting it.

### Binding and normal transfer

The worker query `["weights",boneCount,spans,steps]` and direct
`bind(mesh,boneCount,spans,steps)` return byte arrays joint and weight
indexed by **cage point**, four entries per slot, weights sum to 255
on live points. The worker wraps them in buffers. Keep the bind recipe
with the rig. It is a query and does not enter geometry undo. Rerun it
when topology changes. A span `[joint,start,end,radius]` seeds a distance
field around a segment, including a point when the ends coincide. Use
1–32 bones, IDs starting at 0, 1–128 spans, positive radius from .001,
and up to 512 corrections. The first pass uses inverse fourth-power
falloff in space. Diffusion uses only connected surface edges. Restrict
corrections to named clothing groups to keep nearby limbs independent.

| Step | Use |
|---|---|
| `["pin",query,joint]` | Rigidly attach all selected points. |
| `["ramp",query,a,b,centre,axis,halfWidth]` | Replace with a smooth two-bone transition from a to b along axis. |
| `["fade",query,joint,centre,axis,halfWidth]` | Mix that joint into the existing field across the transition. |
| `["dab",query,joint,centre,radius,pressure]` | Paint toward one joint with smooth radial falloff and trigger pressure 0–1. |
| `["diffuse",iterations,reach]` | Smooth along actual edges for 1–12 passes with exponential decay by edge length. |
| `["reflect",side,pairs]` | Copy matching positions across X from +1 or −1, swapping up to 16 disjoint [a,b] joint pairs. Matching uses coordinates rounded to .0001 mm. Asymmetric points stay untouched. |

Half widths, brush radii and reach are .001–100000 mm. Direction vectors
must be nonzero. Query is the same selection object as for geometry. The
final four strongest influences survive. Apply reflection last.

Use `["transfer",detailCommands,reach,strength?]` on the light model's
worker or `transferNormals(detailMesh,lightMesh,reach,strength)`.
Both return `{buffers,changed}`. Reach is .001–100000 mm. Strength is
0–1, default 1. The high mesh supplies the three corner normals at a
nearest hit. Interpolate by barycentric coordinates and blend into each
low corner, fading to zero at reach. Skip material mismatches and dot
products ≤ .35. This preserves the low mesh's topology and uses its
existing normal attribute. The middle figures use 16 mm and .55.
There is no image or shader lookup. It cannot preserve a silhouette,
detail smaller than the spacing of the receiving points or a moving eyelid.
The count includes accepted samples whose normals already agreed.

### First-time pitfalls and the controls handoff

* Use a named cap or group, never an evaluated triangle ID. After sew,
  the group's last surviving face is no longer the consumed end.
* A fixed-axis loft is not a path follower. For an ear folding back over
  itself switch to rail. Check the side view before increasing sections.
* Isolate the target for wrap. A nearby sleeve can win a closest-point
  test over the body underneath. This tool has no collision guarantee.
* A closed edge check can pass on overlapping layers. Check the silhouette,
  intersections and a posed turn. Passing an isolated hinge test does not
  imply that the adjacent garment or the opposite limb clears it.
* For changing values use full preview against the original version and
  discard on cancel. Drag's sparse response supports only the earlier
  list. Run weights and transfer in the worker. Keep the latest request
  ID per preview. No workbench implementation is required in this module.
* To prepare for walking, bundle `figure-worker.ts` as a separate module
  worker, then await `prepareFigure(id, () => new Worker(workerURL,
  {type:"module"}))` from `figure-index.ts`. The factory must create a
  fresh dedicated worker. The received arrays stay cached. Call
  `figure(id)` synchronously after that. A cold direct call builds all
  levels and can block for hundreds of milliseconds. Unknown IDs return
  undefined. No worker or figure is started by the ordinary site.

## Round three · figure tools

Use the same tuples in a desk preview or an agent script. Lengths and points
are in model millimetres. +Y is up, +Z forward. Colours are integer sRGB
0 through 16777215. Tier is optional, 0 for near, 1 for middle, 2 for far.
Each of the four constructors leaves **all new faces** selected, so follow
with a name, a move or another edit. One script makes one Undo. For finer
control, expandFeature(tuple) returns the underlying ordinary commands.
Expanding by hand leaves the selection from the last operation. Keep the
macro when the whole result should be selected.

| Tool and arguments after the command name | Use and limits |
| --- | --- |
| dress, waist centre, waist radius, drop, hem radius, cloth colour, tier? | Flared wool skirt with a gathered near hem. Radii 5–5000 and 5–8000, drop 5–15000. Place the waist inside a belt. |
| hair, path, radius, colour, depth ratio?, sides? | Sweep one closed lock from root to tip through 2–32 points. Radius 0.1–5000, depth 0.15–2 (default .55), 3–10 sides (default 6). Use several short overlapping locks. |
| furEdge, midpoint, direction, full width, colour | Feather an existing single-colour face selection into the new colour along a nonzero vector. Width .001–100000. Multiplies vertex colour, gain capped at four. Very dark base channels cannot reach white. A shared vertex also affects adjacent faces. |
| eye, centre, radius, iris colour, round or lid, tier? | Socket and eye facing +Z. Radius .1–2000. Use round on a spider, lid for a face. Far retains only the outline. A separate lid group and weights are needed for blinking. |
| paw, floor point, width, coat colour, claw colour?, tier? | Pad facing +Z, four toes through middle distance, claws near. Width 2–5000. Default claw colour 0x423339. |
| collect, name | Add selection IDs to a group without replacing previous members. Kinds must match. 64 characters, 128 groups. Selection stays unchanged. |
| graft, [branch group, first or last] | Remove a selected disk on a closed host and the specified branch cap. Join their rims and select the new strip. The two ends must be disjoint, each at most 256 edges. Check folds and crossings before relaxing. |
| inlay, host group, path, half width, colour, material | Project a tapered raised line on named faces. Use 2–96 points, width .01–1000, samples within eight widths. New faces remain separate from the host. |

### Three starts

Run each independently. Adjust numbers in the preview before committing.

```json
[["dress",[0,975,0],148,452,231,5582409],["name","skirt"],["pull",[-228,531,0],152,[-7,22,12]]]
```

```json
[["hair",[[90,992,32],[104,953,40],[97,913,50]],23,5450791],["collect","locks"],["eye",[46,950,104],23,4487032,"lid"],["name","left eye"]]
```

```json
[["loft",1,10,[[0,40,0,32,34],[0,109,0,29,36],[0,190,-12,43,47]]],["paint",10967367,"fur"],["furEdge",[0,99,0],[0,-1,0],80,15715991],["paw",[0,0,0],100,15715991],["name","foot"]]
```

A closed border check cannot see a boot poking through cloth. Inspect a
side view in motion. Keep a host selection small for graft. A full closed
component has no rim. For an inlay follow curves with several samples or
the chords may disappear inside the host. Do not attach live handles to
evaluated triangle numbers. Preview from the original version, cancel by
discarding the preview, and commit once on release. The bench session
requested no new handle API from the core at b66626a0.

### Recut an existing pattern

In figure-variants.ts, makeMan(tier, settings) accepts partial overrides of
otis. Height and breadth are relative (.8–1.2 and .8–1.25), beardDrop is
0–85 mm, hair and vest are swatches. Tobin changes exactly those five.
makeHound(tier, settings) accepts overrides of bracken. Size scales width
and height (.75–1.25), length scales depth (.8–1.25), coat and bib are
swatches, wild controls ear carriage, expression, muzzle, ruff and collar.
Use the full settings with tailorBones and tailorWeights. All presets
produce editable command lists. Extreme combinations still need fitting.
