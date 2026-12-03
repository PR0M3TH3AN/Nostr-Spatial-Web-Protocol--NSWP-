# Moving to a new key when one is compromised: for us, and for anyone

- **Asked:** 2026-12-02, by the owner, after the move of our worlds to
  another key was called off: "it would be a good idea to have a
  migration process in place for when an account is compromised. For
  ourselves and for other users. So i dont think the idea of migration is
  bad. Just not needed right now."
- **Who:** NSWP builder (the kit and our sites); BitLogin (a visitor's own
  key); BitPortal (what it trusts); BitFeed and BitGate (lists).
- **State:** asked; not needed right now. Not briefed.

## Where it starts

The move we planned and called off on 2026-12-02 is most of the way there
for a world maker, and it is kept as the starting point:

- `docs/plans/move-to-the-bitportal-key.md`: the steps, in order, for
  moving every world and item from one key to another, with old links
  still working during the transition.
- NSWP PR 897 (closed, not merged; branch `former-publisher`):
  - manifests that name both keys (`next`, then `former`);
  - ratings counted under both of a world's addresses;
  - tests and `trials/manifest-keys.mjs`.

## Wanted

- **A process, written down and tried,** that a world maker (us first)
  follows when their key is compromised. It should be able to:
  - name a new key;
  - sign their worlds and items again under it;
  - keep visitors' links, saved places, bags and ratings working;
  - say plainly that the old key is no longer theirs.
- **A compromised key is not the same as a planned move.** The planned
  move trusted the old key until the end. After a compromise, anything the
  old key signs from then on must not count. How a reader tells the
  maker's real move from the attacker's is the hard part, and is the
  design's first question.
- **The same for visitors:** someone whose own key (through BitLogin) is
  compromised can move to a new one and keep their bag, their saved
  places, their friends' trust and their ratings, as far as Nostr allows.
- **Lists follow the move:** operator lists (BitGate, BitFeed's
  `resolveAccess`), curation sets and the starter set accept the new key,
  and stop accepting the old one, on the operator's word.
- **Nothing is signed or published by a session on its own;** every step
  that signs or publishes is the key holder's.
