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
- **Asked again:** 2026-12-24, by the owner: "The comment should not need browsers to be logged in. we have nostr. So it should send a
  bitportal compatable over nostr directly." See "Straight over Nostr" below.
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

## Straight over Nostr (asked 2026-12-24, nothing built)

- **"Send to an agent" lists the owner's sessions itself,** in every world. One press sends the comment, sealed, to the helper on that session's
  computer. No BitAgents page has to be open or signed in.
- **BitAgents writes the contract.** What the Forge asked it for:
  - The list shows at once from the last answer, with its age. Nobody waits for a computer that is off. The session used last stands on top.
  - The comment shows how far it got: sent, received by the helper, with the session, or not possible and why. A reload keeps that.
  - A second press or a second relay never makes two messages.
- **Proposed by the Forge:** the list, the sending and the answers live in the kit, so that every world has them.
- **To settle first: what a page may read.** The helpers' messages and the owner's private messages reach the account in the same kind of sealed
  wrap. A world must get to read the helpers' ones only.
- **The invitation to build** ([forge-agents-build-too](forge-agents-build-too.md)) travels in the same message.

## Faults found on the first day

- **BitPortal's own room and Cyberspace, on a computer or phone:** the card couldn't be seen. Mended for kit 0.181.1.
- **The Forge 4709f68d:** "Send to an agent" is missing outside the headset, and a comment can't be saved in a browser whose small storage is full. The
  Forge mends both in one release.

## Still to come

- The words stay on the card when they can't be saved, and can be sent without saving first.
- BitAgents shows the drawing close up; today it is small on a dark ground.
- The kit's Speak key in the card, once it exists ([one-vr-keyboard](one-vr-keyboard.md)).
- A Godot world's row.
