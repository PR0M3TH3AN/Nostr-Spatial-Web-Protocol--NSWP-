# Every test and debug log says where it ran

- **Asked:** 2026-12-22 (UTC), by the owner: "our tests should include the browser info. Does Bitpulse not include a way to
  tell? Any debug logging should have the quest hardware info like GPU usage, CPU usage RAM usage. What browser its running
  in and the version and date that its running in. And any info like that that we might need."
- **Who:** BitPulse (the block, its checks, comparing by browser); the NSWP builder (the kit's one reader of the browser's
  name, and the fault log); BitBrowser (how hard the headset works); Forge (its tests).
- **State (2026-12-22):** Forge's new speed report is accepted by BitPulse with these fields, and the dashboard compares by
  browser. One marked test report was read back with every value the same. Forge sends it from its next deploy, so no real
  run from a Quest has arrived with them yet. The kit's reader is merged (NSWP 2089).
  Forge's speed tests ask BitBrowser for the headset's load from the branch `claude/forge-headset-load`, not live and not
  tried on a Quest. Until BitPulse has read one such report back, they go marked as tests (`loadIsNew` in
  `sites/forge/src/speed-report.ts`); remove that mark then.
- **Related:** [bitpulse-for-everything](bitpulse-for-everything.md), [debug-log-in-kit-worlds](debug-log-in-kit-worlds.md),
  [forge-quest-tests-row](forge-quest-tests-row.md).

## Always there, from any page

- The browser from a short list, its version, and the version of its engine. For BitBrowser, also its build, which carries
  the build's date.
- The headset or device, where the browser says it or the person does.
- The kit's version, the app's build, and the day. Never a time of day.
- The size of each eye's picture, the refresh rate and how it was read.

## How hard the headset worked

- Graphics and processor use, graphics time, free memory, battery, heat, and frames shown twice or missed.
- Only BitBrowser can know these. The Quest's own browser doesn't tell pages, so there the report says "The Quest's own
  browser doesn't tell pages this". They are never estimated.
- BitBrowser gives them only to our own sites, and only while a test or a log the person can see is running.
- Not to be had yet: BitBrowser's whole memory use (only its main part is known), the headset's software version, and
  whether the headset slowed its chip down.

## Limits

- Fixed words and capped numbers only. Never the browser's whole identification text, an account, an address, a serial
  number or a device's name.
- This is for reports a person sends by a press, after seeing all of what goes, and for the log kept on the device. The daily
  totals stay as they are.
- An older report without these fields stays readable, and is shown as "browser not recorded".

## Done looks like

Any two runs can be compared knowing the browser, its build, the headset and the day of each, and a debug log's first line
says the same.
