# The portal shows every world unless it is blocked, and a "bad" world to try the block list on

- **Asked:** 2026-12-02, by the owner: "for now lets make it not a white
  list. It can be black list based. So we see new worlds populate. Then we
  can test our black list on a demo "bad" world/creator."
- **Who:** BitPortal (what the portal shows); the NSWP builder (the test
  world, and a way for the owner to make a test key); the owner (keys,
  signing, hosting, publishing, the block).
- **State:** BitPortal briefed (block-list based); the test world's plan is
  put to the owner.

## What changes

Today the portal shows only worlds on its operators' allow lists
(`INSTANCE.allowListOnly: true`) and the shipped starter set; strangers'
worlds were planned behind a switch, off by default.

Now:

- **Every announced world is shown unless it is blocked**
  (`allowListOnly: false`), in the lobby, the room's wall and Cyberspace.
  This is "for now", by the owner's word.
- **What stays, from his earlier answers:**
  - worlds for adults are not shown;
  - a stranger's pictures are held until the visitor comes near or presses;
  - doors say "Not checked" until the kit's check;
  - a world whose own site doesn't confirm its announcement (the vouch)
    is not shown.

  The vouch is not an allow list: any site vouches for itself. It stops
  someone announcing a world in another site's name.
- **The operators' block lists apply everywhere:** worlds, people and
  their worlds, hashtags and words (from BitFeed's next version), and items
  once those lists are in.

## The "bad" world test

1. A test creator key, made by the owner himself; no session writes a key.
2. A harmless demo world from the template, plainly named as a block-list
   test, signed with that key.
3. Hosted at an address of its own, published by the owner.
4. Seen in the portal, then blocked with `bitgate lists add worlds-blocked`
   (or `people-blocked` for its creator) signed by the operator key, and
   seen gone.

The keys, the host and every signing and publishing step are the owner's
word.
