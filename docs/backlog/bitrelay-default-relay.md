# BitRelay as the default relay in all our apps

- **Asked:** 2026-12-21, by the owner: "bitrelay should be our default relay in all of our apps. with the option for the
  user to add more or remove bitrelay if they want. but bitrelay is also an importat infrastructure tool for this stack we
  are building".
- **Who:** BitRelay leads (what it can carry, and what it costs); the NSWP builder for the kit's defaults; BitLogin for
  sign-in; then each app.
- **How:** `wss://relay.bitblocks.network` goes first in every default list, and the relays there now stay after it as
  backups. A person can add relays or remove BitRelay, and it stays removed. A list someone already chose isn't changed.
- **Watch for:**
  - BitRelay refuses live messages (kinds 20000 to 29999), so rooms keep their own relays for finding each other. The
    kit's `ROOM_RELAYS` begins with the default list today and must not take BitRelay in with it.
  - It has daily allowances for each key, so every write must still succeed when it refuses.
  - No screen waits for BitRelay alone.
  - Tests never write to the live relay.
- **Done when:** a new visitor in each app reads from and writes to BitRelay first, each app has a place to add relays or
  remove it, and everything still works with BitRelay switched off.
- **Before it goes first** (from BitRelay's measurements, 2026-12-21):
  - Each app sends to every relay in its list and doesn't stop at the first that accepts. BitUnlock's messages to sellers
    could otherwise rest only on BitRelay.
  - Apps answer at the first good copy instead of waiting for every relay (the kit's `queryRelays`, COMBATRIG).
  - The kit sends a world's saves to relays at most every 5 minutes and on leaving, with each save kept on the device at
    once. At the pace allowed today a player uses up a day's free records in 3 hours 20 minutes.
  - Signed-in people get the larger allowance through BitLogin, not through a relay sign-in given to worlds (changed the
    same day): a world hands BitLogin the signed record, BitLogin sends it to BitRelay as that person, and says whether it
    was kept. Not needed before BitRelay goes first: until then a refused record is on the other relays, as today.
  - Its new limits are live since 2026-12-21, 02:17 UTC (told by the orchestrator).

## Where those stand

- **Saves sent less often.** A relay gives each person only so many records a
  day, and a world that saved each minute used them up in an evening. Every
  save stays on the device at once; the first goes to relays at once, then
  the newest at most every five minutes, and as the visitor leaves or the
  page is hidden (`packages/sdk/src/saves.ts`, NSWP-12). Tried in a real
  Chrome by `trials/saves-as-they-leave.mjs`. Known and left: a tab closed
  more than 30 seconds after a relay was last used sends nothing, so another
  device is behind until the world is next opened here.
- **No screen waits for BitRelay.** Measured with every other relay answering
  in 0.2 s and BitRelay connected but silent: the first look for a save took
  6 to 12 s and a send 6 s; now 0.7 s each
  (`packages/sdk/test/bitrelay-silent.test.ts`). The Grove opens as soon
  either way, and its room asks BitRelay for nothing live
  (`trials/bitrelay-silent.mjs`).
- **Its limits on questions** (found by BitFeed, 2026-12-22): 100 values of
  a tag, 500 authors and 8 filters in one, 20 open on a connection. Of the
  kit's own, only the ratings of more than 100 doors could pass one, and the
  command line's look for more than 100 worlds. `queryRelays` now asks in
  parts, so a world's own questions through it are safe too. The kit has
  never had more than 8 open on a connection.
- **Removing it.** Someone whose own relay list (NIP-65) leaves it out has
  nothing of theirs sent there. Public things, such as names and scores, may
  still be looked for on it. Until "Your relays" is built, that list is
  changed in another Nostr app.
- **Room for a signed-in person's saves** (asked again by the orchestrator,
  2026-12-24, for large worlds). A claimed account has 10 MB on BitRelay, but
  only for a record sent on a connection signed in as its author. The kit's
  saves never sign in, so they have the public 2 MB. Not built.
  - **How, as proposed to BitLogin:** the world hands BitLogin the signed
    record, and BitLogin sends it to BitRelay as that person (the first way
    above, under "Before it goes first"). A sign-in handed to the world itself
    would give it more than a save needs. BitLogin's answer is awaited.
  - **The kit's half:** saves in `packages/sdk/src/saves.ts`, and one function
    for a page that sends its own, as the Forge does. BitRelay directly first;
    BitLogin only after "auth-required", and only for BitRelay. An older
    BitLogin: everything as today.
  - **Mend with it:** `learnRelays` (`packages/core/src/relay.ts`) marks a
    relay closed to writing on "auth-required:" and on "restricted:". BitRelay
    says the second when an account is full, and still takes a save that
    replaces an older one (found by the Forge, 2026-12-24). So one refusal
    keeps later saves from it for a while.
  - **Done when** a stand-in BitRelay refuses a save and takes it by the other
    way, nothing is asked twice for one record, no other relay is sent
    anything this way, and a full account's next replacing save is tried.
  - **When:** after the keyboard's first step, in the release after BitLogin's
    half is live.
- **"Your relays" in the menu,** flat and in a headset: the list, remove on
  each, and Add; one list for each person in every world. Waits for
  BitLogin's shape. Not built.
- **Worlds' own saves and the 10 MB** (decided 2026-12-24). BitRelay gives an
  account more storage for its records, but only on a connection signed in as
  that account, and a world has none. So BitLogin will send a world's saves
  itself, over its own connection: no new question, nothing for the world to
  sign in to. It stops a little short of full, and says so. BitLogin first,
  then the kit, then the Forge. Not built.
