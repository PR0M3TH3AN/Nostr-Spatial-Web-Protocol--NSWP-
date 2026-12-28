# The Forge: save and publish in one approval, the world's size on Blossom, and settings as a large centre panel

- **Asked:** 2026-12-21, by the owner: "in forge, right now to save a world and publish a door i have to approve like
  23 bitlogin signs. This is not good. It needs to be one approval and signing and pushing every blob. Also we need
  better UI indications on what ammount of space on blossom the world is taking up. And that entire settings panel
  needs to be a larger pop-out modal in the center of the screen rather than a small right side editor panel."
- **Who:** the Forge session; BitLogin for a one-approval batch, if its signer needs it.
- **State (2026-12-21):** asked. High priority: it's in the owner's way every time he publishes. Part 1's shape is
  agreed by the Forge and BitLogin (`file-save-batch`). The kit's `signer.saveFiles` is built, on NSWP branch
  `forge-one-press-batch`; BitLogin's signer side is on its `feat/one-press-batch`; the Forge's one-press publish loop
  is on `claude/forge-publish-loop`.
- **Related:** [forge-what-my-level-is-made-of](forge-what-my-level-is-made-of.md) (part 2 below, asked again and wider on 2026-12-23), [forge-engine-areas](forge-engine-areas.md), [forge-worlds-are-bitportal-worlds](forge-worlds-are-bitportal-worlds.md),
  [stay-in-the-3d-world](../../docs/backlog/README.md).

## Wanted

1. **One approval for save and publish.** One BitLogin approval covers everything: the world, its door, and the
   upload permission for every blob. The prompt says plainly what it covers ("Save Lantern Tarn and publish its door:
   37 files, 412 MB"). Then the Forge signs and pushes every blob with no more prompts, showing progress. Safety:
   - the approval covers only this save, these kinds and these servers;
   - it is listed with its parts in BitLogin's history;
   - it ends with the save.
   If BitLogin's signer can't yet take a batch, BitLogin adds it (one request, a list of events, one press).
2. **The world's size on Blossom, shown.** Total size, what this save adds (only new or changed blobs), how it
   compares with the world's last save, and how much of the plan's space it uses. Shown in the save screen, in
   settings, and as a warning before a save that would go over.
3. **Settings as a large centre panel.** The whole settings panel opens as a large window in the centre of the screen,
   not a narrow editor panel on the right. In VR it is a large panel in front of you, under the kit's menu rules.

## The last screen (25 December 2026, from the walk between the apps)

Shown only once the door was read back from outside, as a visitor would find it:

- **Your world is open.**
- **Go in** (first), **Copy the link**, **Tell your followers**. The last one shows the text first, and it goes only by a press of its own.
- The link shows a picture of the world, its name and one line where somebody pastes it.

The words are those of [one word for each thing](../plans/our-words.md): world, "Go in", "Try it" for one's own unfinished world, "maker".
