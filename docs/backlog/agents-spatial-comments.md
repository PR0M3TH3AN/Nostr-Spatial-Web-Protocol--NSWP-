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
- **Asked:** 2026-12-24, by the owner, about a comment sent from the Forge: "where did this comment go in bitportal agents? Should i not be able
  to select the session i want to send it to?"
- **Asked:** 2026-12-26, by the owner: "And we make sure that building and sending comments to and from Codex will also work in Forge and
  Bitportal, as well as it does in Claude." See "Codex as well as Claude" below.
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

- **From a world on its own address, such as the Forge:** the world said "Waiting in BitAgents", but the comment never showed there. BitAgents didn't
  sign in to BitRelay to fetch it. Mended in BitPortal (its PR 776), live with kit 0.181.2.

## Next: straight to the session, over Nostr

- **Asked:** 2026-12-24, by the owner: "The comment should not need browsers to be logged in. we have nostr. So it should send a bitportal compatable over
  nostr directly." And: "same goes for bitportal comments".

- **And, the same day, on the Quest:** "we need to be able to have agents edit maps that the player is in and commenting on in real time like
  a user".

So the card in the headset comes first and the page after it: the choice of the session, one press, and the answer at the spot have to be good on the
wrist and in the world.

How, set by the orchestrator the same day; BitAgents writes the contract:

1. **In our own worlds:** "Send to an agent" lists the person's sessions with their computer, the last one used first. One press sends the comment, sealed,
   to the helper on that computer, which hands it to the session. No BitAgents page has to be open anywhere. If the computer is off, the comment waits on
   the relay for up to seven days and arrives once when the computer is back. The card says "Your computer is off. It gets there when it's back on."
2. **The answer comes back the same way:** "Sent", "Waiting its turn", and later the agent's reply at the spot.
3. **In BitPortal, over any world:** at a desk or on a phone BitPortal shows the sessions in its own menu and sends on a press there. The world learns no
   session's name.
4. **In a stranger's world on its own address, or in a headset:** as today, the comment waits in BitAgents for a press there. Such a world can't read the list of sessions, and the helper can
   tell which site a comment came from without taking the page's word.
5. **A comment that waits in BitAgents shows on its start page,** not only above an open chat. If the inbox can't be read, one line says so.

## Still to come

- Straight to a session of the person's choice: see above. The card's main button reads "Send to: <session>", the one used last. Which worlds are
  ours is BitLogin's to say, by the address the browser gives; the kit keeps no list.
- BitAgents shows the drawing close up; today it is small on a dark ground.
- The kit's Speak key in the card, once it exists ([one-vr-keyboard](one-vr-keyboard.md)).
- A Godot world's row.

**In the Forge, 2026-12-24:** the panel in Comments is built on the kit's `createCommentChoice` and opens with the Forge's release 31, once the helpers on
both computers are switched on. Tried with a made-up BitLogin and a made-up computer: not allowed,
allowed, no computers, a computer that is off, a session that is gone, too many at once, and a comment with a drawing. Not tried with a real computer or on a
Quest. Later: the agent's answer at the spot, and sending one comment to a second session.

## A full store (2026-12-24)

Found live in the Forge: in a browser whose store for the site is full, a comment can't be saved, and the person learned it
only after they had said it. The Forge clears its own old copies. In the kit, for every world: the sheet says it as soon as
the pen is out, "Save for later" leaves the words on the sheet with the reason, and "Send to an agent" needs no saving.

## Codex as well as Claude (asked 2026-12-26)

The person sees the same, whoever answers.

- **Comments:** a Codex chat can be chosen today and gets the comment as any message. That is read in the code, not yet tried with a real
  Codex. To try, from the Forge and from a world in BitPortal: while it is idle, in the middle of its work, open in ChatGPT, and out of
  allowance. Each time the person sees that it was sent, what it waits for, that it was heard, and the answer.
- **Building:** only Claude can be started for it today. A Codex for it may have the two tools of the world and nothing else: no files, no
  programs, no web, none of its owner's settings, and the same hour and the same Stop. Whether Codex can be started that closed is to be
  proven first. If it can't, it isn't offered, and the owner hears why.
- **Choosing:** where both are on a computer, the person chooses who builds, and the last choice is remembered. The words name the one
  that was chosen. Half a page first.
- **Order:** Claude's building opens first, Codex follows. The BitAgents session leads, with the Forge and the kit.
