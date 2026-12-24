# Spatial comments for agents: where you stand, voice to text, and lines in the world

- **Asked:** 2026-12-18, by the owner:
  - "a message also carries info about where im located in bitportal";
  - "an easy Voice to Text input option. Promanantly shown and reliable to use";
  - spatial comment lines like the Forge's, a "3D line with a color association", working "for any world or if in
    Forge it should know what version of the world the comment is for";
  - and "replace the comment system in Forge".
- **Who:** the BitAgents session owns it, with the Forge. The kit's half is anything every world needs to draw or
  send a comment.
- **Asked again:** 2026-12-23, by the owner: "i want to send spacial comments from forge or any bitportal world directly to an agents
  chat like this one."
- **Asked again:** 2026-12-24, by the owner: "Should i not be able to select the session i want to send it to?", "The comment should not
  need browsers to be logged in. we have nostr. So it should send a bitportal compatable over nostr directly." and "same goes for
  bitportal comments".
- **State (2026-12-24):** live in the kit's worlds (kit 0.181.0) and in BitAgents. See "What works today" below.
- **Related:** [all-my-agents-in-bitportal](all-my-agents-in-bitportal.md),
  [agents-in-world-workspace](agents-in-world-workspace.md),
  [forge-character-studio](forge-character-studio.md) (the Forge's spatial comments today),
  [forge-agents-build-too](forge-agents-build-too.md) (2026-12-22: the agent answers at the same spot and shows its change).

## Wanted

- **Where you are:** a message to an agent carries where the sender is in BitPortal: the world, and the place in it.
- **Voice to text:** easy to find, always in view, and reliable. Not hidden in a menu.
- **Comment lines:** a comment can be a 3D line in the world, with a colour tied to the comment, as in the Forge
  today. It works in any world.
- **The Forge's version:** in the Forge, a comment knows which version of the world it is about.
- **One system:** this replaces the Forge's own comment system, so there is one way to comment everywhere.

## What works today (2026-12-24)

- **Making one:** "Comment to an agent" in every world's menu, under Travel. A spot, or a line drawn on things or in the air, in one of four
  colours, then words by keys or voice. It can be saved for later, and stays in that browser.
- **Sending one:** to the visitor's own BitAgents, where it waits with "Send here" for the chat they choose. Nothing reaches an agent without
  that second press. The agent gets the place, the marks, the world and its version, and the words.
- **Tried with a real account in a browser on a computer,** from the Gallery to BitAgents and back out. Not tried on a Quest.

## Faults found on the first day

- **BitPortal's own room and Cyberspace, on a computer or phone:** the card couldn't be seen. Mended for kit 0.181.1.
- **The Forge 4709f68d:** "Send to an agent" is missing outside the headset, and a comment can't be saved in a browser whose small storage is full. The
  Forge mends both in one release.

## Still to come

- Straight to a session of the person's choice: see below.
- BitAgents shows the drawing close up; today it is small on a dark ground.
- The kit's Speak key in the card, once it exists ([one-vr-keyboard](one-vr-keyboard.md)).
- A Godot world's row.

## A full store (2026-12-24)

Found live in the Forge: in a browser whose store for the site is full, a comment can't be saved, and the person learned it
only after they had said it. The Forge clears its own old copies. In the kit, for every world: the sheet says it as soon as
the pen is out, "Save for later" leaves the words on the sheet with the reason, and "Send to an agent" needs no saving.

## Straight to a session (asked 2026-12-24, not built)

- **In our own worlds:** the card's main button reads "Send to: <session>", the one used last. The others are behind one press. It goes
  sealed over Nostr to the helper on that computer, and no BitAgents page has to be open.
- **Inside BitPortal:** the world hands the comment up as today, and the choice stands in BitPortal's menu.
- **In a stranger's world at its own address:** as today. It waits in BitAgents.
- **Which worlds are ours** is BitLogin's to say, by the address the browser gives. The kit keeps no list.
- **A computer that is off** must not lose the comment without a word.
- **Who:** BitAgents writes the contract; then BitLogin's half, the kit's card, BitPortal's menu and the Forge's panel. The first of our two rules
  in [NSWP-19](../../protocol/19-spatial-comments.md) changes with it. For a release after 0.182.0.
