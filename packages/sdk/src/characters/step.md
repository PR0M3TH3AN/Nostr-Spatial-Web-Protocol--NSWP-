# Character step v1

Call `chrAdvance(after, tick)` once per accepted 50 ms. The returned state and `chrCheckpoint` describe **after** that step. Start with `chrInitial(actor, 99)` for step 100. Restore with `chrRestore`, then submit the following step. The host supplies approved inputs in strictly increasing sequence order, the accepted body and ordered query results. Only the host applies effects. The core has no RNG, clock, transport, rig or interpolation state.

The origin is between the feet. +Y is up, +Z forward, +X left. Position and world aim are integer mm in ±1,000,000. Velocity is mm/s in ±100,000. Facing is hundredths of a degree from +Z toward +X, wrapped to 0–35999. Round nearest at admission, ties away from zero. The step rejects fractions. IDs, sequences and ticks run from 1 through 2,147,483,647. Zero denotes no support, equipment, previous input or cooldown. A teleport flags this step only. Reset local pose history there.

| Posture | Upright capsule radius × total height | Eyes | Hand 0 |
| --- | --- | --- | --- |
| Standing | 280 × 1780 | 0,1640,65 | −235,1210,170 |
| Crouching | 280 × 1150 | 0,1030,90 | −235,780,190 |

Both postures use the same root-relative swing. The host can ask `chrSweep(previous)` for the next segment. Transform by accepted facing and root. Sweep a sphere of radius 90 mm through the four centres in `chrRecipes`, one segment each on offsets 6, 7 and 8. Horizontal reach is bounded by 920 mm. At most eight approved target IDs per tick, once per instance, 24 total. On a tick accept up to eight inputs, at most one start, then resolve stun, cancel, markers in that priority. The start sequence identifies the instance. Cancellation frees hand 0 immediately and preserves the cooldown to start +14. The host supplies up to eight outstanding operation IDs on each tick. A marker key includes actor, instance, marker, absolute step and target or zero.

| Compact JSON | Typical scalar fields / bytes | Maximum scalar fields / bytes |
| --- | --- | --- |
| Input | 6 / 64 | 6 / 97 |
| Accepted tick including queries | 20 / 230 | 76 / 1165 |
| Step state | 27 / 326 | 57 / 799 |
| Checkpoint | 28 / 348 | 58 / 821 |
| Contact marker | 5 / 72 | 5 / 105 |
| Marker array | 5 / 74 | 40 / 849 |

Measured by character-step.test.ts using UTF-8 JSON, counting scalar leaves including null. Typical uses the start tick, state after 106 and a single hit. Maxima use full lists and widest legal numbers, including cancellation after all 24 hits. These are local fixture sizes. The host measures wire bytes.
