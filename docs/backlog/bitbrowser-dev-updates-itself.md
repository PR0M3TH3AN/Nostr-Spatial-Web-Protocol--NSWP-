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
- **State:** asked and briefed to BitBrowser (2026-12-14). The landing page's half is `bitbrowser-landing`.
