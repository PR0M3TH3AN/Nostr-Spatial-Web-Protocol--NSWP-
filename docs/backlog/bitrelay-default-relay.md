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
  - Two live settings need the owner's word: an earlier cost stop, and more connections for each network.
