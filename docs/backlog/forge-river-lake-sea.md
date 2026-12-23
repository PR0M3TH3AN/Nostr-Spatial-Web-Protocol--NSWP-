# Forge: river, lake and sea as one, and solid rocks

Asked by the owner on 23 December 2026. **Mouths, sand and solid rocks are live since the same day (Forge 8a6d9c05); so are joins that
hold while sculpting, the row that mends older worlds, and a sea that rolls beside rivers (Forge 3322ed6f).**

## In the owner's words

> when your done with this current set of tasks and are ready to move bake into engine development, the transitions from
> river, to pond to river and sea and all the terrain mesh around that area are not very well cohesive. Please try to make a
> river flow into a lake/pond then from from that into the sea and see what i mean when you sculpt the land around any of
> these components. This kinda of consistent integration needs to be addressed. Also, rocks that spawn around rivers and such
> should not have the player clipping through them. They need collision.

## 1. River into lake, lake into river, river into sea

**First, do what they did.** Build one small world: a river into a lake, a river out of it, and that one into the sea. Then
raise, dig and smooth the land at each joint, on the bank and in the bed. Take pictures from the bank, from above and from
the table. Write down what is wrong before anything is changed.

What to look for at each joint:

- The water's height: a step, a gap, or one sheet lying over the other.
- The look: colour, foam, ripples and flow stop at a line instead of passing over.
- The bed and banks: a wall, a lip or a hole where two beds meet; ground above the water, water above the ground.
- The land's shape and paint around it: coarse triangles, seams between patches, sand or mud that ends at a line.
- After sculpting: does the water follow the new land, and do all of the above still hold?
- With the rolling sea: its waves run up to a river mouth.

**Done looks like:** at each joint the water is one surface and the ground one shape, before and after sculpting. A trial
builds that world, sculpts at each joint, and measures height and gaps there. A saved world keeps its shape.

**Built and merged on 23 December (2219), live since the same day, Forge 8a6d9c05:**

- Painting: a river out of a lake, into one or into the sea is laid at the water's own height. Before, it met the bed and ran on as a
  trench, 1.4 m deep in the test world, with a wall of water at the lake's edge.
- Sculpting beside water: no step in the water over 12 cm at any joint, raised or dug, and a dug shore is a slope instead of a thin wall.
- **A saved world opens exactly as it was left.** Each new stroke beside water carries a mark, and only marked strokes follow the new
  rules. One row under **Water**, "Mend rivers and lakes", marks the older strokes and lays old trenches at the water's height. One Undo
  takes it back, and nothing is saved until the maker saves.
- The mark is world format 16. The first release only read it; Forge 3322ed6f writes it and shows the row (`waterJoins`).

**The look, built on 23 December (2222):**

- **Mouths:** a river widens over three of its widths into a lake, and further into the sea, and the shore bends into its bank.
- **Sand:** paler, dark at the water, uneven in width, thin on steep banks, and no teeth at its edge.
- **Rocks:** small ones at a mouth, in the shallows. Where somebody digs beside a large rock, it slides down to hold or goes.
- **Puddles** have no surf. The Mend row says what it did: "3 rivers and 2 lakes joined."
- Bellwater costs the same on the laptop, within the noise.
- Mouths are world format 17. A Forge that reads only 16 would drop them without a word, so making them (`waterJoins`) opened
  only after a release that reads 17 was live.

**A river mouth in a rolling sea, live since 23 December, Forge 3322ed6f:** the waves die down over six metres before the river's own
water, and the two surfaces lie at one height and fade into each other there. `trials/forge-sea-mouth.mjs` builds one and cuts a
closed-in pool open to the sea.

**Left:** a try on a Quest.

**Seen on the way:** digging again and again at one place with a narrow brush stops by itself once the pit is about as deep as the
brush is wide (6 m brush: 9.8 m down to 5.2 m in nine strokes, the last ones a few centimetres each). A 16 m brush goes on evenly.
Is that wanted? Nobody asked yet.

## 2. Rocks one can't walk through

The rocks that come with rivers and falls are drawn but not solid: a player walks through them.

**Done looks like:** nobody passes through a rock that is large enough to stop a person, walking, jumping, swimming or
teleporting, and one can stand on it. Pebbles stay as they are. Moving or removing a rock moves its collision too. The cost
on a map with many rocks is measured.

To check beside it: which other things that Forge scatters have no collision.

**Built 2026-12-23, live the same day in Forge 8a6d9c05** (branch `claude/forge-solid-rocks`). Rocks taller than 30 cm use their own drawn shape. Tried
in a made-up headset on Bellwater: walked into tall ones, stepped onto a low one, landed on a big one. One step's question costs
0.05 ms beside a rock on the laptop, 0.01 of it the rocks'. The other scattered things: tree trunks already stop a player, and what
lies on beaches (shells, pebbles, driftwood) is at most 14 cm high, so one steps over it. Left: a try on a Quest.

**2026-12-23, later:** the rocks are merged (2217) and are live in Forge 8a6d9c05. The joints are built (2219): a river
painted out of a lake runs at the lake's height, and a dug shore becomes a slope. A saved world opens as it was left; "Mend rivers
and lakes" in the editor joins an older one in one press, with one Undo. That release only reads the new mark, and the one
after it writes it and shows that row. Then: mouths that widen into a lake and the sea (a draft is approved), paler and uneven
sand, and fewer large rocks at a mouth.
