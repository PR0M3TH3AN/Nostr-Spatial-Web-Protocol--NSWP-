# One dart gun everywhere: the same model, in the same place in the view, with its buttons in reach

- **Asked:** 2026-12-03, by the owner: "Also some worlds have the dartgun
  in different locations in the view and use a different model then the
  correct dart gun. Why is that? I thought our item model lived in one
  place so all worlds could share the same items and get updates to
  them." And the same day: "And the dart guns mobile controls are hidden
  behind the HUB bar at the bottom of the screen." ("HUB" read as the
  bar at the foot of the screen.)
- **Who:** the NSWP builder (the kit: placing a held thing is the kit's,
  for every page and engine); BitPortal (the room and Cyberspace); the
  agents session (the playground); the template.
- **State (2026-12-08):** live since kit 0.123.0 (NSWP 1064), under a client's menu on a phone since kit 0.124.0 (NSWP
  1077), and with the new grip since kit 0.126.0 (`dart-blaster-grip-mesh`). Still to do: the owner's own look, The
  Foundry included (check 34); the playground drawing its blaster from the signed note.
  Earlier state: **live since kit 0.123.0** (2026-12-04, NSWP 1064): the held thing's one place is the kit's own, as in
  the owner's Cyberspace picture ("like cyberspace for the gun position"); only the sight, the muzzle and the count are
  kept clear; the bar's one order (the place's keys, then the held thing's); the lines said stand above the item's
  thumb buttons, which were what hid them (BitPortal's measurement), not the bar. Still to do: the owner's own look,
  The Foundry included (check 34); the playground drawing its blaster from the signed note; the grip's mesh
  (`dart-blaster-grip-mesh`, waiting on the owner's yes).
- **Not so under a shell on an upright phone** (found 2026-12-04 by BitPortal's picture at 0.123.0, looked at by
  the orchestrator): in Cyberspace framed by the shell the blaster sits low in the middle, almost all of it behind
  the shell's three message lines and its grip behind the bar; the sight and the count can't be seen; the third
  line overlaps the left of Fire; and the bar reads Join, Home, Jump, where the settled order is the main place,
  Home, Join. In a kit world opened by itself (the template's phone picture, template 199) the sight, the count and
  Fire are clear. So 1064 holds where the kit draws the lines and the bar, and not where a shell does. The owner
  was told this was fixed; it is not, there. With the NSWP builder as one PR ahead of its other kit work: which
  side owns each of the three, the kit's part fixed, an exact ask for BitPortal's, and a trial that fails on that
  picture.
- **Live since kit 0.124.0** (2026-12-04), with BitPortal's Home row (346). Not yet seen on a real phone: the
  owner's to look at, in Cyberspace under the shell, upright.
- **Merged 2026-12-04 (NSWP 1077, main 7e90edce):** re-sent with a framed world's boxes clipped to its
  own frame and the lines never lifted past half the view (`SAYS_LIFT_MOST = 0.5`, ui/says-place.ts). The
  orchestrator's run at that head: the SDK folder 1,412 passed, `trials/held-under-shell.mjs` all passed, its
  hostile-box case among them; both pictures looked at. On an upright phone under a client's menu the count, the
  sight, Reload and Fire are clear and the bar reads the main place, Home, Join. Still to come: a release, then
  the owner's own phone.
- **Traced 2026-12-04 (NSWP 1077, sent back once):** the place was right; the shell's lines were what
  hid the gun, since the kit lifts lines above thumb buttons it finds in its own page and under a shell the
  buttons are in the framed world's page. The fix: a world says its buttons (`buttons`, at most eight boxes) and
  the client's lines stand above them. Sent back because, as written, a framed world could move the client's
  lines anywhere, off the screen included: the boxes are to be clipped to the world's frame and the lines never
  lifted out of the lower half of the view (`SAYS_LIFT_MOST`). The bar's order under the shell: BitPortal's Home
  row takes the id `home` (BitPortal 346, merged 2026-12-04, not live; its Cyberspace trial 33 of 33 in the
  orchestrator's run, with a check that the bar's first key there is Home), and the kit also leads with `go-home`.
- **His answer** (2026-12-03), asked which of his two pictures' places is to
  be the one everywhere: "like cyberspace for the gun position". So: low at
  the right, turned up towards the middle, the grip running off the foot of
  the view behind the bar, and nothing that matters on it (the sight, the
  muzzle, the counter) behind a bar.

## The answer to "why" (read 2026-12-03: kit a2247ac2, BitPortal f3f9d8a, template 70ce9a6, playground 922c364)

**The model does live in one place.** The dart blaster is one signed note
(`37303:546f9f79…:dart-blaster`, the official key), naming its model file
by hash. Every kit-built world asks relays for that note on each visit
and keeps the newest. On 2026-12-03 the newest (`ff5f1b05`, model
`4630d73d`, with its grips) was on three of the kit's four relays
(nos.lol, relay.primal.net, nostr.mom; relay.snort.social had none).

**Where it sits in the view is not in one place.** That is the fault:

- **The kit places it** (`presence.ts` `placeMine`, by shares of the
  view, since 0.108.0), but each page must hand it two things: which hold
  to use (`heldHold`: the desk's, or the upright phone's since 0.112.0)
  and what covers the view (`heldClearOf`: the bar, the thumb buttons,
  the touch pad). Only our own worlds' page (`sites/shared/world.ts`)
  hands both.
- **BitPortal's room and Cyberspace** hand neither (`src/walk/main.ts`
  1632): on an upright phone the desk's hold is used, and nothing is
  moved clear of the bar.
- **The template** hands neither: every world built from it is the same.
- **The playground** draws its own gun, from a copy of the model bundled
  at build time, with holds of its own (`HIP_HOLD`, `AIM_HOLD`), no hold
  for a phone and nothing kept clear of the bar. Its kit is 0.118.0.
- **Godot (The Foundry)** places the thing by an older formula of its own
  (`nswp_items.gd` 195–234), whose comment still says "The same places as
  in a Three.js world".

**A different model** can come from, as read (which he saw isn't known):

- the playground's own copy and its stand-in boxes, and things on its
  rack that are not the dart blaster;
- Godot's plain box where the model fails to load or to check;
- a world whose relays, or whose kept copy on that device, hold only an
  older signed note. Four older notes exist under the same address, three
  naming other models.

## His two pictures, and his reading (2026-12-03)

He sent the dart blaster in hand at a desk in The Gallery and in
Cyberspace, and said: "maybe its just the location on the screen and the
issue with the guns grip mesh. It needs better 3d mesh for grip.
Consistency is a big priority for me." So the question of a different
model is answered: it is the same model, placed differently.

- **In The Gallery** it stands large at the right of the middle of the
  view, clear of the bar, its whole grip showing.
- **In Cyberspace** it sits low at the right, turned up towards the
  middle, its grip below the edge of the view and behind the bar.
- **The bar's order differs too.** The Gallery: Fire 1, Reload 2, Home 3,
  Join 4. Cyberspace: Home 1, Join 2, Fire 3, Reload 4. The same key
  fires in one world and goes home in the other. Settled by the
  orchestrator (rule 11) the same day: the place's own rows keep their
  slots (the main place, Home, Join), and the held thing's rows come
  after them, in every world and under every client.
- **The grip's mesh** is its own entry: `dart-blaster-grip-mesh`.

## Wanted

- **Placing a held thing is the kit's alone.** A page says nothing about
  holds: the kit knows the form (desk, upright phone, headset) and what
  covers the view, since the bar, the thumb buttons and the touch pad are
  the kit's own. `heldHold` and `heldClearOf` stop being a page's to
  remember. The engine script hands an engine the place as well as the
  thing, and Godot draws it there, with no formula of its own.
- **The item's own buttons on a phone** (fire, reload, sight) are never
  under the bar or under the held thing, in any world.
- **The playground** draws the dart blaster from its signed note through
  the kit, as any world does, and bundles no copy.
- **One trial for all of it:** the dart blaster in hand in each of our
  worlds, the template's demo, BitPortal's room and Cyberspace, the
  playground and The Foundry, at a desk, on an upright phone and in the
  made-up headset, with a picture of each side by side, and the model's
  hash read from what is drawn.
- **Said to the owner** when an item's note is signed again and not yet on
  every relay the kit asks.

## It must not

Take a world's right to place things it draws itself (a prop on a table);
this is the visitor's own held thing.
