# Short headset clips, sent through BitBrowser and the drop, read by Astra

> **Changed 2026-12-21:** nothing goes from the headset to the laptop any more. What this sent there goes through BitPulse
> instead ([bitpulse-for-everything](bitpulse-for-everything.md)).

**Asked:** the owner, 2026-12-15: "So astra now has video and audio understanding native. I wonder if we can integrate short screen recording and sending through our bitbowser and drop site? You could use it as an analyzer for clips."

**Owners:** BitBrowser (the headset side), the orchestrator (the drop page on the laptop and the watcher), Astra (reading the clips).

**Status:** asked.

## Why

A live fault in a headset is told in words and still pictures today. The 2026-12-15 shut arrival doors took four rounds of questions and three screenshots before the cause showed. A 20 to 60 second clip shows the timing, motion and sound that a picture can't: doors that never open, a stutter, a sound out of step, a hand in the wrong place. Paired with the headset's log for the same seconds, it tells us what happened and when.

## What is there already

- The drop page (`~/bitbrowser-build/log-collector.py`, port 8898 on the laptop) already takes `video/*` files up to 256 MB. Its picker says "Send screenshots" but allows video.
- The Quest records its own screen: the Meta button, Camera, Record video. Clips land in `/Oculus/VideoShots`.
- BitBrowser's photo picker reads the media library and `Oculus/Screenshots`. Whether it lists videos isn't checked yet; its log line counts photos only.
- The headset log (`~/bitbrowser-build/logs/headset.log`) already has every page, crossing, console line and frame-rate report, timed to the millisecond.

## What to build, in order

1. **The headset side (BitBrowser).**
   - The drop page's picker lists the Quest's own recordings, newest first, with their length.
   - A "Send a clip" button sits beside "Send screenshots".
   - Later, if Quest's recorder is too many presses away: a "Record the last 30 seconds" button in BitBrowser's menu, kept in memory and sent on one press. Android asks the visitor each time a recording starts.
2. **The laptop side (the drop page).**
   - When a clip lands, the drop page writes a sidecar beside it: the headset log lines from the clip's start (read from its file name) to its end, with the BitBrowser build and the pages open.
   - It tells the orchestrator, which already watches the inbox.
3. **The analyzer (Astra).**
   - The orchestrator sends Astra the clip's path, the sidecar and the owner's note, over the Sessions mailbox.
   - Astra answers with what it sees and hears, second by second, what looks wrong, and which log lines fit.
   - The orchestrator checks Astra's reading against the log and the code before telling the owner or a builder. A model's reading of a clip is a lead, not a finding.

## Things to know

- **Where clips go:** a clip shows and sounds whatever was on the headset, including the owner's voice and anything typed. Astra reads it through the owner's own Codex account, so it leaves this laptop for OpenAI, the same as anything else Astra reads. Clips stay in the inbox on the laptop, and nothing is committed or published.
- **Size:** a minute of Quest recording is about 50 to 100 MB. The drop page's 256 MB limit holds about three minutes.
- **Heat and the laptop:** reading a clip is Astra's model's work, not the laptop's. Making a sidecar is a log slice, so it's cheap.
