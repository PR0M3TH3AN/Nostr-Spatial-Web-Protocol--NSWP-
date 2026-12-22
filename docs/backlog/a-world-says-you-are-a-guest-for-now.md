# A world says when somebody signed in is a guest for now

- **Asked:** 2026-12-22, by the orchestrator: when a visitor's name pass is refused as "slow", or BitLogin doesn't answer,
  "a world says so in one line, like BitPortal's room", and "asks again in both cases, not only for "slow"".
- **Who:** NSWP builder (kit). BitPortal has its own room's half (bitportal#680), with the words and the times.
- **State:** built (2026-12-22, NSWP 2150), and not released: it goes out with kit 0.175.0.

## What is wrong

Since kit 0.174.0 a pass refused as "slow" is asked for again by itself, but nothing is said meanwhile: somebody signed in
sees themselves as a guest and isn't told why, or that it will pass. When the sign-in address doesn't answer at all, the
pass isn't asked for again, and they stay a guest until the page is loaded again.

## Done looks like

1. One line in the room, at once, and the same in You: "The room sees you as a guest for a moment. bitlogin.network
   is busy, trying again.", or "bitlogin.network isn't answering, trying again." The words are BitPortal's, so a world and
   a room say it alike. They say what the room sees: in You the line stands under "Signed in as Ada", where "You're here as
   a guest" read as the opposite.
2. Asked again in both cases, at the kit's own waits (`PASS_WAITS_MIN`: 1, 2, 5, 15 and 40 minutes).
3. After the last try: "The room sees you as a guest." with why, and to load the page again later.
4. When the pass comes, they are known where they stand, without a reload, and the line in You goes.
5. The line is said once for each wait that begins, not at each try.

It must not ask again after a plain no, nor for somebody who goes about as a guest; and it never replaces the sign-in's frame
while they have a tip, a note, a sign-in or a phone code open with it.
