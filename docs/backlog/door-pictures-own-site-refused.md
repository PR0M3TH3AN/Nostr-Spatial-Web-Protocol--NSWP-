# Door pictures a page keeps on its own site stopped showing in the kit's halls

- **Found:** 2026-12-04, by the owner in Cyberspace: "i noticed that the 360 images are not loading in anymore."
- **Who:** the NSWP builder (the kit's rule) and BitPortal (what it hands the kit, and the trial that should have
  failed).
- **State (2026-12-08):** fixed, live in kit 0.129.0 (NSWP 1160; BitPortal 365), and the two small hardenings are live
  in kit 0.130.0 (NSWP 1177: a name or password in an own-site address refused, an address read against the document's
  base).
  Earlier state: **fixed, live in kit 0.129.0 (2026-12-04)**, the same day it went live in 0.128.0. The kit allows a
  page's own site (NSWP 1160); BitPortal hands whole addresses and its Cyberspace trial fails when a hall's doors have
  no pictures (BitPortal 365). The orchestrator's look at the live Feed hall after the release, as a fresh guest: 8
  doors with pictures in each hall, twelve of the portal's own copies fetched, no page error. Two small hardenings of
  the rule (a name in an own-site address; reading against the document's base address) follow as their own PR.

## What happens

Since kit 0.128.0 a hall fetches a door's picture only where the kit's rule for addresses fetched with nobody's
press allows it (`mayFetchUnasked`, NSWP 1141): https, a public name, the default port. A page's own relative
address (`/previews/<hash>.webp`) is not an absolute address at all, so the rule refuses it. BitPortal hands the
kit's halls its own copies of door pictures by exactly such an address, so every door whose picture the portal keeps
a copy of has had none. The files are served and their hashes are right. A home's frame with a relative address is
refused the same way. Our worlds' own doors and the template's fetch their pictures themselves and are not hit.

## Wanted

- **The kit:** a page's own site is always allowed: the address is resolved against the page's own, and one on the
  page's own origin is fetched (the visitor is already loading the page from there, so nobody learns anything).
  Everything else meets the rule as now, a `//name/…` address included.
- **BitPortal:** hands the hall an absolute address for its own copies, so it does not lean on the kit's reading.
- **A trial that fails:** a door in a Cyberspace hall whose picture is the portal's own copy ends with its picture on
  it. Nothing failed when none had one.

## How it was missed

The orchestrator's review of 1141 asked who could write an address and never what a page's own addresses look like.
The trials stood doors whose pictures had absolute addresses. The live look after the release checked that strangers
were vouched for with no press, and did not look at the pictures on the doors.
