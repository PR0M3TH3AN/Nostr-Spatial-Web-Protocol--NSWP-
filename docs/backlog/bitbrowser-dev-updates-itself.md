# BitBrowser Dev updates itself

- **Asked:** 2026-12-14, by the owner: "we need to start thinking about getting that landing page for bitbrowser up and
  a way for bitbrowser-dev to update itself." The same night a test build he had installed pointed at the old laptop
  and spun, and the Quest's own browser kept interrupting the download of the fixed build.
- **Who:** the BitBrowser session builds it; the drop page (log-collector.py) gains a small "newest build" answer.
- **What:** a test build (debug key) knows its laptop (wolvic 0038). At launch, and from a Developer options row, it
  asks the drop page for the newest build; if newer, one notice: "A newer test build is on your laptop: Install / Not
  now" (BitBrowser's own panel in VR). It downloads into its own storage, checks the sha256, and hands it to the
  headset's installer, which asks the visitor to confirm. Android's same-signer rule is the trust. Release builds keep
  BitBrowser's docs/updates.md design (a signed manifest, the owner's keys).
- **Why it matters:** no more downloading builds in the Quest's browser, and a test build can never be stranded on a
  laptop address that is gone.
- **Asked again, for everyone (2026-12-15):** the owner: "Ok now that bitbrowser has a github and a site, can we make a
  self update function somehow? Where it can notice when there is an update and notify the user and allow them to
  click and download and install its update over its self?" The orchestrator's design: the same updater (wolvic 0039)
  gains a second source. Builds without a laptop ask https://browser.bitblocks.network/updates/dev.json (published with
  each dev release on GitHub), at most daily and from Settings › About; a BitBrowser panel offers Install / Not now;
  size, sha256 and signer are checked before the headset's installer. On by default, with a switch in Settings ›
  Privacy. Release builds will use BitBrowser's docs/updates.md design (a manifest signed with the owner's key).
- **Shows what it is doing (2026-12-15):** the owner, after the first in-app update: "there needs to be some sort of
  indicator that bitbrowser is downloading a new app install. It just closes and crashes when i click ok on the prompt
  for a new install." The update itself worked (downloaded in 7 s, handed to the installer); the closing is Android
  replacing the app. Briefed to BitBrowser as wolvic 0048: a progress bar with Cancel, a plain "BitBrowser will close
  and reopen by itself" before the Quest's prompt, reopening on its own after the replace, and an "Updated to …" note
  on the first launch.
- **State:** the laptop half built and merged (BitBrowser 83, wolvic 0039, 2026-12-15); the public half briefed to
  BitBrowser (2026-12-15). The landing page's half is `bitbrowser-landing`.

## Always the newest, from either feed (the owner, 2026-12-16)

On 19f the headset's update check never asked the laptop (no `/newest.json` request from 12-15 15:34, though its
debug log reached the same address at 00:35), so "Check for updates" said he was current while 19h sat on both
feeds; a website download then saved as `.bin` and would not install. The owner: "can we prevent this from happening
again? Why cant it just install the latest version?"

In 19i (BitBrowser PR 120):
- The check always reads the public `dev.json`, and the laptop's `/newest.json` too when an address is set, and
  offers whichever is newer by `built_ms`. An unreachable laptop is skipped, never a dead end.
- It says what happened: which feed offered the build, "Laptop not reachable; checked the public feed", or "You
  have the newest (19h)", never a bare "latest" after a failed check.
- Web downloads keep their real name (`.apk` from the redirect's content-disposition or type) and an app opens the
  system installer (wolvic 0072).
- Every build is published to both feeds, as before.
