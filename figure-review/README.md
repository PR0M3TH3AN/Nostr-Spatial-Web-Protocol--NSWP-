# Workshop book

Start with the [chair](00-chair.png) and [hand](01-hand.png). The [inspection sheet](all-checks.jpg) collects the eight views each, working lines, silhouettes, details, bends and reduced meshes. The full-size PNGs beside this file are in that order. The numbered notes below follow the earlier pictures in [passes](passes/).

To render again, use `node --import tsx figure-review/render.ts hand review hero` from the repository root. Choose hand or chair, an output prefix and hero, turn, wire, black, close, bend (hand only) or draft. Append an optional triangle target. See [API.md](../API.md) for a custom camera or command file. No PNG feeds the models.

## Brief

The chair belongs beside the inn hearth. The bent crest has the shallow arch of the lake window.
The miller's left hand has a broad heel and short nails. It rests half closed after a day of carrying sacks.
A rubbed saddle and a bright thumb joint should tell the same story about use.

1. Chair 01. Daylight between centre splat and crest, splats run together at the bottom, feet too soft, and the cushion looks untouched. The arched rails and splay read well. 14,512 triangles costs too much for this silhouette.

2. Chair 02. Feet now planted, but the lower ends of the splats sit on the front of the rail. Front piping sinks below the frame.
3. Chair 03 detail. The brass ornament almost meets the centre splat, the cushion scoop reads but the sides disappear. Deepen the mortise rail, move splat ends into it, raise the upholstery and open space around the ornament.

4. Chair 04. Good arch and seat line. The stretchers project slightly from the outsides of the joints and the peg row almost hides beneath the seat. Shorten the tenons and lower the row. Check again in the final turn.

5. Hand 05. Abrupt thumb, uniform finger shafts, wide spacing, no nails, slab palm. Broaden the thumb web over two faces and stagger the finger joints. Tint the knuckle loops.

6. Hand 06. Thumb is a blade in the back view. Nail plates sit too high and there is no thumbnail. Widen and rotate the thumb loops, lower the nail relief and add an editable pass between subdivisions.

7. Hand 07. The thumb pad now has volume but the bend looks hooked. The four nail beds look like discs.
8. Hand 08 detail. The web is a straight ledge. Ease the thumb turn, stretch the plates and pull the web and knuckle valleys individually. Reduce the redness transferred to the tips.

9. Hand 09. Web and knuckle valleys now read from above. Still a smooth study with a blunt wrist cut, simple palm and too much cost at two levels. Check the working cage and a lighter version.

10. Hand at 1,100 triangles. The top outline holds but recomputing normals from the reduced triangles carves facets in the palm.
11. Chair at 2,200. The stepped rail and square pegs hold. Same shading issue on long curves. Reuse source shading for both.
12. Chair detail. No daylight at the crest or the lower splats now. The seat scoop needs a softer gradient. Front brass pegs read from below.

13. Hand 1,100 with original corner shading. Facets on the palm are much quieter. Some nail corners lose their shape. Use this as a distance test only. For the full study add a short folded cuff to seat the wrist and check each bend.

14. Hand with cuff. The stacked rim ends the study more naturally, but the cuff corners are square.
15. Three bends. No visible gaps. The 120° total curl bunches the tips in projection. Check the surface for actual crossings separately.
16. Detail. Thumbnail too far back, palm very soft. Move the nail towards the tip and work the heel of the palm with the brush.
17. Mirrored grabs round the cuff. The added heel and thumb pad read better. Still short on tendons and skin folds.
18. Hand turn. The thumb web and nails stay attached. Fingers still have similar profiles and the thumb looks heavy end-on.
19. Chair turn. No visible open joints. The stretcher no longer sticks through the leg. Add ground contact for review and smooth the software renderer's gradient steps.

20. Final views 00 and 01. The upright frame and padded, dipped seat read at room distance. Still no wood grain or stitches. Cuff visibly transitions to the wrist. The palm is still smooth through the centre, with a broad short thumbnail and little age. Good enough to judge the commands, short of a finished close-up hand.


21. Reduced studies. The first 1,200-triangle hand crossed the ring nail and the first 160-triangle version lost a manifold edge. Retrying more gently gave 1,380 and 184. The 440 version held. The smallest is angular even though its fingers stay distinct. Judge it at distance. The 800-triangle chair loses detail in the sun ornament and slat profile.
