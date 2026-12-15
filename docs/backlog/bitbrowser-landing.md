# browser.bitblocks.network: BitBrowser's own landing page

- **Asked:** 2026-12-11, by the owner: "i think we need a browser.bitblocks.network landing for bitbrowser. dont you?
  We can use its current logo design and vibe."
- **Who:** the BitBrowser session (its brand: the neon door on the blue grid, the dark room, `docs/brand.md`); the
  address is a new name under bitblocks.network, whose DNS is on Cloudflare and is the owner's to add.
- **What stands before a public download** (BitBrowser's own TODO, section 10, read the same day):
  - **The signing key.** "The most important decision before anyone else gets BitBrowser": a build signed with the
    test key can't be updated by one signed with the real key, so everyone who installed it would have to uninstall
    and lose their settings. Made by the owner on 2026-12-11 and held by him (public fingerprint SHA256
    47:7C:4E:16:A8:C9:3E:A1:5B:9B:D6:FE:0E:5C:74:B3:DA:D3:FB:CD:AE:AD:9D:E5:EA:10:27:CE:84:11:A5:FF). The
    release-signing (manifest) key is still to make.
  - **A public build, not a test build.** Today's builds send their logs to the laptop's drop page on the home
    network and open the drop page beside the home page; a public build must do neither.
  - **BitBrowser's own first-launch screens.** A first launch still shows Wolvic's Terms of Service and Privacy
    Policy.
  - **Licences.** Wolvic's and Chromium's notices, and where their source is, on the page or with the download.
  - **BitBrowser's source published.** Its repository is private, and Wolvic's MPL-2.0 means BitBrowser's changes to
    Wolvic's files must be published with the first download (BitBrowser's note, 2026-12-11; the page says they "come
    with the download"). The two fork repositories in the owner's GitHub (on hold in BitBrowser's TODO) are the likely
    way.
- **Asked again (2026-12-14):** the owner: "we need to start thinking about getting that landing page for bitbrowser
  up". BitBrowser is asked to bring the page up to date; it goes on Vercel at browser.bitblocks.network once the owner
  adds the Cloudflare record. The download stays "coming soon" until the four points above.
- **Source public (2026-12-14):** asked whether BitBrowser's source should be made public (Wolvic's MPL-2.0 needs the
  changed files published wherever it is given out), the owner: "Yes, make it public", the whole repository. BitBrowser
  audits the whole history first (secrets, personal data, unfixed holes); the orchestrator changes the visibility after a
  clean report.
- **State:** built, not live (2026-12-11): BitBrowser PR 72 merged (site/index.html, one static page, nothing loaded
  from elsewhere, "coming soon" for the download). Live needs the owner's Cloudflare record and his word. Earlier: briefed (2026-12-11): the owner, to "build the page now, the download later": "Yes, build it now". BitBrowser
  builds a static page in its own look, with "coming soon" for the download and no APK link; no deploy until the
  owner adds the address in Cloudflare and says so. Earlier: asked (2026-12-11). The orchestrator's reading: the page can be built now, saying what BitBrowser is and
  showing it; its download waits for the four points above.
