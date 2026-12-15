# How much fits in a Forge note?

In **My Worlds → Check world size**, Forge measures the current revision on this device. It needs no signature or relay. Public sharing shows the estimated message bytes again before the separate confirmation. Changing the name, parent, thumbnail or recipe can change the size. A successful size check cannot predict relay acceptance or retention.

## Current Alpha format

- The recipe describes a 64 × 32 × 64 m volume, a seed and terrain generator, ordered add/dig paths in millimetres, and optional parametric construction and lights. A room is one brush even though it makes seven collision boxes. Moving a light changes the current record. Undo history for layout changes, rendered triangles and the collision cache stay out of the file.
- The file is UTF-8 JSON with revision metadata and a 12 × 12 thumbnail. The file and decompressed import must each fit 512 KiB. Separate limits include 128 brushes, four lights, 4,096 strokes, 512 points per stroke and a sculpting work check. These bounds interact. A small file can still be too expensive to open.
- A public kind 1 event holds gzip then Base64 in ordered `forge-v1` tags of up to 400 characters. The current maximum is 20,800 encoded characters, or 15,600 compressed bytes before padding. At that maximum there are 52 payload tags, three metadata tags and a signer-added origin tag. The human-readable content is short. The event still has JSON, timestamps, hashes, a public key and a signature. Check the complete UTF-8 `["EVENT",event]` message against the relay's limits. The local estimator uses fixed-width hex stand-ins and the current timestamp. The byte-count test includes a Unicode name.
- A private BitLogin save splits the same packed payload into one to four **data parts** of up to 30,500 characters each. The upper bound of 122,000 encoded characters corresponds to 91,500 gzip bytes. Two further encrypted writes update the head and library. The encrypted messages have their own overhead. Saves require readback and space in the index. Files is a fallback within the file limit.
- Public sharing publishes the entire editable snapshot. Review private information first. An account revision stays encrypted. A root identifies a recipe and verifies it once obtained. Finding it on a new device requires the data or a resolvable reference.

## Reproduce the measurements

From the repository root after building core, run `node --import tsx sites/forge/note-sizes.mjs`. The benchmark signs with a fresh temporary key, checks the origin and opens every accepted event locally. It measures compact JSON bytes including the submission wrapper. No relay receives anything. Results below are synthetic fixtures on Node 22.23.1 with a fixed name and date and a schematic thumbnail. Browser compressors, real thumbnails and other edits can differ.

| Flat test scene | File bytes | Gzip bytes | Base64 characters | Relay message bytes |
| --- | ---: | ---: | ---: | ---: |
| Empty | 668 | 342 | 456 | 1,094 |
| One room | 890 | 474 | 632 | 1,270 |
| 128 similar rooms in a grid | 14,116 | 976 | 1,304 | 1,974 |
| 100 one-point dabs | 7,461 | 1,640 | 2,188 | 2,890 |
| 1,000 one-point dabs | 69,632 | 12,381 | 16,508 | 17,786 |
| 50 paths of 20 samples | 21,973 | 8,592 | 11,456 | 12,526 |
| 100 paths of 20 samples | 43,362 | 16,652 | 22,204 | Over Forge cap |
| 128 rooms and 50 paths of 20 samples | 35,421 | 9,357 | 12,476 | 13,594 |

The samples use a radius of 500 mm and deterministic varying positions. Repeated dimensions and coordinates compress well. The cost of a continuous stroke rises with the number and unpredictability of its samples. A fixed number of edits per event would be misleading. The illustrative 4 KB facility, 122 KB region and 493 edits per note in the design discussion are hypotheses, not measurements of Forge.

## Proposed larger worlds

1. Keep the existing inline format readable. Evaluate first-point plus signed variable-length coordinate deltas, indexed materials and repeated prefab transforms before gzip. Accept a new codec only when it wins on real designs, preserves the exact canonical recipe root and meets worker time and bounded decode budgets. Avoid lossy path simplification for collision geometry.
2. Give each published revision a small signed root listing a generator version, asset lock digest, spawn region and bounded region index. Pin the author and revision separately from the content hash. Repeated scenery should use deterministic generators with explicit exceptions for hand edits. Store creator-authored locations, semantics and lighting independently of generated triangles.
3. Use content-addressed pages for larger regions and verify every digest and size. Preserve operation order across region boundaries and reference crossing edits by stable ID. Bound dependencies, traversal depth and decompression. Upload and read back changed children first. Publish the new root last. A failed revision must leave the old one playable. Verify independent copies and offer a complete export.
4. Fetch spawn and nearby support data before scenery. On Quest, decode off the render thread, reuse geometry, bound resident memory and fall back safely at missing collision boundaries. Test seams, revision consistency, frame time, cold load and headset memory separately from byte counts.
5. Treat [relay limits](https://github.com/nostr-protocol/nips/blob/master/11.md) as separate checks on message bytes, tag count and content characters, with conservative defaults for missing information. A target near 1–2 KiB for a root is a planning target. [NIP-78](https://github.com/nostr-protocol/nips/blob/master/78.md) is private application storage. Investigate [Blossom](https://github.com/hzrd149/blossom/blob/master/buds/01.md) for larger verified blobs with redundant hosting. Review protocol, reader permissions, retrieval, availability and private encryption before adopting external storage. No new event kinds or storage hosts are active here.
