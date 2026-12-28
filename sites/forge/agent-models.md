# When the store has no model

Start with `search` in the library and Studio. Try a noun and its use, follow `next` and compare sizes. Reuse a fitting model at the scale you need. If nothing fits, describe the missing piece, the space around it, its contact, which way it faces, how near a person comes, how many copies there are and what must move. Give a limit in triangles and a simpler substitute. Tell the person what is missing.

> One fixed chapel bell in the open belfry. From the road it needs a bright lip and a hollow mouth pointing down. Leave room for the timber. Fit within 500 × 500 × 500 mm after smoothing. Hang from the centre of the crown. Use warm brass and fewer than 1,200 triangles. No sound or moving parts. Leave the opening clear until the bell is available.

## Send a preview

The mesh desk is a separate tool. A Forge builder cannot send mesh commands to `build`. In a session with the desk, send the following JSON to the optional mesh worker. Use a fresh ID for each request, keep one preview outstanding and ignore older answers. A local adapter can instead pass the request array to `new MeshSession(desk).request(request)` from `mesh/index.ts`. Use one MeshDesk per part. For an existing checked Box or Plane, open the overlay with `new MeshModel(original).open(partId)`. Preserve the original.

```json
{"id":1,"request":["preview",[
  ["box",[0,450,0],[180,80,180]],
  ["name","crown"],
  ["select",{"group":"crown","facing":[0,-1,0]}],
  ["extrude",[0,-65,0],[1.6,1,1.6]],
  ["extrude",[0,-220,0],[1.22,1,1.22]],
  ["extrude",[0,-85,0],[1.48,1,1.48]],
  ["extrude",[0,-40,0]],["inset",0.12],
  ["extrude",[0,50,0],[0.91,1,0.91]],
  ["extrude",[0,230,0],[0.6,1,0.6]],
  ["select",{}],["paint",12026953,"Brass"],
  ["modifier",["smooth",2]]
]]}
```

Expect `{id,result}` or `{id,error}`. Read the log and counts, view the result from the road and below. Move the attachment to the measured top after smoothing. The bell tested here spans 484 × 484 × 484 mm rounded, with 1,088 triangles. Use `["show"]` to cancel or repeat the accepted list with `"run"` for one atomic edit. Undo and redo belong to that desk. Pick stable cage IDs, never triangle numbers. Keep editing the cage. Inspect `evaluate(state)` separately.

## Check the limits

- Y up, finite millimetres and degrees within ±100,000. RGB integers 0–0xffffff. Widths, radii and spacing at least .001 mm, scale .001–100, divisions 1–256 per axis. Inset and cut .001–.999.
- Up to 1,024 tuples per script, 20,000 point slots, 40,000 face slots including deletions, 128 groups with names of 1–64 characters, 64 undo entries and eight modifiers. Smooth 1–3 levels. Check evaluated counts too.
- Read `check` for open edges, winding, thin or folded faces and unused points. Inspect poles near highlights. `crossings` skips shared points, tangencies and coplanar overlaps. Check its truncation flag at 1,000 pairs or 12 million comparisons. For a display copy, `reduce(evaluate(state), targetTriangles)` accepts 4–200,000. Verify the actual count.
- This mesh worker needs a separate bundle. Mesh persistence and format 39 are pending. Return the checked command list and measurements to the modeller. Use a checked Studio asset only once it appears in search. Allow eight versions, 64 placements in an ordinary drawing and 160,000 Studio triangles across copies. Recheck the whole scene with a trial build.
