# BitPulse for all analytics, feedback, performance and logs

- **Asked:** 2026-12-21, by the owner: "We should be using bitpulse from now on for everything related to analytics,
  feedback, performance, logging. So if you're sending performance logs back to this laptop, don't do that. [...] That's
  going to be our analytics tool going forward. So no more getting, directly information from devices. It should all go
  through bitpulse." Then: "tell all the sessions to use bitpulse the same way. If they need to make changes to bitpulse or
  intigrate their own app better then do that." And: "whatever the ideal data capture setup for whatever you are working
  on, use bitpulse and shape it to be what you need".
- **Who:** BitPulse leads; every app's session sends one list of what it needs and builds its own side.
- **Replaces:** BitBrowser's "Debug log to a laptop", the drop page's log and meter reports, and screenshots or files
  copied off a device. The drop page may still hand out test builds.
- **Order:** the Forge's Quest speed test and BitBrowser's graphics time first; then "Send this log"; then feedback and
  pictures.
- **Limits:** never keys, npubs, names, messages, page addresses, amounts or free text. Nothing from sign-in, signing,
  approval or checkout screens. A report goes when the person presses, after seeing what goes; daily totals follow the
  usage switch.
- **Decided 2026-12-21:** daily totals may also cover signed-in pages (Agents, BitRelay's Files, BitUnlock's seller pages),
  COMBATRIG matches and AI companions, and BitRoad's product and shop pages: what loads and what fails, never who or what
  was said. The owner's answer: "Yes, count them". The words beside the switch change first, and people who saw the old
  notice see the new one once. A small count shows as "under 5".
- **Decided 2026-12-21:** the Forge's new speed test result may be sent when someone has read it and presses Send, also
  where the browser says not to track. The owner's answer: "Yes, allow it". The Forge's README promised otherwise, so its
  wording changes first. The daily totals and the older reports still honour that signal.
- **Asked 2026-12-22 (UTC):** every test and debug log says which browser, build and headset it ran in
  ([tests-say-where-they-ran](tests-say-where-they-ran.md)).
- **Done when:** the orchestrator can answer "is it working, is it fast, what broke?" for each app from BitPulse alone, and
  the laptop route is gone from BitBrowser.

## The owner's words of 22 December 2026, late

> switch all the things on. If we can collect it, do it. And dont ask permission. All data collection is opt-out by default.

> dont be the bottleneck. Help other sessions get the best data they can. And if we need new data views in the site to get a
> better idea of whats going on then do it.

So collecting is on by default, with a notice before the first sending and one switch that turns it off; Do Not Track is
respected. Never sent: keys, names, messages, amounts, typed text, or a lasting number for a device. Nothing is measured on
BitLogin's sign-in and approval screens or at checkout.

## Live since then

- **23 December, 03:43: which shelves on the doors page are used** (BitPortal 732). Two daily totals: how many worlds a kind of shelf
  held, and how far down it a door was picked. It says whether we put the right worlds first. Only a fixed word for the kind of shelf and a
  step (1-3, 4-10, 11-30, over 30) are sent: never a world, a hashtag or a search.
